/**
 * Routes Index
 * 
 * Main router that combines all route modules.
 * Add new route modules here as you create them.
 */

import { Router, Request, Response } from 'express';

const router = Router();

// Import route modules
import emailRoutes from './emailRoutes';
import posRoutes from './posRoutes';
import printerRoutes from './printerRoutes';
import kotRoutes from './kotRoutes';
import orderRoutes from './orderRoutes';
import notesRoutes from './notesRoutes';
import discountRoutes from './discountRoutes';
import fcmRoutes from './fcmRoutes';
import inventoryRoutes from './inventoryRoutes';
import { bulkImportBill } from '../controllers/bulkImportController';

// Mount routes
router.use('/email', emailRoutes);
router.use('/pos', posRoutes);
router.use('/pos', notesRoutes); // Mount notes under /pos prefix as well to match planned structure
router.use('/printers', printerRoutes);
router.use('/kots', kotRoutes);
router.use('/orders', orderRoutes);
router.use('/discount', discountRoutes);
router.use('/fcm', fcmRoutes);
router.use('/inventory', inventoryRoutes);

// Bulk Import Route
router.post('/restaurants/:restaurantId/bulk-import-bill', bulkImportBill);

// Health check route
router.get('/health', (_req: Request, res: Response) => {
    res.json({
        status: 'OK',
        message: 'API is running',
        timestamp: new Date().toISOString()
    });
});

// Test route
router.get('/test', (_req: Request, res: Response) => {
    res.json({ message: 'Test route working!' });
});

export default router;
