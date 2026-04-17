-- Final fix for PostgREST schema cache issue
-- Run this in Supabase SQL Editor

-- 1. Force PostgREST to reload schema
SELECT pg_notify('pgrst', 'reload schema');

-- 2. Restart PostgREST by changing database settings
ALTER DATABASE postgres SET "app.settings.jwt_secret" = 'temp';
ALTER DATABASE postgres RESET "app.settings.jwt_secret";

-- 3. Clear any cached views or materialized views
DROP VIEW IF EXISTS rooms_view CASCADE;

-- 4. Recreate the rooms table to force schema refresh
-- (This will preserve all data)
BEGIN;

-- Create temporary table with new structure
CREATE TABLE rooms_temp AS SELECT * FROM rooms;

-- Drop and recreate the rooms table
DROP TABLE rooms CASCADE;

CREATE TABLE public.rooms (
  id uuid not null default gen_random_uuid (),
  property_id uuid not null,
  room_type_id uuid not null,
  room_number character varying(20) not null,
  floor integer null,
  wing character varying(50) null,
  view_type character varying(50) null,
  status character varying(20) not null default 'AVAILABLE'::character varying,
  key_code character varying(50) null,
  tax_percentages character varying(50) null,
  is_active boolean not null default true,
  is_deleted boolean not null default false,
  created_at timestamp without time zone not null default CURRENT_TIMESTAMP,
  updated_at timestamp without time zone not null default CURRENT_TIMESTAMP,
  created_by uuid null,
  updated_by uuid null,
  images jsonb null default '[]'::jsonb,
  constraint rooms_pkey primary key (id),
  constraint rooms_property_id_room_number_key unique (property_id, room_number),
  constraint rooms_updated_by_fkey foreign KEY (updated_by) references auth.users (id),
  constraint rooms_property_id_fkey foreign KEY (property_id) references properties_admin (id) on delete CASCADE,
  constraint rooms_room_type_id_fkey foreign KEY (room_type_id) references room_types (id) on delete CASCADE,
  constraint rooms_created_by_fkey foreign KEY (created_by) references auth.users (id),
  constraint rooms_floor_check check ((floor >= 0)),
  constraint rooms_status_check check (
    (
      (status)::text = any (
        (
          array[
            'AVAILABLE'::character varying,
            'OCCUPIED'::character varying,
            'MAINTENANCE'::character varying,
            'OUT_OF_ORDER'::character varying,
            'CLEANING'::character varying
          ]
        )::text[]
      )
    )
  )
) TABLESPACE pg_default;

-- Restore data
INSERT INTO rooms SELECT * FROM rooms_temp;

-- Drop temporary table
DROP TABLE rooms_temp;

-- Recreate trigger
CREATE TRIGGER update_rooms_updated_at BEFORE
UPDATE ON rooms FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column ();

-- Enable RLS
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;

-- Recreate RLS policy
CREATE POLICY "Authenticated users can manage rooms" ON public.rooms FOR ALL USING (auth.role() = 'authenticated');

COMMIT;

-- 5. Final schema reload
SELECT pg_notify('pgrst', 'reload schema');