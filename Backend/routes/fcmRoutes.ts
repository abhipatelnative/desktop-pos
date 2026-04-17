import { Router } from 'express';
import { fcmController } from '../controllers/fcmController';
import { authenticate } from '../middlewares';

const router = Router();

// FCM Topic Subscription and Notification endpoints
router.post('/subscribe', authenticate, fcmController.subscribe);
router.post('/unsubscribe', authenticate, fcmController.unsubscribe);
router.post('/send', authenticate, fcmController.sendNotification);

export default router;
