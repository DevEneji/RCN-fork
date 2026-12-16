from django.urls import path

from sermons.views import TranscriptSearchView, TranscriptView

urlpatterns = [
    path("transcripts/search", TranscriptSearchView.as_view(), name="transcript-search"),
    path("<slug:sermon_id>/transcript", TranscriptView.as_view(), name="transcript"),
]
