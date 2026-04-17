import { Router } from 'express';
import { kotController } from '../controllers/kotController';
import { authenticate } from '../middlewares';

const router = Router();

router.post('/generate', authenticate, kotController.generateKOT);
router.put('/:kotId/status', authenticate, kotController.updateStatus);
router.put('/:kotId', authenticate, kotController.updateKOT);
router.delete('/:kotId', authenticate, kotController.deleteKOT);
router.post('/:kotId/reprint', authenticate, kotController.reprintKOT);
router.get('/restaurants/:restaurantId/pending', authenticate, kotController.getPendingKOTs);
router.get('/restaurants/:restaurantId/kots', authenticate, kotController.getAllKOTs);

export default router;
