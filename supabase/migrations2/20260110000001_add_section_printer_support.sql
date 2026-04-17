
@ -0,0 +1,17 @@
-- =====================================================
-- Migration: Add Section Printer Support
-- Created: 2026-01-10
-- Description: Add printer_id to restaurant_sections for duplicate KOT printing
-- =====================================================

-- Add printer_id column to restaurant_sections
ALTER TABLE public.restaurant_sections 
ADD COLUMN printer_id UUID REFERENCES public.printers(id) ON DELETE SET NULL;

-- Add index for faster lookups
CREATE INDEX idx_restaurant_sections_printer_id 
ON public.restaurant_sections(printer_id) 
WHERE printer_id IS NOT NULL;

-- Add comment
COMMENT ON COLUMN public.restaurant_sections.printer_id IS 'Printer for duplicate KOT printing (waiter copy). When set, all KOTs for orders from tables in this section will also print to this printer.';