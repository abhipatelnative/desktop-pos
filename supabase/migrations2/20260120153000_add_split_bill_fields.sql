-- =====================================================
-- Migration: Add split bill fields to pos_bills and pos_orders
-- Created: 2026-01-20
-- Description: Fields to support splitting a single order into multiple bills
-- =====================================================

-- 1. Add split bill metadata to pos_bills
ALTER TABLE public.pos_bills 
ADD COLUMN IF NOT EXISTS is_split_bill BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS split_percentage DECIMAL(5,2),
ADD COLUMN IF NOT EXISTS split_group_id UUID,
ADD COLUMN IF NOT EXISTS split_person_name VARCHAR(200);

-- 2. Create index for split group lookups
CREATE INDEX IF NOT EXISTS idx_pos_bills_split_group 
ON public.pos_bills(split_group_id) 
WHERE split_group_id IS NOT NULL;

-- 3. Update pos_orders status constraint to include 'SPLIT'
-- Note: PostgreSQL doesn't support easy enum/constraint modification in-place easily 
-- if it's a CHECK constraint, we drop and recreate it.
ALTER TABLE public.pos_orders DROP CONSTRAINT IF EXISTS pos_orders_status_check;
ALTER TABLE public.pos_orders ADD CONSTRAINT pos_orders_status_check 
CHECK (status IN ('PENDING', 'CONFIRMED', 'IN_PROGRESS', 'RUNNING', 'READY', 'COMPLETED', 'CANCELLED', 'SPLIT', 'BILLING', 'PAID'));

-- 4. Update table status trigger to handle split bills
-- Only mark table as available/cleaning and order as completed when ALL bills for that order are PAID
CREATE OR REPLACE FUNCTION public.update_table_on_bill_paid()
RETURNS TRIGGER AS $$
DECLARE 
    v_table_id UUID;
    v_remaining_unpaid_bills INTEGER;
BEGIN
    IF NEW.payment_status = 'PAID' AND (OLD.payment_status IS NULL OR OLD.payment_status != 'PAID') THEN
        -- Check if there are other unpaid bills for this order
        SELECT COUNT(*) INTO v_remaining_unpaid_bills 
        FROM public.pos_bills 
        WHERE order_id = NEW.order_id 
        AND payment_status != 'PAID'
        AND id != NEW.id;

        -- Only mark order as COMPLETED if all bills for this order are PAID
        IF v_remaining_unpaid_bills = 0 THEN
            SELECT table_id INTO v_table_id FROM public.pos_orders WHERE id = NEW.order_id;
            IF v_table_id IS NOT NULL THEN
                UPDATE public.restaurant_tables SET status = 'CLEANING', current_order_id = NULL WHERE id = v_table_id;
                UPDATE public.pos_orders SET status = 'COMPLETED', completed_at = CURRENT_TIMESTAMP WHERE id = NEW.order_id;
            END IF;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 5. Comments for clarity
COMMENT ON COLUMN public.pos_bills.is_split_bill IS 'Flag to indicate if this bill is part of a split bill group';
COMMENT ON COLUMN public.pos_bills.split_percentage IS 'Percentage of total amount for this split (e.g., 50.00 for 2-way split)';
COMMENT ON COLUMN public.pos_bills.split_group_id IS 'UUID to group all bills from the same split operation';
COMMENT ON COLUMN public.pos_bills.split_person_name IS 'Optional name of the person this split bill belongs to';
