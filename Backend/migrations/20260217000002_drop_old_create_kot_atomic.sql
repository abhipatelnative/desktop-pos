-- Drop the old 8-parameter version of create_kot_atomic to resolve ambiguity
DROP FUNCTION IF EXISTS public.create_kot_atomic(
    p_restaurant_id UUID,
    p_order_id UUID,
    p_department_id UUID,
    p_printer_id UUID,
    p_items JSONB,
    p_status TEXT,
    p_custom_date DATE,
    p_created_by UUID
);
