from datetime import timedelta

from django.conf import settings
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from . import service
from .checkpoints import ALLOWED_INTERVALS_MI
from .routing import RoutingError
from .weather import WeatherError

MAX_LOAD_LB = 120_000
MAX_DAYS_AHEAD = 10


class PlaceSerializer(serializers.Serializer):
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lon = serializers.FloatField(min_value=-180, max_value=180)
    label = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")


class TripRequestSerializer(serializers.Serializer):
    origin = PlaceSerializer()
    destination = PlaceSerializer()
    depart_at = serializers.DateTimeField()
    load_lb = serializers.IntegerField(min_value=0, max_value=MAX_LOAD_LB)
    interval_mi = serializers.ChoiceField(choices=ALLOWED_INTERVALS_MI, default=25)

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


class AnalyzeView(APIView):
    """POST a trip, get back every route with checkpoints, risk and a recommendation."""

    def post(self, request):
        ser = TripRequestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        data = ser.validated_data
        try:
            result = service.analyze_trip(
                data["origin"],
                data["destination"],
                data["depart_at"],
                data["load_lb"],
                int(data["interval_mi"]),
                token=settings.MAPBOX_TOKEN,
            )
        except (RoutingError, WeatherError) as exc:
            return Response({"error": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)
        return Response(result)
