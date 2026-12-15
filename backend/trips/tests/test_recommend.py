from django.test import SimpleTestCase

from trips.recommend import Segment, rank_routes, recommend, summarize
from trips.risk import Risk

L, M, H, S, N = Risk.LOW, Risk.MODERATE, Risk.HIGH, Risk.SEVERE, Risk.NO_TRAVEL


def route(levels, miles=25, duration_s=3600):
    return summarize([Segment(miles, lv) for lv in levels], duration_s)


class SummaryTests(SimpleTestCase):
    def test_miles_and_worst(self):
        s = route([L, H, H, S, N])
        self.assertEqual((s.high_miles, s.severe_miles, s.no_travel_miles), (50, 25, 25))
        self.assertEqual(s.worst, N)
        self.assertTrue(s.blocked)

    def test_average_is_mile_weighted(self):
        s = summarize([Segment(10, L), Segment(30, S)], 100)  # (0*10 + 3*30) / 40
        self.assertAlmostEqual(s.avg_risk, 2.25)

    def test_empty_route(self):
        s = summarize([], 0)
        self.assertEqual((s.avg_risk, s.worst), (0.0, L))


class RankingTests(SimpleTestCase):
    def test_fewest_severe_miles_wins_over_everything(self):
        a = route([S, L, L, L], duration_s=100)  # fast, one severe
        b = route([H, H, H, H], duration_s=9999)  # slow, lots of High, no severe
        self.assertEqual(recommend([a, b]), 1)

    def test_high_miles_break_a_severe_tie(self):
        a = route([H, H, L, L])
        b = route([H, L, L, L])
        self.assertEqual(recommend([a, b]), 1)

    def test_average_risk_breaks_a_high_tie(self):
        a = route([M, M, L, L])
        b = route([M, L, L, L])
        self.assertEqual(recommend([a, b]), 1)

    def test_shortest_time_is_last_tiebreaker(self):
        a = route([L, L], duration_s=5000)
        b = route([L, L], duration_s=4000)
        self.assertEqual(recommend([a, b]), 1)

    def test_blocked_route_never_beats_a_drivable_one(self):
        blocked = route([N, L, L, L], duration_s=100)  # zero Severe, zero High
        drivable = route([S, S, S, S], duration_s=9999)
        self.assertEqual(recommend([blocked, drivable]), 1)

    def test_all_blocked_means_no_recommendation(self):
        self.assertIsNone(recommend([route([N]), route([L, N])]))

    def test_no_routes(self):
        self.assertIsNone(recommend([]))

    def test_rank_order(self):
        a = route([S])
        b = route([L])
        c = route([H])
        self.assertEqual(rank_routes([a, b, c]), [1, 2, 0])
