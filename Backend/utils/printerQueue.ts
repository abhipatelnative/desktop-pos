/**
 * Printer Queue Manager
 * Handles simultaneous printing to multiple printers without delays
 */

import { Server } from 'socket.io';

interface PrintJob {
    id: string;
    kotData: any;
    restaurantId: string;
    departmentId: string;
    priority: 'HIGH' | 'NORMAL' | 'LOW';
    timestamp: number;
}

class PrinterQueueManager {
    private static instance: PrinterQueueManager;
    private printQueue: Map<string, PrintJob[]> = new Map();
    private processing: Set<string> = new Set();

    private constructor() { }

    public static getInstance(): PrinterQueueManager {
        if (!PrinterQueueManager.instance) {
            PrinterQueueManager.instance = new PrinterQueueManager();
        }
        return PrinterQueueManager.instance;
    }

    /**
     * Add multiple print jobs simultaneously
     * Now supports section printer duplication
     */
    public async addBatchPrintJobs(jobs: (Omit<PrintJob, 'timestamp'> & { sectionPrinter?: any })[], io: Server): Promise<void> {
        if (!jobs || jobs.length === 0) {
            console.warn('⚠️ No print jobs provided to addBatchPrintJobs');
            return;
        }

        const timestamp = Date.now();

        // Add all jobs with same timestamp for simultaneous processing
        jobs.forEach(job => {
            const printJob: PrintJob = {
                ...job,
                timestamp
            };

            const restaurantQueue = this.printQueue.get(job.restaurantId) || [];
            restaurantQueue.push(printJob);

            this.printQueue.set(job.restaurantId, restaurantQueue);
        });

        // Process all jobs for this restaurant immediately
        await this.processBatchJobs(jobs[0].restaurantId, io);
    }

    /**
     * Process all jobs for a restaurant simultaneously
     */
    private async processBatchJobs(restaurantId: string, io: Server): Promise<void> {
        if (this.processing.has(restaurantId)) {
            return; // Already processing
        }

        this.processing.add(restaurantId);

        try {
            const queue = this.printQueue.get(restaurantId) || [];
            if (queue.length === 0) {
                return;
            }

            console.log(`🚀 Processing ${queue.length} print jobs simultaneously for restaurant: ${restaurantId}`);

            // Group jobs by timestamp to process batches together
            const batchMap = new Map<number, PrintJob[]>();
            queue.forEach(job => {
                const batch = batchMap.get(job.timestamp) || [];
                batch.push(job);
                batchMap.set(job.timestamp, batch);
            });

            // Process each batch simultaneously
            for (const [timestamp, batch] of batchMap.entries()) {
                // ✅ Filter out jobs without valid printers (only for jobs that should have printers)
                // Allow department-based printing even if table has no printer
                const validJobs = batch.filter(job => {
                    const hasValidPrinter = job.kotData.printers?.ip_address;

                    if (!hasValidPrinter) {
                        // Only skip if this MUST have a printer (e.g., was explicitly assigned)
                        // Department-based jobs without printer are OK (will use department printer instead)
                        if (job.departmentId === 'section') {
                            // Section printer job without printer - skip
                            console.warn(`⚠️ SKIPPING section KOT ${job.kotData.kot_number}: No printer assigned to section`);
                            return false;
                        }
                    }
                    return true;
                });

                if (validJobs.length === 0) {
                    console.log(`📋 No valid jobs to emit in this batch`);
                    continue;
                }

                console.log(`📤 Emitting ${validJobs.length} KOTs simultaneously (batch: ${timestamp})`);

                // Emit all KOTs in this batch at the exact same time
                const emitPromises = validJobs.map(job => {
                    return new Promise<void>((resolve) => {
                        setImmediate(() => {
                            const printerInfo = job.kotData.printers ?
                                `${job.kotData.printers.name} (${job.kotData.printers.ip_address})` :
                                'NO PRINTER';
                            io.to(`restaurant:${job.restaurantId}`).emit('new-kot', job.kotData);
                            io.to(`department:${job.departmentId}`).emit('new-kot', job.kotData);
                            console.log(`✅ Emitted KOT: ${job.kotData.kot_number} to dept: ${job.departmentId}, printer: ${printerInfo}`);
                            resolve();
                        });
                    });
                });

                // Wait for all emissions to complete
                await Promise.all(emitPromises);
                console.log(`🎯 Batch ${timestamp} completed - ${validJobs.length} KOTs emitted`);
            }

            // Clear processed jobs
            this.printQueue.delete(restaurantId);
            console.log(`✅ All print jobs completed for restaurant: ${restaurantId}`);

        } catch (error) {
            console.error(`❌ Error processing print jobs for restaurant ${restaurantId}:`, error);
        } finally {
            this.processing.delete(restaurantId);
        }
    }

    /**
     * Get queue status for monitoring
     */
    public getQueueStatus(): { [restaurantId: string]: number } {
        const status: { [restaurantId: string]: number } = {};
        this.printQueue.forEach((jobs, restaurantId) => {
            status[restaurantId] = jobs.length;
        });
        return status;
    }

    /**
     * Clear queue for a restaurant (emergency stop)
     */
    public clearQueue(restaurantId: string): void {
        this.printQueue.delete(restaurantId);
        this.processing.delete(restaurantId);
        console.log(`🧹 Cleared print queue for restaurant: ${restaurantId}`);
    }
}

export const printerQueue = PrinterQueueManager.getInstance();