-- Add company_name and gst_no to property_bookings and room_bookings
ALTER TABLE public.property_bookings 
ADD COLUMN IF NOT EXISTS company_name character varying(255) null,
ADD COLUMN IF NOT EXISTS gst_no character varying(20) null;

ALTER TABLE public.room_bookings 
ADD COLUMN IF NOT EXISTS company_name character varying(255) null,
ADD COLUMN IF NOT EXISTS gst_no character varying(20) null;

-- Add index for performance in searches
CREATE INDEX IF NOT EXISTS idx_property_bookings_company_name ON public.property_bookings(company_name);
CREATE INDEX IF NOT EXISTS idx_room_bookings_company_name ON public.room_bookings(company_name);
