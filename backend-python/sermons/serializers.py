import re

from rest_framework import serializers

from common.serializers import PaginationSerializer
from sermons.models import SermonTranscript, TranscriptSource
from sermons.parsing import CaptionParseError, parse_captions

MAX_CONTENT_CHARS = 1_000_000  # ~ 10+ hours of speech


class TranscriptImportSerializer(serializers.Serializer):
    """Body for PUT /internal/v1/sermons/:sermon_id/transcript."""

    format = serializers.ChoiceField(choices=["text", "srt", "vtt"], default="text")
    content = serializers.CharField(max_length=MAX_CONTENT_CHARS, trim_whitespace=False)
    language = serializers.RegexField(r"^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})?$", default="en")
    source = serializers.ChoiceField(
        choices=[TranscriptSource.MANUAL, TranscriptSource.YOUTUBE_CAPTIONS],
        default=TranscriptSource.MANUAL,
    )
    youtube_video_id = serializers.RegexField(
        r"^[A-Za-z0-9_-]{11}$", required=False, allow_blank=True
    )

    def validate(self, attrs):
        if attrs["format"] == "text":
            text = attrs["content"].strip()
            attrs["segments"] = []
        else:
            try:
                attrs["segments"] = parse_captions(attrs["content"])
            except CaptionParseError as exc:
                raise serializers.ValidationError({"content": str(exc)})
            text = " ".join(seg["text"] for seg in attrs["segments"])
        if not text:
            raise serializers.ValidationError({"content": "Transcript is empty."})
        attrs["text"] = text
        attrs["word_count"] = len(text.split())
        return attrs


class TranscriptSerializer(serializers.ModelSerializer):
    class Meta:
        model = SermonTranscript
        fields = [
            "sermon_id", "language", "source", "youtube_video_id",
            "text", "segments", "word_count", "created_at", "updated_at",
        ]
        read_only_fields = fields


class TranscriptSearchQuerySerializer(serializers.Serializer):
    q = serializers.CharField(min_length=2, max_length=200)
    language = serializers.CharField(max_length=16, required=False)


class TranscriptSearchResultSerializer(serializers.ModelSerializer):
    snippet = serializers.SerializerMethodField()

    class Meta:
        model = SermonTranscript
        fields = ["sermon_id", "language", "word_count", "snippet"]
        read_only_fields = fields

    def get_snippet(self, obj) -> str:
        return make_snippet(obj.text, self.context.get("q", ""))


def make_snippet(text: str, query: str, width: int = 160) -> str:
    """Short excerpt around the first matching word (or the start of the text)."""
    lowered = text.lower()
    positions = [
        lowered.find(w) for w in re.findall(r"\w+", query.lower()) if lowered.find(w) != -1
    ]
    center = min(positions) if positions else 0
    start = max(0, center - width // 2)
    end = min(len(text), start + width)
    return ("…" if start else "") + text[start:end].strip() + ("…" if end < len(text) else "")


class TranscriptSearchPageSerializer(serializers.Serializer):
    """Documentation-only shape of the paginated search response."""

    items = TranscriptSearchResultSerializer(many=True)
    pagination = PaginationSerializer()
