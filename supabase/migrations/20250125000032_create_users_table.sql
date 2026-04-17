-- Create users table
CREATE TABLE public.users (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  auth_user_id UUID NULL,
  email CHARACTER VARYING NOT NULL,
  first_name CHARACTER VARYING NULL,
  last_name CHARACTER VARYING NULL,
  role_id UUID NOT NULL,
  is_active BOOLEAN NULL DEFAULT true,
  is_deleted BOOLEAN NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NULL DEFAULT now(),
  created_by UUID NULL,
  updated_by UUID NULL,
  CONSTRAINT users_pkey PRIMARY KEY (id),
  CONSTRAINT users_email_key UNIQUE (email),
  CONSTRAINT users_auth_user_id_fkey FOREIGN KEY (auth_user_id) REFERENCES auth.users (id) ON DELETE CASCADE,
  CONSTRAINT users_role_id_fkey FOREIGN KEY (role_id) REFERENCES roles (id)
);

-- Create trigger for updated_at
CREATE TRIGGER handle_updated_at_users 
BEFORE UPDATE ON users 
FOR EACH ROW
EXECUTE FUNCTION handle_updated_at();

-- Enable RLS
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Users can view their own data" 
ON public.users 
FOR SELECT 
USING (auth.uid() = auth_user_id);

CREATE POLICY "Admins can manage all users" 
ON public.users 
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM user_roles ur
    JOIN roles r ON ur.role_id = r.id
    WHERE ur.user_id = auth.uid() 
    AND r.name IN ('Admin', 'Super Admin')
  )
);

-- Insert default guest role if it doesn't exist
INSERT INTO roles (name, description, is_active) 
VALUES ('Guest', 'Default guest role for new users', true)
ON CONFLICT (name) DO NOTHING;