from datetime import datetime, timedelta, timezone
from unittest import mock

from django.test import SimpleTestCase
from rest_framework.test import APIClient

from trips.geo import cumulative_miles
from trips.heatmap import HOURS, build_heatmap, corridor_points
from trips.weather import HourlySeries

START = datetime(2026, 1, 1, 6, 0, tzinfo=timezone.utc)
EAST = [(-100.0, 35.0), (-99.0, 35.0), (-98.0, 35.0)]  # ~113 miles


def series(wind, hours=49):
    return HourlySeries(START, tuple(wind(i) for i in range(hours)), (0.0,) * hours, (0.0,) * hours)


class CorridorTests(SimpleTestCase):
    def test_points_cover_route_and_both_sides(self):
        pts = corridor_points([EAST])
        lats = [p[1] for p in pts]
        self.assertGreater(max(lats), 35.1)  # a parallel line north of the road
        self.assertLess(min(lats), 34.9)  # ...and south of it
        lons = [p[0] for p in pts]
        self.assertAlmostEqual(min(lons), -100.0, delta=0.15)
        self.assertAlmostEqual(max(lons), -98.0, delta=0.15)

    def test_point_count_is_capped(self):
        long_route = [(-120.0 + i, 35.0 + (i % 3)) for i in range(40)]  # ~2,700 miles
        self.assertLessEqual(len(corridor_points([long_route, long_route[::-1]])), 450)

    def test_shared_road_is_not_double_counted(self):
        self.assertEqual(len(corridor_points([EAST])), len(corridor_points([EAST, EAST])))

    def test_degenerate_input_yields_nothing(self):
        self.assertEqual(corridor_points([[(0.0, 0.0)]]), [])


class BuildHeatmapTests(SimpleTestCase):
    def fetch(self, wind):
        return lambda pts, s, e: [series(wind)] * len(pts)

    def test_levels_follow_forecast_hour_by_hour(self):
        # Wind rises 1 mph per hour: Low until 25 mph, Moderate 25-34, High 35-44, Severe 45-48.
        out = build_heatmap([EAST], START, 10_000, weather_fetcher=self.fetch(lambda i: float(i)))
        self.assertEqual(out["frames"], 49)
        levels = out["points"][0][2]
        self.assertEqual(len(levels), 49)
        self.assertEqual((levels[0], levels[24], levels[25], levels[35], levels[45]), ("0", "0", "1", "2", "3"))

    def test_heavy_load_raises_levels(self):
        light = build_heatmap([EAST], START, 10_000, weather_fetcher=self.fetch(lambda i: 40.0))
        heavy = build_heatmap([EAST], START, 45_000, weather_fetcher=self.fetch(lambda i: 40.0))
        self.assertEqual(light["points"][0][2][0], "2")  # High
        self.assertEqual(heavy["points"][0][2][0], "3")  # Severe

    def test_short_forecast_limits_frames(self):
        fetch = lambda pts, s, e: [series(lambda i: 0.0, hours=10)] * len(pts)
        self.assertEqual(build_heatmap([EAST], START, 0, weather_fetcher=fetch)["frames"], 10)

    def test_no_geometry(self):
        with self.assertRaises(ValueError):
            build_heatmap([[(0.0, 0.0)]], START, 0, weather_fetcher=self.fetch(lambda i: 0.0))


class HeatmapApiTests(SimpleTestCase):
    def setUp(self):
        self.client = APIClient(HTTP_HOST="localhost")
        self.body = {
            "routes": [[[-100.0, 35.0], [-99.0, 35.0]]],
            "depart_at": (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat(),
            "load_lb": 30000,
        }

    def post(self, **changes):
        return self.client.post("/api/heatmap/", {**self.body, **changes}, format="json")

    def test_success(self):
        with mock.patch("trips.views.heatmap.build_heatmap", return_value={"frames": 1, "points": []}):
            r = self.post()
        self.assertEqual(r.status_code, 200)

    def test_validation(self):
        for changes in [
            {"routes": []},
            {"routes": [[[-100.0, 35.0]]]},  # one point is not a line
            {"routes": [[[-100.0, 95.0], [-99.0, 35.0]]]},  # latitude out of range
            {"routes": [[[0, 0]] * 2] * 7},  # too many routes
            {"load_lb": -1},
            {"depart_at": "2001-01-01T00:00:00Z"},
        ]:
            with self.subTest(changes=str(changes)[:40]):
                self.assertEqual(self.post(**changes).status_code, 400)
