/**
 * Upload Middleware
 * 
 * Handles file uploads using multer
 */

import multer, { FileFilterCallback } from 'multer';
import { Request } from 'express';

// Configure multer to use memory storage
const storage = multer.memoryStorage();

// File filter to allow images or CSVs
const fileFilter = (req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
    if (file.mimetype.startsWith('image/') ||
        file.mimetype === 'text/csv' ||
        file.originalname.endsWith('.csv')) {
        cb(null, true);
    } else {
        cb(new Error('Only images and CSV files are allowed'));
    }
};

// Configure multer
export const upload = multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: {
        fileSize: 5 * 1024 * 1024, // 5MB limit
    }
});

// Single file upload middleware
export const uploadSingle = upload.single('image');

// CSV file upload middleware
export const csvUpload = upload.single('file');

