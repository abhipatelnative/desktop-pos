-- =====================================================
-- Migration: Restore missing statuses to pos_orders status check
-- Created: 2026-01-21
-- Description: Fixes a regression where 'SERVED', 'PREPARING', and 'VOID' 
--              were accidentally removed from the check constraint.
-- =====================================================

-- Drop the existing incomplete constraint
ALTER TABLE public.pos_orders DROP CONSTRAINT IF EXISTS pos_orders_status_check;

-- Restore all valid statuses
ALTER TABLE public.pos_orders ADD CONSTRAINT pos_orders_status_check 
CHECK (status IN (
    'PENDING',      -- Just created
    'CONFIRMED',    -- Confirmed by staff
    'PREPARING',    -- In kitchen
    'READY',        -- Ready to serve/pickup
    'SERVED',       -- Served to guest
    'COMPLETED',    -- Paid and done
    'CANCELLED',    -- Cancelled
    'VOID',         -- Voided
    'BILLING',      -- Bill printed (table is billing)
    'PAID'          -- Payment recorded (for partial settlements)
));

COMMENT ON CONSTRAINT pos_orders_status_check ON public.pos_orders IS 'Valid statuses for POS orders';
