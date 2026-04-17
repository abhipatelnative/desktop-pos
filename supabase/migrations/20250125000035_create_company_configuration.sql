-- Create company_configuration table for storing company details and SMTP settings
CREATE TABLE IF NOT EXISTS company_configuration (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    setting_category VARCHAR(50) NOT NULL, -- 'company_details' or 'smtp_settings'
    setting_key VARCHAR(100) NOT NULL,
    setting_value TEXT,
    setting_type VARCHAR(20) DEFAULT 'text', -- 'text', 'email', 'tel', 'url', 'file', 'number', 'password'
    is_encrypted BOOLEAN DEFAULT FALSE,
    is_active BOOLEAN DEFAULT TRUE,
    display_order INTEGER DEFAULT 0,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES auth.users(id),
    updated_by UUID REFERENCES auth.users(id),
    UNIQUE(setting_category, setting_key)
);

-- Create index for faster queries
CREATE INDEX idx_company_configuration_category ON company_configuration(setting_category);
CREATE INDEX idx_company_configuration_active ON company_configuration(is_active);

-- Enable RLS
ALTER TABLE company_configuration ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Allow authenticated users to view company configuration" ON company_configuration
    FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "Allow authenticated users to insert company configuration" ON company_configuration
    FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Allow authenticated users to update company configuration" ON company_configuration
    FOR UPDATE USING (auth.role() = 'authenticated');

CREATE POLICY "Allow authenticated users to delete company configuration" ON company_configuration
    FOR DELETE USING (auth.role() = 'authenticated');

-- Create trigger for updated_at
CREATE TRIGGER update_company_configuration_updated_at
    BEFORE UPDATE ON company_configuration
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Insert default company details settings
INSERT INTO company_configuration (setting_category, setting_key, setting_value, setting_type, display_order, description) VALUES
('company_details', 'company_name', 'Meadow De Jalsa', 'text', 1, 'Company Name'),
('company_details', 'company_email', 'info@meadowdejalsa.com', 'email', 2, 'Company Email Address'),
('company_details', 'company_phone', '+918740027008', 'tel', 3, 'Company Phone Number'),
('company_details', 'company_logo', '', 'file', 4, 'Company Logo URL'),
('company_details', 'company_address', '', 'text', 5, 'Company Address'),
('company_details', 'company_website', '', 'url', 6, 'Company Website');

-- Insert default SMTP settings
INSERT INTO company_configuration (setting_category, setting_key, setting_value, setting_type, display_order, description, is_encrypted) VALUES
('smtp_settings', 'smtp_host', '', 'text', 1, 'SMTP Server Host', FALSE),
('smtp_settings', 'smtp_port', '587', 'number', 2, 'SMTP Port', FALSE),
('smtp_settings', 'smtp_username', '', 'email', 3, 'SMTP Username', FALSE),
('smtp_settings', 'smtp_password', '', 'password', 4, 'SMTP Password', TRUE),
('smtp_settings', 'smtp_from_email', '', 'email', 5, 'From Email Address', FALSE),


-- Grant permissions
GRANT ALL ON company_configuration TO authenticated;
GRANT ALL ON company_configuration TO service_role;