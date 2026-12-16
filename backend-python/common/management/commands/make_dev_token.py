import time

import jwt
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = "Print a service token for manual testing (curl / Swagger 'Authorize'). DEBUG only."

    def add_arguments(self, parser):
        parser.add_argument("--sub", default="dev-user-1", help="Acting user ID claim")
        parser.add_argument("--role", default="admin")
        parser.add_argument("--minutes", type=int, default=5, help="Lifetime, max 5")

    def handle(self, *args, **opts):
        if not settings.DEBUG:
            raise CommandError("Refusing to mint tokens when DEBUG is false.")
        if not settings.SERVICE_JWT_SECRET:
            raise CommandError("SERVICE_JWT_SECRET is not set (check your .env).")
        minutes = max(1, min(opts["minutes"], settings.SERVICE_JWT_MAX_LIFETIME_SECONDS // 60))
        now = int(time.time())
        token = jwt.encode(
            {"iss": settings.SERVICE_JWT_ISSUER, "aud": settings.SERVICE_JWT_AUDIENCE,
             "iat": now, "exp": now + minutes * 60, "sub": opts["sub"], "role": opts["role"]},
            settings.SERVICE_JWT_SECRET,
            algorithm="HS256",
        )
        self.stderr.write(f"Valid for {minutes} minute(s).")
        self.stdout.write(token)
