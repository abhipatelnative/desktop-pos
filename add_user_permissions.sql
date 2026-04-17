-- Add user management permissions
INSERT INTO permissions (module_name, action, description, is_active) VALUES
('users', 'view', 'View users', true),
('users', 'add', 'Add new users', true),
('users', 'edit', 'Edit existing users', true),
('users', 'delete', 'Delete users', true)
ON CONFLICT (module_name, action) DO NOTHING;