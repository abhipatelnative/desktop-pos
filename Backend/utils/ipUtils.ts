/**
 * IP Address Utilities
 * 
 * Helper functions to reliably extract client IP addresses from HTTP requests.
 */

import { Request } from 'express';

/**
 * Extracts the client's public IP address from the request.
 * Handles various proxy scenarios (nginx, cloudflare, etc.)
 * 
 * @param req - Express request object
 * @returns The client's IP address or null if not detectable
 */
export function getClientIp(req: Request): string | null {
    // Check X-Forwarded-For header (most common proxy header)
    const xForwardedFor = req.headers['x-forwarded-for'];
    if (xForwardedFor) {
        // X-Forwarded-For can contain multiple IPs, first one is the original client
        const ips = Array.isArray(xForwardedFor)
            ? xForwardedFor[0]
            : xForwardedFor.split(',')[0];
        return ips.trim();
    }

    // Check X-Real-IP header (nginx)
    const xRealIp = req.headers['x-real-ip'];
    if (xRealIp) {
        return Array.isArray(xRealIp) ? xRealIp[0] : xRealIp;
    }

    // Check CF-Connecting-IP header (Cloudflare)
    const cfConnectingIp = req.headers['cf-connecting-ip'];
    if (cfConnectingIp) {
        return Array.isArray(cfConnectingIp) ? cfConnectingIp[0] : cfConnectingIp;
    }

    // Fallback to socket remote address
    const remoteAddress = req.socket?.remoteAddress;
    if (remoteAddress) {
        // Handle IPv6-mapped IPv4 addresses (::ffff:192.168.1.1)
        if (remoteAddress.startsWith('::ffff:')) {
            return remoteAddress.substring(7);
        }
        return remoteAddress;
    }

    return null;
}

/**
 * Validates if a client IP matches the expected server IP.
 * 
 * @param clientIp - The client's detected IP address
 * @param serverIp - The expected server/restaurant IP address
 * @returns True if IPs match, false otherwise
 */
export function validateIpMatch(clientIp: string | null, serverIp: string | null): boolean {
    if (!clientIp || !serverIp) {
        return false;
    }
    return clientIp === serverIp;
}
