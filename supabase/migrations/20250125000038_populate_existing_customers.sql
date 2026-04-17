-- Migration: Populate customers from existing property_bookings
-- Created: 2025-01-25

-- Create customers from existing bookings (avoiding duplicates)
INSERT INTO public.customers (name, email, contact, whatsapp, address)
SELECT DISTINCT 
    customer_name as name,
    NULLIF(customer_email, '') as email,
    NULLIF(customer_contact, '') as contact,
    NULLIF(customer_whatsapp, '') as whatsapp,
    NULLIF(customer_address, '') as address
FROM public.property_bookings
WHERE customer_name IS NOT NULL
ON CONFLICT DO NOTHING;

-- Update property_bookings with customer_id
UPDATE public.property_bookings 
SET customer_id = c.id
FROM public.customers c
WHERE (
    (property_bookings.customer_email IS NOT NULL AND property_bookings.customer_email = c.email)
    OR 
    (property_bookings.customer_contact IS NOT NULL AND property_bookings.customer_contact = c.contact)
    OR
    (property_bookings.customer_name = c.name AND 
     COALESCE(property_bookings.customer_email, '') = COALESCE(c.email, '') AND
     COALESCE(property_bookings.customer_contact, '') = COALESCE(c.contact, ''))
);