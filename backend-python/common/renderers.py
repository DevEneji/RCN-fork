from rest_framework.renderers import JSONRenderer


class EnvelopeJSONRenderer(JSONRenderer):
    """Wrap successful payloads as {"success": true, "message": ..., "data": ...}.

    Error responses are already enveloped by common.exceptions.api_exception_handler.
    """

    default_message = "Request completed successfully"

    def render(self, data, accepted_media_type=None, renderer_context=None):
        response = (renderer_context or {}).get("response")
        already_wrapped = isinstance(data, dict) and "success" in data
        if response is not None and not already_wrapped and response.status_code != 204:
            data = {"success": True, "message": self.default_message, "data": data}
        return super().render(data, accepted_media_type, renderer_context)
