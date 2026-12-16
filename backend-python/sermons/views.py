from django.db import connection
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from common.pagination import EnvelopePagination
from sermons.models import SermonTranscript
from sermons.serializers import (
    TranscriptImportSerializer,
    TranscriptSearchPageSerializer,
    TranscriptSearchQuerySerializer,
    TranscriptSearchResultSerializer,
    TranscriptSerializer,
)

MAX_SERMON_ID_LENGTH = 64


class TranscriptView(APIView):
    """Import (PUT, idempotent upsert) and retrieve (GET) a sermon transcript."""

    @extend_schema(
        request=TranscriptImportSerializer,
        responses={200: TranscriptSerializer, 201: TranscriptSerializer},
    )
    def put(self, request, sermon_id):
        if len(sermon_id) > MAX_SERMON_ID_LENGTH:
            raise serializers.ValidationError({"sermon_id": "Too long."})
        data = TranscriptImportSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        v = data.validated_data

        transcript, created = SermonTranscript.objects.update_or_create(
            sermon_id=sermon_id,
            language=v["language"],
            defaults={
                "source": v["source"],
                "youtube_video_id": v.get("youtube_video_id", ""),
                "text": v["text"],
                "segments": v["segments"],
                "word_count": v["word_count"],
            },
        )
        return Response(
            TranscriptSerializer(transcript).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

    @extend_schema(
        parameters=[OpenApiParameter("language", str, description="Default: en")],
        responses=TranscriptSerializer,
    )
    def get(self, request, sermon_id):
        language = request.query_params.get("language", "en")
        transcript = get_object_or_404(SermonTranscript, sermon_id=sermon_id, language=language)
        return Response(TranscriptSerializer(transcript).data)


class TranscriptSearchView(APIView):
    """Full-text search across transcripts (PostgreSQL FTS; substring match elsewhere)."""

    @extend_schema(
        parameters=[
            TranscriptSearchQuerySerializer,
            OpenApiParameter("limit", int, description="Page size (default 20, max 100)"),
            OpenApiParameter("offset", int, description="Items to skip"),
        ],
        responses=TranscriptSearchPageSerializer,
    )
    def get(self, request):
        params = TranscriptSearchQuerySerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        q, language = params.validated_data["q"], params.validated_data.get("language")

        queryset = SermonTranscript.objects.all()
        if language:
            queryset = queryset.filter(language=language)

        if connection.vendor == "postgresql":
            from django.contrib.postgres.search import SearchQuery, SearchRank, SearchVector

            vector = SearchVector("text", config="english")
            query = SearchQuery(q, config="english", search_type="websearch")
            queryset = (
                queryset.annotate(search=vector, rank=SearchRank(vector, query))
                .filter(search=query)
                .order_by("-rank", "-updated_at")
            )
        else:
            queryset = queryset.filter(text__icontains=q).order_by("-updated_at")

        paginator = EnvelopePagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        serializer = TranscriptSearchResultSerializer(page, many=True, context={"q": q})
        return paginator.get_paginated_response(serializer.data)
