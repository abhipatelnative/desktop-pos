import React, { useMemo } from 'react';
import { usePermissions } from '@/hooks/usePermissions';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Shield } from 'lucide-react';

interface PermissionGuardProps {
  module: string;
  action: 'view' | 'add' | 'edit' | 'delete';
  children: React.ReactNode;
  fallback?: React.ReactNode;
  showLoadingSpinner?: boolean; // Allow disabling loading spinner for buttons
}

export const PermissionGuard: React.FC<PermissionGuardProps> = React.memo(({
  module,
  action,
  children,
  fallback,
  showLoadingSpinner = true
}) => {
  const { hasPermission, loading } = usePermissions();

  // Memoize permission check to avoid recalculation
  const hasAccess = useMemo(() => {
    const access = hasPermission(module, action);
    if (!access && !loading) {
      console.warn(`🔐 Permission Denied: Module [${module}], Action [${action}]`);
    } else if (access && !loading) {
      console.log(`✅ Permission Granted: Module [${module}], Action [${action}]`);
    }
    return access;
  }, [hasPermission, module, action, loading]);

  // For action buttons, don't show loading spinner - just disable the button
  if (loading && !showLoadingSpinner) {
    return null; // Hide the button while loading
  }

  // Show loading spinner only for major UI components
  if (loading && showLoadingSpinner) {
    return (
      <div className="flex items-center justify-center p-2">
        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-[#81928d]"></div>
      </div>
    );
  }

  if (!hasAccess) {
    return fallback || (
      <Alert className="m-6">
        <Shield className="h-4 w-4" />
        <AlertDescription>
          You don't have permission to {action} {module}. Please contact your administrator.
        </AlertDescription>
      </Alert>
    );
  }

  return <>{children}</>;
});

// Lightweight permission check for buttons - no loading state
export const PermissionButton: React.FC<PermissionGuardProps> = React.memo((props) => {
  return <PermissionGuard {...props} showLoadingSpinner={false} />;
});