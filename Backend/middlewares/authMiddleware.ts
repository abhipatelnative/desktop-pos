/**
 * Authentication Middleware
 * 
 * Validates Bearer tokens for API authentication.
 * Uses Supabase to verify JWT tokens.
 */

import { Request, Response, NextFunction } from 'express';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } from '../config/credentials';

// Initialize Supabase client
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// Extend Request type to include user information
declare global {
    namespace Express {
        interface Request {
            user?: {
                id: string;
                email?: string;
                role?: string;
            };
        }
    }
}

/**
 * Middleware to authenticate requests using Bearer token
 * Extracts and validates JWT token from Authorization header
 */
export const authenticate = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader) {
            return res.status(401).json({
                success: false,
                error: 'Authorization header is required'
            });
        }

        if (!authHeader.startsWith('Bearer ')) {
            return res.status(401).json({
                success: false,
                error: 'Invalid authorization format. Use: Bearer <token>'
            });
        }

        const token = authHeader.substring(7); // Remove 'Bearer ' prefix

        if (!token) {
            return res.status(401).json({
                success: false,
                error: 'Token is required'
            });
        }

        // Verify token with Supabase
        console.log(`[auth] Verifying token against Supabase URL: ${SUPABASE_URL}`);
        const { data: { user }, error } = await supabase.auth.getUser(token);

        if (error || !user) {
            console.error('[auth] Token verification failed:', error?.message || 'No user found');
            return res.status(401).json({
                success: false,
                error: 'Invalid or expired token',
                debug: error?.message
            });
        }
        console.log(`[auth] User verified: ${user.email} (${user.id})`);

        // Attach user to request object
        req.user = {
            id: user.id,
            email: user.email,
            role: user.user_metadata?.role || 'user'
        };

        next();
    } catch (error: any) {
        console.error('Authentication error:', error);
        return res.status(500).json({
            success: false,
            error: 'Authentication failed'
        });
    }
};

/**
 * Optional authentication - doesn't fail if no token is provided
 * But attaches user info if valid token is present
 */
export const optionalAuth = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return next();
        }

        const token = authHeader.substring(7);

        if (!token) {
            return next();
        }

        const { data: { user }, error } = await supabase.auth.getUser(token);

        if (!error && user) {
            req.user = {
                id: user.id,
                email: user.email,
                role: user.user_metadata?.role || 'user'
            };
        }

        next();
    } catch (error) {
        // Continue without authentication
        next();
    }
};
