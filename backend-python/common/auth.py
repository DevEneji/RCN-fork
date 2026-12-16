"""Service-to-service authentication.

Express signs a short-lived HS256 JWT and sends it as `Authorization: Bearer <token>`.
Django NEVER authenticates end users: Express has already done that and passes the
acting user's ID in the `sub` claim so jobs can record who requested them.

Expected claims:
    iss  == settings.SERVICE_JWT_ISSUER      (e.g. "church-express")
    aud  == settings.SERVICE_JWT_AUDIENCE    (e.g. "church-django")
    iat, exp                                  (exp - iat <= SERVICE_JWT_MAX_LIFETIME_SECONDS)
    sub  (optional)                           ID of the end user who triggered the call
    role (optional)                           that user's role, informational only
"""
from dataclasses import dataclass, field

import jwt
from django.conf import settings
from rest_framework import authentication, exceptions, permissions


@dataclass(frozen=True)
class ServicePrincipal:
    """Stand-in for `request.user`; there is no Django user model in this service."""

    issuer: str
    requested_by: str | None = None
    role: str | None = None
    claims: dict = field(default_factory=dict, repr=False)
    is_authenticated: bool = True


class ServiceJWTAuthentication(authentication.BaseAuthentication):
    keyword = "Bearer"

    def authenticate_header(self, request):
        # Makes DRF answer 401 (not 403) when credentials are missing.
        return self.keyword

    def authenticate(self, request):
        parts = authentication.get_authorization_header(request).split()
        if not parts or parts[0].lower() != self.keyword.lower().encode():
            return None
        if len(parts) != 2:
            raise exceptions.AuthenticationFailed("Malformed Authorization header.")

        secret = settings.SERVICE_JWT_SECRET
        if not secret:  # fail closed
            raise exceptions.AuthenticationFailed("Service authentication is not configured.")

        try:
            claims = jwt.decode(
                parts[1].decode(),
                secret,
                algorithms=["HS256"],  # fixed list prevents algorithm-confusion attacks
                audience=settings.SERVICE_JWT_AUDIENCE,
                issuer=settings.SERVICE_JWT_ISSUER,
                options={"require": ["exp", "iat", "iss", "aud"]},
                leeway=settings.SERVICE_JWT_LEEWAY_SECONDS,
            )
        except (jwt.PyJWTError, UnicodeDecodeError):
            raise exceptions.AuthenticationFailed("Invalid or expired service token.")

        if claims["exp"] - claims["iat"] > settings.SERVICE_JWT_MAX_LIFETIME_SECONDS:
            raise exceptions.AuthenticationFailed("Service token lifetime is too long.")

        principal = ServicePrincipal(
            issuer=claims["iss"],
            requested_by=str(claims["sub"]) if claims.get("sub") else None,
            role=claims.get("role"),
            claims=claims,
        )
        return principal, claims


class IsInternalService(permissions.BasePermission):
    """Allow only requests carrying a valid service token."""

    def has_permission(self, request, view):
        return isinstance(request.user, ServicePrincipal)
