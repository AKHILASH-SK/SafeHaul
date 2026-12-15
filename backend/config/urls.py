from django.http import JsonResponse
from django.urls import path

from trips.views import AnalyzeView, HeatmapView


def health(_request):
    return JsonResponse({"status": "ok"})


urlpatterns = [
    path("api/health/", health),
    path("api/analyze/", AnalyzeView.as_view()),
    path("api/heatmap/", HeatmapView.as_view()),
]
