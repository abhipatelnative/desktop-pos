-- Migration: Add tax columns to existing property_billing table
-- Created: 2024-01-01

-- Add tax columns
ALTER TABLE public.property_billing 
ADD COLUMN tax_percentage NUMERIC(5,2) NOT NULL DEFAULT 0.00,
ADD COLUMN tax_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00;

-- Update constraint to include tax validation
ALTER TABLE public.property_billing 
DROP CONSTRAINT billing_amounts_check;

ALTER TABLE public.property_billing 
ADD CONSTRAINT billing_amounts_check CHECK (
  total_amount >= 0 AND 
  advance_amount >= 0 AND 
  paid_amount >= 0 AND 
  discount_amount >= 0 AND 
  tax_percentage >= 0 AND tax_percentage <= 100 AND
  tax_amount >= 0 AND 
  final_amount >= 0
);