-- =====================================================
-- Migration: Add Discount OTP Settings to Restaurants
-- Created: 2026-01-28
-- Description: Adds settings for coupon and custom discount
--              with optional OTP verification
-- =====================================================

-- Add Discount Security Settings
ALTER TABLE public.restaurants
ADD COLUMN IF NOT EXISTS coupon_discount_enabled BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS coupon_discount_otp_required BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS custom_discount_enabled BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS custom_discount_otp_required BOOLEAN DEFAULT false;

-- Add comments
COMMENT ON COLUMN public.restaurants.coupon_discount_enabled IS 'Enable coupon code based discounts';
COMMENT ON COLUMN public.restaurants.coupon_discount_otp_required IS 'Require OTP verification for coupon discounts';
COMMENT ON COLUMN public.restaurants.custom_discount_enabled IS 'Enable custom (manual) discounts';
COMMENT ON COLUMN public.restaurants.custom_discount_otp_required IS 'Require OTP verification for custom discounts';
