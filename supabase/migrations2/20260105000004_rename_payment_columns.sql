-- =====================================================
-- Migration: Rename Payment Columns
-- Created: 2026-01-05
-- Description: Rename tendered_amount to customer_paid and returned_amount to return_to_customer
-- =====================================================

ALTER TABLE public.pos_payments
RENAME COLUMN tendered_amount TO customer_paid;

ALTER TABLE public.pos_payments
RENAME COLUMN returned_amount TO return_to_customer;

COMMENT ON COLUMN public.pos_payments.customer_paid IS 'Amount given by customer (e.g. 1500)';
COMMENT ON COLUMN public.pos_payments.return_to_customer IS 'Change returned to customer (e.g. 100)';
