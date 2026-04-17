-- Add imported_part_payment flag to pos_orders table
ALTER TABLE pos_orders 
ADD COLUMN IF NOT EXISTS imported_part_payment BOOLEAN DEFAULT FALSE;

-- Add index for filtering
CREATE INDEX IF NOT EXISTS idx_pos_orders_imported_part_payment 
ON pos_orders(restaurant_id, imported_part_payment) 
WHERE imported_part_payment = TRUE;

-- Add comment
COMMENT ON COLUMN pos_orders.imported_part_payment IS 'Flag to indicate if this order was imported with part payment type from CSV';
