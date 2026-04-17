-- =====================================================
-- Migration: Add Discount OTP Permission to POS Users
-- Created: 2026-01-28
-- Description: Adds permission flag for receiving discount OTPs
-- =====================================================

ALTER TABLE public.pos_users
ADD COLUMN IF NOT EXISTS can_receive_discount_otp BOOLEAN DEFAULT false;

COMMENT ON COLUMN public.pos_users.can_receive_discount_otp IS 'If true, this user receives OTP emails for discount approval';

-- By default, enable OTP receiving for POS_ADMIN users
UPDATE public.pos_users
SET can_receive_discount_otp = true
WHERE pos_role = 'POS_ADMIN' AND can_receive_discount_otp IS NULL;
