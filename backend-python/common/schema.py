"""OpenAPI helpers so the generated contract matches what clients really receive."""
from drf_spectacular.extensions import OpenApiAuthenticationExtension


class ServiceJWTScheme(OpenApiAuthenticationExtension):
    target_class = "common.auth.ServiceJWTAuthentication"
    name = "ServiceJWT"

    def get_security_definition(self, auto_schema):
        return {
            "type": "http",
            "scheme": "bearer",
            "bearerFormat": "JWT",
            "description": "Short-lived HS256 token signed by Express (see common/auth.py).",
        }


def wrap_success_in_envelope(result, generator, request, public):
    """Post-processing hook: document 2xx bodies as {success, message, data: <schema>}."""
    for path_item in result.get("paths", {}).values():
        for operation in path_item.values():
            if not isinstance(operation, dict):
                continue
            for code, response in operation.get("responses", {}).items():
                if not str(code).startswith("2"):
                    continue
                for media in response.get("content", {}).values():
                    inner = media.get("schema")
                    if inner is None:
                        continue
                    media["schema"] = {
                        "type": "object",
                        "required": ["success", "message", "data"],
                        "properties": {
                            "success": {"type": "boolean", "example": True},
                            "message": {"type": "string", "example": "Request completed successfully"},
                            "data": inner,
                        },
                    }
    return result
