-- Migration: Atomic Bill Generation with INSERT
-- Date: 2026-02-06
-- 
-- SOLUTION: Move the INSERT into the RPC function (same as KOT fix)
-- This ensures bill number generation and INSERT happen in the same transaction
-- No race condition possible - completely atomic
--
-- How it works:
-- 1. RPC function generates bill number using FOR UPDATE lock on document_sequences
-- 2. RPC function INSERTS the bill
-- 3. RPC function returns the created bill
-- 4. All in ONE transaction - lock held throughout

-- Fix for PGRST203: Conflicting candidates (Overloading issues)
-- Drop existing versions to ensure we have only the latest signature
DROP FUNCTION IF EXISTS create_bill_atomic(
    UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT, TEXT,
    NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT, NUMERIC, JSONB, NUMERIC,
    NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT, UUID
);

DROP FUNCTION IF EXISTS create_bill_atomic(
    UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT, TEXT,
    NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT, NUMERIC, JSONB, NUMERIC,
    NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT, UUID, TEXT,
    NUMERIC, NUMERIC, NUMERIC, BOOLEAN, TIMESTAMP WITH TIME ZONE, TIMESTAMP WITH TIME ZONE
);


CREATE OR REPLACE FUNCTION create_bill_atomic(
    p_restaurant_id UUID,
    p_order_id UUID,
    p_customer_name TEXT DEFAULT NULL,
    p_customer_phone TEXT DEFAULT NULL,
    p_customer_email TEXT DEFAULT NULL,
    p_customer_address TEXT DEFAULT NULL,
    p_customer_gstin TEXT DEFAULT NULL,
    p_is_gst_bill BOOLEAN DEFAULT FALSE,
    p_table_number TEXT DEFAULT NULL,
    p_order_type TEXT DEFAULT NULL,
    p_subtotal NUMERIC DEFAULT 0,
    p_discount_amount NUMERIC DEFAULT 0,
    p_discount_percentage NUMERIC DEFAULT 0,
    p_discount_reason TEXT DEFAULT NULL,
    p_discount_code TEXT DEFAULT NULL,
    p_tax_amount NUMERIC DEFAULT 0,
    p_tax_breakdown JSONB DEFAULT NULL,
    p_round_off NUMERIC DEFAULT 0,
    p_total_amount NUMERIC DEFAULT 0,
    p_paid_amount NUMERIC DEFAULT 0,
    p_due_amount NUMERIC DEFAULT 0,
    p_payment_status TEXT DEFAULT 'PENDING',
    p_bill_status TEXT DEFAULT 'PRINTED',
    p_billed_by UUID DEFAULT NULL,
    p_custom_bill_number TEXT DEFAULT NULL,
    p_cgst_amount NUMERIC DEFAULT 0,
    p_sgst_amount NUMERIC DEFAULT 0,
    p_service_charge NUMERIC DEFAULT 0,
    p_is_part_payment BOOLEAN DEFAULT FALSE,
    p_custom_created_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
    p_custom_settled_at TIMESTAMP WITH TIME ZONE DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_configured_start BIGINT;
    v_prefix TEXT;
    v_padding INT;
    v_next_value BIGINT;
    v_bill_number TEXT;
    v_bill_id UUID;
    v_result JSONB;
BEGIN
    -- 1. Determine Bill Number
    IF p_custom_bill_number IS NOT NULL AND p_custom_bill_number != '' THEN
        v_bill_number := p_custom_bill_number;
    ELSE
        -- Generate sequence-based bill number
        -- Ensure sequence row exists
        INSERT INTO document_sequences (restaurant_id, type, prefix, current_value, padding)
        VALUES (p_restaurant_id, 'INVOICE', 'BILL-', 0, 4)
        ON CONFLICT (restaurant_id, type) DO NOTHING;

        -- Lock the row with FOR UPDATE
        SELECT current_value, COALESCE(prefix, 'BILL-'), COALESCE(padding, 4)
        INTO v_configured_start, v_prefix, v_padding
        FROM document_sequences
        WHERE restaurant_id = p_restaurant_id AND type = 'INVOICE'
        FOR UPDATE;

        -- Calculate next value
        v_next_value := COALESCE(v_configured_start, 0) + 1;

        -- Update sequence
        UPDATE document_sequences
        SET current_value = v_next_value,
            updated_at = NOW()
        WHERE restaurant_id = p_restaurant_id AND type = 'INVOICE';

        -- Generate bill number WITHOUT prefix (only store numeric part: 82935 instead of BILL-82935)
        v_bill_number := LPAD(v_next_value::TEXT, v_padding, '0');
    END IF;

    -- 2. INSERT the bill (still holding the lock)
    INSERT INTO pos_bills (
        restaurant_id,
        order_id,
        bill_number,
        invoice_number,
        customer_name,
        customer_phone,
        customer_email,
        customer_address,
        customer_gstin,
        is_gst_bill,
        table_number,
        order_type,
        subtotal,
        discount_amount,
        discount_percentage,
        discount_reason,
        discount_code,
        tax_amount,
        tax_breakdown,
        cgst_amount,
        sgst_amount,
        service_charge,
        round_off,
        total_amount,
        paid_amount,
        due_amount,
        payment_status,
        bill_status,
        billed_by,
        is_part_payment,
        created_at,
        settled_at,
        updated_at
    ) VALUES (
        p_restaurant_id,
        p_order_id,
        v_bill_number,
        v_bill_number,
        p_customer_name,
        p_customer_phone,
        p_customer_email,
        p_customer_address,
        p_customer_gstin,
        p_is_gst_bill,
        p_table_number,
        p_order_type,
        p_subtotal,
        p_discount_amount,
        p_discount_percentage,
        p_discount_reason,
        p_discount_code,
        p_tax_amount,
        p_tax_breakdown,
        p_cgst_amount,
        p_sgst_amount,
        p_service_charge,
        p_round_off,
        p_total_amount,
        p_paid_amount,
        p_due_amount,
        p_payment_status,
        p_bill_status,
        p_billed_by,
        p_is_part_payment,
        COALESCE(p_custom_created_at, NOW()),
        p_custom_settled_at,
        NOW()
    )
    RETURNING id INTO v_bill_id;

    -- Build result
    SELECT jsonb_build_object(
        'id', b.id,
        'bill_number', b.bill_number,
        'invoice_number', b.bill_number,
        'restaurant_id', b.restaurant_id,
        'order_id', b.order_id,
        'customer_name', b.customer_name,
        'customer_phone', b.customer_phone,
        'customer_email', b.customer_email,
        'customer_address', b.customer_address,
        'customer_gstin', b.customer_gstin,
        'is_gst_bill', b.is_gst_bill,
        'table_number', b.table_number,
        'order_type', b.order_type,
        'subtotal', b.subtotal,
        'discount_amount', b.discount_amount,
        'discount_percentage', b.discount_percentage,
        'tax_amount', b.tax_amount,
        'tax_breakdown', b.tax_breakdown,
        'cgst_amount', b.cgst_amount,
        'sgst_amount', b.sgst_amount,
        'service_charge', b.service_charge,
        'round_off', b.round_off,
        'total_amount', b.total_amount,
        'paid_amount', b.paid_amount,
        'due_amount', b.due_amount,
        'payment_status', b.payment_status,
        'bill_status', b.bill_status,
        'created_at', b.created_at
    ) INTO v_result
    FROM pos_bills b
    WHERE b.id = v_bill_id;

    -- Transaction commits here, lock released AFTER insert
    RETURN v_result;
END;
$$;

-- Grant permissions
GRANT EXECUTE ON FUNCTION create_bill_atomic(
    UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT, TEXT,
    NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT, NUMERIC, JSONB, NUMERIC,
    NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT, UUID, TEXT,
    NUMERIC, NUMERIC, NUMERIC, BOOLEAN, TIMESTAMP WITH TIME ZONE, TIMESTAMP WITH TIME ZONE
) TO authenticated, anon;
