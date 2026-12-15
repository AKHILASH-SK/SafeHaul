"""The US National Weather Service backup source, with the network faked."""

from datetime import datetime, timedelta, timezone
from unittest import mock

from django.test import SimpleTestCase

from trips import weather, weather_nws
from trips.weather import WeatherError

START = datetime(2026, 12, 15, 0, 0, tzinfo=timezone.utc)


def layer(*items):
    return {"uom": "x", "values": [{"validTime": t, "value": v} for t, v in items]}


def grid(wind=None, qpf=None, snow=None):
    """The `properties` object of an NWS forecastGridData response."""
    return {
        "windSpeed": layer(*(wind or [("2026-12-15T00:00:00+00:00/PT6H", 16.0934)])),
        "quantitativePrecipitation": layer(*(qpf or [])),
        "snowfallAmount": layer(*(snow or [])),
    }


class FakeResponse:
    def __init__(self, payload, status=200):
        self._payload, self.status_code, self.headers = payload, status, {}

    def json(self):
        return self._payload


class ParseTests(SimpleTestCase):
    def test_durations(self):
        for text, hours in [("PT1H", 1), ("PT6H", 6), ("P1DT6H", 30), ("P2D", 48), ("PT90M", 2)]:
            _, h = weather_nws._parse_valid_time(f"2026-12-15T00:00:00+00:00/{text}")
            self.assertEqual(h, hours, text)

    def test_bad_duration_is_rejected(self):
        with self.assertRaises(ValueError):
            weather_nws._parse_valid_time("2026-12-15T00:00:00+00:00/soon")

    def test_wind_is_converted_to_mph_and_repeated_over_its_interval(self):
        s = weather_nws._series_from_grid(grid(wind=[("2026-12-15T00:00:00+00:00/PT6H", 16.0934)]), START)
        self.assertEqual(len(s), 6)
        for mph in s.wind_mph:
            self.assertAlmostEqual(mph, 10.0, places=2)  # 16.0934 km/h is 10 mph

    def test_rain_is_spread_over_the_interval_in_inches_per_hour(self):
        s = weather_nws._series_from_grid(
            grid(qpf=[("2026-12-15T00:00:00+00:00/PT6H", 15.24)]), START  # 15.24 mm = 0.6 in over 6 h
        )
        for rain in s.rain_in_hr:
            self.assertAlmostEqual(rain, 0.1, places=4)
        self.assertEqual(s.snow_in_hr, (0.0,) * 6)

    def test_snow_is_taken_out_of_the_liquid_total(self):
        # 6 h: 0.5 in of water, of which 3 in of snow (0.3 in of water).
        s = weather_nws._series_from_grid(
            grid(
                qpf=[("2026-12-15T00:00:00+00:00/PT6H", 12.7)],
                snow=[("2026-12-15T00:00:00+00:00/PT6H", 76.2)],
            ),
            START,
        )
        self.assertAlmostEqual(s.snow_in_hr[0], 0.5, places=4)  # 3 in / 6 h
        self.assertAlmostEqual(s.rain_in_hr[0], 0.5 / 6 - 0.5 / 6 * 0.6, places=4)

    def test_rain_never_goes_negative(self):
        s = weather_nws._series_from_grid(
            grid(qpf=[("2026-12-15T00:00:00+00:00/PT6H", 1.0)], snow=[("2026-12-15T00:00:00+00:00/PT6H", 200.0)]),
            START,
        )
        self.assertTrue(all(r >= 0 for r in s.rain_in_hr))

    def test_gaps_carry_wind_forward_and_precipitation_is_zero(self):
        s = weather_nws._series_from_grid(
            grid(
                wind=[("2026-12-15T00:00:00+00:00/PT1H", 16.0934), ("2026-12-15T04:00:00+00:00/PT1H", 32.1868)],
                qpf=[("2026-12-15T04:00:00+00:00/PT1H", 2.54)],
            ),
            START,
        )
        self.assertEqual(len(s), 5)
        self.assertAlmostEqual(s.wind_mph[2], 10.0, places=2)  # carried forward
        self.assertAlmostEqual(s.wind_mph[4], 20.0, places=2)
        self.assertEqual(s.rain_in_hr[1], 0.0)
        self.assertAlmostEqual(s.rain_in_hr[4], 0.1, places=4)

    def test_start_before_the_data_uses_the_first_value(self):
        early = START - timedelta(hours=3)
        s = weather_nws._series_from_grid(grid(wind=[("2026-12-15T00:00:00+00:00/PT2H", 16.0934)]), early)
        self.assertEqual(len(s), 5)
        self.assertAlmostEqual(s.wind_mph[0], 10.0, places=2)

    def test_no_wind_data_is_an_error(self):
        with self.assertRaises(WeatherError):
            weather_nws._series_from_grid({}, START)


class FetchTests(SimpleTestCase):
    def setUp(self):
        weather_nws._grid_urls.clear()
        weather.clear_cache()
        patcher = mock.patch.dict("os.environ", {"WEATHER_SOURCE": "nws"})
        patcher.start()
        self.addCleanup(patcher.stop)
        sleeper = mock.patch.object(weather_nws.time, "sleep")
        sleeper.start()
        self.addCleanup(sleeper.stop)

    def fake_get(self, fail_lat=None):
        calls = []

        def get(url, headers=None, timeout=None):
            calls.append(url)
            self.assertIn("User-Agent", headers)
            if "/points/" in url:
                lat = float(url.rsplit("/", 1)[1].split(",")[0])
                if fail_lat is not None and abs(lat - fail_lat) < 0.01:
                    return FakeResponse({}, 404)
                return FakeResponse({"properties": {"forecastGridData": f"https://api.weather.gov/gridpoints/X/{lat}"}})
            # Forecast data that always covers "now", whatever time the tests run.
            begin = (datetime.now(timezone.utc) - timedelta(hours=6)).replace(minute=0, second=0, microsecond=0)
            return FakeResponse({"properties": grid(wind=[(f"{begin.isoformat()}/PT48H", 16.0934)])})

        return get, calls

    def test_source_is_selected_from_the_environment(self):
        self.assertEqual(weather.source(), "nws")
        with mock.patch.dict("os.environ", {"WEATHER_SOURCE": "  NWS "}):
            self.assertEqual(weather.source(), "nws")
        with mock.patch.dict("os.environ", {"WEATHER_SOURCE": "nonsense"}):
            self.assertEqual(weather.source(), "open-meteo")

    def test_fetch_hourly_uses_nws_and_caches_by_cell(self):
        get, calls = self.fake_get()
        now = datetime.now(timezone.utc)
        with mock.patch.object(weather_nws._session, "get", get):
            out = weather.fetch_hourly([(40.0, -105.0), (40.02, -105.03)], now, now + timedelta(hours=3))
            first = len(calls)
            weather.fetch_hourly([(40.0, -105.0)], now, now + timedelta(hours=3))
        self.assertEqual(len(out), 2)
        self.assertEqual(first, 2)  # one cell: a /points call and a grid call
        self.assertEqual(len(calls), first)  # the repeat came from the cache

    def test_a_failed_cell_borrows_its_nearest_neighbour(self):
        get, _ = self.fake_get(fail_lat=45.0)
        with mock.patch.object(weather_nws._session, "get", get):
            out = weather_nws.fetch_series([(40.0, -105.0), (45.0, -105.0)], START)
        self.assertEqual(out[0], out[1])

    def test_everything_failing_raises_a_clear_error(self):
        def get(url, headers=None, timeout=None):
            return FakeResponse({}, 404)

        with mock.patch.object(weather_nws._session, "get", get):
            with self.assertRaisesRegex(WeatherError, "only covers the United States"):
                weather_nws.fetch_series([(50.0, -105.0)], START)

    def test_network_errors_do_not_leak_details(self):
        def get(url, headers=None, timeout=None):
            raise weather_nws.requests.ConnectionError("https://secret.example/?token=abc")

        with mock.patch.object(weather_nws._session, "get", get):
            with self.assertRaises(WeatherError) as ctx:
                weather_nws.fetch_series([(40.0, -105.0)], START)
        self.assertNotIn("secret", str(ctx.exception))
        self.assertNotIn("token", str(ctx.exception))
