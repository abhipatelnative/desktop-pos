-- Migration: Add sequential invoice numbers to property_billing table
-- This migration adds sequential invoice number functionality (no grouping logic)

-- Step 1: Add invoice_number column (nullable initially for existing records)
ALTER TABLE public.property_billing 
ADD COLUMN IF NOT EXISTS invoice_number VARCHAR(50);

-- Step 2: Create sequence for invoice numbers
CREATE SEQUENCE IF NOT EXISTS property_billing_invoice_number_seq START WITH 1;

-- Step 3: Create function to generate next invoice number
CREATE OR REPLACE FUNCTION generate_property_invoice_number()
RETURNS VARCHAR(50) AS $$
DECLARE
  next_num INTEGER;
  invoice_no VARCHAR(50);
BEGIN
  -- Get next value from sequence
  next_num := nextval('property_billing_invoice_number_seq');
  
  -- Format as INV-000001, INV-000002, etc.
  invoice_no := 'INV-' || LPAD(next_num::TEXT, 6, '0');
  
  RETURN invoice_no;
END;
$$ LANGUAGE plpgsql;

-- Step 4: Create function to assign invoice number on insert
CREATE OR REPLACE FUNCTION assign_property_invoice_number()
RETURNS TRIGGER AS $$
BEGIN
  -- Only assign if invoice_number is NULL
  IF NEW.invoice_number IS NULL THEN
    NEW.invoice_number := generate_property_invoice_number();
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Step 5: Create trigger for new inserts
DROP TRIGGER IF EXISTS assign_property_invoice_number_trigger ON property_billing;
CREATE TRIGGER assign_property_invoice_number_trigger
  BEFORE INSERT ON property_billing
  FOR EACH ROW
  EXECUTE FUNCTION assign_property_invoice_number();

-- Step 6: Backfill existing records
-- First, reset sequence to start from 1
DO $$
DECLARE
  max_invoice_num INTEGER;
BEGIN
  -- Find max invoice number from existing records
  SELECT COALESCE(MAX(CAST(REGEXP_REPLACE(invoice_number, '[^0-9]', '', 'g') AS INTEGER)), 0)
  INTO max_invoice_num
  FROM property_billing
  WHERE invoice_number IS NOT NULL 
    AND invoice_number ~ '^INV-[0-9]+$';
  
  -- Set sequence to continue from max + 1
  IF max_invoice_num > 0 THEN
    PERFORM setval('property_billing_invoice_number_seq', max_invoice_num, true);
  ELSE
    PERFORM setval('property_billing_invoice_number_seq', 1, false);
  END IF;
END $$;

-- Step 7: Assign invoice numbers to existing records that don't have one
DO $$
DECLARE
  billing_rec RECORD;
BEGIN
  FOR billing_rec IN 
    SELECT id
    FROM property_billing
    WHERE invoice_number IS NULL
    ORDER BY created_at ASC
  LOOP
    UPDATE property_billing
    SET invoice_number = generate_property_invoice_number()
    WHERE id = billing_rec.id;
  END LOOP;
END $$;

-- Step 8: Make invoice_number NOT NULL after backfilling
DO $$
BEGIN
  -- Check if any records still have NULL invoice_number
  IF NOT EXISTS (SELECT 1 FROM public.property_billing WHERE invoice_number IS NULL) THEN
    ALTER TABLE public.property_billing 
    ALTER COLUMN invoice_number SET NOT NULL;
  END IF;
END $$;

-- Step 9: Create index for better performance
CREATE INDEX IF NOT EXISTS idx_property_billing_invoice_number 
ON public.property_billing(invoice_number);

-- Step 10: Add unique constraint to prevent duplicates
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'property_billing_invoice_number_unique'
  ) THEN
    ALTER TABLE public.property_billing 
    ADD CONSTRAINT property_billing_invoice_number_unique UNIQUE (invoice_number);
  END IF;
END $$;

-- Step 11: Add comment for documentation
COMMENT ON COLUMN public.property_billing.invoice_number IS 
'Sequential invoice number for property billing records. Format: INV-000001, INV-000002, etc.';

COMMENT ON FUNCTION generate_property_invoice_number() IS 
'Generates the next sequential invoice number for property billing records.';

