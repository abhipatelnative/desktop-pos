-- Migration: Add GST number column to customers table
-- Created: 2025-01-25
-- Description: Adds optional GST number field to customers table

-- Add gst_no column to customers table
ALTER TABLE public.customers 
ADD COLUMN IF NOT EXISTS gst_no varchar(15) NULL;

-- Create index for better search performance on GST number
CREATE INDEX IF NOT EXISTS idx_customers_gst_no ON public.customers(gst_no);

-- Add comment to column for documentation
COMMENT ON COLUMN public.customers.gst_no IS 'GST number of the customer (optional, max 15 characters)';

