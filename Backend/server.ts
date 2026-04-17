/**
 * Server Entry Point
 *
 * Main entry point for the backend application.
 * This file initializes Express and mounts all routes and middlewares.
 */


import express, { Application, Request, Response } from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yamljs';
import path from 'path';
import fs from 'fs';
import morgan from 'morgan';


// Load environment variables
dotenv.config();


// Import configuration
import { appConfig } from './config';


// Import routes
import routes from './routes';
import razorpayRoutes from './routes/razorpayRoutes';


// Import middlewares
import { errorHandler, notFound } from './middlewares';


// Import controllers for legacy route support
import { emailController } from './controllers';
import { printerController } from './controllers/printerController';
import { initializeStorage } from './utils/storageInit';
import { initializeFirebase } from './services/fcmService';


// Initialize Express app
const app: Application = express();
const httpServer = createServer(app);


// ==============================================
// SOCKET.IO SETUP
// ==============================================


// Get CORS origins from environment or allow all
const corsOrigins = process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(',').map(origin => origin.trim())
    : '*'; // Allow all origins

// Note: When using '*', all origins are allowed including printer agents

// const io = new Server(httpServer, {
//     cors: {
//         // origin: corsOrigins,
//         origin: [
//             "https://meadowdejalsa.in",
//             "https://www.meadowdejalsa.in",
//             "http://localhost:3000"           // Keep localhost for testing
//         ],
//         methods: ['GET', 'POST'],
//         // Note: credentials cannot be true when origin is '*'
//         credentials: corsOrigins === '*' ? false : true
//     },
//     // Allow connections from behind proxy (nginx)
//     allowEIO3: true,
//     // Path for Socket.IO (default is /socket.io/)
//     path: '/socket.io/',
//     // Transports allowed
//     transports: ['polling', 'websocket'],
//     // Allow upgrade from polling to websocket
//     allowUpgrades: true,
//     // Ping timeout for connections behind proxy
//     pingTimeout: 60000,
//     pingInterval: 25000
// });
// ... imports

// ==============================================
// SOCKET.IO SETUP
// ==============================================

const io = new Server(httpServer, {
    cors: {
        // ✅ Allow your specific domains
        origin: [
            "https://meadowdejalsa.in",
            "https://www.meadowdejalsa.in",
            "http://localhost:3000",
            "http://localhost:8080",
        ],
        methods: ['GET', 'POST'],

        // ✅ Always true, because we are using specific origins (not '*')
        credentials: true
    },
    // Allow connections from behind proxy (nginx/apache)
    allowEIO3: true,
    path: '/socket.io/',
    transports: ['polling', 'websocket'],
    allowUpgrades: true,
    pingTimeout: 60000,
    pingInterval: 25000
});

// ... rest of the file


// Make io available to controllers
app.set('io', io);


// Socket.IO connection handling
io.on('connection', (socket) => {
    console.log(`🔌 Client connected: ${socket.id}`);


    socket.on('join-restaurant', (restaurantId: string) => {
        socket.join(`restaurant:${restaurantId}`);
        console.log(`🏪 Socket ${socket.id} joined restaurant:${restaurantId}`);
    });


    socket.on('join-department', (departmentId: string) => {
        socket.join(`department:${departmentId}`);
        console.log(`🏪 Socket ${socket.id} joined department:${departmentId}`);
    });


    socket.on('leave-restaurant', (restaurantId: string) => {
        socket.leave(`restaurant:${restaurantId}`);
    });


    // Handle KOT printed status update from print agent (no auth required)
    socket.on('kot-printed', async (data: { kotId: string, status: string }) => {
        try {
            // Skip if kotId is null/undefined (e.g., print-only MOVE KOTs)
            if (!data.kotId) {
                console.log('⚠️ Skipping KOT status update - no kotId provided (print-only KOT)');
                return;
            }

            const { createClient } = require('@supabase/supabase-js');
            const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = require('./config/credentials');
            const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

            await supabase
                .from('kot_tickets')
                .update({ status: data.status, printed_at: new Date().toISOString() })
                .eq('id', data.kotId);

            console.log(`✅ KOT ${data.kotId.substring(0, 8)}... status updated to ${data.status}`);
        } catch (error) {
            console.error('⚠️ Failed to update KOT status:', error);
        }
    });


    // Handle IP detection request for IP restriction setup
    socket.on('detect-ip', () => {
        // Get client IP from socket handshake
        const xForwardedFor = socket.handshake.headers['x-forwarded-for'];
        let clientIp: string | null = null;

        if (xForwardedFor) {
            clientIp = Array.isArray(xForwardedFor)
                ? xForwardedFor[0]
                : xForwardedFor.split(',')[0].trim();
        } else if (socket.handshake.headers['x-real-ip']) {
            const xRealIp = socket.handshake.headers['x-real-ip'];
            clientIp = Array.isArray(xRealIp) ? xRealIp[0] : xRealIp;
        } else if (socket.handshake.address) {
            clientIp = socket.handshake.address;
            // Handle IPv6-mapped IPv4
            if (clientIp.startsWith('::ffff:')) {
                clientIp = clientIp.substring(7);
            }
        }

        console.log(`🌐 IP detection requested by ${socket.id}: ${clientIp}`);
        socket.emit('ip-detected', { ip: clientIp });
    });


    socket.on('disconnect', () => {
        console.log(`🔌 Client disconnected: ${socket.id}`);
    });
});


export { io };


// ==============================================
// MIDDLEWARES
// ==============================================


// Enable CORS
app.use(cors());

// HTTP Request Logger
app.
    use(morgan('dev'));


// Parse JSON bodies
app.use(express.json());


// Parse URL-encoded bodies
app.use(express.urlencoded({ extended: true }));


// ==============================================
// SWAGGER DOCUMENTATION
// ==============================================


// Load swagger document
const swaggerPath = path.join(__dirname, 'swagger.yaml');
let swaggerDocument: any = null;

try {
    if (fs.existsSync(swaggerPath)) {
        swaggerDocument = YAML.load(swaggerPath);
    } else {
        console.warn('⚠️  swagger.yaml not found at:', swaggerPath);
        console.warn('⚠️  Swagger UI will not be available');
    }
} catch (error) {
    console.error('⚠️  Failed to load swagger.yaml:', error);
    console.warn('⚠️  Swagger UI will not be available');
}

// Serve swagger UI at /api-docs (only if swagger document loaded)
if (swaggerDocument) {
    app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument, {
        customCss: '.swagger-ui .topbar { display: none }',
        customSiteTitle: 'Meadow De Jalsa POS API Documentation'
    }));
} else {
    app.use('/api-docs', (req, res) => {
        res.status(503).json({
            error: 'Swagger documentation not available',
            message: 'swagger.yaml file not found or could not be loaded'
        });
    });
}


// ==============================================
// ROUTES
// ==============================================


// Mount all API routes under /api prefix
app.use(appConfig.apiPrefix, routes);

// Mount Razorpay routes
app.use('/api/razorpay', razorpayRoutes);


// Legacy route support (for backward compatibility)
// Can be removed once all clients are updated
app.post('/api/send-booking-email', emailController.sendBookingEmail);


// Root route
app.get('/', (_req: Request, res: Response) => {
    res.json({
        message: 'Meadow De Jalsa Backend API',
        version: '1.0.0',
        docs: '/api-docs',
        health: '/api/health'
    });
});


// ==============================================
// ERROR HANDLING
// ==============================================


// Handle 404 errors
app.use(notFound);


// Global error handler
app.use(errorHandler);


// ==============================================
// START SERVER
// ==============================================


const PORT = appConfig.port;


httpServer.listen(PORT, async () => {
    // Initialize required storage buckets
    await initializeStorage();

    // Initialize Firebase Admin SDK for FCM notifications
    initializeFirebase();

    console.log(`
╔════════════════════════════════════════════════╗
║     Meadow De Jalsa Backend API Server         ║
╠════════════════════════════════════════════════╣
║  Status:     Running                           ║
║  Port:       ${PORT}                              ║
║  Mode:       ${appConfig.nodeEnv.padEnd(20)}   ║
║  Supabase:   ${(process.env.SUPABASE_URL || 'Local (Default)').padEnd(20)}   ║
║  API:        http://localhost:${PORT}/api          ║
║  Docs:       http://localhost:${PORT}/api-docs     ║
║  Socket.IO:  Ready                             ║
╚════════════════════════════════════════════════╝
    `);
});


export default app;



