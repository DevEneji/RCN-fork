import json

from django.core.serializers.json import DjangoJSONEncoder
from django.db import IntegrityError
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

IDEMPOTENCY_HEADER = "Idempotency-Key"


class JobSerializer(serializers.ModelSerializer):
    """Common response shape for any job. Subclasses only set Meta.model."""

    job_id = serializers.UUIDField(source="id", read_only=True)
    error = serializers.SerializerMethodField()

    class Meta:
        fields = [
            "job_id", "status", "parameters", "result", "error",
            "created_at", "started_at", "finished_at",
        ]
        read_only_fields = fields

    def get_error(self, job) -> dict | None:
        if not job.error_code:
            return None
        return {"code": job.error_code, "message": job.error_message}


class JobCreateView(APIView):
    """POST -> create a job and return 202 with its ID (never hold the request open).

    Honours an `Idempotency-Key` header: repeating the same key returns the original job.
    """

    model = None
    request_serializer = None
    response_serializer = None

    def post(self, request):
        serializer = self.request_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        key = request.headers.get(IDEMPOTENCY_HEADER) or None
        if key:
            if len(key) > 128:
                raise serializers.ValidationError({IDEMPOTENCY_HEADER: "Max 128 characters."})
            existing = self.model.objects.filter(idempotency_key=key).first()
            if existing:
                return Response(self.response_serializer(existing).data, status=status.HTTP_200_OK)

        # Round-trip through JSON so dates/decimals become plain JSON values.
        parameters = json.loads(json.dumps(serializer.validated_data, cls=DjangoJSONEncoder))
        try:
            job = self.model.objects.create(
                parameters=parameters,
                requested_by=request.user.requested_by or "",
                idempotency_key=key,
            )
        except IntegrityError:  # two identical requests raced; return the winner
            job = self.model.objects.get(idempotency_key=key)
            return Response(self.response_serializer(job).data, status=status.HTTP_200_OK)
        return Response(self.response_serializer(job).data, status=status.HTTP_202_ACCEPTED)


class JobDetailView(APIView):
    model = None
    response_serializer = None

    def get(self, request, job_id):
        job = get_object_or_404(self.model, pk=job_id)
        return Response(self.response_serializer(job).data)
