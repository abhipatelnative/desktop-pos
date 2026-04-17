import * as admin from 'firebase-admin';
import path from 'path';
import fs from 'fs';
import { FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY } from '../config/credentials';

let isInitialized = false;

export const initializeFirebase = () => {
    if (isInitialized) return;

    try {
        // First try loading from local JSON file
        const serviceAccountPath = path.join(process.cwd(), 'firebase-admin-key.json');

        if (fs.existsSync(serviceAccountPath)) {
            console.log('📄 Initializing Firebase Admin with local key file');
            const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));
            admin.initializeApp({
                credential: admin.credential.cert(serviceAccount)
            });
            isInitialized = true;
            console.log('✅ Firebase Admin initialized successfully');
            return;
        }

        // Fallback to environment variables
        if (FIREBASE_PROJECT_ID && FIREBASE_CLIENT_EMAIL && FIREBASE_PRIVATE_KEY) {
            console.log('🔐 Initializing Firebase Admin with environment credentials');
            admin.initializeApp({
                credential: admin.credential.cert({
                    projectId: FIREBASE_PROJECT_ID,
                    clientEmail: FIREBASE_CLIENT_EMAIL,
                    privateKey: FIREBASE_PRIVATE_KEY,
                })
            });
            isInitialized = true;
            console.log('✅ Firebase Admin initialized successfully (via env vars)');
            return;
        }

        console.warn('⚠️ Firebase initialization skipped: No valid credentials found.');
    } catch (error) {
        console.error('❌ Failed to initialize Firebase Admin:', error);
    }
};

/**
 * Send an FCM notification to a specific topic
 */
export const sendTopicNotification = async (
    topic: string,
    title: string,
    body: string,
    data?: Record<string, string>
): Promise<boolean> => {
    if (!isInitialized) {
        initializeFirebase();
    }

    if (!isInitialized) {
        console.warn('⚠️ Cannot send FCM notification: Firebase is not initialized');
        return false;
    }

    try {
        const message = {
            // notification: {
            //     title,
            //     body
            // },
            data: data || {},
            topic: topic
        };

        const response = await admin.messaging().send(message);
        console.log(`📤 Successfully sent notification to topic '${topic}'. Message ID:`, response);
        return true;
    } catch (error) {
        console.error(`❌ Error sending notification to topic '${topic}':`, error);
        return false;
    }
};

/**
 * Subscribe devices to an FCM topic
 */
export const subscribeToTopic = async (
    tokens: string | string[],
    topic: string
): Promise<boolean> => {
    if (!isInitialized) {
        initializeFirebase();
    }

    if (!isInitialized) {
        console.warn('⚠️ Cannot subscribe to topic: Firebase is not initialized');
        return false;
    }

    try {
        const tokenArray = Array.isArray(tokens) ? tokens : [tokens];

        if (tokenArray.length === 0) return false;

        const response = await admin.messaging().subscribeToTopic(tokenArray, topic);
        console.log(`📡 Successfully subscribed to topic '${topic}':`, response.successCount, 'successful,', response.failureCount, 'failed');

        if (response.failureCount > 0) {
            response.errors.forEach(error => {
                console.warn(`⚠️ Failed to subscribe token index ${error.index}: ${error.error?.message}`);
            });
        }

        return response.successCount > 0;
    } catch (error) {
        console.error(`❌ Error subscribing to topic '${topic}':`, error);
        return false;
    }
};

/**
 * Unsubscribe devices from an FCM topic
 */
export const unsubscribeFromTopic = async (
    tokens: string | string[],
    topic: string
): Promise<boolean> => {
    if (!isInitialized) {
        initializeFirebase();
    }

    if (!isInitialized) {
        console.warn('⚠️ Cannot unsubscribe from topic: Firebase is not initialized');
        return false;
    }

    try {
        const tokenArray = Array.isArray(tokens) ? tokens : [tokens];

        if (tokenArray.length === 0) return false;

        const response = await admin.messaging().unsubscribeFromTopic(tokenArray, topic);
        console.log(`🔕 Successfully unsubscribed from topic '${topic}':`, response.successCount, 'successful,', response.failureCount, 'failed');

        return response.successCount > 0;
    } catch (error) {
        console.error(`❌ Error unsubscribing from topic '${topic}':`, error);
        return false;
    }
};
