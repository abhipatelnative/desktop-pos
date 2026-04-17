/**
 * Error Handler Middleware
 * 
 * Global error handling middleware for the application.
 */

import { Request, Response, NextFunction } from 'express';

// Custom error interface
interface AppError extends Error {
    statusCode?: number;
}

/**
 * Global error handler middleware
 */
export const errorHandler = (
    err: AppError,
    _req: Request,
    res: Response,
    _next: NextFunction
): void => {
    console.error('Error:', err);

    // Default error
    const statusCode = err.statusCode || 500;
    const message = err.message || 'Internal Server Error';

    res.status(statusCode).json({
        success: false,
        error: message,
        ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
    });
};

/**
 * Not Found Middleware
 * 
 * Handle 404 errors for undefined routes.
 */
export const notFound = (req: Request, res: Response, _next: NextFunction): void => {
    res.status(404).json({
        success: false,
        error: `Route not found: ${req.method} ${req.originalUrl}`
    });
};
