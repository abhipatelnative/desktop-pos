-- =====================================================
-- Migration: Add Order Type Settings to Restaurants
-- Created: 2025-12-30
-- Description: Add settings to enable/disable order types (Dine In, Takeaway, Delivery)
-- =====================================================

-- Add Order Type Enable/Disable Settings
ALTER TABLE public.restaurants
ADD COLUMN IF NOT EXISTS dine_in_enabled BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS takeaway_enabled BOOLEAN DEFAULT true;

-- Update existing delivery_enabled column comment
COMMENT ON COLUMN public.restaurants.dine_in_enabled IS 'Enable/disable dine-in orders';
COMMENT ON COLUMN public.restaurants.takeaway_enabled IS 'Enable/disable takeaway orders';
COMMENT ON COLUMN public.restaurants.delivery_enabled IS 'Enable/disable delivery orders';

-- Create index for order type settings
CREATE INDEX IF NOT EXISTS idx_restaurants_order_types 
ON public.restaurants(is_active, dine_in_enabled, takeaway_enabled, delivery_enabled) 
WHERE is_active = true;
