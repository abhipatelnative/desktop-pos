import React from 'react';
import { usePermissions } from '@/hooks/usePermissions';
import { useAuth } from '@/hooks/useAuth';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export const PermissionDebug: React.FC = () => {
  const { user } = useAuth();
  const { permissions, loading, hasPermission } = usePermissions();

  if (!user) return null;

  return (
    <Card className="m-4">
      <CardHeader>
        <CardTitle>Permission Debug</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-2 text-sm">
          <p><strong>User ID:</strong> {user.id}</p>
          <p><strong>Email:</strong> {user.email}</p>
          <p><strong>Loading:</strong> {loading ? 'Yes' : 'No'}</p>
          <p><strong>Permissions Count:</strong> {permissions.length}</p>
          <p><strong>Content Manage View:</strong> {hasPermission('content_manage', 'view') ? 'Yes' : 'No'}</p>
          
          <div className="mt-4">
            <strong>All Permissions:</strong>
            <pre className="bg-gray-100 p-2 rounded text-xs overflow-auto">
              {JSON.stringify(permissions, null, 2)}
            </pre>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};