import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { socketService } from '@/services/socketService';
import { Restaurant } from '@/services/posApi';
import { updateTableInCache } from '@/utils/posCache';

interface SocketContextType {
    isConnected: boolean;
    lastTableUpdate: any;
    lastOrderUpdate: any;
    lastBillPrinted: any;
    lastPaymentConfirmed: any;
    lastBillPaid: any;
    lastBillSettled: any;
    refreshTrigger: number;
    lastReconnect: number | null;
    // New global restaurant state
    restaurant: Restaurant | null;
    restaurantId: string | null;
    switchRestaurant: (restaurant: Restaurant) => void;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

interface SocketProviderProps {
    children: React.ReactNode;
    restaurantId?: string | null; // Optional now, kept for compatibility if needed but ignored if internal state used
}

export const SocketProvider: React.FC<SocketProviderProps> = ({ children, restaurantId: propRestaurantId }) => {
    const [isConnected, setIsConnected] = useState(false);
    const [lastTableUpdate, setLastTableUpdate] = useState<any>(null);
    const [lastOrderUpdate, setLastOrderUpdate] = useState<any>(null);
    const [lastBillPrinted, setLastBillPrinted] = useState<any>(null);
    const [lastPaymentConfirmed, setLastPaymentConfirmed] = useState<any>(null);
    const [lastBillPaid, setLastBillPaid] = useState<any>(null);
    const [lastBillSettled, setLastBillSettled] = useState<any>(null);
    const [refreshTrigger, setRefreshTrigger] = useState(0);
    const [lastReconnect, setLastReconnect] = useState<number | null>(null);

    // Global Restaurant State
    const [restaurant, setRestaurant] = useState<Restaurant | null>(() => {
        // Initialize from localStorage
        const stored = localStorage.getItem('pos_current_restaurant');
        try {
            return stored ? JSON.parse(stored) : null;
        } catch (e) {
            console.error('Error parsing stored restaurant:', e);
            return null;
        }
    });

    // Use prop restaurantId if provided, otherwise internal state
    const effectiveRestaurantId = propRestaurantId || restaurant?.id || null;
    const restaurantId = effectiveRestaurantId;

    // Sync internal state with prop if it changes (e.g. from POSLayout)
    useEffect(() => {
        if (propRestaurantId && propRestaurantId !== restaurant?.id) {
            console.log('🔄 SocketProvider: Syncing internal state with prop restaurantId:', propRestaurantId);
            const stored = localStorage.getItem('pos_current_restaurant');
            if (stored) {
                try {
                    const parsed = JSON.parse(stored);
                    if (parsed.id === propRestaurantId) {
                        setRestaurant(parsed);
                    }
                } catch (e) {
                    console.error('Error parsing stored restaurant during sync:', e);
                }
            }
        }
    }, [propRestaurantId, restaurant?.id]);

    // Trigger refresh whenever any event occurs
    const triggerRefresh = useCallback(() => {
        setRefreshTrigger(prev => prev + 1);
    }, []);

    const switchRestaurant = useCallback((newRestaurant: Restaurant) => {
        console.log('🔄 Switching to restaurant:', newRestaurant.name);
        setRestaurant(newRestaurant);
        localStorage.setItem('pos_current_restaurant', JSON.stringify(newRestaurant));

        // Disconnect existing socket immediately so it reconnects with new ID in useEffect
        if (socketService.isConnected()) {
            socketService.disconnect();
            setIsConnected(false);
        }
    }, []);

    const syncConnectionState = useCallback(() => {
        const connected = socketService.isConnected();
        setIsConnected(prev => (prev === connected ? prev : connected));
        return connected;
    }, []);

    useEffect(() => {
        if (!restaurantId) {
            console.log('⚡ No restaurantId, skipping socket connection');
            return;
        }

        console.log(`⚡ SocketProvider: Initializing socket connection for ${restaurantId}`);

        // Connect socket
        const socket = socketService.connect(restaurantId);

        if (!socket) {
            console.warn('⚡ Failed to initialize socket');
            return;
        }

        // Track connection state accurately
        const handleConnect = () => {
            console.log('⚡ SocketContext: Socket connected');
            setIsConnected(true);
        };
        const handleDisconnect = (reason: string) => {
            console.log(`⚡ SocketContext: Socket disconnected (${reason})`);
            setIsConnected(false);
        };
        socket.on('connect', handleConnect);
        socket.on('disconnect', handleDisconnect);

        // Set initial connected state
        syncConnectionState();

        // Set up event handlers
        const handleTableUpdate = (data: any) => {
            console.log('⚡ SocketContext: table-updated received', data);

            // Update localStorage cache immediately for instant navigation
            const tableId = data.tableId || data.table_id;
            if (tableId && restaurantId) {
                updateTableInCache(restaurantId, tableId, {
                    status: data.status,
                    current_order_id: data.current_order_id,
                    occupied_at: data.occupied_at,
                    current_covers: data.current_covers,
                    current_order: data.current_order
                });
            }

            setLastTableUpdate({ ...data, timestamp: Date.now() });
            triggerRefresh();
        };

        const handleOrderUpdate = (data: any) => {
            console.log('⚡ SocketContext: order-updated received', data);
            setLastOrderUpdate({ ...data, timestamp: Date.now() });
            triggerRefresh();
        };

        const handleBillPrinted = (data: any) => {
            console.log('⚡ SocketContext: bill-printed received', data);
            setLastBillPrinted({ ...data, timestamp: Date.now() });
            triggerRefresh();
        };

        const handlePaymentConfirmed = (data: any) => {
            console.log('⚡ SocketContext: payment-confirmed received', data);
            setLastPaymentConfirmed({ ...data, timestamp: Date.now() });
            triggerRefresh();
        };

        const handleBillPaid = (data: any) => {
            console.log('⚡ SocketContext: bill-paid received', data);
            setLastBillPaid({ ...data, timestamp: Date.now() });
            triggerRefresh();
        };

        const handleBillSettled = (data: any) => {
            console.log('⚡ SocketContext: bill-settled received', data);
            setLastBillSettled({ ...data, timestamp: Date.now() });
            triggerRefresh();
        };

        const handleIpMismatch = (data: { detectedIp: string; expectedIp: string }) => {
            console.warn('🚨 SocketContext: IP Mismatch detected via socket!', data);
            window.dispatchEvent(new CustomEvent('ip-mismatch-lockdown', {
                detail: {
                    ...data,
                    restaurantId: restaurantId
                }
            }));
        };

        // Set up listeners
        const setupListeners = () => {
            console.log('⚡ SocketContext: Setting up event listeners');
            socketService.on('table-updated', handleTableUpdate);
            socketService.on('order-updated', handleOrderUpdate);
            socketService.on('bill-printed', handleBillPrinted);
            socketService.on('payment-confirmed', handlePaymentConfirmed);
            socketService.on('bill-paid', handleBillPaid);
            socketService.on('bill-settled', handleBillSettled);
            socketService.on('ip_mismatch_lockdown', handleIpMismatch);
        };

        // Check if already connected
        if (socket.connected) {
            setupListeners();
        } else {
            // Wait for connection then set up listeners
            socket.on('connect', setupListeners);
        }

        // --- Health Check: periodic interval (every 30s) ---
        const healthCheckInterval = setInterval(() => {
            if (restaurantId) {
                syncConnectionState();
                const wasReconnected = socketService.ensureConnected(restaurantId);
                if (wasReconnected) {
                    console.log('🔄 Health check: socket was disconnected, reconnected');
                    setLastReconnect(Date.now());
                    setTimeout(() => syncConnectionState(), 300);
                    setTimeout(() => syncConnectionState(), 1500);
                }
            }
        }, 30000);

        // --- Visibility Change: reconnect when tab becomes active ---
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible' && restaurantId) {
                console.log('🔄 Tab became visible, checking socket health...');
                syncConnectionState();
                const wasReconnected = socketService.ensureConnected(restaurantId);
                if (wasReconnected) {
                    console.log('🔄 Tab wake-up: socket was disconnected, reconnected');
                    setLastReconnect(Date.now());
                    setTimeout(() => syncConnectionState(), 300);
                    setTimeout(() => syncConnectionState(), 1500);
                }
            }
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);

        // Cleanup function
        return () => {
            console.log('⚡ SocketContext: Cleaning up event listeners');
            clearInterval(healthCheckInterval);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            socketService.off('table-updated', handleTableUpdate);
            socketService.off('order-updated', handleOrderUpdate);
            socketService.off('bill-printed', handleBillPrinted);
            socketService.off('payment-confirmed', handlePaymentConfirmed);
            socketService.off('bill-paid', handleBillPaid);
            socketService.off('bill-settled', handleBillSettled);
            socketService.off('ip_mismatch_lockdown', handleIpMismatch);
            socket.off('connect', setupListeners);
            socket.off('connect', handleConnect);
            socket.off('disconnect', handleDisconnect);
            setIsConnected(false);
            // Note: We don't disconnect the socket here - it persists until logout
            // OR until switchRestaurant is called
        };
    }, [restaurantId, syncConnectionState]); // Removed triggerRefresh to prevent setup loops

    useEffect(() => {
        const handleSocketStateChanged = (event: Event) => {
            const customEvent = event as CustomEvent<{ connected?: boolean; restaurantId?: string | null }>;
            const eventRestaurantId = customEvent.detail?.restaurantId;

            if (eventRestaurantId && restaurantId && eventRestaurantId !== restaurantId) {
                return;
            }

            setIsConnected(!!customEvent.detail?.connected);
        };

        window.addEventListener('pos-socket-state-changed', handleSocketStateChanged as EventListener);
        return () => {
            window.removeEventListener('pos-socket-state-changed', handleSocketStateChanged as EventListener);
        };
    }, [restaurantId]);

    const value: SocketContextType = useMemo(() => ({
        isConnected,
        lastTableUpdate,
        lastOrderUpdate,
        lastBillPrinted,
        lastPaymentConfirmed,
        lastBillPaid,
        lastBillSettled,
        refreshTrigger,
        lastReconnect,
        restaurant,
        restaurantId,
        switchRestaurant
    }), [
        isConnected,
        lastTableUpdate,
        lastOrderUpdate,
        lastBillPrinted,
        lastPaymentConfirmed,
        lastBillPaid,
        lastBillSettled,
        refreshTrigger,
        lastReconnect,
        restaurant,
        restaurantId,
        switchRestaurant
    ]);

    return (
        <SocketContext.Provider value={value}>
            {children}
        </SocketContext.Provider>
    );
};

// Custom hook to use socket context
export const useSocket = () => {
    const context = useContext(SocketContext);
    if (context === undefined) {
        throw new Error('useSocket must be used within a SocketProvider');
    }
    return context;
};
