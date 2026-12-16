-- Run ONCE as a privileged database administrator.
-- Creates the dedicated Django schema and a disabled service role.
--
-- Prisma (Express) manages core application tables in `node_backend`.
-- Django manages its specialist tables in `specialist`.
-- Keep these schemas separate.
--
-- Keep `specialist` outside Supabase's exposed API schemas.

CREATE SCHEMA IF NOT EXISTS specialist;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_roles WHERE rolname = 'django_service'
  ) THEN
    CREATE ROLE django_service NOLOGIN;
  END IF;
END
$$;

GRANT USAGE, CREATE ON SCHEMA specialist TO django_service;

-- The role-level search_path avoids relying on connection startup parameters.
ALTER ROLE django_service SET search_path = specialist;

-- Do not grant cross-schema access until the required data access
-- and permissions have been explicitly approved.
--
-- Before deployment, an authorized administrator must:
-- 1. Configure a new strong password for django_service.
-- 2. Enable LOGIN for the role.
-- 3. Verify its schema permissions.
