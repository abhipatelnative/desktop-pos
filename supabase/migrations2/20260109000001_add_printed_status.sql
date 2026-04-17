-- =====================================================
-- Migration: Add PRINTED status to pos_bills
-- Created: 2026-01-09
-- Description: Adds PRINTED status for mobile print bill workflow
-- =====================================================

-- Add PRINTED to pos_bills.bill_status constraint
-- (restaurant_tables doesn't need PRINTED - table stays AVAILABLE)
ALTER TABLE public.pos_bills DROP CONSTRAINT IF EXISTS pos_bills_bill_status_check;
ALTER TABLE public.pos_bills ADD CONSTRAINT pos_bills_bill_status_check 
    CHECK (bill_status IN ('ACTIVE', 'SETTLED', 'CANCELLED', 'VOID', 'PRINTED'));
