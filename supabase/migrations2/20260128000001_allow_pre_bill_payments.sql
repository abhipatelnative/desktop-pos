-- Migration: Allow pre-bill payments
-- Description: Make bill_id nullable in pos_payments and add order_id to link payments to orders before bill generation.

-- 1. Add order_id column
ALTER TABLE public.pos_payments
ADD COLUMN order_id UUID REFERENCES public.pos_orders(id) ON DELETE CASCADE;

CREATE INDEX idx_pos_payments_order_id ON public.pos_payments(order_id);

-- 2. Backfill order_id for existing payments
UPDATE public.pos_payments p 
SET order_id = b.order_id 
FROM public.pos_bills b 
WHERE p.bill_id = b.id 
  AND p.order_id IS NULL;

-- 3. Make bill_id nullable
ALTER TABLE public.pos_payments
ALTER COLUMN bill_id DROP NOT NULL;

-- 4. Update trigger function to handle NULL bill_id and deferred linking
CREATE OR REPLACE FUNCTION update_bill_on_payment()
RETURNS TRIGGER AS $$
DECLARE 
    v_total_paid DECIMAL(12,2); 
    v_bill_total DECIMAL(12,2);
    v_target_bill_id UUID;
BEGIN
    -- Determine which bill to update
    IF (TG_OP = 'DELETE') THEN
        v_target_bill_id := OLD.bill_id;
    ELSE
        v_target_bill_id := NEW.bill_id;
    END IF;
    
    -- If no bill is associated (pre-bill payment), do nothing yet.
    -- The status will be updated when the bill_id is eventually assigned to this payment.
    IF v_target_bill_id IS NULL THEN
        RETURN NULL; -- Return value ignored for AFTER triggers, but NULL is safe
    END IF;

    -- Calculate total paid for this specific bill (only SUCCESS status)
    SELECT COALESCE(SUM(amount), 0) INTO v_total_paid 
    FROM public.pos_payments 
    WHERE bill_id = v_target_bill_id AND status = 'SUCCESS';
    
    SELECT total_amount INTO v_bill_total 
    FROM public.pos_bills 
    WHERE id = v_target_bill_id;
    
    -- Update bill status
    UPDATE public.pos_bills 
    SET paid_amount = v_total_paid, 
        due_amount = v_bill_total - v_total_paid,
        payment_status = CASE 
            WHEN v_total_paid >= v_bill_total THEN 'PAID' 
            WHEN v_total_paid > 0 THEN 'PARTIAL' 
            ELSE 'PENDING' 
        END
    WHERE id = v_target_bill_id;
    
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- 5. Recreate trigger to ensuring it fires on UPDATE of bill_id
DROP TRIGGER IF EXISTS trg_update_bill_on_payment ON public.pos_payments;
CREATE TRIGGER trg_update_bill_on_payment 
AFTER INSERT OR UPDATE OR DELETE ON public.pos_payments 
FOR EACH ROW EXECUTE FUNCTION update_bill_on_payment();
