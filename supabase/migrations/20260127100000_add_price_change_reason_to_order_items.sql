-- =====================================================
-- Migration: Add price change reason and original price to order items
-- Created: 2026-01-27
-- Description: Store overridden unit price with reason when staff change item price
-- =====================================================

ALTER TABLE public.pos_order_items
ADD COLUMN IF NOT EXISTS price_change_reason TEXT,
ADD COLUMN IF NOT EXISTS original_unit_price DECIMAL(10,2);

COMMENT ON COLUMN public.pos_order_items.price_change_reason IS 'Reason for price override (e.g. discount, promotion, staff discretion)';
COMMENT ON COLUMN public.pos_order_items.original_unit_price IS 'Menu/default price before override; unit_price holds the effective price';
