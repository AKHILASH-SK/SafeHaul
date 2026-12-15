from datetime import datetime, timedelta, timezone
from unittest import mock

from django.test import SimpleTestCase
from rest_framework.test import APIClient

from trips import service
from trips.routing import Route, RoutingError
from trips.weather import HourlySeries

DEPART = datetime(2026, 1, 1, 6, 0, tzinfo=timezone.utc)
ORIGIN = {"lat": 0.0, "lon": 0.0, "label": "A"}
DEST = {"lat": 0.0, "lon": 2.0, "label": "B"}


def route(lat, hours=2.0, miles=100.0):
    return Route([(0.0, lat), (1.0, lat), (2.0, lat)], miles, hours * 3600, "test")


def flat_series(wind=5.0, rain=0.0, snow=0.0, hours=48):
    return HourlySeries(DEPART, (wind,) * hours, (rain,) * hours, (snow,) * hours)


def fake_weather(per_route_wind):
    """Weather fetcher that gives every checkpoint of route i the wind per_route_wind[i]."""
    state = {"routes": None}

    def fetch(points, start, end):
        # points are laid out route by route; each route here has the same number of checkpoints
        n = len(points) // len(per_route_wind)
        out = []
        for wind in per_route_wind:
            out += [flat_series(wind=wind)] * n
        return out

    return fetch


class AnalyzeTripTests(SimpleTestCase):
    def run_trip(self, routes, winds, load=20_000):
        return service.analyze_trip(
            ORIGIN, DEST, DEPART, load, 25, token="x",
            route_finder=lambda *a: routes, weather_fetcher=fake_weather(winds),
        )

    def test_recommends_the_calmest_route(self):
        out = self.run_trip([route(0), route(1), route(2)], winds=[50, 10, 40])  # A severe, B low, C high
        self.assertEqual(out["recommended_route_id"], "B")
        by_id = {r["id"]: r for r in out["routes"]}
        self.assertEqual(by_id["B"]["rank"], 1)
        self.assertEqual(by_id["A"]["summary"]["severe_miles"], 100.0)
        self.assertEqual(by_id["C"]["summary"]["high_miles"], 100.0)
        self.assertEqual(out["warnings"], [])

    def test_load_changes_the_outcome(self):
        # 50 mph: Severe for a light truck, No Travel for a heavy one.
        light = self.run_trip([route(0)], winds=[50], load=10_000)
        heavy = self.run_trip([route(0)], winds=[50], load=45_000)
        self.assertEqual(light["routes"][0]["summary"]["worst"]["label"], "Severe")
        self.assertEqual(heavy["routes"][0]["summary"]["worst"]["label"], "No Travel")
        self.assertIsNone(heavy["recommended_route_id"])
        self.assertTrue(any("No Travel" in w for w in heavy["warnings"]))

    def test_fewer_than_three_routes_is_explained(self):
        out = self.run_trip([route(0), route(1)], winds=[5, 5])
        self.assertTrue(any("Only 2" in w for w in out["warnings"]))

    def test_checkpoint_payload_shape(self):
        cp = self.run_trip([route(0)], winds=[40], load=45_000)["routes"][0]["checkpoints"][0]
        self.assertEqual(cp["weather"]["wind_mph"], 40.0)
        self.assertEqual(cp["risk"]["label"], "Severe")
        self.assertIn("raised from High", cp["risk"]["reasons"][0])
        self.assertIn("eta", cp)

    def test_forecast_gap_is_flagged(self):
        short = lambda points, s, e: [flat_series(hours=1)] * len(points)  # only 1 hour of data
        out = service.analyze_trip(ORIGIN, DEST, DEPART, 0, 25, token="x",
                                   route_finder=lambda *a: [route(0, hours=10)], weather_fetcher=short)
        self.assertTrue(any("beyond the available forecast" in w for w in out["warnings"]))


class ApiTests(SimpleTestCase):
    def setUp(self):
        self.client = APIClient(HTTP_HOST="localhost")
        self.body = {
            "origin": ORIGIN, "destination": DEST,
            "depart_at": (datetime.now(timezone.utc) + timedelta(hours=3)).isoformat(),
            "load_lb": 30000, "interval_mi": 25,
        }

    def post(self, **changes):
        return self.client.post("/api/analyze/", {**self.body, **changes}, format="json")

    def test_health(self):
        self.assertEqual(self.client.get("/api/health/").json(), {"status": "ok"})

    def test_success(self):
        with mock.patch("trips.views.service.analyze_trip", return_value={"ok": True}) as m:
            r = self.post()
        self.assertEqual((r.status_code, r.json()), (200, {"ok": True}))
        self.assertEqual(m.call_args.args[3], 30000)

    def test_validation_errors(self):
        for changes, field in [
            ({"load_lb": -1}, "load_lb"),
            ({"load_lb": 999999}, "load_lb"),
            ({"interval_mi": 30}, "interval_mi"),
            ({"depart_at": "2001-01-01T00:00:00Z"}, "depart_at"),
            ({"depart_at": (datetime.now(timezone.utc) + timedelta(days=30)).isoformat()}, "depart_at"),
            ({"depart_at": "tomorrow"}, "depart_at"),
            ({"origin": {"lat": 99, "lon": 0}}, "origin"),
        ]:
            with self.subTest(changes=changes):
                r = self.post(**changes)
                self.assertEqual(r.status_code, 400)
                self.assertIn(field, r.json())

    def test_same_origin_and_destination_rejected(self):
        self.assertEqual(self.post(destination=ORIGIN).status_code, 400)

    def test_upstream_failure_is_a_clean_502(self):
        with mock.patch("trips.views.service.analyze_trip", side_effect=RoutingError("no route")):
            r = self.post()
        self.assertEqual((r.status_code, r.json()), (502, {"error": "no route"}))
