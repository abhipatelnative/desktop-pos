-- =====================================================
-- Migration: Create Document Sequences for Invoice Numbering
-- Created: 2026-01-05
-- Description: Centralized sequence management for Invoices, KOTs, etc.
-- =====================================================

-- 1. Create document_sequences table
CREATE TABLE IF NOT EXISTS public.document_sequences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL, -- 'INVOICE', 'KOT', 'BILL'
    prefix VARCHAR(20) DEFAULT '',
    current_value BIGINT DEFAULT 0,
    padding INTEGER DEFAULT 4, -- e.g. 4 means 0001
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT document_sequences_unique UNIQUE(restaurant_id, type)
);

-- 2. RLS Policies
ALTER TABLE public.document_sequences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read sequences" 
    ON public.document_sequences FOR SELECT 
    USING (auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can update sequences" 
    ON public.document_sequences FOR UPDATE 
    USING (auth.role() = 'authenticated');

CREATE POLICY "Authenticated users can insert sequences" 
    ON public.document_sequences FOR INSERT 
    WITH CHECK (auth.role() = 'authenticated');

-- 3. Function to get next sequence (Atomic Increment)
CREATE OR REPLACE FUNCTION public.get_next_sequence(
    p_restaurant_id UUID,
    p_type VARCHAR
)
RETURNS VARCHAR AS $$
DECLARE
    v_seq_record RECORD;
    v_next_val BIGINT;
    v_formatted VARCHAR;
BEGIN
    -- Try to find existing sequence
    SELECT * INTO v_seq_record 
    FROM public.document_sequences 
    WHERE restaurant_id = p_restaurant_id AND type = p_type
    FOR UPDATE; -- Lock the row

    -- If not found, create it (Initialize)
    IF NOT FOUND THEN
        INSERT INTO public.document_sequences (restaurant_id, type, prefix, current_value, padding)
        VALUES (p_restaurant_id, p_type, CASE WHEN p_type = 'INVOICE' THEN 'INV-' ELSE 'DOC-' END, 0, 4)
        RETURNING * INTO v_seq_record;
    END IF;

    -- Increment value
    v_next_val := v_seq_record.current_value + 1;

    -- Update table
    UPDATE public.document_sequences
    SET current_value = v_next_val, updated_at = CURRENT_TIMESTAMP
    WHERE id = v_seq_record.id;

    -- Format output (Prefix + Padded Number)
    v_formatted := v_seq_record.prefix || LPAD(v_next_val::TEXT, v_seq_record.padding, '0');

    RETURN v_formatted;
END;
$$ LANGUAGE plpgsql;
