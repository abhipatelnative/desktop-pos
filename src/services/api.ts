/**
 * API Configuration
 * 
 * Centralized configuration for backend API calls.
 * Automatically includes Bearer token from Supabase session.
 */

import { supabase } from '@/integrations/supabase/client';

// API base URL - use environment variable or default to development URL
const API_BASE_URL = import.meta.env.VITE_BACKEND_URL || 'https://backend.meadowdejalsa.in/api';

export { API_BASE_URL };

/**
 * Get the current access token from Supabase session or localStorage
 * Tries multiple methods to ensure token is retrieved properly
 */
export async function getAuthToken(): Promise<string | null> {
    try {
        // Method 1: Try Supabase session (recommended way)
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.access_token) {
            return session.access_token;
        }

        // Method 1b: If session is missing (can happen after refresh / storage hiccup),
        // try to refresh the session once to recover a valid access token.
        try {
            const { data: refreshed } = await supabase.auth.refreshSession();
            if (refreshed?.session?.access_token) {
                return refreshed.session.access_token;
            }
        } catch {
            // Ignore refresh errors; we'll fall back to localStorage methods below.
        }

        // Method 2: Try reading directly from localStorage as fallback
        // Supabase stores session in localStorage with key: sb-<project-ref>-auth-token
        const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://api.meadowdejalsa.in/';
        const projectRef = supabaseUrl.split('//')[1]?.split('.')[0];

        if (projectRef) {
            const storageKey = `sb-${projectRef}-auth-token`;
            const storedSession = localStorage.getItem(storageKey);

            if (storedSession) {
                try {
                    const parsedSession = JSON.parse(storedSession);
                    if (parsedSession?.access_token) {
                        return parsedSession.access_token;
                    }
                } catch (e) {
                    // Invalid JSON, continue to next method
                }
            }
        }

        // Method 3: Try reading from all Supabase-related localStorage keys
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.includes('supabase') && key.includes('auth-token')) {
                try {
                    const stored = localStorage.getItem(key);
                    if (stored) {
                        const parsed = JSON.parse(stored);
                        if (parsed?.access_token) {
                            return parsed.access_token;
                        }
                    }
                } catch (e) {
                    // Continue to next key
                }
            }
        }

        return null;
    } catch (error) {
        console.error('Error getting auth token:', error);
        return null;
    }
}

/**
 * Standard fetch wrapper with error handling and Bearer token authentication
 * Automatically includes Authorization header from Supabase session
 * @param endpoint - The API endpoint to call
 * @param options - Fetch options
 * @param authToken - Optional override token (used for Token Gating before session is committed)
 */
export async function apiRequest<T>(
    endpoint: string,
    options: RequestInit = {},
    authToken?: string  // Optional: use this token instead of fetching from Supabase
): Promise<T> {
    console.log(`[apiRequest] Calling endpoint: ${API_BASE_URL}${endpoint}`, { method: options.method || 'GET' });

    try {
        // Get the auth token - use provided token or fetch from Supabase
        const token = authToken || await getAuthToken();

        if (!token) {
            if (typeof window !== 'undefined' && window.location.pathname.startsWith('/pos') && window.location.pathname !== '/pos/login') {
                window.location.href = '/pos/login?expired=1';
            }
            return {
                success: false,
                error: 'Not authenticated (missing session). Please login again.',
            } as T;
        }

        // Build headers with auth token
        const headers: HeadersInit = {
            'Content-Type': 'application/json',
            ...options.headers,
        };

        // Add Authorization header if token exists
        (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;

        const response = await fetch(`${API_BASE_URL}${endpoint}`, {
            ...options,
            headers,
        });

        let data;
        try {
            const text = await response.text();

            data = JSON.parse(text);
        } catch (e) {
            // If response is not JSON, return error
            console.error(`[apiRequest] Failed to parse JSON response:`, e);
            return {
                success: false,
                error: `Invalid response format. Status: ${response.status}`,
            } as T;
        }

        if (!response.ok) {
            // Check for IP mismatch error - handle globally via custom event
            if (response.status === 403 && data.code === 'IP_MISMATCH_RECOVERY') {
                console.warn('[apiRequest] IP Mismatch detected! Broadcasting lockdown event.');
                window.dispatchEvent(new CustomEvent('ip-mismatch-lockdown', {
                    detail: {
                        detectedIp: data.detectedIp,
                        expectedIp: data.expectedIp,
                        restaurantId: data.restaurant_id,
                    }
                }));
            }

            // Return error response structure
            console.error('[apiRequest] API Error Response:', {
                status: response.status,
                statusText: response.statusText,
                data,
            });
            return {
                success: false,
                error: data.error || data.message || `HTTP error! status: ${response.status}`,
                code: data.code, // Include code for IP_MISMATCH handling
                // Include IP mismatch data for recovery modal
                detectedIp: data.detectedIp,
                expectedIp: data.expectedIp,
                restaurant_id: data.restaurant_id,
            } as T;
        }

        return data as T;
    } catch (error: unknown) {
        console.error('[apiRequest] Exception caught:', error);
        const errorMessage = error instanceof Error ? error.message : 'Network error occurred';
        const errorResponse = {
            success: false,
            error: errorMessage,
        } as T;
        console.log(`[apiRequest] Returning error response:`, errorResponse);
        return errorResponse;
    }
}

/**
 * API request without authentication (for public endpoints)
 */
export async function apiRequestPublic<T>(
    endpoint: string,
    options: RequestInit = {}
): Promise<T> {
    try {
        const response = await fetch(`${API_BASE_URL}${endpoint}`, {
            headers: {
                'Content-Type': 'application/json',
                ...options.headers,
            },
            ...options,
        });

        const data = await response.json();

        if (!response.ok) {
            return {
                success: false,
                error: data.error || data.message || `HTTP error! status: ${response.status}`,
            } as T;
        }

        return data as T;
    } catch (error: unknown) {
        console.error('API Request Error:', error);
        const errorMessage = error instanceof Error ? error.message : 'Network error occurred';
        return {
            success: false,
            error: errorMessage,
        } as T;
    }
}

