-- =====================================================
-- Migration: Fix GST breakdown in bulk order generation
-- Created: 2026-01-20
-- Description: Corrects the generate_bulk_orders function to properly populate tax_breakdown in both pos_orders and pos_bills.
-- =====================================================

CREATE OR REPLACE FUNCTION public.generate_bulk_orders(
    p_restaurant_name TEXT,
    p_target_total DECIMAL,
    p_avg_order_amount DECIMAL,
    p_start_date DATE,
    p_end_date DATE
)
RETURNS TABLE (
    orders_created INTEGER,
    total_amount_generated DECIMAL,
    avg_order_amount DECIMAL
) AS $$
DECLARE
    v_restaurant_id UUID;
    v_order_id UUID;
    v_bill_id UUID;
    v_order_number TEXT;
    v_bill_number TEXT;
    v_current_total DECIMAL(12,2) := 0;
    v_order_count INTEGER := 0;
    v_order_amount DECIMAL(12,2);
    v_subtotal DECIMAL(12,2);
    v_tax_amount DECIMAL(12,2);
    v_cgst DECIMAL(12,2);
    v_sgst DECIMAL(12,2);
    v_service_charge DECIMAL(12,2);
    v_round_off DECIMAL(12,2);
    v_order_date TIMESTAMP WITH TIME ZONE;
    v_days_count INTEGER;
    v_current_day INTEGER;
    v_order_number_seq INTEGER := 0;
    v_bill_number_seq INTEGER := 0;
    v_payment_method TEXT := 'CASH';  -- ALWAYS CASH for Tax Management compatibility
    v_items_jsonb JSONB;             -- Stores items for this order
    v_tax_breakdown_final JSONB;    -- Stores tax breakdown
    v_order_types TEXT[] := ARRAY['DINE_IN', 'TAKEAWAY', 'DINE_IN', 'DINE_IN']; -- More dine-in
    v_order_type TEXT;
    v_customer_names TEXT[] := ARRAY['Rahul Sharma', 'Priya Patel', 'Amit Kumar', 'Neha Singh', 'Vikram Mehta', 'Anjali Gupta', 'Rajesh Verma', 'Pooja Reddy', 'Suresh Nair', 'Kavita Joshi'];
    v_menu_item_ids UUID[];
    v_menu_item_names TEXT[];
    v_menu_item_prices DECIMAL[];
    v_item_count INTEGER;
    v_random_idx INTEGER;
    v_item_qty INTEGER;
    v_item_price DECIMAL;
    v_item_name TEXT;
    v_item_id UUID;
    v_line_total DECIMAL;
    v_run_prefix TEXT; -- Unique prefix for this run to avoid collisions
    i INTEGER;
BEGIN
    -- Generate a unique prefix for this run (3 random digits)
    v_run_prefix := LPAD(floor(random() * 999)::TEXT, 3, '0');
    
    -- =====================================================
    -- STEP 1: Get restaurant ID
    -- =====================================================
    SELECT id INTO v_restaurant_id 
    FROM public.restaurants 
    WHERE name = p_restaurant_name 
    AND is_deleted = false
    LIMIT 1;
    
    IF v_restaurant_id IS NULL THEN
        RAISE EXCEPTION 'Restaurant with name "%" not found', p_restaurant_name;
    END IF;
    
    -- =====================================================
    -- STEP 2: Get menu items for this restaurant
    -- =====================================================
    SELECT 
        array_agg(id),
        array_agg(name),
        array_agg(base_price)
    INTO v_menu_item_ids, v_menu_item_names, v_menu_item_prices
    FROM public.menu_items
    WHERE restaurant_id = v_restaurant_id 
    AND is_available = true
    AND is_deleted = false;
    
    IF v_menu_item_ids IS NULL OR array_length(v_menu_item_ids, 1) = 0 THEN
        RAISE EXCEPTION 'No menu items found for restaurant "%"', p_restaurant_name;
    END IF;
    
    -- Calculate number of days
    v_days_count := (p_end_date - p_start_date) + 1;
    
    -- =====================================================
    -- STEP 3: Generate orders until target is reached
    -- =====================================================
    WHILE v_current_total < p_target_total LOOP
        -- Random order amount with variance
        v_order_amount := p_avg_order_amount * (0.7 + (random() * 0.6));
        
        -- Don't exceed target
        IF v_current_total + v_order_amount > p_target_total THEN
            v_order_amount := p_target_total - v_current_total;
            IF v_order_amount < 50 THEN EXIT; END IF;
        END IF;
        
        -- Generate random items
        v_subtotal := 0;
        v_item_count := 2 + floor(random() * 4)::INTEGER; 
        
        v_current_day := floor(random() * v_days_count)::INTEGER;
        v_order_date := (p_start_date::date + v_current_day * INTERVAL '1 day')::timestamp with time zone 
                        + (floor(random() * 12) + 10) * INTERVAL '1 hour'
                        + floor(random() * 60) * INTERVAL '1 minute';
        
        v_order_number_seq := v_order_number_seq + 1;
        v_order_number := 'ORD-' || to_char(v_order_date, 'YYYYMMDD') || '-' || v_run_prefix || '-' || LPAD(v_order_number_seq::TEXT, 4, '0');
        v_order_type := v_order_types[1 + floor(random() * array_length(v_order_types, 1))::INTEGER];
        
        v_order_id := gen_random_uuid();
        v_items_jsonb := '[]'::jsonb;
        
        FOR i IN 1..v_item_count LOOP
            v_random_idx := LEAST(1 + floor(random() * array_length(v_menu_item_ids, 1))::INTEGER, array_length(v_menu_item_ids, 1));
            v_item_id := v_menu_item_ids[v_random_idx];
            v_item_name := v_menu_item_names[v_random_idx];
            v_item_price := COALESCE(v_menu_item_prices[v_random_idx], 200);
            v_item_qty := 1 + floor(random() * 5)::INTEGER;
            v_line_total := v_item_price * v_item_qty;
            v_subtotal := v_subtotal + v_line_total;
            
            v_items_jsonb := v_items_jsonb || jsonb_build_object(
                'item_id', v_item_id,
                'item_name', v_item_name,
                'quantity', v_item_qty,
                'unit_price', v_item_price,
                'line_total', v_line_total
            );
        END LOOP;

        -- Calculations (5% total GST to match sample 2.5% + 2.5%)
        v_tax_amount := ROUND(v_subtotal * 0.05, 2);
        v_cgst := ROUND(v_tax_amount / 2, 2);
        v_sgst := v_tax_amount - v_cgst;
        v_service_charge := ROUND(v_subtotal * 0.05, 2);
        v_order_amount := v_subtotal + v_tax_amount + v_service_charge;
        v_round_off := ROUND(v_order_amount) - v_order_amount;
        v_order_amount := ROUND(v_order_amount);
        
        -- Build CORRECT tax breakdown
        v_tax_breakdown_final := jsonb_build_array(
            jsonb_build_object('id', 'tax_' || floor(extract(epoch from v_order_date))::text || '1', 'title', 'CGST', 'tax_type', 'FORWARD', 'type', 'PERCENTAGE', 'rate', 2.5, 'amount', v_cgst),
            jsonb_build_object('id', 'tax_' || floor(extract(epoch from v_order_date))::text || '2', 'title', 'SGST', 'tax_type', 'FORWARD', 'type', 'PERCENTAGE', 'rate', 2.5, 'amount', v_sgst)
        );

        -- Insert Order
        INSERT INTO public.pos_orders (
            id, restaurant_id, order_number, order_type, order_source,
            customer_name, customer_phone, status, subtotal, tax_amount,
            tax_breakdown, cgst_amount, sgst_amount, service_charge,
            round_off, total_amount, order_time, confirmed_at, served_time,
            completed_at, created_at, updated_at
        ) VALUES (
            v_order_id, v_restaurant_id, v_order_number, v_order_type, 'POS',
            v_customer_names[1 + floor(random() * array_length(v_customer_names, 1))::INTEGER],
            '98' || LPAD((floor(random() * 100000000)::BIGINT)::TEXT, 8, '0'),
            'COMPLETED', v_subtotal, v_tax_amount, v_tax_breakdown_final, v_cgst, v_sgst, 
            v_service_charge, v_round_off, v_order_amount, v_order_date,
            v_order_date + INTERVAL '1 minute', v_order_date + INTERVAL '20 minutes',
            v_order_date + INTERVAL '45 minutes', v_order_date, v_order_date + INTERVAL '45 minutes'
        );

        -- Insert Order Items
        FOR i IN 0..jsonb_array_length(v_items_jsonb) - 1 LOOP
            v_item_id := (v_items_jsonb->i->>'item_id')::UUID;
            v_item_name := v_items_jsonb->i->>'item_name';
            v_item_qty := (v_items_jsonb->i->>'quantity')::INTEGER;
            v_item_price := (v_items_jsonb->i->>'unit_price')::DECIMAL;
            v_line_total := (v_items_jsonb->i->>'line_total')::DECIMAL;

            INSERT INTO public.pos_order_items (
                order_id, item_id, item_name, quantity, unit_price, line_total, 
                total_amount, tax_amount, status, created_at
            ) VALUES (
                v_order_id, v_item_id, v_item_name, v_item_qty, v_item_price, v_line_total,
                v_line_total * 1.05, v_line_total * 0.05, 'SERVED', v_order_date
            );
        END LOOP;
        
        -- Insert Bill
        v_bill_number_seq := v_bill_number_seq + 1;
        v_bill_number := 'INV-' || to_char(v_order_date, 'YYYYMMDD') || '-' || v_run_prefix || '-' || LPAD(v_bill_number_seq::TEXT, 4, '0');
        
        INSERT INTO public.pos_bills (
            id, restaurant_id, order_id, bill_number, invoice_number,
            customer_name, order_type, subtotal, tax_amount, tax_breakdown,
            cgst_amount, sgst_amount, service_charge, round_off, total_amount,
            paid_amount, due_amount, payment_status, bill_status, settled_at,
            created_at, updated_at
        ) VALUES (
            gen_random_uuid(), v_restaurant_id, v_order_id, v_bill_number, v_bill_number,
            v_customer_names[1 + floor(random() * array_length(v_customer_names, 1))::INTEGER],
            v_order_type, v_subtotal, v_tax_amount, v_tax_breakdown_final, -- FIXED HERE
            v_cgst, v_sgst, v_service_charge, v_round_off, v_order_amount,
            v_order_amount, 0, 'PAID', 'SETTLED', v_order_date + INTERVAL '45 minutes',
            v_order_date, v_order_date + INTERVAL '45 minutes'
        ) RETURNING id INTO v_bill_id;
        
        -- Insert Payment
        INSERT INTO public.pos_payments (
            bill_id, restaurant_id, payment_method, amount, customer_paid,
            return_to_customer, status, created_at
        ) VALUES (
            v_bill_id, v_restaurant_id, v_payment_method, v_order_amount,
            CASE WHEN v_payment_method = 'CASH' THEN CEIL(v_order_amount / 100) * 100 ELSE v_order_amount END,
            CASE WHEN v_payment_method = 'CASH' THEN CEIL(v_order_amount / 100) * 100 - v_order_amount ELSE 0 END,
            'SUCCESS', v_order_date + INTERVAL '45 minutes'
        );
        
        v_current_total := v_current_total + v_order_amount;
        v_order_count := v_order_count + 1;
    END LOOP;
    
    orders_created := v_order_count;
    total_amount_generated := v_current_total;
    avg_order_amount := CASE WHEN v_order_count > 0 THEN v_current_total / v_order_count ELSE 0 END;
    
    RETURN NEXT;
END;
$$ LANGUAGE plpgsql;
