from datetime import timedelta

from django.conf import settings
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

import logging

from pymongo.errors import PyMongoError

from . import heatmap, service, store
from .checkpoints import MAX_INTERVAL_MI, MIN_INTERVAL_MI
from .firebase_auth import AuthError, Claims, verify_bearer
from .routing import RoutingError
from .weather import WeatherError

log = logging.getLogger(__name__)

MAX_LOAD_LB = 120_000
MAX_DAYS_AHEAD = 7


class PlaceSerializer(serializers.Serializer):
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lon = serializers.FloatField(min_value=-180, max_value=180)
    label = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")


class TripRequestSerializer(serializers.Serializer):
    origin = PlaceSerializer()
    destination = PlaceSerializer()
    depart_at = serializers.DateTimeField()
    load_lb = serializers.IntegerField(min_value=0, max_value=MAX_LOAD_LB)
    interval_mi = serializers.FloatField(min_value=MIN_INTERVAL_MI, max_value=MAX_INTERVAL_MI, default=25)

    def validate_depart_at(self, value):
        now = timezone.now()
        if value < now - timedelta(hours=2):
            raise serializers.ValidationError("Departure time is in the past.")
        if value > now + timedelta(days=MAX_DAYS_AHEAD):
            raise serializers.ValidationError(f"Forecasts only reach {MAX_DAYS_AHEAD} days ahead.")
        return value

    def validate(self, data):
        o, d = data["origin"], data["destination"]
        if abs(o["lat"] - d["lat"]) < 0.01 and abs(o["lon"] - d["lon"]) < 0.01:
            raise serializers.ValidationError("Origin and destination are the same place.")
        return data


class HeatmapRequestSerializer(serializers.Serializer):
    routes = serializers.ListField(
        child=serializers.ListField(
            child=serializers.ListField(child=serializers.FloatField(), min_length=2, max_length=2),
            min_length=2,
            max_length=6000,
        ),
        min_length=1,
        max_length=6,
    )
    depart_at = serializers.DateTimeField()
    load_lb = serializers.IntegerField(min_value=0, max_value=MAX_LOAD_LB)

    def validate_routes(self, routes):
        for line in routes:
            for lon, lat in line:
                if not (-180 <= lon <= 180 and -90 <= lat <= 90):
                    raise serializers.ValidationError("Coordinates out of range.")
        return routes

    def validate_depart_at(self, value):
        return TripRequestSerializer().validate_depart_at(value)


class _SignedIn(APIView):
    """Base for views that need a verified Firebase sign-in. Errors are plain {"error": ...}."""

    def authenticate(self, request) -> Claims:
        return verify_bearer(request.headers.get("Authorization"))

    def handle_exception(self, exc):
        if isinstance(exc, AuthError):
            return Response({"error": exc.message}, status=exc.status)
        if isinstance(exc, store.StoreNotConfigured):
            return Response({"error": "Saved trips are not available on this server."}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        if isinstance(exc, PyMongoError):
            log.warning("saved-trips database error: %s", type(exc).__name__)
            return Response({"error": "Could not reach the database. Please try again."}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        return super().handle_exception(exc)


class _GatedView(_SignedIn):
    """Planner endpoints: open when REQUIRE_SIGN_IN is off, otherwise a verified sign-in is needed."""

    def gate(self, request) -> None:
        if not settings.REQUIRE_SIGN_IN:
            return
        claims = self.authenticate(request)
        if not claims.email_verified:
            raise AuthError("Verify your email address to continue.", status=403)


class HeatmapView(_GatedView):
    """POST route geometries, get a 48-hour risk grid for the corridor."""

    def post(self, request):
        self.gate(request)
        ser = HeatmapRequestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        data = ser.validated_data
        routes = [[(lon, lat) for lon, lat in line] for line in data["routes"]]
        try:
            result = heatmap.build_heatmap(routes, data["depart_at"], data["load_lb"])
        except WeatherError as exc:
            return Response({"error": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)
        return Response(result)


class AnalyzeView(_GatedView):
    """POST a trip, get back every route with checkpoints, risk and a recommendation."""

    def post(self, request):
        self.gate(request)
        ser = TripRequestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        data = ser.validated_data
        try:
            result = service.analyze_trip(
                data["origin"],
                data["destination"],
                data["depart_at"],
                data["load_lb"],
                data["interval_mi"],
                token=settings.MAPBOX_TOKEN,
            )
        except service.SpacingError as exc:
            return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        except (RoutingError, WeatherError) as exc:
            return Response({"error": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)
        return Response(result)


class SavedPlaceSerializer(serializers.Serializer):
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lon = serializers.FloatField(min_value=-180, max_value=180)
    label = serializers.CharField(max_length=200)


class SavedTripSerializer(serializers.Serializer):
    origin = SavedPlaceSerializer()
    destination = SavedPlaceSerializer()
    load_lb = serializers.IntegerField(min_value=0, max_value=MAX_LOAD_LB)
    interval_mi = serializers.FloatField(min_value=MIN_INTERVAL_MI, max_value=MAX_INTERVAL_MI)

    def validate(self, data):
        o, d = data["origin"], data["destination"]
        if abs(o["lat"] - d["lat"]) < 0.01 and abs(o["lon"] - d["lon"]) < 0.01:
            raise serializers.ValidationError("Origin and destination are the same place.")
        data["interval_mi"] = round(float(data["interval_mi"]), 1)
        return data


def _short(label: str) -> str:
    return label.removesuffix(", United States")


class SavedTripsView(_SignedIn):
    """GET your saved trips; POST to save one (needs a verified email address)."""

    def get(self, request):
        claims = self.authenticate(request)
        return Response({"trips": store.list_trips(claims.uid)})

    def post(self, request):
        claims = self.authenticate(request)
        if not claims.email_verified:
            return Response({"error": "Verify your email address to save trips."}, status=status.HTTP_403_FORBIDDEN)
        ser = SavedTripSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        data = ser.validated_data
        trip = {
            "title": f"{_short(data['origin']['label'])} to {_short(data['destination']['label'])}"[:120],
            "origin": dict(data["origin"]),
            "destination": dict(data["destination"]),
            "load_lb": data["load_lb"],
            "interval_mi": data["interval_mi"],
        }
        try:
            saved = store.add_trip(claims.uid, trip)
        except store.DuplicateTrip:
            return Response({"error": "This trip is already in your saved trips."}, status=status.HTTP_409_CONFLICT)
        except store.TripLimitReached:
            return Response(
                {"error": f"You can keep up to {store.MAX_SAVED_TRIPS} trips. Delete one to save another."},
                status=status.HTTP_409_CONFLICT,
            )
        return Response(saved, status=status.HTTP_201_CREATED)


class SavedTripDetailView(_SignedIn):
    def delete(self, request, trip_id):
        claims = self.authenticate(request)
        if not store.delete_trip(claims.uid, trip_id):
            return Response({"error": "That trip was not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(status=status.HTTP_204_NO_CONTENT)


class ProfileSerializer(serializers.Serializer):
    name = serializers.CharField(min_length=2, max_length=80, trim_whitespace=True)
    role = serializers.ChoiceField(choices=store.ROLES)
    company = serializers.CharField(max_length=100, required=False, allow_blank=True, default="", trim_whitespace=True)


class MeView(_SignedIn):
    """GET your profile (null until you finish signing up); POST to save it."""

    def verified_claims(self, request) -> Claims:
        claims = self.authenticate(request)
        if not claims.email_verified:
            raise AuthError("Verify your email address to continue.", status=403)
        return claims

    def get(self, request):
        claims = self.verified_claims(request)
        return Response({"profile": store.get_profile(claims.uid)})

    def post(self, request):
        claims = self.verified_claims(request)
        ser = ProfileSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        data = ser.validated_data
        profile = store.save_profile(
            claims.uid, email=claims.email, provider=claims.provider, name=data["name"], role=data["role"], company=data["company"]
        )
        return Response({"profile": profile}, status=status.HTTP_200_OK)
