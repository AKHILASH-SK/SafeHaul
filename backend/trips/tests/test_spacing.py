"""Custom checkpoint spacing: any value from 5 to 100 miles, within reason."""

from datetime import timedelta
from unittest import mock

from django.test import SimpleTestCase
from django.utils import timezone
from rest_framework.test import APIClient

from trips import service
from trips.views import SavedTripSerializer, TripRequestSerializer


def trip(**over):
    base = {
        "origin": {"lat": 39.7, "lon": -104.9, "label": "Denver"},
        "destination": {"lat": 41.2, "lon": -96.0, "label": "Omaha"},
        "depart_at": (timezone.now() + timedelta(hours=1)).isoformat(),
        "load_lb": 20000,
        "interval_mi": 25,
    }
    base.update(over)
    return base


class SpacingValidationTests(SimpleTestCase):
    def test_accepts_the_usual_and_custom_spacings(self):
        for v in (5, 10, 15, 25, 37.5, 50, 100):
            ser = TripRequestSerializer(data=trip(interval_mi=v))
            self.assertTrue(ser.is_valid(), (v, ser.errors))

    def test_rejects_spacing_outside_5_to_100(self):
        for v in (0, 1, 4.9, 100.1, 500, -5):
            self.assertFalse(TripRequestSerializer(data=trip(interval_mi=v)).is_valid(), v)

    def test_saved_trips_keep_a_custom_spacing(self):
        saved = {k: trip()[k] for k in ("origin", "destination", "load_lb")}
        ser = SavedTripSerializer(data={**saved, "interval_mi": 15})
        self.assertTrue(ser.is_valid(), ser.errors)
        self.assertEqual(ser.validated_data["interval_mi"], 15.0)


class SpacingGuardTests(SimpleTestCase):
    def test_a_long_trip_at_a_tiny_spacing_is_refused_with_a_clear_message(self):
        route = mock.Mock(distance_mi=3000.0)
        with self.assertRaisesRegex(service.SpacingError, "Choose a larger spacing"):
            service.analyze_trip(
                {"lat": 0, "lon": 0}, {"lat": 1, "lon": 1}, timezone.now(), 1000, 5, token="t", route_finder=lambda *a: [route]
            )

    def test_the_api_answers_400_not_502(self):
        with mock.patch("trips.service.analyze_trip", side_effect=service.SpacingError("too many stops")):
            resp = APIClient().post("/api/analyze/", trip(), format="json")
        self.assertEqual(resp.status_code, 400)
        self.assertEqual(resp.json()["error"], "too many stops")
