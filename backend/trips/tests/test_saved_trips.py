"""Saved trips: real token verification (with a test key) and an in-memory MongoDB."""

import time
from unittest import mock

import jwt
import mongomock
from cryptography.hazmat.primitives.asymmetric import rsa
from django.core.cache import cache
from django.test import SimpleTestCase, override_settings
from rest_framework.test import APIClient

from trips import firebase_auth, store

PROJECT = "test-project"
ISSUER = f"https://securetoken.google.com/{PROJECT}"
KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
OTHER_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)

ORIGIN = {"lat": 39.74, "lon": -104.99, "label": "Denver, Colorado, United States"}
DEST = {"lat": 41.26, "lon": -95.93, "label": "Omaha, Nebraska, United States"}
TRIP = {"origin": ORIGIN, "destination": DEST, "load_lb": 44000, "interval_mi": 25}


def token(uid="user-1", verified=True, key=KEY, **over):
    now = int(time.time())
    claims = {
        "sub": uid, "iss": ISSUER, "aud": PROJECT, "iat": now, "exp": now + 3600,
        "email": f"{uid}@example.com", "email_verified": verified,
    }
    claims.update(over)
    return jwt.encode(claims, key, algorithm="RS256")


@override_settings(FIREBASE_PROJECT_ID=PROJECT)
class SavedTripsApiTests(SimpleTestCase):
    def setUp(self):
        cache.clear()  # the anonymous throttle keeps counts here
        self.col = mongomock.MongoClient()["test"]["saved_trips"]
        for patcher in (
            mock.patch.object(store, "collection", return_value=self.col),
            mock.patch.object(firebase_auth, "_signing_key", return_value=KEY.public_key()),
        ):
            patcher.start()
            self.addCleanup(patcher.stop)
        self.api = APIClient()

    def call(self, method, path, tok=None, body=None):
        headers = {"HTTP_AUTHORIZATION": f"Bearer {tok}"} if tok else {}
        return getattr(self.api, method)(path, body, format="json", **headers)

    # --- who is calling ------------------------------------------------------

    def test_a_request_without_a_token_is_refused(self):
        self.assertEqual(self.call("get", "/api/trips/").status_code, 401)

    def test_bad_tokens_are_refused_with_a_message_that_leaks_nothing(self):
        bad = {
            "expired": token(exp=int(time.time()) - 60),
            "wrong audience": token(aud="someone-else"),
            "wrong issuer": token(iss="https://securetoken.google.com/other"),
            "signed with another key": token(key=OTHER_KEY),
            "garbage": "not.a.jwt",
        }
        for name, tok in bad.items():
            with self.subTest(name):
                res = self.call("get", "/api/trips/", tok)
                self.assertEqual(res.status_code, 401)
                self.assertNotIn("jwt", res.json()["error"].lower())

    def test_a_token_without_a_subject_is_refused(self):
        now = int(time.time())
        tok = jwt.encode({"iss": ISSUER, "aud": PROJECT, "iat": now, "exp": now + 60}, KEY, algorithm="RS256")
        self.assertEqual(self.call("get", "/api/trips/", tok).status_code, 401)

    @override_settings(FIREBASE_PROJECT_ID="")
    def test_without_a_firebase_project_the_feature_is_unavailable(self):
        self.assertEqual(self.call("get", "/api/trips/", token()).status_code, 503)

    def test_a_key_fetch_failure_is_a_503_not_a_401(self):
        with mock.patch.object(firebase_auth, "_signing_key", side_effect=jwt.PyJWKClientConnectionError("down")):
            self.assertEqual(self.call("get", "/api/trips/", token()).status_code, 503)

    # --- saving and listing --------------------------------------------------

    def test_save_then_list(self):
        res = self.call("post", "/api/trips/", token(), TRIP)
        self.assertEqual(res.status_code, 201)
        saved = res.json()
        self.assertEqual(saved["title"], "Denver, Colorado to Omaha, Nebraska")
        self.assertNotIn("uid", saved)
        self.assertNotIn("_id", saved)

        listed = self.call("get", "/api/trips/", token()).json()["trips"]
        self.assertEqual([t["id"] for t in listed], [saved["id"]])
        self.assertEqual(listed[0]["load_lb"], 44000)
        self.assertEqual(listed[0]["interval_mi"], 25)

    def test_newest_trip_comes_first(self):
        self.call("post", "/api/trips/", token(), TRIP)
        self.call("post", "/api/trips/", token(), {**TRIP, "load_lb": 30000})
        listed = self.call("get", "/api/trips/", token()).json()["trips"]
        self.assertEqual([t["load_lb"] for t in listed], [30000, 44000])

    def test_an_unverified_email_can_look_but_not_save(self):
        tok = token(verified=False)
        self.assertEqual(self.call("get", "/api/trips/", tok).status_code, 200)
        res = self.call("post", "/api/trips/", tok, TRIP)
        self.assertEqual(res.status_code, 403)
        self.assertIn("Verify your email", res.json()["error"])
        self.assertEqual(self.col.count_documents({}), 0)

    def test_saving_the_same_trip_twice_is_a_conflict(self):
        self.call("post", "/api/trips/", token(), TRIP)
        res = self.call("post", "/api/trips/", token(), TRIP)
        self.assertEqual(res.status_code, 409)
        self.assertIn("already", res.json()["error"])
        self.assertEqual(self.col.count_documents({}), 1)

    def test_the_list_is_capped(self):
        for i in range(store.MAX_SAVED_TRIPS):
            self.col.insert_one({"uid": "user-1", **TRIP, "title": "t", "load_lb": i, "created_at": None})
        res = self.call("post", "/api/trips/", token(), {**TRIP, "load_lb": 99999})
        self.assertEqual(res.status_code, 409)
        self.assertIn("up to 50", res.json()["error"])

    def test_bad_trips_are_rejected(self):
        bad = {
            "same place": {**TRIP, "destination": ORIGIN},
            "load too big": {**TRIP, "load_lb": 999999},
            "bad interval": {**TRIP, "interval_mi": 33},
            "latitude out of range": {**TRIP, "origin": {**ORIGIN, "lat": 120}},
            "no label": {**TRIP, "origin": {"lat": 1, "lon": 1, "label": ""}},
            "missing destination": {k: v for k, v in TRIP.items() if k != "destination"},
        }
        for name, body in bad.items():
            with self.subTest(name):
                self.assertEqual(self.call("post", "/api/trips/", token(), body).status_code, 400)
        self.assertEqual(self.col.count_documents({}), 0)

    # --- one person cannot touch another's trips -----------------------------

    def test_people_only_see_their_own_trips(self):
        self.call("post", "/api/trips/", token("alice"), TRIP)
        self.assertEqual(self.call("get", "/api/trips/", token("bob")).json()["trips"], [])
        # the same trip is not a duplicate for someone else
        self.assertEqual(self.call("post", "/api/trips/", token("bob"), TRIP).status_code, 201)

    def test_delete_your_own_trip(self):
        trip_id = self.call("post", "/api/trips/", token(), TRIP).json()["id"]
        self.assertEqual(self.call("delete", f"/api/trips/{trip_id}/", token()).status_code, 204)
        self.assertEqual(self.call("get", "/api/trips/", token()).json()["trips"], [])

    def test_you_cannot_delete_someone_elses_trip(self):
        trip_id = self.call("post", "/api/trips/", token("alice"), TRIP).json()["id"]
        self.assertEqual(self.call("delete", f"/api/trips/{trip_id}/", token("bob")).status_code, 404)
        self.assertEqual(len(self.call("get", "/api/trips/", token("alice")).json()["trips"]), 1)

    def test_deleting_with_a_bad_or_unknown_id_is_a_404(self):
        for trip_id in ("nope", "0" * 24):
            self.assertEqual(self.call("delete", f"/api/trips/{trip_id}/", token()).status_code, 404)

    def test_deleting_needs_sign_in(self):
        self.assertEqual(self.call("delete", "/api/trips/" + "0" * 24 + "/").status_code, 401)

    # --- the database --------------------------------------------------------

    def test_a_database_failure_is_a_503_that_hides_details(self):
        from pymongo.errors import ServerSelectionTimeoutError

        with mock.patch.object(store, "collection", side_effect=ServerSelectionTimeoutError("mongodb+srv://user:secret@host")):
            res = self.call("get", "/api/trips/", token())
        self.assertEqual(res.status_code, 503)
        self.assertNotIn("secret", res.json()["error"])


@override_settings(FIREBASE_PROJECT_ID=PROJECT, MONGODB_URI="")
class NotConfiguredTests(SimpleTestCase):
    def test_without_a_database_the_feature_is_unavailable(self):
        cache.clear()
        store._collection = None
        with mock.patch.object(firebase_auth, "_signing_key", return_value=KEY.public_key()):
            res = APIClient().get("/api/trips/", HTTP_AUTHORIZATION=f"Bearer {token()}")
        self.assertEqual(res.status_code, 503)
        self.assertIn("not available", res.json()["error"])
