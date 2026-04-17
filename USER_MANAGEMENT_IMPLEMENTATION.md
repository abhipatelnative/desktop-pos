# User Management Implementation

## Overview
This implementation adds a complete CRUD system for user management to the LodgeLynx application. Users are added to the sidebar menu under Master Tables and include full authentication integration with Supabase.

## Files Created/Modified

### New Files Created:
1. `src/pages/master/Users.tsx` - Main users management page
2. `src/components/master-tables/UsersForm.tsx` - Form component for add/edit users
3. `supabase/migrations/20250125000032_create_users_table.sql` - Database migration
4. `add_user_permissions.sql` - Permissions setup script

### Modified Files:
1. `src/components/layout/Sidebar.tsx` - Added Users menu item
2. `src/App.tsx` - Added Users route and import
3. `src/pages/master/index.ts` - Added Users export
4. `src/components/master-tables/index.ts` - Added UsersForm export
5. `.env` - Added service role key environment variable

## Database Schema

The users table includes:
- `id` (UUID, Primary Key)
- `auth_user_id` (UUID, Foreign Key to auth.users)
- `email` (VARCHAR, Unique)
- `first_name` (VARCHAR)
- `last_name` (VARCHAR)
- `role_id` (UUID, Foreign Key to roles)
- `is_active` (BOOLEAN, default true)
- `is_deleted` (BOOLEAN, default false)
- `created_at` (TIMESTAMP)
- `updated_at` (TIMESTAMP)
- `created_by` (UUID)
- `updated_by` (UUID)

## Features Implemented

### 1. User CRUD Operations
- **Create**: Add new users with authentication account creation
- **Read**: View users in card layout with search functionality
- **Update**: Edit user details and roles
- **Delete**: Soft delete users (sets is_deleted = true)

### 2. Authentication Integration
- Creates Supabase auth users when adding new users
- Uses service role key for admin operations
- Automatically sets default role to "Guest"
- Password generation functionality
- Password update for existing users

### 3. Role Management
- Dropdown selection of available roles
- Default role assignment (Guest)
- Role-based permissions integration

### 4. UI/UX Features
- Responsive card-based layout
- Search functionality (email, name, role)
- Modal forms for add/edit operations
- View-only modal for user details
- Loading states and error handling
- Permission-based action buttons

### 5. Security Features
- Row Level Security (RLS) policies
- Service role authentication for user creation
- Permission-based access control
- Soft delete instead of hard delete

## Environment Setup

Add the following to your `.env` file:
```
VITE_SUPABASE_SERVICE_ROLE_KEY="your_service_role_key_here"
```

## Database Setup

1. Run the migration:
```sql
-- Run the migration file
supabase/migrations/20250125000032_create_users_table.sql
```

2. Add permissions:
```sql
-- Run the permissions script
add_user_permissions.sql
```

## Usage

1. Navigate to Master Tables > Users in the sidebar
2. Click "Add User" to create new users
3. Use the search bar to filter users
4. Click action buttons (View/Edit/Delete) on user cards
5. Users are created with authentication accounts automatically

## Permissions Required

The following permissions are needed:
- `users.view` - View users list
- `users.add` - Create new users
- `users.edit` - Edit existing users
- `users.delete` - Delete users

## Notes

- New users are created with a default "Guest" role
- The system uses Supabase admin client for user creation
- Passwords can be generated automatically or entered manually
- Email addresses must be unique across the system
- Users can be activated/deactivated via the is_active flag