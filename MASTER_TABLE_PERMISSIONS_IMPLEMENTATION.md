# Master Table Permissions Implementation

## Overview
This document outlines the implementation of permission-based access control for all master table pages in the LodgeLynx system.

## Implemented Permissions

The following permissions have been added for master table modules:

### 1. Properties Master - Module: "Properties"
- **View**: Can view properties list and details
- **Add**: Can create new properties
- **Edit**: Can modify existing properties
- **Delete**: Can delete properties

### 2. Room Types Master - Module: "Room_type"
- **View**: Can view room types list and details
- **Add**: Can create new room types
- **Edit**: Can modify existing room types
- **Delete**: Can delete room types

### 3. Amenities Master - Module: "amenties"
- **View**: Can view amenities list and details
- **Add**: Can create new amenities
- **Edit**: Can modify existing amenities
- **Delete**: Can delete amenities

### 4. Rooms Master - Module: "rooms"
- **View**: Can view rooms list and details
- **Add**: Can create new rooms
- **Edit**: Can modify existing rooms
- **Delete**: Can delete rooms

### 5. Roles Management - Module: "roles"
- **View**: Can view roles list and details
- **Add**: Can create new roles
- **Edit**: Can modify existing roles and assign permissions
- **Delete**: Can delete roles

### 6. Permissions Management - Module: "permission"
- **View**: Can view permissions list and details
- **Add**: Can create new permissions
- **Edit**: Can modify existing permissions
- **Delete**: Can delete permissions

### 7. Website Content Management - Module: "website"
- **View**: Can view website content management
- **Add**: Can create new website content
- **Edit**: Can modify existing website content
- **Delete**: Can delete website content

## Implementation Details

### Database Changes
1. **SQL Script**: `add_master_table_permissions.sql`
   - Adds permissions for all master table modules
   - Adds website content management permission for future use
   - Assigns all permissions to the admin role by default

### HeroSlider Component
The HeroSlider component is used in public website pages and does not require permission controls as it's part of the public-facing website content. It's used in:
- Services page (`/services`)
- Other public website sections

### App.tsx Changes
- Added PermissionGuard import for consistency
- Master table routes are already protected by individual page-level PermissionGuard components
- No additional route-level protection needed as pages handle their own permissions

### Code Changes
Each master table page has been updated with:

1. **PermissionGuard Import**: Added import for PermissionGuard component
2. **Page-Level Protection**: Wrapped main component with PermissionGuard for "view" action
3. **Action-Level Protection**: Protected individual actions:
   - Add buttons protected with "add" permission
   - Edit buttons protected with "edit" permission
   - Delete buttons protected with "delete" permission
   - Assign permissions button protected with "edit" permission
4. **Navigation Protection**: Updated Sidebar component to:
   - Hide individual master table menu items when user lacks "view" permission
   - Hide entire "Master Tables" dropdown if user has no permissions for any sub-items
   - Maintain clean UI by removing inaccessible menu options

### Files Modified
- `src/pages/master/Properties.tsx`
- `src/pages/master/RoomTypes.tsx`
- `src/pages/master/Amenities.tsx`
- `src/pages/master/Rooms.tsx`
- `src/pages/master/Roles.tsx`
- `src/pages/master/Permissions.tsx`
- `src/App.tsx` - Added PermissionGuard import for future use
- `src/components/layout/Sidebar.tsx` - Added permission checks for navigation menu items
- `src/components/website/HeroSlider.tsx` - No changes needed (public component)

## Permission Structure

### PermissionGuard Component Usage
```tsx
// Page-level protection
<PermissionGuard module="Properties" action="view">
  <PageContent />
</PermissionGuard>

// Action-level protection
<PermissionGuard module="Properties" action="add" fallback={null}>
  <AddButton />
</PermissionGuard>
```

### Fallback Behavior
- **Page-level**: Shows permission denied message if user lacks view permission
- **Action-level**: Uses `fallback={null}` to hide buttons if user lacks specific action permission

## Database Setup

To apply the permissions, run the SQL script:
```sql
-- Execute the add_master_table_permissions.sql file
-- This will add all required permissions and assign them to admin role
```

## User Experience

### Admin Users
- Have full access to all master table operations
- Can view, add, edit, and delete all master data
- See all navigation menu items

### Non-Admin Users
- Access is controlled based on assigned role permissions
- Missing permissions result in:
  - Hidden navigation menu items for inaccessible modules
  - Hidden action buttons (add, edit, delete) within accessible pages
  - Permission denied messages for direct page access
  - Clean, personalized navigation based on user's role
  - Graceful degradation of functionality

## Security Benefits

1. **Granular Control**: Each action (view, add, edit, delete) can be controlled independently
2. **Role-Based**: Permissions are assigned to roles, not individual users
3. **Consistent Implementation**: Same permission pattern across all master tables
4. **Navigation Security**: Menu items are hidden based on permissions, preventing unauthorized access attempts
5. **Fail-Safe**: Default behavior is to deny access when permissions are missing
6. **Clean UI**: Users only see functionality they can actually use

## Future Enhancements

1. **Property-Level Permissions**: Could be extended to restrict access to specific properties
2. **Field-Level Permissions**: Could control access to specific fields within forms
3. **Audit Trail**: Could log permission-based access attempts
4. **Dynamic Permissions**: Could allow runtime permission changes without code deployment

## Testing

To test the implementation:
1. Create a non-admin role with limited permissions
2. Assign a user to this role
3. Verify that only permitted actions are available
4. Test both page-level and action-level restrictions