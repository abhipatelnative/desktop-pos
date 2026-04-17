-- Migration: Add split_config to pos_orders
-- Description: Stores JSON metadata for planned split bills (names and percentages)

ALTER TABLE public.pos_orders 
ADD COLUMN IF NOT EXISTS split_config JSONB;

COMMENT ON COLUMN public.pos_orders.split_config IS 'JSON array of split configurations: [{ name: string, percentage: number, is_paid: boolean, bill_id: uuid }]';
