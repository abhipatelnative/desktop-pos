-- =====================================================
-- Migration: Add Advanced Tax Configuration
-- Created: 2026-01-05
-- Description: Add comprehensive tax configuration column to restaurants
--              and drop old GST columns
-- =====================================================

-- Add taxes column for storing multiple tax configurations
-- Each tax has: id, tax_type, title, order_types, type, amount, description, is_active
ALTER TABLE public.restaurants
ADD COLUMN IF NOT EXISTS taxes JSONB DEFAULT '[]'::jsonb;

-- Example tax structure:
-- [
--   {
--     "id": "tax_1234567890",
--     "tax_type": "FORWARD",          -- FORWARD: added on top, BACKWARD: extracted from price
--     "title": "CGST",
--     "order_types": {
--       "delivery": true,
--       "pickup": true,
--       "dine_in": true
--     },
--     "type": "PERCENTAGE",            -- PERCENTAGE or FIXED
--     "amount": 2.5,
--     "description": "Central GST at 2.5%",
--     "is_active": true
--   },
--   {
--     "id": "tax_1234567891",
--     "tax_type": "FORWARD",
--     "title": "SGST",
--     "order_types": {
--       "delivery": true,
--       "pickup": true,
--       "dine_in": true
--     },
--     "type": "PERCENTAGE",
--     "amount": 2.5,
--     "description": "State GST at 2.5%",
--     "is_active": true
--   }
-- ]

-- Add comment for the column
COMMENT ON COLUMN public.restaurants.taxes IS 'JSON array of tax configurations with order type applicability, forward/backward calculation, and percentage/fixed amounts';

-- Create a GIN index for efficient querying of taxes
CREATE INDEX IF NOT EXISTS idx_restaurants_taxes ON public.restaurants USING GIN (taxes);

-- =====================================================
-- DROP OLD GST COLUMNS
-- These are replaced by the new 'taxes' JSONB array
-- =====================================================

-- Drop old GST-related columns (no longer needed)
ALTER TABLE public.restaurants
DROP COLUMN IF EXISTS gst_percentage;

ALTER TABLE public.restaurants
DROP COLUMN IF EXISTS is_gst_inclusive;

ALTER TABLE public.restaurants
DROP COLUMN IF EXISTS service_charge_percentage;

-- Also drop service charge enabled - service charge is now configured as a tax in the taxes array
ALTER TABLE public.restaurants
DROP COLUMN IF EXISTS is_service_charge_enabled;

-- Note: Keeping is_gst_enabled as the master toggle for tax calculations
-- Service charge should be added as a tax entry in the 'taxes' JSONB array
