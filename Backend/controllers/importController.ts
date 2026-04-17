import { Request, Response } from 'express';
import { supabase } from '../config/database';
import * as unzipper from 'unzipper';
import { processPetPoojaCSVData } from './petpoojaImportController';
import fetch from 'node-fetch';

/**
 * Start a ZIP import job
 */
export const startZipImport = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { zipPath } = req.body;
        let userId = req.headers['x-user-id'] as string;

        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        if (userId && !uuidRegex.test(userId)) {
            userId = null as any;
        }

        if (!zipPath) {
            return res.status(400).json({ success: false, error: 'ZIP path is required' });
        }

        // 1. Create the job record
        const { data: job, error: jobError } = await supabase
            .from('pos_import_jobs')
            .insert({
                restaurant_id: restaurantId,
                user_id: userId,
                zip_path: zipPath,
                status: 'queued',
                total_files: 0,
                processed_files: 0
            })
            .select()
            .single();

        if (jobError) throw jobError;

        // 2. Start background processing (don't await)
        processZipBackground(job.id, restaurantId, userId, zipPath).catch(err => {
            console.error(`❌ Global ZIP Process Error [Job ${job.id}]:`, err);
        });

        return res.status(202).json({
            success: true,
            message: 'Import job queued successfully',
            jobId: job.id
        });

    } catch (error: any) {
        console.error('❌ Start ZIP Import Error:', error);
        return res.status(500).json({ success: false, error: error.message });
    }
};

/**
 * Get the status of an import job
 */
export const getImportJobStatus = async (req: Request, res: Response) => {
    try {
        const { jobId } = req.params;

        const { data: job, error: jobError } = await supabase
            .from('pos_import_jobs')
            .select(`
                *,
                tasks:pos_import_tasks(*)
            `)
            .eq('id', jobId)
            .single();

        if (jobError) throw jobError;

        return res.status(200).json({
            success: true,
            job
        });

    } catch (error: any) {
        console.error('❌ Get Job Status Error:', error);
        return res.status(500).json({ success: false, error: error.message });
    }
};

/**
 * Get active jobs for a restaurant (for persistent UI)
 */
export const getActiveImportJobs = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;

        const { data: jobs, error: jobError } = await supabase
            .from('pos_import_jobs')
            .select('*')
            .eq('restaurant_id', restaurantId)
            .in('status', ['queued', 'processing'])
            .order('created_at', { ascending: false });

        if (jobError) throw jobError;

        return res.status(200).json({
            success: true,
            jobs: jobs || []
        });

    } catch (error: any) {
        console.error('❌ Get Active Jobs Error:', error);
        return res.status(500).json({ success: false, error: error.message });
    }
};

/**
 * Background worker to process the ZIP
 */
async function processZipBackground(jobId: string, restaurantId: string, userId: string | null, zipPath: string) {
    try {
        // Update job status to processing
        await supabase.from('pos_import_jobs').update({ status: 'processing' }).eq('id', jobId);

        // 1. Get Signed URL for the ZIP from Supabase Storage
        // Using dedicated 'imports' bucket
        const { data, error: urlError } = await supabase.storage
            .from('imports')
            .createSignedUrl(zipPath, 3600); // 1 hour

        if (urlError) throw urlError;
        if (!data?.signedUrl) throw new Error('Could not generate signed URL for ZIP');

        // 2. Fetch and Stream-Unzip
        const response = await fetch(data.signedUrl);
        if (!response.ok) throw new Error(`Failed to download ZIP: ${response.statusText}`);

        const directory = await unzipper.Open.buffer(await response.buffer());

        // Filter for CSV files (case-insensitive)
        const csvFiles = directory.files.filter(f => f.path.toLowerCase().endsWith('.csv') && !f.path.startsWith('__MACOSX/'));

        // Update total files in job
        await supabase.from('pos_import_jobs').update({ total_files: csvFiles.length }).eq('id', jobId);

        if (csvFiles.length === 0) {
            await supabase.from('pos_import_jobs').update({ status: 'completed', error_message: 'No CSV files found in ZIP' }).eq('id', jobId);
            return;
        }

        let processedCount = 0;

        for (const file of csvFiles) {
            const filename = file.path.split('/').pop() || file.path;

            // Create task record
            const { data: task, error: taskError } = await supabase
                .from('pos_import_tasks')
                .insert({
                    job_id: jobId,
                    filename: file.path, // Use full path to avoid collision in ZIP
                    status: 'processing'
                })
                .select()
                .single();

            if (taskError) {
                console.error(`❌ Task Create Error [${file.path}]:`, taskError);
                continue;
            }

            try {
                // Stream the file content
                const contentBuffer = await file.buffer();
                const contentString = contentBuffer.toString('utf8');

                // Process the CSV
                const result = await processPetPoojaCSVData(contentString, restaurantId, userId);

                // Update task status
                await supabase.from('pos_import_tasks').update({
                    status: 'completed',
                    summary: result.summary
                }).eq('id', task.id);

            } catch (err: any) {
                console.error(`❌ File Process Error [${file.path}]:`, err);
                await supabase.from('pos_import_tasks').update({
                    status: 'failed',
                    error_message: err.message
                }).eq('id', task.id);
            }

            processedCount++;
            // Update overall job progress
            await supabase.from('pos_import_jobs').update({ processed_files: processedCount }).eq('id', jobId);
        }

        // Final job status
        await supabase.from('pos_import_jobs').update({ status: 'completed' }).eq('id', jobId);

    } catch (error: any) {
        console.error(`❌ ZIP Process Error [Job ${jobId}]:`, error);
        await supabase.from('pos_import_jobs').update({
            status: 'failed',
            error_message: error.message
        }).eq('id', jobId);
    }
}

/**
 * Proxy upload for files to bypass front-end RLS restrictions
 */
export const uploadFile = async (req: Request, res: Response) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, error: 'No file uploaded' });
        }

        const fileName = `${Date.now()}_${req.file.originalname}`;

        const { data, error: uploadError } = await supabase.storage
            .from('imports')
            .upload(fileName, req.file.buffer, {
                contentType: req.file.mimetype,
                upsert: true
            });

        if (uploadError) throw uploadError;

        return res.status(200).json({
            success: true,
            path: data.path
        });

    } catch (error: any) {
        console.error('❌ Backend Upload Proxy Error:', error);
        return res.status(500).json({ success: false, error: error.message });
    }
};
