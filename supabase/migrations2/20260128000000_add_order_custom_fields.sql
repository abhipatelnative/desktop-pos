-- Add new fields to pos_orders table
ALTER TABLE pos_orders 
ADD COLUMN IF NOT EXISTS birthday DATE,
ADD COLUMN IF NOT EXISTS anniversary DATE,
ADD COLUMN IF NOT EXISTS locality TEXT,
ADD COLUMN IF NOT EXISTS number_of_person INTEGER DEFAULT 1;

-- Add comments for documentation
COMMENT ON COLUMN pos_orders.birthday IS 'Customer birthday';
COMMENT ON COLUMN pos_orders.anniversary IS 'Customer wedding anniversary';
COMMENT ON COLUMN pos_orders.locality IS 'Customer locality/area';
COMMENT ON COLUMN pos_orders.number_of_person IS 'Number of people/covers for the order';
