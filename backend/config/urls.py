from django.http import JsonResponse
from django.urls import path

from trips.views import AnalyzeView


def health(_request):
    return JsonResponse({"status": "ok"})


urlpatterns = [
    path("api/health/", health),
    path("api/analyze/", AnalyzeView.as_view()),
]
