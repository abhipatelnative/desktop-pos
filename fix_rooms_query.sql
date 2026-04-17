-- Quick fix for rooms schema cache issue
-- Run this in your Supabase SQL editor

-- 1. Refresh the schema cache
NOTIFY pgrst, 'reload schema';

-- 2. Test the exact query that's failing
SELECT 
  r.*,
  p.name as property_name
FROM public.rooms r
LEFT JOIN public.properties_admin p ON r.property_id = p.id
WHERE r.is_deleted = false
ORDER BY r.created_at DESC
LIMIT 5;

-- 3. Verify the foreign key constraint exists
SELECT 
    conname as constraint_name,
    conrelid::regclass as table_name,
    confrelid::regclass as referenced_table,
    a.attname as column_name,
    af.attname as referenced_column
FROM pg_constraint c
JOIN pg_attribute a ON a.attnum = ANY(c.conkey) AND a.attrelid = c.conrelid
JOIN pg_attribute af ON af.attnum = ANY(c.confkey) AND af.attrelid = c.confrelid
WHERE c.contype = 'f' 
AND conrelid::regclass::text = 'rooms';

-- 4. If the constraint is missing, recreate it
-- (Only run if the above query shows no results)
-- ALTER TABLE public.rooms 
-- ADD CONSTRAINT rooms_property_id_fkey 
-- FOREIGN KEY (property_id) REFERENCES public.properties_admin(id) ON DELETE CASCADE;