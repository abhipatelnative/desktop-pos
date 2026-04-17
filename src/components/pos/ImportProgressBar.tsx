import React from 'react';
import { useImportProgress } from '@/contexts/ImportProgressContext';
import { Progress } from "@/components/ui/progress";
import { Loader2, CheckCircle2, AlertCircle, FileText } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const ImportProgressBar = () => {
    const { activeJobs } = useImportProgress();

    if (activeJobs.length === 0) return null;

    return (
        <div className="w-full space-y-3 mt-4 mb-2">
            <AnimatePresence>
                {activeJobs.map((job) => {
                    const progress = job.total_files > 0
                        ? Math.round((job.processed_files / job.total_files) * 100)
                        : (job.status === 'queued' ? 0 : 5);

                    const isProcessing = job.status === 'processing' || job.status === 'queued' || job.status === 'uploading';
                    const isFailed = job.status === 'failed';
                    const isCompleted = job.status === 'completed';
                    const isUploading = job.status === 'uploading';

                    return (
                        <motion.div
                            key={job.id}
                            initial={{ opacity: 0, y: -10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="bg-white/50 backdrop-blur-sm border border-red-100 rounded-xl p-4 shadow-sm"
                        >
                            <div className="flex items-center justify-between mb-2">
                                <div className="flex items-center gap-2">
                                    {isProcessing && <Loader2 className="w-4 h-4 text-red-500 animate-spin" />}
                                    {isCompleted && <CheckCircle2 className="w-4 h-4 text-green-500" />}
                                    {isFailed && <AlertCircle className="w-4 h-4 text-red-600" />}
                                    <span className="text-sm font-medium text-slate-700">
                                        {isUploading ? "Uploading ZIP Bundle..." : "Importing ZIP Bundle"}
                                    </span>
                                    <span className="text-xs text-slate-400 font-mono">
                                        {job.id.startsWith('upload_') ? 'Pending' : job.id.slice(0, 8)}
                                    </span>
                                </div>
                                {!isUploading && (
                                    <div className="text-xs font-medium text-slate-500">
                                        {job.processed_files} / {job.total_files || '?'} files
                                    </div>
                                )}
                            </div>

                            <Progress
                                value={isUploading ? undefined : progress}
                                className="h-2 bg-red-50"
                                indicatorClassName={isFailed ? "bg-red-600" : isCompleted ? "bg-green-500" : "bg-red-500"}
                            />

                            <div className="flex justify-between mt-2">
                                <span className={`text-[10px] uppercase tracking-wider font-bold ${isFailed ? "text-red-600" : isCompleted ? "text-green-600" : "text-red-500"
                                    }`}>
                                    {isUploading ? 'Uploading to Storage...' : job.status === 'queued' ? 'Initializing...' : job.status}
                                </span>
                                {job.error_message && (
                                    <span className="text-[10px] text-red-500 truncate max-w-[200px]">
                                        {job.error_message}
                                    </span>
                                )}
                            </div>
                        </motion.div>
                    );
                })}
            </AnimatePresence>
        </div>
    );
};

export default ImportProgressBar;
