-- Create RPC function to get rooms with details (bypasses schema cache)
CREATE OR REPLACE FUNCTION get_rooms_with_details()
RETURNS TABLE (
  id UUID,
  property_id UUID,
  room_type_id UUID,
  room_number VARCHAR,
  floor INTEGER,
  wing VARCHAR,
  view_type VARCHAR,
  status VARCHAR,
  key_code VARCHAR,
  tax_percentages VARCHAR,
  is_active BOOLEAN,
  is_deleted BOOLEAN,
  created_at TIMESTAMP,
  updated_at TIMESTAMP,
  created_by UUID,
  updated_by UUID,
  images JSONB,
  properties_admin JSONB,
  room_types JSONB
) 
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    r.id,
    r.property_id,
    r.room_type_id,
    r.room_number,
    r.floor,
    r.wing,
    r.view_type,
    r.status,
    r.key_code,
    r.tax_percentages,
    r.is_active,
    r.is_deleted,
    r.created_at,
    r.updated_at,
    r.created_by,
    r.updated_by,
    r.images,
    jsonb_build_object('name', p.name) as properties_admin,
    jsonb_build_object('name', rt.name, 'code', rt.code) as room_types
  FROM public.rooms r
  LEFT JOIN public.properties_admin p ON r.property_id = p.id
  LEFT JOIN public.room_types rt ON r.room_type_id = rt.id
  WHERE r.is_deleted = false
  ORDER BY r.created_at DESC;
END;
$$;