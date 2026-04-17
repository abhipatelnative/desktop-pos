-- Add invoice_number column with grouping logic based on customer_id + dates + 5min window
-- This matches the grouping logic used in RoomBookingsList.tsx

-- Step 1: Ensure invoice_number column exists (nullable initially)
ALTER TABLE public.room_billing 
ADD COLUMN IF NOT EXISTS invoice_number VARCHAR(50);

-- Step 2: Ensure sequence exists
CREATE SEQUENCE IF NOT EXISTS room_billing_invoice_number_seq;

-- Step 3: Ensure generate_room_invoice_number function exists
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

-- Step 4: Drop existing triggers and functions
DROP TRIGGER IF EXISTS assign_shared_invoice_trigger ON room_billing;
DROP TRIGGER IF EXISTS assign_invoice_number_trigger ON room_billing;
DROP TRIGGER IF EXISTS unified_invoice_number_trigger ON room_billing;
DROP FUNCTION IF EXISTS assign_shared_invoice_number();
DROP FUNCTION IF EXISTS assign_group_invoice_number();
DROP FUNCTION IF EXISTS generate_unified_invoice_number();

-- Step 5: Create function to find or generate invoice number based on grouping logic
-- Groups by: customer_id + check_in_date + check_out_date + created_at (within 5 minutes)
CREATE OR REPLACE FUNCTION assign_invoice_number_with_grouping()
RETURNS TRIGGER AS $$
DECLARE
  booking_record RECORD;
  existing_invoice VARCHAR(50);
  group_invoice VARCHAR(50);
  time_window_seconds INTEGER := 300; -- 5 minutes in seconds
BEGIN
  -- Get booking details to determine grouping
  SELECT 
    rb.customer_id,
    rb.check_in_date,
    rb.check_out_date,
    rb.created_at,
    rb.id as booking_id
  INTO booking_record
  FROM room_bookings rb
  WHERE rb.id = NEW.booking_id
  LIMIT 1;
  
  -- If booking not found, generate new invoice number
  IF booking_record IS NULL THEN
    NEW.invoice_number := generate_room_invoice_number();
    RETURN NEW;
  END IF;
  
  -- Find existing invoice number for bookings in the same group
  -- Group criteria: same customer_id, same check_in_date, same check_out_date, 
  -- and created_at within 5 minutes
  -- This checks both existing billing records and any other bookings in the group
  SELECT rb2.invoice_number INTO existing_invoice
  FROM room_billing rb2
  INNER JOIN room_bookings rb ON rb.id = rb2.booking_id
  WHERE rb2.invoice_number IS NOT NULL
    AND rb.customer_id = booking_record.customer_id
    AND rb.check_in_date = booking_record.check_in_date
    AND rb.check_out_date = booking_record.check_out_date
    AND ABS(EXTRACT(EPOCH FROM (rb.created_at - booking_record.created_at))) <= time_window_seconds
    AND rb2.id != NEW.id -- Exclude current record (if it exists)
  ORDER BY rb2.created_at ASC
  LIMIT 1;
  
  -- If found existing invoice for this group, use it
  IF existing_invoice IS NOT NULL THEN
    NEW.invoice_number := existing_invoice;
  ELSE
    -- Generate new invoice number for this group
    -- Note: For batch inserts of the same group, the first row will generate the number,
    -- and subsequent rows in the same transaction might get different numbers initially.
    -- This is handled by the backfill script which will merge them.
    NEW.invoice_number := generate_room_invoice_number();
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Step 6: Create trigger for new inserts
CREATE TRIGGER assign_invoice_number_with_grouping_trigger
  BEFORE INSERT ON room_billing
  FOR EACH ROW
  EXECUTE FUNCTION assign_invoice_number_with_grouping();

-- Step 7: Backfill existing records
-- First, reset sequence to start from 1
DO $$
DECLARE
  max_invoice_num INTEGER;
BEGIN
  -- Find max invoice number from existing records
  SELECT COALESCE(MAX(CAST(REGEXP_REPLACE(invoice_number, '[^0-9]', '', 'g') AS INTEGER)), 0)
  INTO max_invoice_num
  FROM room_billing
  WHERE invoice_number IS NOT NULL 
    AND invoice_number ~ '^INV-[0-9]+$';
  
  -- Set sequence to continue from max + 1
  IF max_invoice_num > 0 THEN
    PERFORM setval('room_billing_invoice_number_seq', max_invoice_num, true);
  ELSE
    PERFORM setval('room_billing_invoice_number_seq', 1, false);
  END IF;
END $$;

-- Step 8: Backfill invoice numbers for existing records using grouping logic
-- This also merges any duplicate invoice numbers for the same group
DO $$
DECLARE
  billing_rec RECORD;
  group_invoice VARCHAR(50);
  booking_record RECORD;
  time_window_seconds INTEGER := 300; -- 5 minutes
BEGIN
  -- Process records ordered by creation time
  FOR billing_rec IN 
    SELECT rb.id, rb.booking_id, rb.created_at, rb.invoice_number
    FROM room_billing rb
    ORDER BY rb.created_at ASC
  LOOP
    -- Get booking details
    SELECT 
      rb.customer_id,
      rb.check_in_date,
      rb.check_out_date,
      rb.created_at
    INTO booking_record
    FROM room_bookings rb
    WHERE rb.id = billing_rec.booking_id
    LIMIT 1;
    
    -- If booking not found, skip or generate new invoice
    IF booking_record IS NULL THEN
      IF billing_rec.invoice_number IS NULL THEN
        UPDATE room_billing 
        SET invoice_number = generate_room_invoice_number() 
        WHERE id = billing_rec.id;
      END IF;
      CONTINUE;
    END IF;
    
    -- Find the earliest invoice number for this group
    SELECT rb2.invoice_number INTO group_invoice
    FROM room_billing rb2
    INNER JOIN room_bookings rb ON rb.id = rb2.booking_id
    WHERE rb2.invoice_number IS NOT NULL
      AND rb.customer_id = booking_record.customer_id
      AND rb.check_in_date = booking_record.check_in_date
      AND rb.check_out_date = booking_record.check_out_date
      AND ABS(EXTRACT(EPOCH FROM (rb.created_at - booking_record.created_at))) <= time_window_seconds
      AND rb2.id != billing_rec.id
    ORDER BY rb2.created_at ASC, rb2.invoice_number ASC
    LIMIT 1;
    
    -- Assign or update invoice number
    IF group_invoice IS NOT NULL THEN
      -- Update to use the group's invoice number (merge duplicates)
      UPDATE room_billing 
      SET invoice_number = group_invoice 
      WHERE id = billing_rec.id;
    ELSIF billing_rec.invoice_number IS NULL THEN
      -- Generate new invoice number if none exists
      UPDATE room_billing 
      SET invoice_number = generate_room_invoice_number() 
      WHERE id = billing_rec.id;
    END IF;
    -- If invoice_number already exists and no group found, keep it as is
  END LOOP;
END $$;

-- Step 9: Make invoice_number NOT NULL after backfilling
DO $$
BEGIN
  -- Check if any records still have NULL invoice_number
  IF NOT EXISTS (SELECT 1 FROM public.room_billing WHERE invoice_number IS NULL) THEN
    ALTER TABLE public.room_billing 
    ALTER COLUMN invoice_number SET NOT NULL;
  END IF;
END $$;

-- Step 10: Create index for better performance
CREATE INDEX IF NOT EXISTS idx_room_billing_invoice_number 
ON public.room_billing(invoice_number);

-- Step 11: Add unique constraint if not exists (to prevent duplicates)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'room_billing_invoice_number_unique'
  ) THEN
    -- Note: We can't make it UNIQUE because groups share the same invoice number
    -- Instead, we'll rely on application logic to ensure uniqueness per group
  END IF;
END $$;

-- Step 12: Create helper function to fix duplicate invoice numbers for groups
-- This can be called after batch inserts to ensure all records in the same group have the same invoice number
CREATE OR REPLACE FUNCTION fix_group_invoice_numbers()
RETURNS INTEGER AS $$
DECLARE
  billing_rec RECORD;
  group_invoice VARCHAR(50);
  booking_record RECORD;
  time_window_seconds INTEGER := 300; -- 5 minutes
  fixed_count INTEGER := 0;
BEGIN
  -- Process all billing records to ensure groups have consistent invoice numbers
  FOR billing_rec IN 
    SELECT rb.id, rb.booking_id, rb.created_at, rb.invoice_number
    FROM room_billing rb
    ORDER BY rb.created_at ASC
  LOOP
    -- Get booking details
    SELECT 
      rb.customer_id,
      rb.check_in_date,
      rb.check_out_date,
      rb.created_at
    INTO booking_record
    FROM room_bookings rb
    WHERE rb.id = billing_rec.booking_id
    LIMIT 1;
    
    -- Skip if booking not found
    IF booking_record IS NULL THEN
      CONTINUE;
    END IF;
    
    -- Find the earliest invoice number for this group
    SELECT rb2.invoice_number INTO group_invoice
    FROM room_billing rb2
    INNER JOIN room_bookings rb ON rb.id = rb2.booking_id
    WHERE rb2.invoice_number IS NOT NULL
      AND rb.customer_id = booking_record.customer_id
      AND rb.check_in_date = booking_record.check_in_date
      AND rb.check_out_date = booking_record.check_out_date
      AND ABS(EXTRACT(EPOCH FROM (rb.created_at - booking_record.created_at))) <= time_window_seconds
      AND rb2.id != billing_rec.id
    ORDER BY rb2.created_at ASC, rb2.invoice_number ASC
    LIMIT 1;
    
    -- Update if invoice number doesn't match the group's invoice
    IF group_invoice IS NOT NULL AND billing_rec.invoice_number != group_invoice THEN
      UPDATE room_billing 
      SET invoice_number = group_invoice 
      WHERE id = billing_rec.id;
      fixed_count := fixed_count + 1;
    END IF;
  END LOOP;
  
  RETURN fixed_count;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION fix_group_invoice_numbers() IS 
'Fixes duplicate invoice numbers for bookings in the same group. Returns the number of records fixed.';

COMMENT ON COLUMN public.room_billing.invoice_number IS 
'Invoice number assigned based on grouping logic: customer_id + check_in_date + check_out_date + created_at (within 5 minutes). Same invoice number for bookings in the same group.';

