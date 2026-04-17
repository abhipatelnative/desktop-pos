-- Add permissions for master table modules
INSERT INTO public.permissions (name, module, can_view, can_add, can_edit, can_delete, description) VALUES
('manage_properties', 'Properties', true, true, true, true, 'Manage properties master data'),
('manage_room_types', 'Room_type', true, true, true, true, 'Manage room types master data'),
('manage_amenities', 'amenties', true, true, true, true, 'Manage amenities master data'),
('manage_rooms_master', 'rooms', true, true, true, true, 'Manage rooms master data'),
('manage_roles', 'roles', true, true, true, true, 'Manage roles and user roles'),
('manage_permissions', 'permission', true, true, true, true, 'Manage permissions and role permissions'),
('manage_website_content', 'website', true, true, true, true, 'Manage website content including sliders and images')
ON CONFLICT (name) DO NOTHING;

-- Assign all master table permissions to admin role
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT 
    r.id as role_id,
    p.id as permission_id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.name = 'admin' 
AND p.module IN ('Properties', 'Room_type', 'amenties', 'rooms', 'roles', 'permission', 'website')
ON CONFLICT (role_id, permission_id) DO NOTHING;