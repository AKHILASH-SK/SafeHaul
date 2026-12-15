"""Saved trips in MongoDB (Atlas free tier works). One document per saved trip.

Every query is scoped by `uid`, the Firebase user id from a verified token, so a person
can only ever read, add or delete their own trips.
"""

from __future__ import annotations

import logging
import threading
from datetime import datetime, timezone

from bson import ObjectId
from bson.errors import InvalidId
from django.conf import settings
from pymongo import DESCENDING, MongoClient

log = logging.getLogger(__name__)

MAX_SAVED_TRIPS = 50


class StoreNotConfigured(Exception):
    """MONGODB_URI is not set."""


class DuplicateTrip(Exception):
    pass


class TripLimitReached(Exception):
    pass


_client: MongoClient | None = None
_database = None
_collection = None
_users = None
_lock = threading.Lock()

ROLES = ("driver", "dispatcher", "fleet_owner", "other")


def _db():
    """The app's database. Connects on first use, not at import."""
    global _client, _database
    if _database is not None:
        return _database
    with _lock:
        if _database is None:
            uri = getattr(settings, "MONGODB_URI", "")
            if not uri:
                raise StoreNotConfigured()
            _client = MongoClient(uri, serverSelectionTimeoutMS=8000, connectTimeoutMS=8000, tz_aware=True)
            _database = _client[getattr(settings, "MONGODB_DB", "safehaul")]
    return _database


def collection():
    """The saved-trips collection."""
    global _collection
    if _collection is None:
        col = _db()["saved_trips"]
        col.create_index([("uid", 1), ("created_at", DESCENDING)])
        _collection = col
    return _collection


def users():
    """The people who have signed up: one document each, keyed by Firebase uid."""
    global _users
    if _users is None:
        col = _db()["users"]
        col.create_index("uid", unique=True)
        _users = col
    return _users


def _same_trip(a: dict, b: dict) -> bool:
    def near(p, q):
        return abs(p["lat"] - q["lat"]) < 0.005 and abs(p["lon"] - q["lon"]) < 0.005

    return (
        near(a["origin"], b["origin"])
        and near(a["destination"], b["destination"])
        and a["load_lb"] == b["load_lb"]
        and a["interval_mi"] == b["interval_mi"]
    )


def public(doc: dict) -> dict:
    """The document as the API returns it (never includes the owner's uid)."""
    created = doc.get("created_at")
    return {
        "id": str(doc["_id"]),
        "title": doc["title"],
        "origin": doc["origin"],
        "destination": doc["destination"],
        "load_lb": doc["load_lb"],
        "interval_mi": doc["interval_mi"],
        "created_at": created.isoformat() if isinstance(created, datetime) else None,
    }


def list_trips(uid: str) -> list[dict]:
    docs = collection().find({"uid": uid}).sort("created_at", DESCENDING).limit(MAX_SAVED_TRIPS)
    return [public(d) for d in docs]


def add_trip(uid: str, trip: dict) -> dict:
    col = collection()
    existing = list(col.find({"uid": uid}).limit(MAX_SAVED_TRIPS + 1))
    if any(_same_trip(e, trip) for e in existing):
        raise DuplicateTrip()
    if len(existing) >= MAX_SAVED_TRIPS:
        raise TripLimitReached()
    doc = {"uid": uid, **trip, "created_at": datetime.now(timezone.utc)}
    doc["_id"] = col.insert_one(doc).inserted_id
    return public(doc)


def delete_trip(uid: str, trip_id: str) -> bool:
    try:
        oid = ObjectId(trip_id)
    except (InvalidId, TypeError):
        return False
    return collection().delete_one({"_id": oid, "uid": uid}).deleted_count == 1


def public_profile(doc: dict) -> dict:
    created = doc.get("created_at")
    return {
        "name": doc.get("name", ""),
        "role": doc.get("role", "other"),
        "company": doc.get("company", ""),
        "email": doc.get("email"),
        "created_at": created.isoformat() if isinstance(created, datetime) else None,
    }


def get_profile(uid: str) -> dict | None:
    """The saved profile, or None for someone who has not finished signing up yet.
    Counts as a sign-in, so the last-login time is refreshed."""
    col = users()
    doc = col.find_one_and_update({"uid": uid}, {"$set": {"last_login_at": datetime.now(timezone.utc)}})
    return public_profile(doc) if doc else None


def save_profile(uid: str, *, email: str | None, provider: str | None, name: str, role: str, company: str) -> dict:
    now = datetime.now(timezone.utc)
    col = users()
    col.update_one(
        {"uid": uid},
        {
            "$set": {"email": email, "provider": provider, "name": name, "role": role, "company": company, "updated_at": now, "last_login_at": now},
            "$setOnInsert": {"uid": uid, "created_at": now},
        },
        upsert=True,
    )
    return public_profile(col.find_one({"uid": uid}))
