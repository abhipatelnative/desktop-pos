-- Migration: Add customer_id to property_bookings table
-- Created: 2025-01-25

-- Add customer_id column to property_bookings
ALTER TABLE public.property_bookings 
ADD COLUMN customer_id uuid NULL;

-- Add foreign key constraint
ALTER TABLE public.property_bookings 
ADD CONSTRAINT fk_property_bookings_customer 
FOREIGN KEY (customer_id) REFERENCES public.customers (id) ON DELETE SET NULL;

-- Create index for better performance
CREATE INDEX idx_property_bookings_customer_id ON public.property_bookings(customer_id);