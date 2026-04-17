-- Create a new table to track individual payment transactions for bookings
CREATE TABLE public.booking_payments (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    room_booking_id uuid REFERENCES public.room_bookings(id) ON DELETE CASCADE,
    property_booking_id uuid REFERENCES public.property_bookings(id) ON DELETE CASCADE,
    room_billing_id uuid REFERENCES public.room_billing(id) ON DELETE SET NULL,
    property_billing_id uuid REFERENCES public.property_billing(id) ON DELETE SET NULL,
    amount numeric(12, 2) NOT NULL DEFAULT 0.00,
    payment_date timestamp with time zone NOT NULL DEFAULT now(),
    payment_type character varying(50) NOT NULL, -- 'advance', 'final', 'partial', 'refund'
    payment_method character varying(50), -- 'cash', 'upi', 'bank_transfer', 'card'
    transaction_reference character varying(255), -- UTR, Receipt No, etc.
    notes text,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid REFERENCES auth.users(id),
    
    CONSTRAINT booking_payments_pkey PRIMARY KEY (id),
    CONSTRAINT booking_payments_amount_check CHECK (amount <> 0),
    CONSTRAINT booking_payments_type_check CHECK (
        payment_type IN ('advance', 'final', 'partial', 'refund')
    ),
    -- Ensure at least one booking ID is provided
    CONSTRAINT booking_id_presence_check CHECK (
        (room_booking_id IS NOT NULL) OR (property_booking_id IS NOT NULL)
    )
);

-- Add indexes for performance
CREATE INDEX idx_booking_payments_room_booking_id ON public.booking_payments(room_booking_id);
CREATE INDEX idx_booking_payments_property_booking_id ON public.booking_payments(property_booking_id);
CREATE INDEX idx_booking_payments_room_billing_id ON public.booking_payments(room_billing_id);
CREATE INDEX idx_booking_payments_property_billing_id ON public.booking_payments(property_billing_id);
CREATE INDEX idx_booking_payments_payment_date ON public.booking_payments(payment_date);

-- Enable RLS
ALTER TABLE public.booking_payments ENABLE ROW LEVEL SECURITY;

-- Add RLS policies
CREATE POLICY "Enable read access for authenticated users" ON public.booking_payments
    FOR SELECT TO authenticated USING (true);

CREATE POLICY "Enable insert access for authenticated users" ON public.booking_payments
    FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "Enable update access for authenticated users" ON public.booking_payments
    FOR UPDATE TO authenticated USING (true);

CREATE POLICY "Enable delete access for authenticated users" ON public.booking_payments
    FOR DELETE TO authenticated USING (true);

-- Add updated_at trigger
CREATE TRIGGER update_booking_payments_updated_at
    BEFORE UPDATE ON public.booking_payments
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

-- Backfill existing advance payments from room_bookings
INSERT INTO public.booking_payments (
    room_booking_id,
    amount,
    payment_date,
    payment_type,
    notes,
    created_at
)
SELECT 
    id,
    advance_amount,
    created_at,
    'advance',
    'Initial advance payment recorded at booking',
    created_at
FROM public.room_bookings
WHERE advance_amount > 0;

-- Backfill existing advance payments from property_bookings (if they had one, wait, property_bookings doesn't have advance_amount in the schema provided, but let's check room_billing/property_billing)
-- Actually, room_billing and property_billing have advance_amount and paid_amount.

-- Backfill existing advance payments from room_billing
INSERT INTO public.booking_payments (
    room_booking_id,
    room_billing_id,
    amount,
    payment_date,
    payment_type,
    notes,
    created_at
)
SELECT 
    booking_id,
    id,
    advance_amount,
    created_at,
    'advance',
    'Advance payment recorded in billing',
    created_at
FROM public.room_billing
WHERE advance_amount > 0 
-- Avoid duplicate if already backfilled from room_bookings
AND NOT EXISTS (
    SELECT 1 FROM public.booking_payments 
    WHERE room_booking_id = room_billing.booking_id AND amount = room_billing.advance_amount AND payment_type = 'advance'
);

-- Backfill existing advance payments from property_billing
INSERT INTO public.booking_payments (
    property_booking_id,
    property_billing_id,
    amount,
    payment_date,
    payment_type,
    notes,
    created_at
)
SELECT 
    booking_id,
    id,
    advance_amount,
    created_at,
    'advance',
    'Advance payment recorded in billing',
    created_at
FROM public.property_billing
WHERE advance_amount > 0;

-- Backfill existing paid amounts from room_billing
INSERT INTO public.booking_payments (
    room_booking_id,
    room_billing_id,
    amount,
    payment_date,
    payment_type,
    notes,
    created_at
)
SELECT 
    booking_id,
    id,
    paid_amount,
    created_at,
    'final',
    'Payment recorded in billing',
    created_at
FROM public.room_billing
WHERE paid_amount > 0;

-- Backfill existing paid amounts from property_billing
INSERT INTO public.booking_payments (
    property_booking_id,
    property_billing_id,
    amount,
    payment_date,
    payment_type,
    notes,
    created_at
)
SELECT 
    booking_id,
    id,
    paid_amount,
    created_at,
    'final',
    'Payment recorded in billing',
    created_at
FROM public.property_billing
WHERE paid_amount > 0;

-- Optional: Comments for documentation
COMMENT ON TABLE public.booking_payments IS 'Stores individual payment transaction history for room and property bookings.';
COMMENT ON COLUMN public.booking_payments.payment_type IS 'Category of payment: advance, final, partial, or refund.';
