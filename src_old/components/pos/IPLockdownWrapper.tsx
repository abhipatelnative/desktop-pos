import React, { useState, useEffect } from "react";
import { IPRecoveryModal } from "./IPRecoveryModal";
import { supabase } from "@/integrations/supabase/client";
import { SocketProvider } from "@/contexts/SocketContext";

/**
 * Global wrapper for POS pages that listens for IP mismatch events
 * and ensures the recovery modal is persistent across page navigation.
 */
export const IPLockdownWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [ipMismatchData, setIpMismatchData] = useState<{ detectedIp: string; expectedIp: string } | null>(null);
    const [canUpdateIp, setCanUpdateIp] = useState(false);
    const [restaurantId, setRestaurantId] = useState<string | null>(() => {
        try {
            const stored = localStorage.getItem('pos_current_restaurant');
            return stored ? JSON.parse(stored).id : null;
        } catch { return null; }
    });

    useEffect(() => {
        // Listen for IP mismatch events from api.ts
        const handleIpMismatch = (event: CustomEvent<{ detectedIp: string; expectedIp: string; restaurantId?: string }>) => {
            console.log('🚨 Global IP Mismatch detected:', event.detail);
            setIpMismatchData({
                detectedIp: event.detail.detectedIp,
                expectedIp: event.detail.expectedIp,
            });

            // Use restaurantId from event if available (critical for SyncCodePage)
            if (event.detail.restaurantId) {
                setRestaurantId(event.detail.restaurantId);
            }

            // Re-load permissions when mismatch happens to ensure we have latest canUpdateIp status
            loadIpPermissions();
        };

        window.addEventListener('ip-mismatch-lockdown', handleIpMismatch as EventListener);

        // Load initial data
        loadIpPermissions();

        return () => {
            window.removeEventListener('ip-mismatch-lockdown', handleIpMismatch as EventListener);
        };
    }, []);

    const loadIpPermissions = async () => {
        try {
            const currentRestaurant = localStorage.getItem("pos_current_restaurant");
            const storedPosUser = localStorage.getItem("pos_user");

            // Check for pending session (SyncCodePage scenario)
            const pendingSessionStr = sessionStorage.getItem("pos_pending_session");
            const isSyncPage = window.location.pathname === "/pos/sync-code";

            if (isSyncPage && pendingSessionStr) {
                // On sync page, we are an admin, so we can likely update IP
                setCanUpdateIp(true);
                return;
            }

            if (!currentRestaurant || !storedPosUser) {
                return;
            }

            const current = JSON.parse(currentRestaurant);
            const posUser = JSON.parse(storedPosUser);
            const userId = posUser?.user_id || posUser?.id;

            if (!current?.id || !userId) {
                return;
            }

            setRestaurantId(current.id);

            // Check permissions
            const { data: posUserData } = await supabase
                .from('pos_users')
                .select('can_update_ip, pos_role')
                .eq('restaurant_id', current.id)
                .eq('user_id', userId)
                .eq('is_deleted', false)
                .maybeSingle();

            const hasPermission = posUserData?.can_update_ip === true ||
                posUserData?.pos_role === 'POS_ADMIN' ||
                posUserData?.pos_role === 'pos-admin';

            setCanUpdateIp(hasPermission);
        } catch (error) {
            console.error('Error loading IP permissions in wrapper:', error);
        }
    };

    return (
        <SocketProvider restaurantId={restaurantId}>
            {children}
            {restaurantId && (
                <IPRecoveryModal
                    restaurantId={restaurantId}
                    canUpdateIp={canUpdateIp}
                    detectedIp={ipMismatchData?.detectedIp}
                    expectedIp={ipMismatchData?.expectedIp}
                    onLogout={() => {
                        // Clear POS session data
                        localStorage.removeItem("pos_user");
                        localStorage.removeItem("pos_restaurants");
                        localStorage.removeItem("pos_current_restaurant");
                        localStorage.removeItem("pos_user_permissions");
                        // Navigate to login
                        window.location.href = "/pos/login";
                    }}
                />
            )}
        </SocketProvider>
    );
};
