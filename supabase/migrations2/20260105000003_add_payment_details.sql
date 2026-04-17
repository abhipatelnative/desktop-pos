-- =====================================================
-- Migration: Add Tendered and Returned Amount to Payment
-- Created: 2026-01-05
-- Description: Add columns to store how much customer gave and how much was returned
-- =====================================================

ALTER TABLE public.pos_payments
ADD COLUMN IF NOT EXISTS tendered_amount DECIMAL(12,2) DEFAULT 0.00,
ADD COLUMN IF NOT EXISTS returned_amount DECIMAL(12,2) DEFAULT 0.00;

COMMENT ON COLUMN public.pos_payments.tendered_amount IS 'Amount given by customer (e.g. Cash Tendered)';
COMMENT ON COLUMN public.pos_payments.returned_amount IS 'Change returned to customer';
