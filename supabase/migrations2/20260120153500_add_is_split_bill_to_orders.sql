-- Migration: Add is_split_bill to pos_orders
-- Description: Allows tracking if an order has been split without relying on the status field

ALTER TABLE public.pos_orders 
ADD COLUMN IF NOT EXISTS is_split_bill BOOLEAN DEFAULT FALSE;

COMMENT ON COLUMN public.pos_orders.is_split_bill IS 'Flag to indicate if this order has been divided into multiple split bills';
