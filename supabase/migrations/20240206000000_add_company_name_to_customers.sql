-- Add company_name column to customers table
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS company_name character varying(255) null;

-- Add index for company_name
CREATE INDEX IF NOT EXISTS idx_customers_company_name ON public.customers USING btree (company_name);
