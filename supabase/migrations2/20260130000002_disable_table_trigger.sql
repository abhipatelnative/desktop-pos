-- Migration: Disable table occupation trigger for import compatibility
-- This prevents the trigger from marking tables as OCCUPIED when importing historical orders

-- Disable the trigger that marks tables as occupied on order creation
ALTER TABLE pos_orders DISABLE TRIGGER trg_table_occupied_on_order;

-- Note: The table occupation is now handled manually in orderController.ts
-- when creating new orders through the POS (not during imports)
-- 
-- If you need to re-enable this trigger later, run:
-- ALTER TABLE pos_orders ENABLE TRIGGER trg_table_occupied_on_order;
