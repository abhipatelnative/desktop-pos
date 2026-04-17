-- =====================================================
-- Migration: Create pos_bills and pos_payments tables
-- Created: 2025-12-29
-- Description: Billing and payment management for POS
-- =====================================================

-- POS_BILLS TABLE
CREATE TABLE public.pos_bills (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    order_id UUID NOT NULL REFERENCES public.pos_orders(id) ON DELETE CASCADE,
    
    bill_number VARCHAR(50) NOT NULL,
    invoice_number VARCHAR(50),
    
    -- Customer Details
    customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
    customer_name VARCHAR(200),
    customer_phone VARCHAR(20),
    customer_gstin VARCHAR(50),
    
    -- Order Info
    table_number VARCHAR(20),
    order_type VARCHAR(30),
    covers INTEGER DEFAULT 1,
    
    -- Amounts
    subtotal DECIMAL(12,2) NOT NULL,
    discount_amount DECIMAL(12,2) DEFAULT 0.00,
    cgst_amount DECIMAL(12,2) DEFAULT 0.00,
    sgst_amount DECIMAL(12,2) DEFAULT 0.00,
    service_charge DECIMAL(12,2) DEFAULT 0.00,
    round_off DECIMAL(10,2) DEFAULT 0.00,
    total_amount DECIMAL(12,2) NOT NULL,
    
    -- Payment
    paid_amount DECIMAL(12,2) DEFAULT 0.00,
    due_amount DECIMAL(12,2) DEFAULT 0.00,
    payment_status VARCHAR(30) DEFAULT 'PENDING' CHECK (payment_status IN ('PENDING', 'PARTIAL', 'PAID', 'REFUNDED')),
    
    -- Print info
    is_printed BOOLEAN DEFAULT false,
    print_count INTEGER DEFAULT 0,
    
    -- Status
    bill_status VARCHAR(30) DEFAULT 'ACTIVE' CHECK (bill_status IN ('ACTIVE', 'SETTLED', 'CANCELLED', 'VOID')),
    void_reason VARCHAR(200),
    voided_by UUID REFERENCES public.users(id),
    
    -- Staff
    billed_by UUID REFERENCES public.users(id),
    settled_by UUID REFERENCES public.users(id),
    settled_at TIMESTAMP WITH TIME ZONE,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT pos_bills_number_unique UNIQUE(restaurant_id, bill_number)
);

CREATE INDEX idx_pos_bills_restaurant_id ON public.pos_bills(restaurant_id);
CREATE INDEX idx_pos_bills_order_id ON public.pos_bills(order_id);
ALTER TABLE public.pos_bills ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated users can manage pos_bills" ON public.pos_bills FOR ALL USING (auth.role() = 'authenticated');

CREATE TRIGGER update_pos_bills_updated_at BEFORE UPDATE ON public.pos_bills FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- POS_PAYMENTS TABLE
CREATE TABLE public.pos_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bill_id UUID NOT NULL REFERENCES public.pos_bills(id) ON DELETE CASCADE,
    restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    
    payment_method VARCHAR(30) NOT NULL CHECK (payment_method IN ('CASH', 'CARD', 'UPI', 'WALLET', 'BANK_TRANSFER', 'CREDIT', 'OTHER')),
    amount DECIMAL(12,2) NOT NULL,
    reference_number VARCHAR(100),
    
    -- Card/UPI details
    card_last_four VARCHAR(4),
    card_type VARCHAR(20),
    upi_transaction_id VARCHAR(100),
    
    status VARCHAR(20) DEFAULT 'SUCCESS' CHECK (status IN ('PENDING', 'SUCCESS', 'FAILED', 'REFUNDED')),
    received_by UUID REFERENCES public.users(id),
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_pos_payments_bill_id ON public.pos_payments(bill_id);
ALTER TABLE public.pos_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated users can manage pos_payments" ON public.pos_payments FOR ALL USING (auth.role() = 'authenticated');

-- Trigger: Update bill on payment
CREATE OR REPLACE FUNCTION update_bill_on_payment()
RETURNS TRIGGER AS $$
DECLARE v_total_paid DECIMAL(12,2); v_bill_total DECIMAL(12,2);
BEGIN
    SELECT COALESCE(SUM(amount), 0) INTO v_total_paid FROM public.pos_payments WHERE bill_id = NEW.bill_id AND status = 'SUCCESS';
    SELECT total_amount INTO v_bill_total FROM public.pos_bills WHERE id = NEW.bill_id;
    UPDATE public.pos_bills SET paid_amount = v_total_paid, due_amount = v_bill_total - v_total_paid,
        payment_status = CASE WHEN v_total_paid >= v_bill_total THEN 'PAID' WHEN v_total_paid > 0 THEN 'PARTIAL' ELSE 'PENDING' END
    WHERE id = NEW.bill_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_update_bill_on_payment AFTER INSERT ON public.pos_payments FOR EACH ROW EXECUTE FUNCTION update_bill_on_payment();

-- Trigger: Update table when bill is paid
CREATE OR REPLACE FUNCTION update_table_on_bill_paid()
RETURNS TRIGGER AS $$
DECLARE v_table_id UUID;
BEGIN
    IF NEW.payment_status = 'PAID' AND (OLD.payment_status IS NULL OR OLD.payment_status != 'PAID') THEN
        SELECT table_id INTO v_table_id FROM public.pos_orders WHERE id = NEW.order_id;
        IF v_table_id IS NOT NULL THEN
            UPDATE public.restaurant_tables SET status = 'CLEANING', current_order_id = NULL WHERE id = v_table_id;
            UPDATE public.pos_orders SET status = 'COMPLETED', completed_at = CURRENT_TIMESTAMP WHERE id = NEW.order_id;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_table_cleaning_on_payment AFTER UPDATE OF payment_status ON public.pos_bills FOR EACH ROW EXECUTE FUNCTION update_table_on_bill_paid();
