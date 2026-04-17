/**
 * Email Routes
 * 
 * Defines all routes related to email operations.
 */

import { Router } from 'express';
import { emailController } from '../controllers';

const router = Router();

/**
 * @route   POST /api/email/booking
 * @desc    Send booking notification email
 * @access  Public
 */
router.post('/booking', emailController.sendBookingEmail);

export default router;
