import multer, { FileFilterCallback } from 'multer';
import { Request } from 'express';

// Memory storage is fine for these chunks as they'll be streamed to Supabase
const storage = multer.memoryStorage();

const fileFilter = (req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
    const allowedMimeTypes = [
        'text/csv',
        'application/zip',
        'application/x-zip-compressed'
    ];

    const isAllowedMime = allowedMimeTypes.includes(file.mimetype);
    const isAllowedExt = file.originalname.toLowerCase().endsWith('.csv') || file.originalname.toLowerCase().endsWith('.zip');

    if (isAllowedMime || isAllowedExt) {
        cb(null, true);
    } else {
        cb(new Error('Only ZIP and CSV files are allowed'));
    }
};

export const importUpload = multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: {
        fileSize: 50 * 1024 * 1024, // 50MB limit for full bundles
    }
});

export const uploadImportFile = importUpload.single('file');
