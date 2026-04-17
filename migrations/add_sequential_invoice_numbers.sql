-- Migration: Add sequential invoice numbers to room_billing table
-- This migration adds sequential invoice number functionality with group support

-- Step 1: Add invoice_number column (nullable initially for existing records)
ALTER TABLE public.room_billing 
ADD COLUMN IF NOT EXISTS invoice_number VARCHAR(50) UNIQUE;

-- Step 2: Add group_invoice_number for group bookings (same invoice number for group)
ALTER TABLE public.room_billing 
ADD COLUMN IF NOT EXISTS group_invoice_number VARCHAR(50);

-- Step 3: Create sequence for invoice numbers
CREATE SEQUENCE IF NOT EXISTS room_billing_invoice_number_seq START WITH 1;

-- Step 4: Create function to generate next invoice number
CREATE OR REPLACE FUNCTION generate_room_invoice_number()
RETURNS VARCHAR(50) AS $$
DECLARE
  next_num INTEGER;
  invoice_no VARCHAR(50);
BEGIN
  -- Get next value from sequence
  next_num := nextval('room_billing_invoice_number_seq');
  
  -- Format as INV-000001, INV-000002, etc.
  invoice_no := 'INV-' || LPAD(next_num::TEXT, 6, '0');
  
  RETURN invoice_no;
END;
$$ LANGUAGE plpgsql;

-- Step 5: Create function to handle group invoice numbers
CREATE OR REPLACE FUNCTION assign_group_invoice_number()
RETURNS TRIGGER AS $$
DECLARE
  group_invoice VARCHAR(50);
  booking_group_id UUID;
BEGIN
  -- Try to get the booking group ID from the related booking (if column exists)
  BEGIN
    SELECT rb.booking_group_id INTO booking_group_id
    FROM room_bookings rb
    WHERE rb.id = NEW.booking_id;
  EXCEPTION
    WHEN undefined_column THEN
      booking_group_id := NULL;
  END;

  -- If this booking is part of a group
  IF booking_group_id IS NOT NULL THEN
    -- Check if any billing in this group already has a group_invoice_number
    SELECT group_invoice_number INTO group_invoice
    FROM room_billing rb_inner
    JOIN room_bookings rb_booking ON rb_inner.booking_id = rb_booking.id
    WHERE rb_booking.booking_group_id = booking_group_id
    AND rb_inner.group_invoice_number IS NOT NULL
    LIMIT 1;
    
    -- If no group invoice exists, generate one
    IF group_invoice IS NULL THEN
      group_invoice := generate_room_invoice_number();
    END IF;
    
    -- Assign the group invoice number
    NEW.group_invoice_number := group_invoice;
  END IF;
  
  -- Always assign individual invoice number if not set
  IF NEW.invoice_number IS NULL THEN
    NEW.invoice_number := generate_room_invoice_number();
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Step 6: Create trigger to auto-assign invoice numbers
DROP TRIGGER IF EXISTS assign_invoice_number_trigger ON room_billing;
CREATE TRIGGER assign_invoice_number_trigger
  BEFORE INSERT ON room_billing
  FOR EACH ROW
  EXECUTE FUNCTION assign_group_invoice_number();

-- Step 7: Backfill existing records with sequential numbers
DO $$
DECLARE
  rec RECORD;
  counter INTEGER := 1;
BEGIN
  -- Get max existing invoice number if any exist
  SELECT COALESCE(MAX(
    CAST(
      REGEXP_REPLACE(invoice_number, '[^0-9]', '', 'g') AS INTEGER
    )
  ), 0) INTO counter
  FROM public.room_billing
  WHERE invoice_number IS NOT NULL 
  AND invoice_number ~ '^INV-[0-9]+$';
  
  -- Update sequence to start after existing numbers
  IF counter > 0 THEN
    PERFORM setval('room_billing_invoice_number_seq', counter, true);
  END IF;
  
  -- Process records that don't have invoice numbers, ordered by creation date
  -- For existing records, just assign individual invoice numbers
  -- Group logic will be handled by the application layer
  FOR rec IN 
    SELECT rb.id
    FROM public.room_billing rb
    WHERE rb.invoice_number IS NULL 
    ORDER BY rb.created_at ASC
  LOOP
    -- Assign individual invoice number to each existing record
    UPDATE public.room_billing
    SET invoice_number = generate_room_invoice_number()
    WHERE id = rec.id;
  END LOOP;
END $$;

-- Step 8: Make invoice_number NOT NULL after backfilling
ALTER TABLE public.room_billing 
ALTER COLUMN invoice_number SET NOT NULL;

-- Step 9: Create indexes for faster lookups
CREATE INDEX IF NOT EXISTS idx_room_billing_invoice_number 
ON public.room_billing(invoice_number);

CREATE INDEX IF NOT EXISTS idx_room_billing_group_invoice_number 
ON public.room_billing(group_invoice_number);

-- Step 10: Add comment for documentation
COMMENT ON COLUMN public.room_billing.invoice_number IS 'Sequential invoice number for individual billing records';
COMMENT ON COLUMN public.room_billing.group_invoice_number IS 'Shared invoice number for group bookings - same for all bookings in a group';