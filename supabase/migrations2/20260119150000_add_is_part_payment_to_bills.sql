-- =====================================================
-- Migration: Add is_part_payment to pos_bills
-- Created: 2026-01-19
-- Description: Add flag to track split payments and backfill existing data
-- =====================================================

-- 1. Add the column if it doesn't exist
ALTER TABLE public.pos_bills 
ADD COLUMN IF NOT EXISTS is_part_payment BOOLEAN DEFAULT FALSE;

-- 2. Backfill existing data
-- Set is_part_payment = TRUE for bills that have more than 1 payment record
UPDATE public.pos_bills pb
SET is_part_payment = TRUE
WHERE (
    SELECT COUNT(*) 
    FROM public.pos_payments pp 
    WHERE pp.bill_id = pb.id
) > 1;

-- Optional: Comments for clarity
COMMENT ON COLUMN public.pos_bills.is_part_payment IS 'Flag to indicate if the bill was settled using multiple payment methods (Part Payment)';
