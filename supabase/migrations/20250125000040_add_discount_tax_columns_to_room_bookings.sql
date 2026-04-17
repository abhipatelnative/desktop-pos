-- Add missing discount and tax columns to room_bookings table
ALTER TABLE public.room_bookings 
ADD COLUMN discount_amount DECIMAL(10,2) DEFAULT 0,
ADD COLUMN discount_percentage DECIMAL(5,2) DEFAULT 0,
ADD COLUMN tax_percentage DECIMAL(5,2) DEFAULT 0,
ADD COLUMN total_amount DECIMAL(10,2) DEFAULT 0;

-- Add check constraints for the new columns
ALTER TABLE public.room_bookings 
ADD CONSTRAINT room_bookings_discount_amount_check CHECK (discount_amount >= 0),
ADD CONSTRAINT room_bookings_discount_percentage_check CHECK (discount_percentage >= 0 AND discount_percentage <= 100),
ADD CONSTRAINT room_bookings_tax_percentage_check CHECK (tax_percentage >= 0),
ADD CONSTRAINT room_bookings_total_amount_check CHECK (total_amount >= 0);

-- Add comments for the new columns
COMMENT ON COLUMN public.room_bookings.discount_amount IS 'Fixed discount amount in currency';
COMMENT ON COLUMN public.room_bookings.discount_percentage IS 'Discount percentage (0-100)';
COMMENT ON COLUMN public.room_bookings.tax_percentage IS 'Tax percentage applied to booking';
COMMENT ON COLUMN public.room_bookings.total_amount IS 'Final calculated total amount after discounts and taxes';