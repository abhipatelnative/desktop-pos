/**
 * Email Controller
 * 
 * Handles HTTP requests related to email operations.
 * Controllers should be thin - delegate business logic to services.
 */

import { Request, Response } from 'express';
import { EmailService, LeadData, PropertyData } from '../services';

// Create a single instance of the email service
const emailService = new EmailService();

/**
 * Send booking notification email
 * POST /api/email/booking
 */
export const sendBookingEmail = async (req: Request, res: Response): Promise<void> => {
    try {
        const {
            name,
            email,
            contact,
            whatsappNumber,
            address,
            preferredMethod,
            properties,
            purposeOfBooking
        } = req.body;

        // Validate required fields
        if (!name || !email || !contact || !properties || !Array.isArray(properties)) {
            res.status(400).json({
                success: false,
                error: 'Missing required fields: name, email, contact, properties'
            });
            return;
        }

        // Validate properties array
        for (const property of properties as PropertyData[]) {
            if (!property.name) {
                res.status(400).json({
                    success: false,
                    error: 'Each property must have a name'
                });
                return;
            }
        }

        const leadData: LeadData = {
            name,
            email,
            contact,
            whatsappNumber,
            address,
            preferredMethod: preferredMethod || 'email',
            properties,
            purposeOfBooking
        };

        const result = await emailService.sendBookingNotification(leadData);

        res.json({
            success: true,
            message: 'Booking email sent successfully',
            messageId: result.messageId
        });

    } catch (error) {
        console.error('Error in sendBookingEmail controller:', error);
        res.status(500).json({
            success: false,
            error: (error as Error).message || 'Failed to send booking email'
        });
    }
};
