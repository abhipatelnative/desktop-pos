-- Add bank details settings to company_configuration table
-- This migration adds bank details configuration fields

-- Insert bank details settings
INSERT INTO company_configuration (setting_category, setting_key, setting_value, setting_type, display_order, description, is_encrypted) 
VALUES
('bank_details', 'bank_name', '', 'text', 1, 'Bank Name', FALSE),
('bank_details', 'account_holder_name', '', 'text', 2, 'Account Holder Name', FALSE),
('bank_details', 'account_number', '', 'text', 3, 'Account Number (A/C No)', FALSE),
('bank_details', 'ifsc_code', '', 'text', 4, 'IFSC Code', FALSE),
('bank_details', 'branch', '', 'text', 5, 'Branch', FALSE)
ON CONFLICT (setting_category, setting_key) DO NOTHING;

