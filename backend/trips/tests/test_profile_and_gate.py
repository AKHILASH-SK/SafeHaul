"""Profiles (what we keep about a person) and the sign-in gate on the planner endpoints."""

import time
from datetime import timedelta
from unittest import mock

import jwt
import mongomock
from django.core.cache import cache
from django.test import SimpleTestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from trips import firebase_auth, store
from trips.tests.test_saved_trips import ISSUER, KEY, PROJECT, token

PROFILE = {"name": "Ana Driver", "role": "driver", "company": "Northline Freight"}


@override_settings(FIREBASE_PROJECT_ID=PROJECT)
class ProfileTests(SimpleTestCase):
    def setUp(self):
        cache.clear()
        self.users = mongomock.MongoClient()["test"]["users"]
        for patcher in (
            mock.patch.object(store, "users", return_value=self.users),
            mock.patch.object(firebase_auth, "_signing_key", return_value=KEY.public_key()),
        ):
            patcher.start()
            self.addCleanup(patcher.stop)
        self.api = APIClient()

    def call(self, method, tok=None, body=None):
        headers = {"HTTP_AUTHORIZATION": f"Bearer {tok}"} if tok else {}
        return getattr(self.api, method)("/api/me/", body, format="json", **headers)

    def test_needs_a_sign_in(self):
        self.assertEqual(self.call("get").status_code, 401)
        self.assertEqual(self.call("post", body=PROFILE).status_code, 401)

    def test_a_new_person_has_no_profile_yet(self):
        res = self.call("get", token())
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json(), {"profile": None})

    def test_unverified_email_cannot_continue(self):
        tok = token(verified=False)
        self.assertEqual(self.call("get", tok).status_code, 403)
        self.assertEqual(self.call("post", tok, PROFILE).status_code, 403)
        self.assertEqual(self.users.count_documents({}), 0)

    def test_saving_the_profile_stores_it_with_the_verified_email(self):
        res = self.call("post", token("u1"), PROFILE)
        self.assertEqual(res.status_code, 200)
        profile = res.json()["profile"]
        self.assertEqual(profile["name"], "Ana Driver")
        self.assertEqual(profile["email"], "u1@example.com")  # from the token, not from the request
        self.assertEqual(profile["role"], "driver")

        stored = self.users.find_one({"uid": "u1"})
        self.assertEqual(stored["company"], "Northline Freight")
        self.assertIn("created_at", stored)
        self.assertIn("last_login_at", stored)

        self.assertEqual(self.call("get", token("u1")).json()["profile"]["name"], "Ana Driver")

    def test_the_email_in_the_request_body_is_ignored(self):
        self.call("post", token("u1"), {**PROFILE, "email": "someone-else@example.com", "uid": "other"})
        stored = self.users.find_one({"uid": "u1"})
        self.assertEqual(stored["email"], "u1@example.com")
        self.assertIsNone(self.users.find_one({"uid": "other"}))

    def test_saving_again_updates_instead_of_duplicating(self):
        self.call("post", token("u1"), PROFILE)
        first = self.users.find_one({"uid": "u1"})["created_at"]
        self.call("post", token("u1"), {**PROFILE, "name": "Ana Smith", "role": "dispatcher"})
        self.assertEqual(self.users.count_documents({"uid": "u1"}), 1)
        stored = self.users.find_one({"uid": "u1"})
        self.assertEqual((stored["name"], stored["role"]), ("Ana Smith", "dispatcher"))
        self.assertEqual(stored["created_at"], first)

    def test_people_only_see_their_own_profile(self):
        self.call("post", token("alice"), PROFILE)
        self.assertIsNone(self.call("get", token("bob")).json()["profile"])

    def test_the_sign_in_method_is_recorded(self):
        google = token("g1", firebase={"sign_in_provider": "google.com"})
        self.call("post", google, PROFILE)
        self.assertEqual(self.users.find_one({"uid": "g1"})["provider"], "google.com")

    def test_company_is_optional(self):
        res = self.call("post", token(), {"name": "Ana Driver", "role": "other"})
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["profile"]["company"], "")

    def test_bad_profiles_are_rejected(self):
        bad = {
            "name too short": {**PROFILE, "name": "A"},
            "blank name": {**PROFILE, "name": "   "},
            "name too long": {**PROFILE, "name": "x" * 81},
            "unknown role": {**PROFILE, "role": "pilot"},
            "company too long": {**PROFILE, "company": "x" * 101},
            "missing role": {"name": "Ana Driver"},
        }
        for label, body in bad.items():
            with self.subTest(label):
                self.assertEqual(self.call("post", token(), body).status_code, 400)
        self.assertEqual(self.users.count_documents({}), 0)

    def test_names_are_trimmed(self):
        res = self.call("post", token(), {**PROFILE, "name": "  Ana Driver  "})
        self.assertEqual(res.json()["profile"]["name"], "Ana Driver")


@override_settings(FIREBASE_PROJECT_ID=PROJECT)
class SignInGateTests(SimpleTestCase):
    """With REQUIRE_SIGN_IN on, the planner endpoints refuse anonymous requests."""

    @property
    def TRIP(self):
        return {
            "origin": {"lat": 39.74, "lon": -104.99, "label": "Denver"},
            "destination": {"lat": 41.26, "lon": -95.93, "label": "Omaha"},
            "depart_at": (timezone.now() + timedelta(hours=1)).isoformat(),
            "load_lb": 30000,
        }

    def setUp(self):
        cache.clear()
        patcher = mock.patch.object(firebase_auth, "_signing_key", return_value=KEY.public_key())
        patcher.start()
        self.addCleanup(patcher.stop)
        self.api = APIClient()

    def post(self, path, tok=None, body=None):
        headers = {"HTTP_AUTHORIZATION": f"Bearer {tok}"} if tok else {}
        return self.api.post(path, body if body is not None else self.TRIP, format="json", **headers)

    @override_settings(REQUIRE_SIGN_IN=True)
    def test_anonymous_requests_are_refused(self):
        with mock.patch("trips.views.service.analyze_trip") as analyze, mock.patch("trips.views.heatmap.build_heatmap") as heat:
            self.assertEqual(self.post("/api/analyze/").status_code, 401)
            self.assertEqual(self.post("/api/heatmap/", body={}).status_code, 401)
        analyze.assert_not_called()
        heat.assert_not_called()

    @override_settings(REQUIRE_SIGN_IN=True)
    def test_unverified_email_is_refused(self):
        res = self.post("/api/analyze/", token(verified=False))
        self.assertEqual(res.status_code, 403)
        self.assertIn("Verify your email", res.json()["error"])

    @override_settings(REQUIRE_SIGN_IN=True)
    def test_a_bad_token_is_refused(self):
        self.assertEqual(self.post("/api/analyze/", token(exp=int(time.time()) - 5)).status_code, 401)

    @override_settings(REQUIRE_SIGN_IN=True)
    def test_a_verified_person_gets_through_to_the_normal_validation(self):
        # An empty body passes the gate and fails normal validation (400), proving the gate let it by.
        self.assertEqual(self.post("/api/analyze/", token(), body={}).status_code, 400)

    @override_settings(REQUIRE_SIGN_IN=True)
    def test_a_verified_person_can_analyse_a_trip(self):
        with mock.patch("trips.views.service.analyze_trip", return_value={"routes": []}) as analyze:
            res = self.post("/api/analyze/", token())
        self.assertEqual(res.status_code, 200)
        analyze.assert_called_once()

    @override_settings(REQUIRE_SIGN_IN=True, FIREBASE_PROJECT_ID="")
    def test_the_gate_fails_closed_when_sign_in_is_not_configured(self):
        self.assertEqual(self.post("/api/analyze/", token()).status_code, 503)

    @override_settings(REQUIRE_SIGN_IN=False)
    def test_with_the_gate_off_the_planner_stays_open(self):
        self.assertEqual(self.post("/api/analyze/", body={}).status_code, 400)  # validation, not 401

    def test_health_check_is_always_open(self):
        with override_settings(REQUIRE_SIGN_IN=True):
            self.assertEqual(self.api.get("/api/health/").status_code, 200)
