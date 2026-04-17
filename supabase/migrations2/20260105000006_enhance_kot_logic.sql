-- =====================================================
-- Migration: Enhance KOT Logic and Sequence
-- Created: 2026-01-05
-- Description: Allow mixed-department KOTs and update atomic sequence generation.
-- =====================================================

-- 1. Make department_id nullable in kot_tickets to allow combined KOTs
ALTER TABLE public.kot_tickets ALTER COLUMN department_id DROP NOT NULL;

-- 2. Update get_next_sequence to handle KOT prefix
CREATE OR REPLACE FUNCTION public.get_next_sequence(
    p_restaurant_id UUID,
    p_type VARCHAR
)
RETURNS VARCHAR AS $$
DECLARE
    v_seq_record RECORD;
    v_next_val BIGINT;
    v_formatted VARCHAR;
    v_default_prefix VARCHAR;
BEGIN
    -- Determine default prefix
    IF p_type = 'INVOICE' THEN
        v_default_prefix := 'INV-';
    ELSIF p_type = 'KOT' THEN
        v_default_prefix := 'KOT-';
    ELSE
        v_default_prefix := 'DOC-';
    END IF;

    -- Try to find existing sequence
    SELECT * INTO v_seq_record 
    FROM public.document_sequences 
    WHERE restaurant_id = p_restaurant_id AND type = p_type
    FOR UPDATE; -- Lock the row

    -- If not found, create it (Initialize)
    IF NOT FOUND THEN
        INSERT INTO public.document_sequences (restaurant_id, type, prefix, current_value, padding)
        VALUES (p_restaurant_id, p_type, v_default_prefix, 0, 4)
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
