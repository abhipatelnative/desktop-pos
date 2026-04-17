-- Check if company logo field exists in company_configuration
SELECT 
  setting_category,
  setting_key,
  setting_value,
  setting_type,
  description,
  display_order
FROM company_configuration 
WHERE setting_key = 'company_logo'
ORDER BY display_order;

-- If the above query returns no results, run this insert:
-- INSERT INTO company_configuration (setting_category, setting_key, setting_value, setting_type, display_order, description) 
-- VALUES ('company_details', 'company_logo', '', 'file', 4, 'Company Logo URL')
-- ON CONFLICT (setting_category, setting_key) DO NOTHING;