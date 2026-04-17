-- =====================================================
-- Migration: Remove payment method constraint
-- Created: 2026-01-26
-- Description: Remove payment method constraint to allow any payment method
-- =====================================================

-- Drop the existing constraint
ALTER TABLE public.pos_payments DROP CONSTRAINT IF EXISTS pos_payments_payment_method_check;