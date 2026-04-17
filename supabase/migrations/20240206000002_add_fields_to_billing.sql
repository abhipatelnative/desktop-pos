-- Add company_name and gst_no to billing tables for historical records
ALTER TABLE public.property_billing 
ADD COLUMN IF NOT EXISTS company_name character varying(255) null,
ADD COLUMN IF NOT EXISTS gst_no character varying(20) null;

ALTER TABLE public.room_billing 
ADD COLUMN IF NOT EXISTS company_name character varying(255) null,
ADD COLUMN IF NOT EXISTS gst_no character varying(20) null;

-- Add index for performance
CREATE INDEX IF NOT EXISTS idx_property_billing_company_name ON public.property_billing(company_name);
CREATE INDEX IF NOT EXISTS idx_room_billing_company_name ON public.room_billing(company_name);
