-- Fix property_tax_slabs data: change max from 0 to null
-- This allows the tax slab to apply to all amounts from min to infinity

UPDATE company_configuration
SET setting_value = '[{"min":0,"max":null,"tax_percentage":15}]'
WHERE setting_category = 'tax_settings'
  AND setting_key = 'property_tax_slabs';

-- Verify the update
SELECT setting_key, setting_value
FROM company_configuration
WHERE setting_category = 'tax_settings'
  AND setting_key = 'property_tax_slabs';
