-- Migration: Allow NULL printer assignments for table_printers
-- Purpose: Permit unassigned tables for both KOT and BILL printer columns
-- Created: 2026-02-09

BEGIN;

ALTER TABLE public.table_printers
  ALTER COLUMN table_printer_id DROP NOT NULL;

ALTER TABLE public.table_printers
  ALTER COLUMN bill_printer_id DROP NOT NULL;

COMMIT;
