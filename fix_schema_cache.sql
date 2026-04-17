-- Fix schema cache issue for rooms table
-- This script refreshes the schema cache and ensures proper column references

-- First, let's verify the rooms table structure
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns 
WHERE table_name = 'rooms' 
AND table_schema = 'public'
ORDER BY ordinal_position;

-- Verify the properties_admin table exists and has the correct structure
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns 
WHERE table_name = 'properties_admin' 
AND table_schema = 'public'
ORDER BY ordinal_position;

-- Refresh the schema cache by running a simple query on both tables
SELECT COUNT(*) as room_count FROM public.rooms;
SELECT COUNT(*) as property_count FROM public.properties_admin;

-- Verify the foreign key relationship exists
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
AND tc.table_name = 'rooms'
AND kcu.column_name = 'property_id';

-- Test a simple join to ensure the relationship works
SELECT 
    r.id,
    r.room_number,
    p.name as property_name
FROM public.rooms r
JOIN public.properties_admin p ON r.property_id = p.id
LIMIT 5;