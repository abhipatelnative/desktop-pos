-- Migration: Add printer_id column to restaurant_sections table
-- This allows sections to have an associated KOT printer

-- Add printer_id column (nullable, foreign key to printers table)
ALTER TABLE restaurant_sections
ADD COLUMN IF NOT EXISTS printer_id UUID REFERENCES printers(id) ON DELETE SET NULL;

-- Add index for better query performance
CREATE INDEX IF NOT EXISTS idx_restaurant_sections_printer_id ON restaurant_sections(printer_id);

-- Add comment
COMMENT ON COLUMN restaurant_sections.printer_id IS 'Optional KOT printer associated with this section. KOTs for tables in this section will be duplicated to this printer.';




