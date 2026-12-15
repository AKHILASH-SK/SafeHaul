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
_collection = None
_lock = threading.Lock()


def collection():
    """The saved-trips collection. Connects on first use, not at import."""
    global _client, _collection
    if _collection is not None:
        return _collection
    with _lock:
        if _collection is None:
            uri = getattr(settings, "MONGODB_URI", "")
            if not uri:
                raise StoreNotConfigured()
            _client = MongoClient(uri, serverSelectionTimeoutMS=8000, connectTimeoutMS=8000, tz_aware=True)
            col = _client[getattr(settings, "MONGODB_DB", "safehaul")]["saved_trips"]
            col.create_index([("uid", 1), ("created_at", DESCENDING)])
            _collection = col
    return _collection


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
