from django.test import SimpleTestCase

from trips.risk import Risk, Weather, assess, classify_rain, classify_snow, classify_wind

L, M, H, S, N = Risk.LOW, Risk.MODERATE, Risk.HIGH, Risk.SEVERE, Risk.NO_TRAVEL


class WindTests(SimpleTestCase):
    def test_bands_and_edges(self):
        cases = [
            (0, L), (24.9, L), (25, M), (34.9, M), (35, H), (44.9, H),
            (45, S), (54.9, S), (55, N), (80, N),
        ]
        for mph, expected in cases:
            with self.subTest(mph=mph):
                self.assertEqual(classify_wind(mph), expected)


class RainTests(SimpleTestCase):
    def test_bands_and_edges(self):
        cases = [
            (0, L), (0.09, L), (0.10, M), (0.25, M), (0.26, H),
            (0.50, H), (0.51, S), (1.00, S), (1.01, N), (3, N),
        ]
        for v, expected in cases:
            with self.subTest(rain=v):
                self.assertEqual(classify_rain(v), expected)


class SnowTests(SimpleTestCase):
    def test_bands_and_edges(self):
        cases = [
            (0, L), (0.49, L), (0.5, M), (1.0, M), (1.01, H),
            (2.0, H), (2.01, S), (3.0, S), (3.01, N), (6, N),
        ]
        for v, expected in cases:
            with self.subTest(snow=v):
                self.assertEqual(classify_snow(v), expected)


class LoadRuleTests(SimpleTestCase):
    def calm(self, wind):
        return Weather(wind_mph=wind, rain_in_hr=0, snow_in_hr=0)

    def test_55_mph_is_no_travel_for_any_load(self):
        for load in (0, 10_000, 80_000):
            self.assertEqual(assess(self.calm(55), load).level, N)

    def test_45_to_54_with_over_30k_is_no_travel(self):
        self.assertEqual(assess(self.calm(50), 30_001).level, N)
        self.assertEqual(assess(self.calm(45), 45_000).level, N)
        self.assertEqual(assess(self.calm(54.9), 30_001).level, N)

    def test_45_to_54_at_or_under_30k_stays_severe(self):
        self.assertEqual(assess(self.calm(50), 30_000).level, S)  # not ">"
        self.assertEqual(assess(self.calm(50), 10_000).level, S)

    def test_35_to_44_with_over_40k_is_severe(self):
        self.assertEqual(assess(self.calm(40), 40_001).level, S)
        self.assertEqual(assess(self.calm(35), 60_000).level, S)

    def test_35_to_44_at_or_under_40k_stays_high(self):
        self.assertEqual(assess(self.calm(40), 40_000).level, H)  # not ">"
        self.assertEqual(assess(self.calm(40), 20_000).level, H)

    def test_load_does_not_affect_light_wind(self):
        self.assertEqual(assess(self.calm(20), 80_000).level, L)
        self.assertEqual(assess(self.calm(30), 80_000).level, M)

    def test_load_never_lowers_risk(self):
        # Heavy rain is already Severe; a light load must not change that.
        w = Weather(wind_mph=0, rain_in_hr=0.8, snow_in_hr=0)
        self.assertEqual(assess(w, 0).level, S)


class CombinedTests(SimpleTestCase):
    def test_worst_of_wind_rain_snow_wins(self):
        w = Weather(wind_mph=26, rain_in_hr=0.3, snow_in_hr=0.1)  # M, H, L
        r = assess(w, 10_000)
        self.assertEqual((r.wind, r.rain, r.snow, r.level), (M, H, L, H))

    def test_reasons_mention_load_escalation(self):
        r = assess(Weather(40, 0, 0), 45_000)
        self.assertTrue(any("raised from High" in x for x in r.reasons))

    def test_clear_weather_reason(self):
        r = assess(Weather(5, 0, 0), 20_000)
        self.assertEqual(r.level, L)
        self.assertEqual(r.reasons, ("Conditions are favourable",))
