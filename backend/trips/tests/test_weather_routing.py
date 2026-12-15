from datetime import datetime, timedelta, timezone
from unittest import mock

from django.test import SimpleTestCase

from trips import routing, weather
from trips.routing import Route, select_routes
from trips.weather import HourlySeries, WeatherError, _parse_location

T0 = datetime(2026, 1, 1, 0, 0, tzinfo=timezone.utc)


class WeatherParsingTests(SimpleTestCase):
    def payload(self):
        return {
            "hourly": {
                "time": ["2026-01-01T00:00", "2026-01-01T01:00", "2026-01-01T02:00"],
                "wind_speed_10m": [10.0, 30.0, None],
                "rain": [0.0, 0.1, 0.2],
                "showers": [0.0, 0.05, None],
                "snowfall": [0.0, 0.0, 1.5],
            }
        }

    def test_parse_combines_rain_and_showers_and_fills_gaps(self):
        s = _parse_location(self.payload())
        self.assertEqual(s.start, T0)
        self.assertEqual(s.wind_mph, (10.0, 30.0, 0.0))
        self.assertEqual(s.rain_in_hr, (0.0, 0.15000000000000002, 0.2))
        self.assertEqual(s.snow_in_hr, (0.0, 0.0, 1.5))

    def test_empty_payload_is_an_error(self):
        with self.assertRaises(WeatherError):
            _parse_location({"hourly": {"time": []}})

    def test_at_picks_nearest_hour_and_clamps(self):
        s = _parse_location(self.payload())
        self.assertEqual(s.at(T0 + timedelta(minutes=20)).wind_mph, 10.0)
        self.assertEqual(s.at(T0 + timedelta(minutes=40)).wind_mph, 30.0)
        self.assertEqual(s.at(T0 - timedelta(hours=5)).wind_mph, 10.0)  # before data
        self.assertEqual(s.at(T0 + timedelta(hours=99)).snow_in_hr, 1.5)  # after data


class FetchHourlyTests(SimpleTestCase):
    def fake_get(self, calls):
        def _get(url, params, timeout):
            n = len(params["latitude"].split(","))
            calls.append(n)
            item = {"hourly": {"time": ["2026-01-01T00:00"], "wind_speed_10m": [5], "rain": [0], "showers": [0], "snowfall": [0]}}
            resp = mock.Mock(status_code=200, content=b"x")
            resp.json.return_value = [item] * n if n > 1 else item
            return resp

        return _get

    def test_batches_and_dedupes_nearby_points(self):
        calls: list[int] = []
        now = datetime.now(timezone.utc)
        points = [(30 + i * 0.5, -100.0) for i in range(120)]  # 120 distinct points
        points += [(30.001, -100.001)]  # near-duplicate of the first
        with mock.patch("trips.weather.requests.get", self.fake_get(calls)):
            out = weather.fetch_hourly(points, now, now + timedelta(hours=3))
        self.assertEqual(len(out), 121)
        self.assertEqual(sum(calls), 120)  # duplicate collapsed
        self.assertTrue(all(n <= weather.BATCH_SIZE for n in calls))
        self.assertIs(out[0], out[-1])

    def test_http_error_is_reported(self):
        resp = mock.Mock(status_code=400, content=b"x")
        resp.json.return_value = {"reason": "bad window"}
        now = datetime.now(timezone.utc)
        with mock.patch("trips.weather.requests.get", return_value=resp):
            with self.assertRaisesMessage(WeatherError, "bad window"):
                weather.fetch_hourly([(30, -100)], now, now + timedelta(hours=2))

    def test_network_failure_becomes_weather_error(self):
        now = datetime.now(timezone.utc)
        with mock.patch("trips.weather.requests.get", side_effect=weather.requests.ConnectionError("boom")):
            with self.assertRaises(WeatherError):
                weather.fetch_hourly([(30, -100)], now, now + timedelta(hours=2))

    def test_no_points(self):
        self.assertEqual(weather.fetch_hourly([], T0, T0), [])


def line(lat, miles=100.0, hours=2.0, source="t"):
    """A west-to-east line at latitude `lat`."""
    return Route(coords=[(-100.0, lat), (-99.0, lat), (-98.0, lat)], distance_mi=miles, duration_s=hours * 3600, source=source)


class SelectRoutesTests(SimpleTestCase):
    def test_fastest_first_and_distinct_alternatives_kept(self):
        a, b, c = line(30, hours=2), line(33, hours=2.2), line(36, hours=2.4)
        self.assertEqual(select_routes([c, a, b]), [a, b, c])

    def test_near_duplicate_is_dropped(self):
        a = line(30, hours=2)
        dup = line(30.01, hours=2.1)  # ~0.7 miles away: same road
        self.assertEqual(select_routes([a, dup]), [a])

    def test_absurdly_slow_route_is_dropped(self):
        a = line(30, hours=2)
        slow = line(33, hours=5)
        self.assertEqual(select_routes([a, slow]), [a])

    def test_absurdly_long_detour_is_dropped(self):
        a = line(30, miles=100)
        long = line(33, miles=250, hours=2.1)
        self.assertEqual(select_routes([a, long]), [a])

    def test_never_more_than_three(self):
        routes = [line(30 + 3 * i, hours=2 + 0.1 * i) for i in range(6)]
        self.assertEqual(len(select_routes(routes)), 3)

    def test_empty(self):
        self.assertEqual(select_routes([]), [])

    def test_find_routes_requires_token(self):
        with self.assertRaises(routing.RoutingError):
            routing.find_routes((0, 0), (1, 1), "")
