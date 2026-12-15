from unittest import mock

import requests
from django.test import SimpleTestCase

from trips import routing
from trips.routing import RoutingError

ORIGIN, DEST = (-100.0, 40.0), (-90.0, 41.0)

GOOD = {
    "code": "Ok",
    "routes": [
        {
            "distance": 160934.4,  # 100 miles
            "duration": 7200,
            "geometry": {"coordinates": [[-100.0, 40.0], [-95.0, 40.5], [-90.0, 41.0]]},
        }
    ],
}


def reply(status=200, body=None):
    r = mock.Mock(status_code=status, text="x")
    r.json.return_value = body if body is not None else GOOD
    return r


class DirectionsHttpTests(SimpleTestCase):
    def setUp(self):
        patcher = mock.patch("trips.routing.time.sleep")  # no real waiting between retries
        patcher.start()
        self.addCleanup(patcher.stop)

    def call(self):
        return routing._directions([ORIGIN, DEST], "pk.secret-token", alternatives=False, source="t")

    def test_parses_a_good_answer(self):
        with mock.patch("trips.routing.requests.get", return_value=reply()):
            (route,) = self.call()
        self.assertAlmostEqual(route.distance_mi, 100.0, places=3)
        self.assertEqual(route.duration_s, 7200)
        self.assertEqual(route.coords[0], (-100.0, 40.0))

    def test_one_network_blip_is_retried_transparently(self):
        with mock.patch("trips.routing.requests.get", side_effect=[requests.ConnectionError("ssl eof"), reply()]) as get:
            self.assertEqual(len(self.call()), 1)
        self.assertEqual(get.call_count, 2)

    def test_a_5xx_is_retried(self):
        with mock.patch("trips.routing.requests.get", side_effect=[reply(503), reply()]) as get:
            self.assertEqual(len(self.call()), 1)
        self.assertEqual(get.call_count, 2)

    def test_persistent_failure_gives_a_clean_message_without_internals(self):
        boom = requests.ConnectionError("HTTPSConnectionPool(host='api.mapbox.com') access_token=pk.secret-token")
        with mock.patch("trips.routing.requests.get", side_effect=boom) as get:
            with self.assertRaises(RoutingError) as ctx:
                self.call()
        self.assertEqual(get.call_count, 2)
        message = str(ctx.exception)
        self.assertIn("could not reach the routing service", message)
        for leaked in ("pk.secret-token", "HTTPSConnectionPool", "access_token", "api.mapbox.com"):
            self.assertNotIn(leaked, message)

    def test_client_errors_are_not_retried(self):
        with mock.patch("trips.routing.requests.get", return_value=reply(401)) as get:
            with self.assertRaisesMessage(RoutingError, "rejected our access token"):
                self.call()
        self.assertEqual(get.call_count, 1)

    def test_rate_limit_message(self):
        with mock.patch("trips.routing.requests.get", return_value=reply(429)):
            with self.assertRaisesMessage(RoutingError, "rate limiting"):
                self.call()

    def test_no_route_returns_empty(self):
        with mock.patch("trips.routing.requests.get", return_value=reply(200, {"code": "NoRoute", "routes": []})):
            self.assertEqual(self.call(), [])
