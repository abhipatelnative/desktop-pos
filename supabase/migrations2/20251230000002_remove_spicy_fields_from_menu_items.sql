-- =====================================================
-- Migration: Remove is_spicy and spice_level from menu_items
-- Created: 2025-12-30
-- Description: Remove spicy-related fields from menu items table
-- =====================================================

-- Remove is_spicy column
ALTER TABLE public.menu_items DROP COLUMN IF EXISTS is_spicy;

-- Remove spice_level column
ALTER TABLE public.menu_items DROP COLUMN IF EXISTS spice_level;

COMMENT ON TABLE public.menu_items IS 'Individual menu items with pricing, availability, and preparation details (spicy fields removed)';

