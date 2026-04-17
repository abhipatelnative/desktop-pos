-- Run this SQL in your Supabase SQL Editor to add pricing fields

-- Add pricing fields to properties_admin table
ALTER TABLE public.properties_admin 
ADD COLUMN IF NOT EXISTS original_price DECIMAL(10,2) NULL,
ADD COLUMN IF NOT EXISTS discount DECIMAL(5,2) NULL DEFAULT 0.00,
ADD COLUMN IF NOT EXISTS final_price DECIMAL(10,2) NULL;

-- Add check constraint for discount percentage (0-100)
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'properties_admin_discount_check'
    ) THEN
        ALTER TABLE public.properties_admin 
        ADD CONSTRAINT properties_admin_discount_check 
        CHECK (discount >= 0 AND discount <= 100);
    END IF;
END $$;

-- Add comments for clarity
COMMENT ON COLUMN public.properties_admin.original_price IS 'Original price before discount';
COMMENT ON COLUMN public.properties_admin.discount IS 'Discount percentage (0-100)';
COMMENT ON COLUMN public.properties_admin.final_price IS 'Final price after discount';

-- Create or replace function to automatically calculate final price
CREATE OR REPLACE FUNCTION calculate_final_price()
RETURNS TRIGGER AS $$
BEGIN
  -- Calculate final price if original price and discount are provided
  IF NEW.original_price IS NOT NULL AND NEW.discount IS NOT NULL THEN
    NEW.final_price := NEW.original_price - (NEW.original_price * NEW.discount / 100);
  ELSIF NEW.original_price IS NOT NULL AND NEW.discount IS NULL THEN
    NEW.final_price := NEW.original_price;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to automatically calculate final price
DROP TRIGGER IF EXISTS calculate_final_price_trigger ON public.properties_admin;
CREATE TRIGGER calculate_final_price_trigger
  BEFORE INSERT OR UPDATE ON public.properties_admin
  FOR EACH ROW
  EXECUTE FUNCTION calculate_final_price();

-- Verify the changes
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns 
WHERE table_name = 'properties_admin' 
AND column_name IN ('original_price', 'discount', 'final_price')
ORDER BY column_name;