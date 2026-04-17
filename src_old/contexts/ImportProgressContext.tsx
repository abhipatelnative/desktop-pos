import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { getImportJobStatus, getActiveImportJobs, startZipImport, uploadImportFile } from '@/services/orderApi';
import { useToast } from '@/hooks/use-toast';
import { supabase } from "@/integrations/supabase/client";

interface ImportTask {
    id: string;
    filename: string;
    status: 'queued' | 'processing' | 'completed' | 'failed' | 'uploading';
    summary?: { success: number; duplicates: number; errors: number };
    error_message?: string;
}

interface ImportJob {
    id: string;
    status: 'queued' | 'processing' | 'completed' | 'failed' | 'uploading';
    total_files: number;
    processed_files: number;
    error_message?: string;
    tasks?: ImportTask[];
    isVirtual?: boolean; // For client-side only state (like uploading)
}

interface ImportProgressContextType {
    activeJobs: ImportJob[];
    addJob: (jobId: string) => void;
    refreshJobs: (restaurantId: string) => Promise<void>;
    uploadAndStartZIPImport: (restaurantId: string, file: File, userId: string) => Promise<void>;
}

const ImportProgressContext = createContext<ImportProgressContextType | undefined>(undefined);

export const ImportProgressProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [activeJobs, setActiveJobs] = useState<ImportJob[]>([]);
    const { toast } = useToast();

    const fetchJobStatus = useCallback(async (jobId: string) => {
        const response = await getImportJobStatus(jobId);
        if (response.success && response.job) {
            return response.job as ImportJob;
        }
        return null;
    }, []);

    const refreshJobs = useCallback(async (restaurantId: string) => {
        const response = await getActiveImportJobs(restaurantId);
        if (response.success && response.jobs) {
            setActiveJobs(response.jobs as ImportJob[]);
        }
    }, []);

    const addJob = useCallback((jobId: string) => {
        setActiveJobs(prev => {
            if (prev.find(j => j.id === jobId)) return prev;
            return [...prev, { id: jobId, status: 'queued', total_files: 0, processed_files: 0 }];
        });
    }, []);

    const uploadAndStartZIPImport = useCallback(async (restaurantId: string, file: File, userId: string) => {
        const tempId = `upload_${Date.now()}`;

        // 1. Add virtual "uploading" job
        setActiveJobs(prev => [...prev, {
            id: tempId,
            status: 'uploading',
            total_files: 0,
            processed_files: 0,
            isVirtual: true
        }]);

        try {
            // 2. Upload to Storage via Backend Proxy (to bypass RLS)
            const uploadResult = await uploadImportFile(file);

            if (!uploadResult.success || !uploadResult.path) {
                throw new Error(uploadResult.error || 'Upload failed');
            }

            // 3. Start job on backend
            const response = await startZipImport(restaurantId, uploadResult.path, userId);

            if (response.success && response.jobId) {
                // 4. Replace virtual job with real one
                setActiveJobs(prev => prev.map(j =>
                    j.id === tempId ? { ...j, id: response.jobId!, status: 'queued', isVirtual: false } : j
                ));
            } else {
                throw new Error(response.error || "Failed to start ZIP import");
            }
        } catch (error: any) {
            console.error('❌ Background Upload Error:', error);
            setActiveJobs(prev => prev.map(j =>
                j.id === tempId ? { ...j, status: 'failed', error_message: error.message } : j
            ));
            toast({
                title: "Upload Failed",
                description: error.message || "Failed to upload ZIP file.",
                variant: "destructive"
            });
        }
    }, [toast]);

    // Polling effect
    useEffect(() => {
        if (activeJobs.length === 0) return;

        const interval = setInterval(async () => {
            const updatedJobs: ImportJob[] = [];
            let someJobFinished = false;

            for (const job of activeJobs) {
                // Don't poll virtual jobs (they are handled by their own async flows)
                if (job.isVirtual) {
                    updatedJobs.push(job);
                    continue;
                }

                if (job.status === 'queued' || job.status === 'processing') {
                    const latest = await fetchJobStatus(job.id);
                    if (latest) {
                        updatedJobs.push(latest);
                        if (latest.status === 'completed' || latest.status === 'failed') {
                            someJobFinished = true;
                            if (latest.status === 'completed') {
                                toast({
                                    title: "Import Complete",
                                    description: `Import job finished successfully.`,
                                });
                            } else {
                                toast({
                                    title: "Import Failed",
                                    description: `Import job failed: ${latest.error_message}`,
                                    variant: "destructive"
                                });
                            }
                        }
                    } else {
                        updatedJobs.push(job);
                    }
                } else {
                    updatedJobs.push(job);
                }
            }

            setActiveJobs(updatedJobs);

            if (someJobFinished) {
                setTimeout(() => {
                    setActiveJobs(prev => prev.filter(j => j.status === 'queued' || j.status === 'processing' || j.status === 'uploading'));
                }, 10000);
            }

        }, 3000);

        return () => clearInterval(interval);
    }, [activeJobs, fetchJobStatus, toast]);

    return (
        <ImportProgressContext.Provider value={{ activeJobs, addJob, refreshJobs, uploadAndStartZIPImport }}>
            {children}
        </ImportProgressContext.Provider>
    );
};

export const useImportProgress = () => {
    const context = useContext(ImportProgressContext);
    if (!context) {
        throw new Error('useImportProgress must be used within an ImportProgressProvider');
    }
    return context;
};
