-- =====================================================
-- Migration: Add discount fields to pos_bills table
-- Created: 2026-01-28
-- Description: Adds discount_percentage, discount_reason, and discount_code columns to pos_bills
-- =====================================================

-- Add discount fields to pos_bills if they don't exist
ALTER TABLE public.pos_bills
ADD COLUMN IF NOT EXISTS discount_percentage DECIMAL(5,2) DEFAULT 0.00,
ADD COLUMN IF NOT EXISTS discount_reason VARCHAR(200),
ADD COLUMN IF NOT EXISTS discount_code VARCHAR(50);

-- Add comments
COMMENT ON COLUMN public.pos_bills.discount_percentage IS 'Percentage of discount applied (e.g., 10 for 10%)';
COMMENT ON COLUMN public.pos_bills.discount_reason IS 'Reason for the discount (e.g., Custom discount, coupon name)';
COMMENT ON COLUMN public.pos_bills.discount_code IS 'Coupon code if discount was applied via coupon';
