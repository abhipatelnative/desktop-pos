import React, { useState, useEffect } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Shield } from 'lucide-react';

interface POSPermissionGuardProps {
    module: string;
    children: React.ReactNode;
    fallback?: React.ReactNode;
}

/**
 * POS-specific permission guard that uses the POS role-based permission system.
 * This reads permissions from localStorage (cached by POSLayout) instead of
 * the main app's usePermissions hook.
 */
export const POSPermissionGuard: React.FC<POSPermissionGuardProps> = ({
    module,
    children,
    fallback
}) => {
    const [hasAccess, setHasAccess] = useState<boolean | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        // Small delay to allow POSLayout to load and cache permissions first
        const timer = setTimeout(() => {
            checkPermission();
        }, 100);

        return () => clearTimeout(timer);
    }, [module]);

    const checkPermission = (retryCount = 0) => {
        try {
            // Read cached permissions from localStorage (set by POSLayout)
            const cachedPermissions = localStorage.getItem("pos_user_permissions");

            if (!cachedPermissions) {
                // If no permissions yet and we haven't retried too many times, wait and retry
                if (retryCount < 10) {
                    console.log(`🔐 POSPermissionGuard: Waiting for permissions to load... (attempt ${retryCount + 1})`);
                    setTimeout(() => checkPermission(retryCount + 1), 200);
                    return;
                }
                console.warn(`🔐 POSPermissionGuard: No cached permissions found after retries`);
                setHasAccess(false);
                setLoading(false);
                return;
            }

            const cached = JSON.parse(cachedPermissions);
            const modules: string[] = cached.modules || [];

            const access = modules.includes(module);

            if (access) {
                console.log(`✅ POSPermissionGuard: Access granted for module [${module}]`);
            } else {
                console.warn(`🔐 POSPermissionGuard: Access denied for module [${module}]. User has: [${modules.join(', ')}]`);
            }

            setHasAccess(access);
            setLoading(false);
        } catch (error) {
            console.error('Error checking POS permission:', error);
            setHasAccess(false);
            setLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center p-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-red-500"></div>
            </div>
        );
    }

    if (!hasAccess) {
        return fallback || (
            <div className="flex items-center justify-center min-h-[400px] p-6">
                <Alert className="max-w-md border-red-200 bg-red-50">
                    <Shield className="h-5 w-5 text-red-500" />
                    <AlertDescription className="text-red-700">
                        You don't have permission to access this page. Please contact your administrator to request access to the <strong>{module}</strong> module.
                    </AlertDescription>
                </Alert>
            </div>
        );
    }

    return <>{children}</>;
};

export default POSPermissionGuard;
