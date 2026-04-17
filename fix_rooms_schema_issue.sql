-- Fix schema cache issue for rooms table
-- This script addresses the 'properties_admin' column error in rooms table

-- 1. First, verify the current rooms table structure
SELECT 
    column_name, 
    data_type, 
    is_nullable, 
    column_default
FROM information_schema.columns 
WHERE table_name = 'rooms' 
AND table_schema = 'public'
ORDER BY ordinal_position;

-- 2. Refresh schema cache by running simple queries
SELECT COUNT(*) as room_count FROM public.rooms;
SELECT COUNT(*) as property_count FROM public.properties_admin;

-- 3. Verify the foreign key relationship exists correctly
SELECT 
    tc.constraint_name,
    tc.table_name,
    kcu.column_name,
    ccu.table_name AS foreign_table_name,
    ccu.column_name AS foreign_column_name
FROM 
    information_schema.table_constraints AS tc 
    JOIN information_schema.key_column_usage AS kcu
      ON tc.constraint_name = kcu.constraint_name
      AND tc.table_schema = kcu.table_schema
    JOIN information_schema.constraint_column_usage AS ccu
      ON ccu.constraint_name = tc.constraint_name
      AND ccu.table_schema = tc.table_schema
WHERE tc.constraint_type = 'FOREIGN KEY' 
AND tc.table_name = 'rooms';

-- 4. Test the relationship works correctly
SELECT 
    r.id,
    r.room_number,
    r.property_id,  -- This is the correct column name
    p.name as property_name,
    p.code as property_code
FROM public.rooms r
JOIN public.properties_admin p ON r.property_id = p.id
LIMIT 5;

-- 5. If there are any cached schema issues, this will help refresh them
NOTIFY pgrst, 'reload schema';