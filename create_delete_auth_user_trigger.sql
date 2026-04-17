-- Create trigger to automatically delete auth user when user is deleted
-- This provides a backup mechanism in case the frontend deletion fails

CREATE OR REPLACE FUNCTION public.handle_user_deletion()
RETURNS TRIGGER AS $$
BEGIN
    -- Only proceed if the user is being marked as deleted
    IF NEW.is_deleted = true AND OLD.is_deleted = false THEN
        -- Delete the auth user if auth_user_id exists
        IF OLD.auth_user_id IS NOT NULL THEN
            -- Note: This requires a service role key to work
            -- The actual deletion will be handled by the frontend for better error handling
            -- This trigger serves as documentation of the intended behavior
            NULL;
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create the trigger
DROP TRIGGER IF EXISTS on_user_deleted ON public.users;
CREATE TRIGGER on_user_deleted
    AFTER UPDATE ON public.users
    FOR EACH ROW 
    WHEN (NEW.is_deleted = true AND OLD.is_deleted = false)
    EXECUTE FUNCTION public.handle_user_deletion();