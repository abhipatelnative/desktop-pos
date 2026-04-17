import { Router } from 'express';
import * as razorpayController from '../controllers/razorpayController';

const router = Router();

// Order Creation
router.post('/create-order', razorpayController.createOrder);

// Payment Verification
router.post('/verify-payment', razorpayController.verifyPayment);

export default router;
