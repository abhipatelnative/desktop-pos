import { io, Socket } from 'socket.io-client';
// Get the backend URL from environment variables
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'https://backend.meadowdejalsa.in/api';
// In development, use the same origin to leverage Vite proxy for Socket.IO
const SOCKET_URL = (import.meta.env.DEV && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'))
    ? window.location.origin
    : BACKEND_URL.replace('/api', '');

class SocketService {
    private socket: Socket | null = null;
    private restaurantId: string | null = null;

    private notifyConnectionState() {
        window.dispatchEvent(new CustomEvent('pos-socket-state-changed', {
            detail: {
                connected: this.isConnected(),
                restaurantId: this.restaurantId,
                socketId: this.socket?.id || null,
            }
        }));
    }
    /**
     * Initialize and connect the socket
     */
    connect(restaurantId: string) {
        if (this.socket?.connected && this.restaurantId === restaurantId) {
            return this.socket;
        }
        if (this.socket && this.restaurantId === restaurantId && !this.socket.connected) {
            console.log('🔄 Reusing existing Socket.IO instance for reconnect');
            this.socket.connect();
            return this.socket;
        }
        if (this.socket) {
            this.disconnect();
        }
        this.restaurantId = restaurantId;
        console.log(`⚡ Connecting to Socket.IO server: ${SOCKET_URL}`);
        this.socket = io(SOCKET_URL, {
            // Match socket-test.html config for hosted backend compatibility
            transports: ['polling', 'websocket'],
            path: '/socket.io/',
            reconnection: true,
            reconnectionAttempts: Infinity,
            reconnectionDelay: 1000,
            reconnectionDelayMax: 10000,
            timeout: 20000,
            // withCredentials is required because hosted backend returns Access-Control-Allow-Credentials: true
            withCredentials: true,
        });
        this.socket.on('connect', () => {
            console.log(`⚡ Socket.IO connected: ${this.socket?.id}`);
            if (this.restaurantId) {
                this.emit('join-restaurant', this.restaurantId);
                console.log(`⚡ Joined restaurant room: ${this.restaurantId}`);
            }
            this.notifyConnectionState();
        });
        this.socket.on('disconnect', (reason) => {
            console.log(`⚡ Socket.IO disconnected: ${reason}`);
            this.notifyConnectionState();
        });
        this.socket.on('connect_error', (error) => {
            console.error(`⚡ Socket.IO connection error:`, error.message);
            this.notifyConnectionState();
        });
        this.notifyConnectionState();
        return this.socket;
    }
    /**
     * Disconnect the socket
     */
    disconnect() {
        if (this.socket) {
            console.log('⚡ Disconnecting Socket.IO...');
            this.socket.disconnect();
            this.socket = null;
            this.restaurantId = null;
            this.notifyConnectionState();
        }
    }
    /**
     * Ensure socket is connected. If disconnected, reconnect and return true.
     * If already connected, return false (no action taken).
     */
    ensureConnected(restaurantId: string): boolean {
        if (this.socket?.connected && this.restaurantId === restaurantId) {
            return false; // Already connected, no action needed
        }
        console.log('🔄 Socket disconnected, reconnecting...');
        this.connect(restaurantId);
        return true; // Reconnected
    }
    /**
     * Get the stored restaurant ID
     */
    getRestaurantId() {
        return this.restaurantId;
    }
    /**
     * Emit an event
     */
    emit(event: string, data: any) {
        if (this.socket) {
            this.socket.emit(event, data);
        } else {
            console.warn(`⚡ Socket not connected. Cannot emit event: ${event}`);
        }
    }
    /**
     * Listen for an event
     */
    on(event: string, callback: (data: any) => void) {
        if (this.socket) {
            this.socket.on(event, callback);
        } else {
            console.warn(`⚡ Socket not connected. Cannot listen for event: ${event}`);
        }
    }
    /**
     * Stop listening for an event
     */
    off(event: string, callback?: (data: any) => void) {
        if (this.socket) {
            this.socket.off(event, callback);
        }
    }
    /**
     * Get the current socket instance
     */
    getSocket() {
        return this.socket;
    }
    /**
     * Check if socket is connected
     */
    isConnected() {
        return this.socket !== null && this.socket.connected;
    }
}
export const socketService = new SocketService();
