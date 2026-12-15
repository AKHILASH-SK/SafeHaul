from datetime import datetime, timedelta, timezone

from django.test import SimpleTestCase

from trips.checkpoints import checkpoint_miles, sample_checkpoints
from trips.geo import (
    bearing_deg,
    cumulative_miles,
    haversine_mi,
    offset_point,
    overlap_fraction,
    point_at,
    simplify,
)

# A straight line due east along the equator: 1 degree of longitude ~ 69.09 miles.
EAST = [(0.0, 0.0), (1.0, 0.0), (2.0, 0.0)]


class GeoTests(SimpleTestCase):
    def test_haversine_one_degree_at_equator(self):
        self.assertAlmostEqual(haversine_mi((0, 0), (1, 0)), 69.09, delta=0.1)

    def test_cumulative_and_point_at(self):
        cum = cumulative_miles(EAST)
        self.assertAlmostEqual(cum[-1], 138.2, delta=0.3)
        lon, lat = point_at(EAST, cum, cum[-1] / 2)
        self.assertAlmostEqual(lon, 1.0, places=2)
        self.assertEqual(point_at(EAST, cum, -5), EAST[0])
        self.assertEqual(point_at(EAST, cum, 9999), EAST[-1])

    def test_bearing_and_offset_round_trip(self):
        self.assertAlmostEqual(bearing_deg((0, 0), (1, 0)), 90, delta=0.01)
        lon, lat = offset_point((0, 0), 90, 69.09)
        self.assertAlmostEqual(lon, 1.0, delta=0.01)
        self.assertAlmostEqual(lat, 0.0, delta=0.01)

    def test_simplify_drops_collinear_points_keeps_corners(self):
        line = [(0, 0), (0.5, 0), (1, 0), (1, 1)]
        out = simplify(line, 0.05)
        self.assertEqual(out, [(0, 0), (1, 0), (1, 1)])

    def test_overlap_identical_and_disjoint(self):
        north = [(0.0, 5.0), (2.0, 5.0)]
        self.assertAlmostEqual(overlap_fraction(EAST, EAST), 1.0)
        self.assertEqual(overlap_fraction(EAST, north), 0.0)

    def test_overlap_partial(self):
        half = [(0.0, 0.0), (1.0, 0.0)]  # first half of EAST
        self.assertAlmostEqual(overlap_fraction(EAST, half), 0.5, delta=0.1)
        self.assertAlmostEqual(overlap_fraction(half, EAST), 1.0)


class CheckpointTests(SimpleTestCase):
    def test_miles_include_start_and_destination(self):
        self.assertEqual(checkpoint_miles(100, 25), [0, 25, 50, 75, 100])
        self.assertEqual(checkpoint_miles(110, 25), [0, 25, 50, 75, 100, 110])

    def test_no_duplicate_checkpoint_right_before_destination(self):
        self.assertEqual(checkpoint_miles(100.5, 25)[-2:], [75, 100.5])

    def test_short_route_still_has_two_checkpoints(self):
        self.assertEqual(checkpoint_miles(8, 25), [0, 8])

    def test_etas_progress_evenly_and_segments_cover_route(self):
        depart = datetime(2026, 1, 1, 6, 0, tzinfo=timezone.utc)
        cps = sample_checkpoints(EAST, distance_mi=100, duration_s=7200, depart_at=depart, interval_mi=25)
        self.assertEqual([c.mile for c in cps], [0, 25, 50, 75, 100])
        self.assertEqual(cps[0].eta, depart)
        self.assertEqual(cps[2].eta, depart + timedelta(hours=1))
        self.assertEqual(cps[-1].eta, depart + timedelta(hours=2))
        self.assertAlmostEqual(sum(c.segment_miles for c in cps), 100)
        self.assertAlmostEqual(cps[0].segment_miles, 12.5)
        self.assertAlmostEqual(cps[2].segment_miles, 25)
        self.assertAlmostEqual(cps[-1].segment_miles, 12.5)

    def test_positions_follow_the_line_by_fraction(self):
        depart = datetime(2026, 1, 1, tzinfo=timezone.utc)
        cps = sample_checkpoints(EAST, 100, 3600, depart, 50)
        self.assertAlmostEqual(cps[1].lon, 1.0, places=2)  # halfway along a 2-degree line

    def test_rejects_degenerate_route(self):
        with self.assertRaises(ValueError):
            sample_checkpoints([(0, 0)], 0, 0, datetime.now(timezone.utc), 25)
