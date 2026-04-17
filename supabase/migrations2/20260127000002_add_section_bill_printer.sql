-- =====================================================
-- Migration: Add Section Bill Printer Support
-- Created: 2026-01-27
-- Description: Add bill_printer_id to restaurant_sections for location-based bill printing
-- =====================================================

-- Add bill_printer_id column to restaurant_sections
ALTER TABLE public.restaurant_sections 
ADD COLUMN IF NOT EXISTS bill_printer_id UUID REFERENCES public.printers(id) ON DELETE SET NULL;

-- Add index for faster lookups
CREATE INDEX IF NOT EXISTS idx_restaurant_sections_bill_printer_id 
ON public.restaurant_sections(bill_printer_id) 
WHERE bill_printer_id IS NOT NULL;

-- Add comment
COMMENT ON COLUMN public.restaurant_sections.bill_printer_id IS 'Bill printer for this section. When set, bills for orders from tables in this section will print to this printer instead of the default restaurant bill printer.';


