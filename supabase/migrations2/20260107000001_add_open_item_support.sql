-- =====================================================
-- Migration: Add Open Item support
-- Created: 2026-01-07
-- Description: Adds is_open_item flag to menu_items and pos_order_items
--              to support custom items with custom name/price at order time
-- =====================================================

-- Add is_open_item flag to menu_items
ALTER TABLE public.menu_items 
ADD COLUMN IF NOT EXISTS is_open_item BOOLEAN DEFAULT false;

-- Add is_open_item flag to pos_order_items
ALTER TABLE public.pos_order_items 
ADD COLUMN IF NOT EXISTS is_open_item BOOLEAN DEFAULT false;

-- Create index for quick lookup of open items
CREATE INDEX IF NOT EXISTS idx_menu_items_is_open_item 
ON public.menu_items(restaurant_id, is_open_item) 
WHERE is_open_item = true;

-- Comments
COMMENT ON COLUMN public.menu_items.is_open_item IS 'True for system-generated open items that allow custom name/price at order time';
COMMENT ON COLUMN public.pos_order_items.is_open_item IS 'True if this is a custom/open item with overridden name/price';
