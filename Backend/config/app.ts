/**
 * Application Configuration
 * 
 * General application settings and configurations.
 */

import dotenv from 'dotenv';
dotenv.config();

export interface AppConfig {
    port: number;
    nodeEnv: string;
    corsOrigins: string;
    apiPrefix: string;
}

export const appConfig: AppConfig = {
    // Server settings
    port: parseInt(process.env.PORT || '3002', 10),
    nodeEnv: process.env.NODE_ENV || 'development',

    // CORS settings
    corsOrigins: process.env.CORS_ORIGINS || '*',

    // API prefix
    apiPrefix: '/api',
};
