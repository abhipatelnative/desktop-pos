/**
 * Verify IP Middleware
 *
 * Checks if the request is coming from the authorized restaurant IP.
 * If not, it blocks the request and broadcasts an IP mismatch event
 * to all connected devices via Socket.io.
 */

import { Request, Response, NextFunction } from 'express';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } from '../config/credentials';
import { getClientIp, validateIpMatch } from '../utils/ipUtils';

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

export interface IpVerifiedRequest extends Request {
    restaurantId?: string;
    posUser?: {
        id: string;
        user_id: string;
        pos_role: string;
        can_update_ip: boolean;
    };
}

/**
 * Middleware to verify the client's IP against the restaurant's allowed IP.
 * This should be applied to all POS and Order routes.
 */
export const verifyIpMiddleware = async (
    req: IpVerifiedRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        // Get restaurant ID from various sources
        const restaurantId = req.headers['x-restaurant-id'] as string ||
            req.body?.restaurant_id ||
            req.params?.restaurantId;

        if (!restaurantId) {
            // If no restaurant ID, skip IP check (some routes might not have it)
            return next();
        }

        // Fetch restaurant IP settings
        const { data: restaurant, error: restaurantError } = await supabase
            .from('restaurants')
            .select('id, server_ip, is_ip_check_enabled')
            .eq('id', restaurantId)
            .eq('is_deleted', false)
            .single();

        if (restaurantError || !restaurant) {
            return next(); // Restaurant not found, skip check
        }

        // If IP check is disabled, allow the request
        if (!restaurant.is_ip_check_enabled) {
            return next();
        }

        // Get client IP - prefer manual override from mobile app/body if provided
        const clientIp = req.body?.client_ip ||
            req.headers['x-client-ip'] as string ||
            getClientIp(req);

        // If no server IP is configured, skip check
        if (!restaurant.server_ip) {
            return next();
        }

        // Validate IP match
        const isMatch = validateIpMatch(clientIp, restaurant.server_ip);

        if (isMatch) {
            // IP matches, allow request
            return next();
        }

        // IP Mismatch detected!
        console.log(`🚨 IP Mismatch for restaurant ${restaurantId}: Expected ${restaurant.server_ip}, Got ${clientIp}`);

        // Broadcast lockdown event to all connected devices
        const io = req.app.get('io');
        if (io) {
            io.to(`restaurant:${restaurantId}`).emit('ip_mismatch_lockdown', {
                detectedIp: clientIp,
                expectedIp: restaurant.server_ip,
                timestamp: new Date().toISOString()
            });
            console.log(`📡 Broadcasted ip_mismatch_lockdown to restaurant:${restaurantId}`);
        }

        // Return 403 with mismatch code
        return res.status(403).json({
            success: false,
            code: 'IP_MISMATCH_RECOVERY',
            error: 'Network change detected. Please verify your connection.',
            detectedIp: clientIp,
            expectedIp: restaurant.server_ip
        });

    } catch (error) {
        console.error('Error in verifyIpMiddleware:', error);
        // On error, allow the request to proceed (fail-open for usability)
        return next();
    }
};
