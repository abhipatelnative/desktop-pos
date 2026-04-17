import { Request, Response } from 'express';
import { sendTopicNotification, subscribeToTopic, unsubscribeFromTopic } from '../services/fcmService';

export const fcmController = {
    /**
     * Subscribe a device token to a topic
     */
    subscribe: async (req: Request, res: Response) => {
        const { token, topic } = req.body;

        if (!token || !topic) {
            return res.status(400).json({ success: false, error: 'Token and topic are required' });
        }

        try {
            const success = await subscribeToTopic(token, topic);
            if (success) {
                res.status(200).json({ success: true, message: `Successfully subscribed to topic ${topic}` });
            } else {
                res.status(500).json({ success: false, error: 'Failed to subscribe to topic. Ensure Firebase Admin is correctly configured.' });
            }
        } catch (error: any) {
            res.status(500).json({ success: false, error: error.message });
        }
    },

    /**
     * Unsubscribe a device token from a topic
     */
    unsubscribe: async (req: Request, res: Response) => {
        const { token, topic } = req.body;

        if (!token || !topic) {
            return res.status(400).json({ success: false, error: 'Token and topic are required' });
        }

        try {
            const success = await unsubscribeFromTopic(token, topic);
            if (success) {
                res.status(200).json({ success: true, message: `Successfully unsubscribed from topic ${topic}` });
            } else {
                res.status(500).json({ success: false, error: 'Failed to unsubscribe from topic' });
            }
        } catch (error: any) {
            res.status(500).json({ success: false, error: error.message });
        }
    },

    /**
     * Send a notification to a specific topic
     */
    sendNotification: async (req: Request, res: Response) => {
        const { topic, title, body, data } = req.body;

        if (!topic || !title || !body) {
            return res.status(400).json({ success: false, error: 'Topic, title, and body are required' });
        }

        try {
            const success = await sendTopicNotification(topic, title, body, data);
            if (success) {
                res.status(200).json({ success: true, message: `Notification sent to topic ${topic}` });
            } else {
                res.status(500).json({ success: false, error: 'Failed to send notification. Ensure Firebase Admin is correctly configured.' });
            }
        } catch (error: any) {
            res.status(500).json({ success: false, error: error.message });
        }
    }
};
