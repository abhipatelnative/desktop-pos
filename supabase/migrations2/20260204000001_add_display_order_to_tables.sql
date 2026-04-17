-- =====================================================
-- Migration: Add display_order to restaurant_tables
-- Created: 2026-02-04
-- Description: Add display_order column for custom table ordering
-- =====================================================

-- Add display_order column to restaurant_tables
ALTER TABLE public.restaurant_tables
ADD COLUMN IF NOT EXISTS display_order INTEGER DEFAULT 0;

-- Create index for display_order
CREATE INDEX IF NOT EXISTS idx_restaurant_tables_display_order 
ON public.restaurant_tables(section_id, display_order);

-- Comment
COMMENT ON COLUMN public.restaurant_tables.display_order IS 'Custom display order for table sorting within a section';
