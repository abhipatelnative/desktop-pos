-- =====================================================
-- Migration: Create table_printers junction table
-- Created: 2026-02-07
-- Description: Link tables to printers for table-wise printer assignment
-- =====================================================

-- =====================================================
-- TABLE_PRINTERS JUNCTION TABLE
-- =====================================================

CREATE TABLE public.table_printers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    table_id UUID NOT NULL REFERENCES public.restaurant_tables(id) ON DELETE CASCADE,
    printer_id UUID NOT NULL REFERENCES public.printers(id) ON DELETE CASCADE,
    
    -- Audit
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- Unique constraint: each table-printer pair is unique
    CONSTRAINT table_printers_unique UNIQUE(table_id, printer_id)
);

-- Create indexes for faster lookups
CREATE INDEX idx_table_printers_table_id ON public.table_printers(table_id);
CREATE INDEX idx_table_printers_printer_id ON public.table_printers(printer_id);

-- Enable RLS
ALTER TABLE public.table_printers ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Authenticated users can manage table_printers" 
ON public.table_printers FOR ALL 
USING (auth.role() = 'authenticated');

COMMENT ON TABLE public.table_printers IS 'Junction table linking restaurant tables to printers for KOT/Bill printing';
COMMENT ON COLUMN public.table_printers.table_id IS 'Reference to the restaurant table';
COMMENT ON COLUMN public.table_printers.printer_id IS 'Reference to the printer that will receive orders from this table';
