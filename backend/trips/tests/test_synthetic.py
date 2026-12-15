import os
from datetime import datetime, timedelta, timezone
from unittest import mock

from django.test import SimpleTestCase

from trips import weather, weather_synthetic
from trips.risk import Risk, assess


class SourceSelectionTests(SimpleTestCase):
    def test_real_forecast_is_the_default(self):
        with mock.patch.dict(os.environ, {}, clear=False):
            os.environ.pop("WEATHER_SOURCE", None)
            self.assertEqual(weather.source(), "open-meteo")

    def test_synthetic_only_when_explicitly_enabled(self):
        for value, expected in [("synthetic", "synthetic"), ("", "open-meteo"), ("open-meteo", "open-meteo"), ("yes", "open-meteo")]:
            with self.subTest(value=value), mock.patch.dict(os.environ, {"WEATHER_SOURCE": value}):
                self.assertEqual(weather.source(), expected)

    def test_synthetic_never_calls_the_network(self):
        now = datetime.now(timezone.utc)
        with mock.patch.dict(os.environ, {"WEATHER_SOURCE": "synthetic"}), mock.patch("trips.weather.requests.get") as get:
            out = weather.fetch_hourly([(41.0, -105.0), (40.0, -100.0)], now, now + timedelta(hours=6))
        get.assert_not_called()
        self.assertEqual(len(out), 2)
        self.assertGreaterEqual(len(out[0]), 6)


class StormModelTests(SimpleTestCase):
    def test_deterministic(self):
        self.assertEqual(weather_synthetic.sample(41, -105, 5), weather_synthetic.sample(41, -105, 5))

    def test_values_are_physical(self):
        for lat in (30, 41, 47):
            for lon in (-120, -105, -90):
                for h in (0, 12, 48):
                    wind, rain, snow = weather_synthetic.sample(lat, lon, h)
                    self.assertGreaterEqual(wind, 0)
                    self.assertGreaterEqual(rain, 0)
                    self.assertGreaterEqual(snow, 0)

    def test_storm_is_much_worse_at_its_centre_than_far_away(self):
        centre_wind, _, centre_snow = weather_synthetic.sample(41.0, -113.0, 0)  # centre at hour 0
        far_wind, _, far_snow = weather_synthetic.sample(30.0, -85.0, 0)
        self.assertGreater(centre_wind, 45)
        self.assertGreater(centre_snow, 1.0)
        self.assertLess(far_wind, 15)
        self.assertEqual(far_snow, 0)

    def test_storm_moves_east_over_time(self):
        early_here = weather_synthetic.sample(41.0, -100.0, 0)[0]
        later_here = weather_synthetic.sample(41.0, -100.0, 28)[0]  # centre reaches ~-100 at h~29
        self.assertGreater(later_here, early_here + 20)

    def test_rain_south_snow_north(self):
        _, rain_s, snow_s = weather_synthetic.sample(37.0, -108.0, 12)
        _, rain_n, snow_n = weather_synthetic.sample(41.0, -108.0, 12)
        self.assertEqual(snow_s, 0)
        self.assertGreater(rain_s, 0)
        self.assertEqual(rain_n, 0)
        self.assertGreater(snow_n, 0)

    def test_storm_core_triggers_real_risk_rules(self):
        wind, rain, snow = weather_synthetic.sample(41.0, -113.0, 0)
        result = assess(weather.Weather(wind, rain, snow), 45_000)
        self.assertGreaterEqual(result.level, Risk.SEVERE)
