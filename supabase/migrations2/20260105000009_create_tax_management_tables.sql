-- =====================================================
-- Migration: Create Tax Management Tables
-- Created: 2026-01-05
-- Description: Tables for tax reduction/management module
-- WARNING: This module involves tax manipulation which may be illegal
-- =====================================================

-- TAX_REDUCTION_SESSIONS TABLE
-- Stores each tax reduction operation session
CREATE TABLE public.tax_reduction_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Session Identity
    session_number VARCHAR(50) NOT NULL UNIQUE,
    month INTEGER NOT NULL CHECK (month >= 1 AND month <= 12),
    year INTEGER NOT NULL CHECK (year >= 2020 AND year <= 2100),
    
    -- Scope
    restaurant_ids UUID[] NOT NULL,
    
    -- Target & Results
    target_reduction_amount DECIMAL(12,2) NOT NULL CHECK (target_reduction_amount > 0),
    actual_reduction_amount DECIMAL(12,2) DEFAULT 0.00,
    original_total_gst DECIMAL(12,2) DEFAULT 0.00,
    modified_total_gst DECIMAL(12,2) DEFAULT 0.00,
    
    -- Statistics
    total_orders_modified INTEGER DEFAULT 0,
    total_items_removed INTEGER DEFAULT 0,
    total_discounts_applied INTEGER DEFAULT 0,
    
    -- Strategy
    strategy VARCHAR(30) NOT NULL CHECK (strategy IN ('ITEM_REMOVAL', 'DISCOUNT', 'COMBINED')),
    
    -- Status
    status VARCHAR(30) DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'FAILED', 'ROLLED_BACK')),
    
    -- Audit
    created_by UUID NOT NULL REFERENCES public.users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    rolled_back_at TIMESTAMP WITH TIME ZONE,
    
    -- Notes
    notes TEXT,
    error_message TEXT
);

-- Create indexes for tax_reduction_sessions
CREATE INDEX idx_tax_reduction_sessions_month_year ON public.tax_reduction_sessions(month, year);
CREATE INDEX idx_tax_reduction_sessions_status ON public.tax_reduction_sessions(status);
CREATE INDEX idx_tax_reduction_sessions_created_by ON public.tax_reduction_sessions(created_by);
CREATE INDEX idx_tax_reduction_sessions_created_at ON public.tax_reduction_sessions(created_at DESC);

-- Enable RLS
ALTER TABLE public.tax_reduction_sessions ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Authenticated users can manage tax_reduction_sessions" 
ON public.tax_reduction_sessions FOR ALL 
USING (auth.role() = 'authenticated');

-- Add comment
COMMENT ON TABLE public.tax_reduction_sessions IS 'Stores tax reduction operation sessions - WARNING: May involve illegal tax manipulation';


-- TAX_REDUCTION_MODIFICATIONS TABLE
-- Stores individual order modifications
CREATE TABLE public.tax_reduction_modifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Session Link
    session_id UUID NOT NULL REFERENCES public.tax_reduction_sessions(id) ON DELETE CASCADE,
    
    -- Order Link
    order_id UUID NOT NULL REFERENCES public.pos_orders(id) ON DELETE CASCADE,
    restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    
    -- Original Values (snapshot before modification)
    original_subtotal DECIMAL(12,2) NOT NULL,
    original_tax_amount DECIMAL(12,2) NOT NULL,
    original_discount_amount DECIMAL(12,2) DEFAULT 0.00,
    original_total_amount DECIMAL(12,2) NOT NULL,
    original_items JSONB NOT NULL,
    original_tax_breakdown JSONB DEFAULT '[]'::jsonb,
    
    -- Modified Values (after modification)
    modified_subtotal DECIMAL(12,2) NOT NULL,
    modified_tax_amount DECIMAL(12,2) NOT NULL,
    modified_discount_amount DECIMAL(12,2) DEFAULT 0.00,
    modified_total_amount DECIMAL(12,2) NOT NULL,
    modified_items JSONB NOT NULL,
    modified_tax_breakdown JSONB DEFAULT '[]'::jsonb,
    
    -- Modification Details
    modification_type VARCHAR(30) NOT NULL CHECK (modification_type IN ('ITEM_REMOVAL', 'DISCOUNT_ADDED', 'COMBINED')),
    items_removed JSONB DEFAULT '[]'::jsonb,
    discount_applied DECIMAL(12,2) DEFAULT 0.00,
    discount_percentage DECIMAL(5,2) DEFAULT 0.00,
    
    -- Calculated Reduction
    tax_reduction_amount DECIMAL(12,2) NOT NULL,
    
    -- Audit
    modified_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    modified_by UUID NOT NULL REFERENCES public.users(id),
    
    -- Rollback
    is_rolled_back BOOLEAN DEFAULT false,
    rolled_back_at TIMESTAMP WITH TIME ZONE,
    rolled_back_by UUID REFERENCES public.users(id)
);

-- Create indexes for tax_reduction_modifications
CREATE INDEX idx_tax_reduction_modifications_session_id ON public.tax_reduction_modifications(session_id);
CREATE INDEX idx_tax_reduction_modifications_order_id ON public.tax_reduction_modifications(order_id);
CREATE INDEX idx_tax_reduction_modifications_restaurant_id ON public.tax_reduction_modifications(restaurant_id);
CREATE INDEX idx_tax_reduction_modifications_modified_at ON public.tax_reduction_modifications(modified_at DESC);
CREATE INDEX idx_tax_reduction_modifications_is_rolled_back ON public.tax_reduction_modifications(is_rolled_back);

-- Enable RLS
ALTER TABLE public.tax_reduction_modifications ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Authenticated users can manage tax_reduction_modifications" 
ON public.tax_reduction_modifications FOR ALL 
USING (auth.role() = 'authenticated');

-- Add comment
COMMENT ON TABLE public.tax_reduction_modifications IS 'Stores individual order modifications for tax reduction - Complete audit trail';

-- Add comments to important columns
COMMENT ON COLUMN public.tax_reduction_modifications.original_items IS 'Snapshot of all order items before modification';
COMMENT ON COLUMN public.tax_reduction_modifications.modified_items IS 'Snapshot of all order items after modification';
COMMENT ON COLUMN public.tax_reduction_modifications.items_removed IS 'Array of item IDs that were voided/removed';
COMMENT ON COLUMN public.tax_reduction_modifications.tax_reduction_amount IS 'Amount of tax saved from this modification';

