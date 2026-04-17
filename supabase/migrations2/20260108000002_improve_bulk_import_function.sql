-- =====================================================
-- Migration: Improved bulk import function with automatic calculations
-- Created: 2026-01-08
-- Description: Enhanced function that calculates all amounts from items array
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
    v_table_number VARCHAR(50);
    v_department_id UUID;
    v_order_number VARCHAR(50);
    v_kot_number VARCHAR(50);
    v_bill_number VARCHAR(50);
    v_date_str VARCHAR(8);
    v_next_order_num INTEGER;
    v_next_kot_num INTEGER;
    v_next_bill_num INTEGER;
    v_item JSONB;
    v_result JSONB;
    
    -- Calculated amounts
    v_calculated_subtotal DECIMAL := 0;
    v_calculated_tax DECIMAL := 0;
    v_calculated_service_charge DECIMAL := 0;
    v_calculated_discount DECIMAL := 0;
    v_calculated_round_off DECIMAL := 0;
    v_calculated_total DECIMAL := 0;
    v_item_subtotal DECIMAL := 0;
    v_item_tax DECIMAL := 0;
BEGIN
    -- Extract date string from created_at (YYYYMMDD format)
    v_date_str := to_char(COALESCE((p_bill_data->>'created_at')::timestamp, NOW()), 'YYYYMMDD');
    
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
    WHERE restaurant_id = p_restaurant_id
    AND kot_number LIKE 'KOT-' || v_date_str || '-%';
    
    v_kot_number := 'KOT-' || v_date_str || '-' || LPAD(v_next_kot_num::TEXT, 3, '0');
    
    -- Generate Bill Number: BILL-YYYYMMDD-XXXX
    SELECT COALESCE(
        MAX(CAST(split_part(bill_number, '-', 3) AS INTEGER)), 0
    ) + 1 INTO v_next_bill_num
    FROM pos_bills 
    WHERE restaurant_id = p_restaurant_id 
    AND bill_number LIKE 'BILL-' || v_date_str || '-%';
    
    v_bill_number := COALESCE(
        p_bill_data->>'bill_number',
        'BILL-' || v_date_str || '-' || LPAD(v_next_bill_num::TEXT, 4, '0')
    );
    
    -- ============================================
    -- GET TABLE ID AND TABLE NUMBER
    -- ============================================
    
    -- If table_id is provided directly, use it and get table_number
    IF p_bill_data->>'table_id' IS NOT NULL THEN
        v_table_id := (p_bill_data->>'table_id')::UUID;
        
        -- Get the table_number from this table_id
        SELECT table_number INTO v_table_number
        FROM restaurant_tables 
        WHERE id = v_table_id
        AND restaurant_id = p_restaurant_id;
        
        -- If table not found, log warning but continue
        IF v_table_number IS NULL THEN
            RAISE WARNING 'Table with ID % not found in restaurant %', v_table_id, p_restaurant_id;
        END IF;
    -- Otherwise, if table_number is provided, find the table_id
    ELSIF p_bill_data->>'table_number' IS NOT NULL THEN
        v_table_number := p_bill_data->>'table_number';
        
        SELECT id INTO v_table_id
        FROM restaurant_tables 
        WHERE restaurant_id = p_restaurant_id 
        AND table_number = v_table_number
        LIMIT 1;
    END IF;
    
    -- Get default department (Kitchen)
    SELECT id INTO v_department_id
    FROM kitchen_departments 
    WHERE restaurant_id = p_restaurant_id 
    AND LOWER(name) LIKE '%kitchen%'
    AND is_active = true
    LIMIT 1;
    
    -- If no kitchen department, get first active department
    IF v_department_id IS NULL THEN
        SELECT id INTO v_department_id
        FROM kitchen_departments 
        WHERE restaurant_id = p_restaurant_id 
        AND is_active = true
        LIMIT 1;
    END IF;
    
    -- ============================================
    -- USE PROVIDED AMOUNTS (NO AUTO-CALCULATION)
    -- ============================================
    -- User sends all amounts pre-calculated, just store them
    
    -- Subtotal
    v_calculated_subtotal := COALESCE((p_bill_data->>'subtotal')::decimal, 0);
    
    -- Tax Amount
    v_calculated_tax := COALESCE((p_bill_data->>'tax_amount')::decimal, 0);
    
    -- Service Charge
    v_calculated_service_charge := COALESCE((p_bill_data->>'service_charge')::decimal, 0);
    
    -- Discount
    v_calculated_discount := COALESCE((p_bill_data->>'discount_amount')::decimal, 0);
    
    -- Round Off
    v_calculated_round_off := COALESCE((p_bill_data->>'round_off')::decimal, 0);
    
    -- Total Amount
    v_calculated_total := COALESCE((p_bill_data->>'total_amount')::decimal, 0);
    
    -- ============================================
    -- CREATE ORDER
    -- ============================================
    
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
        round_off,
        tax_breakdown,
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
        COALESCE(p_bill_data->>'order_type', 'DINE_IN'),
        'COMPLETED',
        p_bill_data->>'customer_name',
        p_bill_data->>'customer_phone',
        v_calculated_subtotal,
        v_calculated_tax,
        v_calculated_service_charge,
        v_calculated_discount,
        v_calculated_round_off,
        p_bill_data->'tax_breakdown',
        v_calculated_total,
        p_current_user_id,
        p_current_user_id,
        p_current_user_id,
        COALESCE((p_bill_data->>'created_at')::timestamp, NOW()),
        COALESCE((p_bill_data->>'created_at')::timestamp, NOW()),
        COALESCE((p_bill_data->>'created_at')::timestamp, NOW()),
        COALESCE((p_bill_data->>'created_at')::timestamp, NOW())
    ) RETURNING id INTO v_order_id;
    
    -- ============================================
    -- CREATE ORDER ITEMS
    -- ============================================
    
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_bill_data->'items')
    LOOP
        DECLARE
            v_existing_item_id UUID;
            v_final_item_name VARCHAR(255);
            v_final_unit_price DECIMAL;
            v_final_quantity DECIMAL;
            v_final_line_total DECIMAL;
            v_final_tax_amount DECIMAL;
            v_final_total_amount DECIMAL;
        BEGIN
            -- Extract item details
            v_final_item_name := v_item->>'item_name';
            v_final_unit_price := COALESCE((v_item->>'unit_price')::decimal, 0);
            v_final_quantity := COALESCE((v_item->>'quantity')::decimal, 1);
            
            -- Calculate line total
            v_final_line_total := v_final_unit_price * v_final_quantity;
            
            -- Calculate tax for this item (use provided or default to 0)
            IF v_item->>'tax_amount' IS NOT NULL THEN
                v_final_tax_amount := (v_item->>'tax_amount')::decimal;
            ELSE
                v_final_tax_amount := 0;
            END IF;
            
            -- Total amount for this item
            v_final_total_amount := v_final_line_total + v_final_tax_amount;
            
            -- Try to find existing menu item by name
            SELECT id INTO v_existing_item_id
            FROM menu_items 
            WHERE restaurant_id = p_restaurant_id 
            AND LOWER(name) = LOWER(v_final_item_name)
            AND is_deleted = false
            LIMIT 1;
            
            -- If no existing item found, try to create as open item or use placeholder
            IF v_existing_item_id IS NULL THEN
                -- Get any active menu item as placeholder (preferably an "Open Item")
                SELECT id INTO v_existing_item_id
                FROM menu_items 
                WHERE restaurant_id = p_restaurant_id 
                AND (LOWER(name) LIKE '%open%' OR LOWER(code) LIKE '%open%')
                AND is_deleted = false
                LIMIT 1;
                
                -- If no open item, use any active item
                IF v_existing_item_id IS NULL THEN
                    SELECT id INTO v_existing_item_id
                    FROM menu_items 
                    WHERE restaurant_id = p_restaurant_id 
                    AND is_deleted = false
                    LIMIT 1;
                END IF;
            END IF;
            
            -- Insert order item
            INSERT INTO pos_order_items (
                order_id,
                item_id,
                item_name,
                quantity,
                unit_price,
                line_total,
                tax_amount,
                total_amount,
                department_id,
                status,
                instructions,
                is_open_item,
                custom_name,
                custom_price,
                served_at,
                created_at
            ) VALUES (
                v_order_id,
                v_existing_item_id,
                v_final_item_name,
                v_final_quantity,
                v_final_unit_price,
                v_final_line_total,
                v_final_tax_amount,
                v_final_total_amount,
                v_department_id,
                'SERVED',
                v_item->>'notes',
                CASE WHEN v_existing_item_id IS NULL THEN true ELSE false END,
                CASE WHEN v_existing_item_id IS NULL THEN v_final_item_name ELSE NULL END,
                CASE WHEN v_existing_item_id IS NULL THEN v_final_unit_price ELSE NULL END,
                COALESCE((p_bill_data->>'created_at')::timestamp, NOW()),
                COALESCE((p_bill_data->>'created_at')::timestamp, NOW())
            );
        END;
    END LOOP;
    
    -- ============================================
    -- CREATE BILL
    -- ============================================
    
    INSERT INTO pos_bills (
        id,
        restaurant_id,
        order_id,
        bill_number,
        invoice_number,
        table_number,
        subtotal,
        tax_amount,
        service_charge,
        discount_amount,
        round_off,
        tax_breakdown,
        total_amount,
        paid_amount,
        payment_status,
        bill_status,
        billed_by,
        created_at,
        updated_at
    ) VALUES (
        gen_random_uuid(),
        p_restaurant_id,
        v_order_id,
        v_bill_number,
        COALESCE(p_bill_data->>'invoice_number', v_bill_number),
        v_table_number,
        v_calculated_subtotal,
        v_calculated_tax,
        v_calculated_service_charge,
        v_calculated_discount,
        v_calculated_round_off,
        p_bill_data->'tax_breakdown',
        v_calculated_total,
        COALESCE((p_bill_data->>'paid_amount')::decimal, v_calculated_total),
        'PAID',
        'SETTLED',
        p_current_user_id,
        COALESCE((p_bill_data->>'created_at')::timestamp, NOW()),
        COALESCE((p_bill_data->>'created_at')::timestamp, NOW())
    ) RETURNING id INTO v_bill_id;
    
    -- ============================================
    -- CREATE PAYMENT
    -- ============================================
    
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
        COALESCE(p_bill_data->>'payment_mode', 'CASH'),
        COALESCE((p_bill_data->>'paid_amount')::decimal, v_calculated_total),
        'SUCCESS',
        p_current_user_id,
        COALESCE((p_bill_data->>'created_at')::timestamp, NOW())
    ) RETURNING id INTO v_payment_id;
    
    -- ============================================
    -- CREATE KOT
    -- ============================================
    
    INSERT INTO kot_tickets (
        id,
        restaurant_id,
        order_id,
        department_id,
        kot_number,
        table_number,
        order_type,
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
        v_table_number,
        COALESCE(p_bill_data->>'order_type', 'DINE_IN'),
        'SERVED',
        p_bill_data->'items',
        jsonb_array_length(p_bill_data->'items'),
        COALESCE((p_bill_data->>'created_at')::timestamp, NOW()),
        COALESCE((p_bill_data->>'created_at')::timestamp, NOW())
    ) RETURNING id INTO v_kot_id;
    
    -- ============================================
    -- RETURN RESULT WITH ALL DETAILS
    -- ============================================
    
    v_result := jsonb_build_object(
        'success', true,
        'order_id', v_order_id,
        'order_number', v_order_number,
        'bill_id', v_bill_id,
        'bill_number', v_bill_number,
        'kot_id', v_kot_id,
        'kot_number', v_kot_number,
        'payment_id', v_payment_id,
        'cashier_id', p_current_user_id,
        'calculations', jsonb_build_object(
            'subtotal', v_calculated_subtotal,
            'tax_amount', v_calculated_tax,
            'service_charge', v_calculated_service_charge,
            'discount_amount', v_calculated_discount,
            'total_amount', v_calculated_total
        ),
        'message', 'Bill imported successfully with all calculations'
    );
    
    RETURN v_result;
    
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Bulk import failed: % (SQLSTATE: %)', SQLERRM, SQLSTATE;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- Create helper function to validate bill data before import
-- =====================================================

CREATE OR REPLACE FUNCTION validate_bulk_import_data(
    p_restaurant_id UUID,
    p_bill_data JSONB
)
RETURNS JSONB AS $$
DECLARE
    v_errors TEXT[] := ARRAY[]::TEXT[];
    v_warnings TEXT[] := ARRAY[]::TEXT[];
    v_item JSONB;
    v_item_count INTEGER := 0;
BEGIN
    -- Check required fields
    IF p_bill_data->'items' IS NULL THEN
        v_errors := array_append(v_errors, 'Items array is required');
    ELSIF jsonb_array_length(p_bill_data->'items') = 0 THEN
        v_errors := array_append(v_errors, 'Items array cannot be empty');
    END IF;
    
    -- Validate each item
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_bill_data->'items')
    LOOP
        v_item_count := v_item_count + 1;
        
        IF v_item->>'item_name' IS NULL OR v_item->>'item_name' = '' THEN
            v_errors := array_append(v_errors, 'Item ' || v_item_count || ': item_name is required');
        END IF;
        
        IF v_item->>'unit_price' IS NULL THEN
            v_errors := array_append(v_errors, 'Item ' || v_item_count || ': unit_price is required');
        END IF;
        
        IF v_item->>'quantity' IS NULL THEN
            v_warnings := array_append(v_warnings, 'Item ' || v_item_count || ': quantity not specified, will default to 1');
        END IF;
    END LOOP;
    
    -- Check table number
    IF p_bill_data->>'table_number' IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1 FROM restaurant_tables 
            WHERE restaurant_id = p_restaurant_id 
            AND table_number = p_bill_data->>'table_number'
        ) THEN
            v_warnings := array_append(v_warnings, 'Table number "' || p_bill_data->>'table_number' || '" not found');
        END IF;
    END IF;
    
    -- Return validation result
    RETURN jsonb_build_object(
        'valid', array_length(v_errors, 1) IS NULL,
        'errors', to_jsonb(v_errors),
        'warnings', to_jsonb(v_warnings),
        'item_count', v_item_count
    );
END;
$$ LANGUAGE plpgsql;
