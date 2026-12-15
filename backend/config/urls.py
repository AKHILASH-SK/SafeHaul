from django.http import JsonResponse
from django.urls import path

from trips.views import AnalyzeView, HeatmapView, MeView, SavedTripDetailView, SavedTripsView


def health(_request):
    return JsonResponse({"status": "ok"})


urlpatterns = [
    path("api/health/", health),
    path("api/analyze/", AnalyzeView.as_view()),
    path("api/heatmap/", HeatmapView.as_view()),
    path("api/me/", MeView.as_view()),
    path("api/trips/", SavedTripsView.as_view()),
    path("api/trips/<str:trip_id>/", SavedTripDetailView.as_view()),
]
