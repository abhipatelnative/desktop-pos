-- Add pricing fields to properties_admin table
ALTER TABLE public.properties_admin 
ADD COLUMN original_price DECIMAL(10,2) NULL,
ADD COLUMN discount DECIMAL(5,2) NULL DEFAULT 0.00,
ADD COLUMN final_price DECIMAL(10,2) NULL;

-- Add check constraint for discount percentage (0-100)
ALTER TABLE public.properties_admin 
ADD CONSTRAINT properties_admin_discount_check 
CHECK (discount >= 0 AND discount <= 100);

-- Add comment for clarity
COMMENT ON COLUMN public.properties_admin.original_price IS 'Original price before discount';
COMMENT ON COLUMN public.properties_admin.discount IS 'Discount percentage (0-100)';
COMMENT ON COLUMN public.properties_admin.final_price IS 'Final price after discount';