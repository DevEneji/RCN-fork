from rest_framework import serializers


class PaginationSerializer(serializers.Serializer):
    total = serializers.IntegerField()
    limit = serializers.IntegerField()
    offset = serializers.IntegerField()


class HealthSerializer(serializers.Serializer):
    status = serializers.CharField()
