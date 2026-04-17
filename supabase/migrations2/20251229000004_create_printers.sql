-- =====================================================
-- Migration: Create printers and department_printers tables
-- Created: 2025-12-29
-- Description: Printer configuration for KOT and bill printing
-- =====================================================

-- =====================================================
-- PRINTERS TABLE
-- =====================================================

CREATE TABLE public.printers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
    
    name VARCHAR(100) NOT NULL,
    printer_type VARCHAR(30) CHECK (printer_type IN ('THERMAL', 'DOT_MATRIX', 'INKJET', 'LASER')),
    connection_type VARCHAR(30) CHECK (connection_type IN ('USB', 'NETWORK', 'BLUETOOTH', 'WIFI')),
    
    -- Connection Details
    ip_address VARCHAR(45),
    port INTEGER DEFAULT 9100,
    mac_address VARCHAR(17),
    usb_device_path VARCHAR(255),
    
    -- Printer Settings
    paper_width INTEGER DEFAULT 80,  -- 58mm or 80mm
    dpi INTEGER DEFAULT 203,
    print_logo BOOLEAN DEFAULT true,
    print_header BOOLEAN DEFAULT true,
    print_footer BOOLEAN DEFAULT true,
    header_text TEXT,
    footer_text TEXT,
    
    -- Font Settings
    font_size VARCHAR(10) DEFAULT 'NORMAL',  -- SMALL, NORMAL, LARGE
    bold_item_names BOOLEAN DEFAULT true,
    
    -- Purpose
    is_kot_printer BOOLEAN DEFAULT false,
    is_bill_printer BOOLEAN DEFAULT false,
    is_report_printer BOOLEAN DEFAULT false,
    
    -- Status
    is_online BOOLEAN DEFAULT true,
    is_default BOOLEAN DEFAULT false,
    is_active BOOLEAN DEFAULT true,
    is_deleted BOOLEAN DEFAULT false,
    last_checked_at TIMESTAMP WITH TIME ZONE,
    last_print_at TIMESTAMP WITH TIME ZONE,
    
    -- Audit
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes
CREATE INDEX idx_printers_restaurant_id ON public.printers(restaurant_id);
CREATE INDEX idx_printers_is_kot ON public.printers(is_kot_printer) WHERE is_kot_printer = true;
CREATE INDEX idx_printers_is_bill ON public.printers(is_bill_printer) WHERE is_bill_printer = true;

-- Enable RLS
ALTER TABLE public.printers ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Authenticated users can manage printers" 
ON public.printers FOR ALL 
USING (auth.role() = 'authenticated');

-- Create trigger for updated_at
CREATE TRIGGER update_printers_updated_at
    BEFORE UPDATE ON public.printers
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE public.printers IS 'Printer configuration for KOT and bill printing';
COMMENT ON COLUMN public.printers.paper_width IS 'Paper width in mm (58 or 80 are common)';

-- =====================================================
-- DEPARTMENT_PRINTERS TABLE (Links departments to printers)
-- =====================================================

CREATE TABLE public.department_printers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    department_id UUID NOT NULL REFERENCES public.kitchen_departments(id) ON DELETE CASCADE,
    printer_id UUID NOT NULL REFERENCES public.printers(id) ON DELETE CASCADE,
    
    is_primary BOOLEAN DEFAULT false,
    print_order INTEGER DEFAULT 1,  -- Order in which printers receive KOT
    
    -- Audit
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT department_printers_unique UNIQUE(department_id, printer_id)
);

-- Create indexes
CREATE INDEX idx_department_printers_department_id ON public.department_printers(department_id);
CREATE INDEX idx_department_printers_printer_id ON public.department_printers(printer_id);

-- Enable RLS
ALTER TABLE public.department_printers ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Authenticated users can manage department_printers" 
ON public.department_printers FOR ALL 
USING (auth.role() = 'authenticated');

COMMENT ON TABLE public.department_printers IS 'Links kitchen departments to their printers for KOT routing';

-- =====================================================
-- Helper function to get printer for a department
-- =====================================================

CREATE OR REPLACE FUNCTION get_department_printer(p_department_id UUID)
RETURNS UUID AS $$
DECLARE
    v_printer_id UUID;
BEGIN
    SELECT printer_id INTO v_printer_id
    FROM public.department_printers
    WHERE department_id = p_department_id
    AND is_primary = true
    LIMIT 1;
    
    -- If no primary, get the first one
    IF v_printer_id IS NULL THEN
        SELECT printer_id INTO v_printer_id
        FROM public.department_printers
        WHERE department_id = p_department_id
        ORDER BY print_order ASC
        LIMIT 1;
    END IF;
    
    RETURN v_printer_id;
END;
$$ LANGUAGE plpgsql;
