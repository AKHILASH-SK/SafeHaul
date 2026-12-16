"""The MET Norway worldwide backup source, with the network faked."""

from datetime import datetime, timezone
from unittest import mock

from django.test import SimpleTestCase

from trips import weather, weather_metno
from trips.weather import WeatherError

START = datetime(2026, 12, 15, 0, 0, tzinfo=timezone.utc)


def step(time, wind_ms=10.0, temp=10.0, **precip):
    """One timeseries entry; precip is e.g. next_1_hours=0.5."""
    data = {"instant": {"details": {"wind_speed": wind_ms, "air_temperature": temp}}}
    for key, mm in precip.items():
        data[key] = {"details": {"precipitation_amount": mm}}
    return {"time": time, "data": data}


def forecast(*steps):
    return {"properties": {"timeseries": list(steps)}}


class FakeResponse:
    def __init__(self, payload, status=200):
        self._payload, self.status_code = payload, status

    def json(self):
        return self._payload


class ParseTests(SimpleTestCase):
    def test_wind_is_converted_from_metres_per_second_to_mph(self):
        s = weather_metno._series_from_forecast(forecast(step("2026-12-15T00:00:00Z", wind_ms=10.0, next_1_hours=0.0)), START)
        self.assertAlmostEqual(s.wind_mph[0], 22.37, places=1)

    def test_rain_is_millimetres_per_hour_in_inches(self):
        s = weather_metno._series_from_forecast(
            forecast(step("2026-12-15T00:00:00Z", next_1_hours=2.54), step("2026-12-15T01:00:00Z", next_1_hours=0.0)), START
        )
        self.assertAlmostEqual(s.rain_in_hr[0], 0.1, places=4)
        self.assertEqual(s.snow_in_hr[0], 0.0)
        self.assertEqual(s.rain_in_hr[1], 0.0)

    def test_freezing_precipitation_counts_as_snow_not_rain(self):
        s = weather_metno._series_from_forecast(
            forecast(step("2026-12-15T00:00:00Z", temp=-3.0, next_1_hours=2.54), step("2026-12-15T01:00:00Z", temp=-3.0, next_1_hours=0.0)),
            START,
        )
        self.assertEqual(s.rain_in_hr[0], 0.0)
        self.assertAlmostEqual(s.snow_in_hr[0], 1.0, places=4)  # 0.1 in of water is about 1 in of snow

    def test_coarse_steps_spread_their_total_over_the_hours_they_cover(self):
        s = weather_metno._series_from_forecast(
            forecast(step("2026-12-15T00:00:00Z", next_6_hours=15.24), step("2026-12-15T06:00:00Z", next_6_hours=0.0)), START
        )
        self.assertEqual(len(s), 7)
        for h in range(6):
            self.assertAlmostEqual(s.rain_in_hr[h], 0.1, places=4)  # 15.24 mm over 6 h is 0.1 in/hr

    def test_hours_before_the_first_step_use_the_first_value(self):
        s = weather_metno._series_from_forecast(
            forecast(step("2026-12-15T03:00:00Z", wind_ms=5.0, next_1_hours=0.0), step("2026-12-15T04:00:00Z", next_1_hours=0.0)), START
        )
        self.assertEqual(s.start, START)
        self.assertEqual(len(s), 5)
        self.assertAlmostEqual(s.wind_mph[0], s.wind_mph[3], places=6)

    def test_an_empty_forecast_is_an_error(self):
        with self.assertRaises(WeatherError):
            weather_metno._series_from_forecast({"properties": {"timeseries": []}}, START)


class FetchTests(SimpleTestCase):
    def test_a_failed_cell_borrows_its_nearest_neighbour(self):
        ok = forecast(step("2026-12-15T00:00:00Z", next_1_hours=0.0), step("2026-12-15T01:00:00Z", next_1_hours=0.0))

        def fake_get(url, params, headers, timeout):
            if params["lat"].startswith("10"):
                return FakeResponse({}, status=403)
            return FakeResponse(ok)

        with mock.patch.object(weather_metno._session, "get", side_effect=fake_get):
            out = weather_metno.fetch_series([(50.0, 0.0), (10.0, 0.0)], START)
        self.assertEqual(len(out), 2)
        self.assertEqual(out[0].wind_mph, out[1].wind_mph)

    def test_all_cells_failing_raises(self):
        with mock.patch.object(weather_metno._session, "get", return_value=FakeResponse({}, status=403)):
            with self.assertRaises(WeatherError):
                weather_metno.fetch_series([(50.0, 0.0)], START)

    def test_a_busy_service_is_retried_once(self):
        ok = forecast(step("2026-12-15T00:00:00Z", next_1_hours=0.0))
        with mock.patch.object(weather_metno, "RETRY_DELAY_S", 0), mock.patch.object(
            weather_metno._session, "get", side_effect=[FakeResponse({}, status=503), FakeResponse(ok)]
        ) as get:
            weather_metno.fetch_series([(50.0, 0.0)], START)
        self.assertEqual(get.call_count, 2)

    def test_identifies_itself_as_the_service_requires(self):
        with mock.patch.object(weather_metno._session, "get", return_value=FakeResponse(forecast(step("2026-12-15T00:00:00Z")))) as get:
            weather_metno.fetch_series([(50.0, 0.0)], START)
        self.assertIn("SafeHaul", get.call_args.kwargs["headers"]["User-Agent"])


class SourceSelectionTests(SimpleTestCase):
    def test_metno_is_selectable(self):
        with mock.patch.dict("os.environ", {"WEATHER_SOURCE": "metno"}):
            self.assertEqual(weather.source(), "metno")
            self.assertEqual(weather._key(51.53, -0.07), weather_metno.cell_key(51.53, -0.07))
