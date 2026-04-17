-- Helper RPC functions to bypass schema cache issues

-- Get active properties
CREATE OR REPLACE FUNCTION get_active_properties()
RETURNS TABLE (
  id UUID,
  name VARCHAR
) 
LANGUAGE sql
AS $$
  SELECT id, name 
  FROM public.properties_admin 
  WHERE is_active = true AND is_deleted = false 
  ORDER BY name;
$$;

-- Get room types by property
CREATE OR REPLACE FUNCTION get_room_types_by_property(property_uuid UUID)
RETURNS TABLE (
  id UUID,
  name VARCHAR,
  code VARCHAR,
  property_id UUID
) 
LANGUAGE sql
AS $$
  SELECT id, name, code, property_id
  FROM public.room_types 
  WHERE property_id = property_uuid 
    AND is_active = true 
    AND is_deleted = false;
$$;