-- Migration: Atomic KOT Generation with INSERT
-- Date: 2026-02-06
-- 
-- SOLUTION: Move the INSERT into the RPC function
-- This ensures number generation and INSERT happen in the same transaction
-- No race condition possible - completely atomic
--
-- How it works:
-- 1. RPC function generates KOT number
-- 2. RPC function INSERTS the KOT ticket
-- 3. RPC function returns the created KOT
-- 4. All in ONE transaction - lock held throughout
--
-- This is the cleanest solution - no retry logic needed!

CREATE OR REPLACE FUNCTION create_kot_atomic(
    p_restaurant_id UUID,
    p_order_id UUID,
    p_department_id UUID,
    p_printer_id UUID,
    p_items JSONB,
    p_status TEXT DEFAULT 'PENDING',
    p_custom_date DATE DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_next_sequence BIGINT;
    v_max_existing BIGINT;
    v_prefix TEXT;
    v_padding INT;
    v_date_str TEXT;
    v_kot_number TEXT;
    v_date DATE;
    v_start_of_day TIMESTAMP;
    v_end_of_day TIMESTAMP;
    v_lock_id BIGINT;
    v_kot_id UUID;
    v_result JSONB;
BEGIN
    -- Generate KOT number
    v_prefix := 'KOT-';
    v_padding := 3;
    v_date := COALESCE(p_custom_date, CURRENT_DATE);
    v_date_str := TO_CHAR(v_date, 'YYYYMMDD');
    
    -- Use transaction-level advisory lock
    v_lock_id := abs(hashtext(p_restaurant_id::text || v_date_str));
    PERFORM pg_advisory_xact_lock(v_lock_id);
    
    -- Get max existing sequence for today
    v_start_of_day := (v_date || ' 00:00:00')::TIMESTAMP;
    v_end_of_day := (v_date || ' 23:59:59')::TIMESTAMP;
    
    SELECT COALESCE(MAX(
        CASE 
            WHEN kot_number IS NOT NULL 
                AND LENGTH(SPLIT_PART(kot_number, '-', 3)) > 0 
                AND SPLIT_PART(kot_number, '-', 3) ~ '^\d+$'
            THEN CAST(SPLIT_PART(kot_number, '-', 3) AS BIGINT)
            ELSE NULL
        END
    ), 0)
    INTO v_max_existing
    FROM kot_tickets
    WHERE restaurant_id = p_restaurant_id
      AND created_at >= v_start_of_day
      AND created_at < (v_end_of_day + INTERVAL '1 second');
    
    v_next_sequence := v_max_existing + 1;
    v_kot_number := v_prefix || v_date_str || '-' || LPAD(v_next_sequence::TEXT, v_padding, '0');
    
    -- INSERT the KOT ticket (still holding the lock)
    INSERT INTO kot_tickets (
        restaurant_id,
        order_id,
        department_id,
        printer_id,
        kot_number,
        items,
        status,
        created_at,
        updated_at
    ) VALUES (
        p_restaurant_id,
        p_order_id,
        p_department_id,
        p_printer_id,
        v_kot_number,
        p_items,
        p_status,
        NOW(),
        NOW()
    )
    RETURNING id INTO v_kot_id;
    
    -- Build result
    v_result := jsonb_build_object(
        'id', v_kot_id,
        'kot_number', v_kot_number,
        'restaurant_id', p_restaurant_id,
        'order_id', p_order_id,
        'department_id', p_department_id,
        'printer_id', p_printer_id,
        'items', p_items,
        'status', p_status
    );
    
    -- Transaction commits here, lock released AFTER insert
    RETURN v_result;
END;
$$;

-- Grant permissions
GRANT EXECUTE ON FUNCTION create_kot_atomic(UUID, UUID, UUID, UUID, JSONB, TEXT, DATE) TO authenticated, anon;

-- Usage in TypeScript:
-- const { data, error } = await supabase.rpc('create_kot_atomic', {
--     p_restaurant_id: restaurantId,
--     p_order_id: orderId,
--     p_department_id: departmentId,
--     p_printer_id: printerId,
--     p_items: items,
--     p_status: 'PENDING'
-- });
-- 
-- Returns: { id, kot_number, ... }
-- No race condition possible!
