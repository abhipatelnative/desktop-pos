-- Add PAID status to pos_orders status check constraint
-- This status is for orders where payment is confirmed but not yet settled

-- Drop the existing constraint
ALTER TABLE pos_orders DROP CONSTRAINT IF EXISTS pos_orders_status_check;

-- Add the constraint with PAID status included
ALTER TABLE pos_orders ADD CONSTRAINT pos_orders_status_check 
CHECK (status IN ('PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'SERVED', 'COMPLETED', 'CANCELLED', 'BILLING', 'PAID'));
