-- Enforce restaurant_tables status behavior to AVAILABLE/OCCUPIED only in payment flow

-- Replace payment trigger function so paid bills free the table to AVAILABLE
CREATE OR REPLACE FUNCTION public.update_table_on_bill_paid()
RETURNS TRIGGER AS $$
DECLARE
    v_table_id UUID;
    v_remaining_unpaid_bills INTEGER;
BEGIN
    IF NEW.payment_status = 'PAID' AND (OLD.payment_status IS NULL OR OLD.payment_status != 'PAID') THEN
        SELECT COUNT(*) INTO v_remaining_unpaid_bills
        FROM public.pos_bills
        WHERE order_id = NEW.order_id
          AND payment_status != 'PAID'
          AND id != NEW.id;

        IF v_remaining_unpaid_bills = 0 THEN
            SELECT table_id INTO v_table_id FROM public.pos_orders WHERE id = NEW.order_id;
            IF v_table_id IS NOT NULL THEN
                UPDATE public.restaurant_tables
                SET
                    status = 'AVAILABLE',
                    current_order_id = NULL,
                    occupied_at = NULL,
                    current_covers = 0
                WHERE id = v_table_id;

                UPDATE public.pos_orders
                SET
                    status = 'COMPLETED',
                    completed_at = CURRENT_TIMESTAMP
                WHERE id = NEW.order_id;
            END IF;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Cleanup existing invalid statuses to AVAILABLE to keep only AVAILABLE/OCCUPIED operationally
UPDATE public.restaurant_tables
SET
    status = 'AVAILABLE',
    current_order_id = NULL,
    occupied_at = NULL,
    current_covers = 0
WHERE status NOT IN ('AVAILABLE', 'OCCUPIED');
