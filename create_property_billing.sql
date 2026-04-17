-- Migration: Create property_billing table
-- Created: 2024-01-01

-- Create property_billing table
CREATE TABLE public.property_billing (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES property_bookings(id) ON DELETE CASCADE,
  
  -- Core Amounts
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  advance_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  paid_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  tax_percentage NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  tax_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  final_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  
  -- Status & Notes
  payment_status VARCHAR(20) NOT NULL DEFAULT 'unpaid',
  notes TEXT,
  
  -- Audit
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  -- Constraints
  CONSTRAINT billing_payment_status_check CHECK (
    payment_status IN ('unpaid', 'partial', 'paid')
  ),
  CONSTRAINT billing_amounts_check CHECK (
    total_amount >= 0 AND 
    advance_amount >= 0 AND 
    paid_amount >= 0 AND 
    discount_amount >= 0 AND 
    tax_percentage >= 0 AND tax_percentage <= 100 AND
    tax_amount >= 0 AND 
    final_amount >= 0
  )
);

-- Indexes
CREATE INDEX idx_billing_booking_id ON property_billing(booking_id);
CREATE INDEX idx_billing_payment_status ON property_billing(payment_status);

-- Enable RLS
ALTER TABLE public.property_billing ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Enable read access for all users" ON public.property_billing
    FOR SELECT USING (true);

CREATE POLICY "Enable insert for authenticated users only" ON public.property_billing
    FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Enable update for authenticated users only" ON public.property_billing
    FOR UPDATE USING (auth.role() = 'authenticated');

CREATE POLICY "Enable delete for authenticated users only" ON public.property_billing
    FOR DELETE USING (auth.role() = 'authenticated');

-- Add trigger for updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_property_billing_updated_at 
    BEFORE UPDATE ON public.property_billing 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();