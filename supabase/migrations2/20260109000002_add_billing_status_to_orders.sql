-- Add BILLING to pos_orders status check constraint
ALTER TABLE public.pos_orders DROP CONSTRAINT IF EXISTS pos_orders_status_check;
ALTER TABLE public.pos_orders ADD CONSTRAINT pos_orders_status_check 
    CHECK (status IN ('PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'SERVED', 'COMPLETED', 'CANCELLED', 'VOID', 'BILLING'));

-- Fix existing orders that are stuck in PENDING but have a PRINTED bill
UPDATE public.pos_orders 
SET status = 'BILLING' 
WHERE id IN (
    SELECT order_id FROM public.pos_bills WHERE bill_status = 'PRINTED'
) AND status = 'PENDING';
