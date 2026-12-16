import uuid

from django.db import models


class TranscriptSource(models.TextChoices):
    MANUAL = "manual"                      # pasted/typed by an admin
    YOUTUBE_CAPTIONS = "youtube_captions"  # SRT/VTT exported from YouTube Studio
    SPEECH_TO_TEXT = "speech_to_text"      # reserved for the paid pipeline (parked)


class SermonTranscript(models.Model):
    """Transcript for a sermon owned by Express.

    `sermon_id` is a plain string, NOT a foreign key: Express/Prisma owns the `sermons`
    table and Django must not depend on (or migrate) it. Its type is an open question.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    sermon_id = models.CharField(max_length=64, db_index=True)
    language = models.CharField(max_length=16, default="en")
    source = models.CharField(max_length=24, choices=TranscriptSource, default=TranscriptSource.MANUAL)
    youtube_video_id = models.CharField(max_length=16, blank=True, default="")
    text = models.TextField()
    segments = models.JSONField(default=list, blank=True)  # [{"start": s, "end": s, "text": "..."}]
    word_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "sermon_transcripts"
        constraints = [
            models.UniqueConstraint(fields=["sermon_id", "language"], name="uniq_transcript_per_lang")
        ]
