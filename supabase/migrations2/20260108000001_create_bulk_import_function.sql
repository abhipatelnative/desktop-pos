-- =====================================================
-- Migration: Create bulk import function
-- Created: 2025-01-08
-- Description: Single function to import historical bills with all related data
-- =====================================================

CREATE OR REPLACE FUNCTION bulk_import_bill(
    p_restaurant_id UUID,
    p_bill_data JSONB,
    p_current_user_id UUID
)
RETURNS JSONB AS $$
DECLARE
    v_order_id UUID;
    v_bill_id UUID;
    v_kot_id UUID;
    v_payment_id UUID;
    v_table_id UUID;
    v_department_id UUID;
    v_order_number VARCHAR(50);
    v_kot_number VARCHAR(50);
    v_date_str VARCHAR(8);
    v_next_order_num INTEGER;
    v_next_kot_num INTEGER;
    v_item JSONB;
    v_result JSONB;
BEGIN
    -- Extract date string from created_at (YYYYMMDD format)
    v_date_str := to_char((p_bill_data->>'created_at')::timestamp, 'YYYYMMDD');
    
    -- Generate Order Number: ORD-YYYYMMDD-XXX
    SELECT COALESCE(
        MAX(CAST(split_part(order_number, '-', 3) AS INTEGER)), 0
    ) + 1 INTO v_next_order_num
    FROM pos_orders 
    WHERE restaurant_id = p_restaurant_id 
    AND order_number LIKE 'ORD-' || v_date_str || '-%';
    
    v_order_number := 'ORD-' || v_date_str || '-' || LPAD(v_next_order_num::TEXT, 3, '0');
    
    -- Generate KOT Number: KOT-YYYYMMDD-XXX
    SELECT COALESCE(
        MAX(CAST(split_part(kot_number, '-', 3) AS INTEGER)), 0
    ) + 1 INTO v_next_kot_num
    FROM kot_tickets 
    WHERE kot_number LIKE 'KOT-' || v_date_str || '-%';
    
    v_kot_number := 'KOT-' || v_date_str || '-' || LPAD(v_next_kot_num::TEXT, 3, '0');
    
    -- Find table by number
    SELECT id INTO v_table_id
    FROM restaurant_tables 
    WHERE restaurant_id = p_restaurant_id 
    AND table_number = p_bill_data->>'table_number'
    LIMIT 1;
    
    -- Get default department (Kitchen)
    SELECT id INTO v_department_id
    FROM kitchen_departments 
    WHERE restaurant_id = p_restaurant_id 
    AND LOWER(name) LIKE '%kitchen%'
    LIMIT 1;
    
    -- If no kitchen department, get first active department
    IF v_department_id IS NULL THEN
        SELECT id INTO v_department_id
        FROM kitchen_departments 
        WHERE restaurant_id = p_restaurant_id 
        AND is_active = true
        LIMIT 1;
    END IF;
    
    -- Create Order
    INSERT INTO pos_orders (
        id,
        restaurant_id,
        order_number,
        table_id,
        order_type,
        status,
        customer_name,
        customer_phone,
        subtotal,
        tax_amount,
        service_charge,
        discount_amount,
        total_amount,
        created_by,
        confirmed_by,
        served_by,
        created_at,
        completed_at,
        confirmed_at,
        served_time
    ) VALUES (
        gen_random_uuid(),
        p_restaurant_id,
        v_order_number,
        v_table_id,
        p_bill_data->>'order_type',
        'COMPLETED',
        p_bill_data->>'customer_name',
        p_bill_data->>'customer_phone',
        (p_bill_data->>'subtotal')::decimal,
        (p_bill_data->>'tax_amount')::decimal,
        (p_bill_data->>'service_charge')::decimal,
        (p_bill_data->>'discount_amount')::decimal,
        (p_bill_data->>'total_amount')::decimal,
        p_current_user_id,
        p_current_user_id,
        p_current_user_id,
        (p_bill_data->>'created_at')::timestamp,
        (p_bill_data->>'created_at')::timestamp,
        (p_bill_data->>'created_at')::timestamp,
        (p_bill_data->>'created_at')::timestamp
    ) RETURNING id INTO v_order_id;
    
    -- Create Order Items
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_bill_data->'items')
    LOOP
        -- Find existing menu item by name
        DECLARE
            v_existing_item_id UUID;
        BEGIN
            -- Try to find existing menu item by name
            SELECT id INTO v_existing_item_id
            FROM menu_items 
            WHERE restaurant_id = p_restaurant_id 
            AND LOWER(name) = LOWER(v_item->>'item_name')
            AND is_active = true
            AND is_deleted = false
            LIMIT 1;
            
            -- If no existing item found, use a default/placeholder item
            IF v_existing_item_id IS NULL THEN
                -- Get any active menu item as placeholder
                SELECT id INTO v_existing_item_id
                FROM menu_items 
                WHERE restaurant_id = p_restaurant_id 
                AND is_active = true
                AND is_deleted = false
                LIMIT 1;
            END IF;
            
            -- Insert order item with existing item_id
            INSERT INTO pos_order_items (
                order_id,
                item_id,
                item_name,
                quantity,
                unit_price,
                line_total,
                total_amount,
                department_id,
                status,
                served_at,
                created_at
            ) VALUES (
                v_order_id,
                v_existing_item_id,
                v_item->>'item_name',
                (v_item->>'quantity')::decimal,
                (v_item->>'unit_price')::decimal,
                (v_item->>'total_amount')::decimal,
                (v_item->>'total_amount')::decimal,
                v_department_id,
                'SERVED',
                (p_bill_data->>'created_at')::timestamp,
                (p_bill_data->>'created_at')::timestamp
            );
        END;
    END LOOP;
    
    -- Create Bill
    INSERT INTO pos_bills (
        id,
        restaurant_id,
        order_id,
        bill_number,
        invoice_number,
        subtotal,
        total_amount,
        payment_status,
        bill_status,
        billed_by,
        created_at
    ) VALUES (
        gen_random_uuid(),
        p_restaurant_id,
        v_order_id,
        p_bill_data->>'bill_number',
        COALESCE(p_bill_data->>'invoice_number', p_bill_data->>'bill_number'),
        (p_bill_data->>'subtotal')::decimal,
        (p_bill_data->>'total_amount')::decimal,
        'PAID',
        'SETTLED',
        p_current_user_id,
        (p_bill_data->>'created_at')::timestamp
    ) RETURNING id INTO v_bill_id;
    
    -- Create Payment
    INSERT INTO pos_payments (
        bill_id,
        restaurant_id,
        payment_method,
        amount,
        status,
        received_by,
        created_at
    ) VALUES (
        v_bill_id,
        p_restaurant_id,
        p_bill_data->>'payment_mode',
        (p_bill_data->>'paid_amount')::decimal,
        'SUCCESS',
        p_current_user_id,
        (p_bill_data->>'created_at')::timestamp
    ) RETURNING id INTO v_payment_id;
    
    -- Create KOT
    INSERT INTO kot_tickets (
        id,
        restaurant_id,
        order_id,
        department_id,
        kot_number,
        status,
        items,
        total_items,
        created_at,
        served_at
    ) VALUES (
        gen_random_uuid(),
        p_restaurant_id,
        v_order_id,
        v_department_id,
        v_kot_number,
        'SERVED',
        p_bill_data->'items',
        jsonb_array_length(p_bill_data->'items'),
        (p_bill_data->>'created_at')::timestamp,
        (p_bill_data->>'created_at')::timestamp
    ) RETURNING id INTO v_kot_id;
    
    -- Return result
    v_result := jsonb_build_object(
        'order_id', v_order_id,
        'order_number', v_order_number,
        'bill_id', v_bill_id,
        'kot_id', v_kot_id,
        'kot_number', v_kot_number,
        'cashier_id', p_current_user_id,
        'message', 'Bill imported successfully'
    );
    
    RETURN v_result;
    
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Bulk import failed: %', SQLERRM;
END;
$$ LANGUAGE plpgsql;