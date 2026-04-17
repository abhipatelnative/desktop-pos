-- Add discount_amount column to room_bookings table
ALTER TABLE public.room_bookings 
ADD COLUMN discount_amount DECIMAL(10,2) DEFAULT 0;

-- Add comment for the new column
COMMENT ON COLUMN public.room_bookings.discount_amount IS 'Fixed discount amount in currency (alternative to percentage-based discount)';