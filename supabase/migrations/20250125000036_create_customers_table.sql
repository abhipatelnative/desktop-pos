-- Migration: Create customers table
-- Created: 2025-01-25

CREATE TABLE public.customers (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    
    -- Customer Information
    name varchar(255) NOT NULL,
    email varchar(255) NULL,
    contact varchar(20) NULL,
    whatsapp varchar(20) NULL,
    address text NULL,
    
    -- Metadata
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    
    CONSTRAINT customers_pkey PRIMARY KEY (id)
);

-- Create indexes for better performance
CREATE INDEX idx_customers_name ON public.customers(name);
CREATE INDEX idx_customers_email ON public.customers(email);
CREATE INDEX idx_customers_contact ON public.customers(contact);

-- Enable RLS (Row Level Security)
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;

-- Create policy for authenticated users
CREATE POLICY "Enable all operations for authenticated users" ON public.customers
    FOR ALL USING (auth.role() = 'authenticated');

-- Create trigger for updated_at
CREATE TRIGGER handle_updated_at BEFORE UPDATE ON public.customers
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();