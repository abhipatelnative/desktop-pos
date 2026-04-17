-- Migration: Create property_bookings table
-- Created: 2024-01-01

CREATE TABLE public.property_bookings (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    
    -- Link to leads (optional)
    lead_id uuid NULL,
    
    -- Customer Info (for direct bookings if no lead_id)
    customer_name varchar(255) NOT NULL,
    customer_email varchar(255) NULL,
    customer_contact varchar(20) NULL,
    customer_whatsapp varchar(20) NULL,
    customer_address text NULL,
    
    -- Property Info
    property_name varchar(255) NOT NULL,
    check_in_date date NOT NULL,
    check_out_date date NULL,
    check_in_time time NULL,
    check_out_time time NULL,
    rate numeric(12,2) NOT NULL DEFAULT 0.00,
    
    -- Backup JSON from lead.properties
    property_json jsonb NULL,
    
    -- Booking Status
    status varchar(50) NOT NULL DEFAULT 'booked',
    
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    
    CONSTRAINT property_bookings_pkey PRIMARY KEY (id),
    CONSTRAINT fk_property_bookings_lead FOREIGN KEY (lead_id)
      REFERENCES public.leads (id) ON DELETE SET NULL,
    CONSTRAINT property_bookings_status_check CHECK (
      status IN ('booked', 'checked_in', 'checked_out', 'cancelled')
    )
);

-- Create indexes for better performance
CREATE INDEX idx_property_bookings_lead_id ON public.property_bookings(lead_id);
CREATE INDEX idx_property_bookings_status ON public.property_bookings(status);
CREATE INDEX idx_property_bookings_check_in_date ON public.property_bookings(check_in_date);

-- Enable RLS (Row Level Security)
ALTER TABLE public.property_bookings ENABLE ROW LEVEL SECURITY;

-- Create policy for authenticated users
CREATE POLICY "Enable all operations for authenticated users" ON public.property_bookings
    FOR ALL USING (auth.role() = 'authenticated');