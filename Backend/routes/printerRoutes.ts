import { Router } from 'express';
import { printerController } from '../controllers/printerController';

const router = Router();

router.post('/sync', printerController.syncPrinters);
router.post('/:printerId/test-print', printerController.testPrintKOT);
router.get('/agent/download', printerController.downloadAgent);

export default router;
