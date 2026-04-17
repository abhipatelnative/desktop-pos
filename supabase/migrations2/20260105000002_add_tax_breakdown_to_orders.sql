-- =====================================================
-- Migration: Add tax_breakdown JSONB column to pos_orders
-- Created: 2026-01-05
-- Description: Store detailed tax breakdown for each order
-- =====================================================

-- Add tax_breakdown JSONB column to pos_orders table
-- This stores the individual tax amounts calculated for each applicable tax
ALTER TABLE public.pos_orders
ADD COLUMN IF NOT EXISTS tax_breakdown JSONB DEFAULT '[]'::jsonb;

-- Example tax_breakdown structure:
-- [
--   {
--     "id": "tax_cgst_001",
--     "title": "CGST",
--     "tax_type": "FORWARD",
--     "type": "PERCENTAGE",
--     "rate": 2.5,
--     "amount": 25.00
--   },
--   {
--     "id": "tax_sgst_001",
--     "title": "SGST",
--     "tax_type": "FORWARD",
--     "type": "PERCENTAGE",
--     "rate": 2.5,
--     "amount": 25.00
--   },
--   {
--     "id": "tax_sc_001",
--     "title": "Service Charge",
--     "tax_type": "FORWARD",
--     "type": "PERCENTAGE",
--     "rate": 10,
--     "amount": 100.00
--   }
-- ]

-- Add comment for the column
COMMENT ON COLUMN public.pos_orders.tax_breakdown IS 'JSON array of individual tax amounts calculated for this order';

-- Create a GIN index for efficient querying
CREATE INDEX IF NOT EXISTS idx_pos_orders_tax_breakdown ON public.pos_orders USING GIN (tax_breakdown);

-- Also add tax_breakdown to pos_bills table for settlement records
ALTER TABLE public.pos_bills
ADD COLUMN IF NOT EXISTS tax_breakdown JSONB DEFAULT '[]'::jsonb;

-- Add tax_amount to pos_bills (was missing in original schema)
ALTER TABLE public.pos_bills
ADD COLUMN IF NOT EXISTS tax_amount DECIMAL(12,2) DEFAULT 0.00;

COMMENT ON COLUMN public.pos_bills.tax_breakdown IS 'JSON array of individual tax amounts at time of settlement';
