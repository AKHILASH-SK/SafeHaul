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
    """fetch_hourly with the network faked. The fake serves a real hourly window."""

    def setUp(self):
        weather.clear_cache()
        self.addCleanup(weather.clear_cache)
        self.calls: list[int] = []
        patcher = mock.patch("trips.weather.time.sleep")  # no real waiting on retries
        patcher.start()
        self.addCleanup(patcher.stop)

    def fake_get(self, wind=5.0):
        def _get(url, params, timeout):
            n = len(params["latitude"].split(","))
            self.calls.append(n)
            first = datetime.strptime(params["start_hour"], "%Y-%m-%dT%H:%M")
            last = datetime.strptime(params["end_hour"], "%Y-%m-%dT%H:%M")
            hours = int((last - first).total_seconds() // 3600) + 1
            item = {
                "hourly": {
                    "time": [(first + timedelta(hours=i)).strftime("%Y-%m-%dT%H:%M") for i in range(hours)],
                    "wind_speed_10m": [wind + i for i in range(hours)],
                    "rain": [0] * hours,
                    "showers": [0] * hours,
                    "snowfall": [0] * hours,
                }
            }
            resp = mock.Mock(status_code=200, content=b"x")
            resp.json.return_value = [item] * n if n > 1 else item
            return resp

        return _get

    def window(self, hours=3):
        now = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
        return now, now + timedelta(hours=hours)

    def test_batches_and_dedupes_nearby_points(self):
        start, end = self.window()
        points = [(30 + i * 0.5, -100.0) for i in range(120)]  # 120 distinct points
        points += [(30.001, -100.001)]  # near-duplicate of the first
        with mock.patch("trips.weather.requests.get", self.fake_get()):
            out = weather.fetch_hourly(points, start, end)
        self.assertEqual(len(out), 121)
        self.assertEqual(sum(self.calls), 120)  # duplicate collapsed
        self.assertTrue(all(n <= weather.BATCH_SIZE for n in self.calls))

    def test_result_is_trimmed_to_the_requested_window(self):
        start, end = self.window(hours=3)
        with mock.patch("trips.weather.requests.get", self.fake_get(wind=10)):
            (series,) = weather.fetch_hourly([(30, -100)], start + timedelta(hours=1), end)
        self.assertEqual(series.start, start + timedelta(hours=1))
        self.assertEqual(len(series), 3)  # hours +1, +2, +3

    def test_second_request_is_served_from_cache(self):
        start, end = self.window()
        with mock.patch("trips.weather.requests.get", self.fake_get()):
            weather.fetch_hourly([(30, -100), (31, -100)], start, end)
            first_calls = sum(self.calls)
            weather.fetch_hourly([(30, -100), (31, -100)], start, end)
            weather.fetch_hourly([(30.01, -100.01)], start, end)  # same ~3 mi cell
        self.assertEqual(first_calls, 2)
        self.assertEqual(sum(self.calls), 2)  # nothing new fetched

    def test_only_missing_points_are_fetched(self):
        start, end = self.window()
        with mock.patch("trips.weather.requests.get", self.fake_get()):
            weather.fetch_hourly([(30, -100)], start, end)
            weather.fetch_hourly([(30, -100), (35, -100)], start, end)
        self.assertEqual(sum(self.calls), 2)

    def test_departure_beyond_forecast_window_is_an_error(self):
        start, _ = self.window()
        far = start + timedelta(days=30)
        with mock.patch("trips.weather.requests.get", self.fake_get()):
            with self.assertRaises(WeatherError):
                weather.fetch_hourly([(30, -100)], far, far + timedelta(hours=2))

    def test_http_error_is_reported(self):
        resp = mock.Mock(status_code=400, content=b"x")
        resp.json.return_value = {"reason": "bad window"}
        start, end = self.window()
        with mock.patch("trips.weather.requests.get", return_value=resp):
            with self.assertRaisesMessage(WeatherError, "bad window"):
                weather.fetch_hourly([(30, -100)], start, end)

    def test_rate_limit_is_retried_then_reported(self):
        resp = mock.Mock(status_code=429, content=b"x")
        start, end = self.window()
        with mock.patch("trips.weather.requests.get", return_value=resp) as get:
            with self.assertRaisesMessage(WeatherError, "busy"):
                weather.fetch_hourly([(30, -100)], start, end)
        self.assertEqual(get.call_count, 2)  # one retry

    def test_network_failure_becomes_weather_error(self):
        start, end = self.window()
        with mock.patch("trips.weather.requests.get", side_effect=weather.requests.ConnectionError("boom")):
            with self.assertRaises(WeatherError):
                weather.fetch_hourly([(30, -100)], start, end)

    def test_no_points(self):
        self.assertEqual(weather.fetch_hourly([], T0, T0), [])


class TrimTests(SimpleTestCase):
    def series(self):
        return HourlySeries(T0, tuple(float(i) for i in range(10)), (0.0,) * 10, (0.0,) * 10)

    def test_inside(self):
        t = self.series().trimmed(T0 + timedelta(hours=2), T0 + timedelta(hours=4))
        self.assertEqual((t.start, t.wind_mph), (T0 + timedelta(hours=2), (2.0, 3.0, 4.0)))

    def test_before_data_starts_at_beginning(self):
        t = self.series().trimmed(T0 - timedelta(hours=5), T0 + timedelta(hours=1))
        self.assertEqual((t.start, t.wind_mph), (T0, (0.0, 1.0)))

    def test_after_data_keeps_only_last_hour(self):
        t = self.series().trimmed(T0 + timedelta(hours=50), T0 + timedelta(hours=52))
        self.assertEqual((t.start, t.wind_mph), (T0 + timedelta(hours=9), (9.0,)))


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
