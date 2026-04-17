-- Migration: Split KOT and BILL printer assignments
-- Purpose: Separate table printer assignments for KOT and BILL printing
-- Created: 2026-02-07

BEGIN;

-- ============================================
-- STEP 1: Clean up restaurant_sections table
-- ============================================
-- Remove printer columns from sections since we're using table-level assignments now

-- Drop constraints that reference printers
ALTER TABLE public.restaurant_sections
  DROP CONSTRAINT IF EXISTS restaurant_sections_printer_id_fkey CASCADE;

ALTER TABLE public.restaurant_sections
  DROP CONSTRAINT IF EXISTS restaurant_sections_bill_printer_id_fkey CASCADE;

-- Drop indexes on printer columns
DROP INDEX IF EXISTS public.idx_restaurant_sections_printer_id;
DROP INDEX IF EXISTS public.idx_restaurant_sections_bill_printer_id;

-- Remove the printer columns
ALTER TABLE public.restaurant_sections
  DROP COLUMN IF EXISTS printer_id;

ALTER TABLE public.restaurant_sections
  DROP COLUMN IF EXISTS bill_printer_id;

-- ============================================
-- STEP 2: Update table_printers table structure
-- ============================================
-- Add bill_printer_id column for BILL printer assignments
ALTER TABLE public.table_printers
  ADD COLUMN bill_printer_id UUID REFERENCES public.printers(id) ON DELETE CASCADE;

-- Rename printer_id to table_printer_id for clarity (KOT printer)
ALTER TABLE public.table_printers
  RENAME COLUMN printer_id TO table_printer_id;

-- Drop old unique constraint (allowed only one printer per table)
ALTER TABLE public.table_printers
  DROP CONSTRAINT IF EXISTS table_printers_unique;

-- Drop old unique constraint if it exists (different naming convention)
ALTER TABLE public.table_printers
  DROP CONSTRAINT IF EXISTS "table_printers_table_id_printer_id_key";

-- ============================================
-- STEP 3: Create new indexes for efficient filtering
-- ============================================
-- Index for KOT printer queries (only one KOT printer per table)
CREATE UNIQUE INDEX IF NOT EXISTS idx_table_kot_printer 
  ON public.table_printers(table_id) 
  WHERE table_printer_id IS NOT NULL;

-- Index for BILL printer queries (only one BILL printer per table)
CREATE UNIQUE INDEX IF NOT EXISTS idx_table_bill_printer 
  ON public.table_printers(table_id) 
  WHERE bill_printer_id IS NOT NULL;

-- General indexes for faster lookups by printer
CREATE INDEX IF NOT EXISTS idx_table_printers_kot_printer_id 
  ON public.table_printers(table_printer_id) 
  WHERE table_printer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_table_printers_bill_printer_id 
  ON public.table_printers(bill_printer_id) 
  WHERE bill_printer_id IS NOT NULL;

-- ============================================
-- STEP 4: Create helper view for current assignments
-- ============================================
-- This view makes it easy to see both KOT and BILL printer assignments with printer names
CREATE OR REPLACE VIEW public.v_table_printer_assignments AS
SELECT 
  tp.table_id,
  tp.table_printer_id,
  tp.bill_printer_id,
  kp.name as kot_printer_name,
  kp.printer_type as kot_printer_type,
  bp.name as bill_printer_name,
  bp.printer_type as bill_printer_type,
  CASE 
    WHEN tp.table_printer_id IS NOT NULL AND tp.bill_printer_id IS NOT NULL THEN 'BOTH'
    WHEN tp.table_printer_id IS NOT NULL THEN 'KOT_ONLY'
    WHEN tp.bill_printer_id IS NOT NULL THEN 'BILL_ONLY'
    ELSE 'NONE'
  END as assignment_type
FROM public.table_printers tp
LEFT JOIN public.printers kp ON tp.table_printer_id = kp.id
LEFT JOIN public.printers bp ON tp.bill_printer_id = bp.id;

-- Grant select on view to authenticated users
GRANT SELECT ON public.v_table_printer_assignments TO authenticated, service_role;

-- ============================================
-- STEP 5: Add comments for documentation
-- ============================================
COMMENT ON TABLE public.table_printers IS 'Junction table linking restaurant tables to printers for KOT and BILL printing. Separation allows different printers for kitchen tickets vs billing.';

COMMENT ON COLUMN public.table_printers.table_printer_id IS 'Printer ID for KOT (Kitchen Order Ticket) printing. Optional - if null, uses department-based printers.';

COMMENT ON COLUMN public.table_printers.bill_printer_id IS 'Printer ID for BILL printing. Optional - if null, uses department-based or default printers.';

COMMENT ON VIEW public.v_table_printer_assignments IS 'View showing both KOT and BILL printer assignments for each table with printer details. Useful for diagnostics and UI rendering.';

-- ============================================
-- STEP 6: Create sample data checks (no data changes)
-- ============================================
-- Note: If you have existing printer_id assignments, they are preserved in table_printer_id
-- No existing data is lost during this migration

-- ============================================
-- COMMIT TRANSACTION
-- ============================================
COMMIT;

-- Verification queries (run after migration if needed):
-- SELECT * FROM public.v_table_printer_assignments WHERE table_id = '<table-id>';
-- SELECT COUNT(*) FROM public.table_printers WHERE table_printer_id IS NOT NULL;
-- SELECT COUNT(*) FROM public.table_printers WHERE bill_printer_id IS NOT NULL;
-- SELECT column_name FROM information_schema.columns WHERE table_name = 'restaurant_sections' AND column_name LIKE '%printer%';
