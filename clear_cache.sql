-- Clear PostgREST schema cache
NOTIFY pgrst, 'reload schema';

-- Test the Supabase join query
SELECT 
  r.id,
  r.room_number,
  r.property_id,
  p.name as property_name,
  rt.name as room_type_name,
  rt.code as room_type_code
FROM public.rooms r
LEFT JOIN public.properties_admin p ON r.property_id = p.id
LEFT JOIN public.room_types rt ON r.room_type_id = rt.id
WHERE r.is_deleted = false
LIMIT 3;