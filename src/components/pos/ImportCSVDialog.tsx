import React, { useState } from "react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Upload, FileText, X, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { importPetpoojaData, startZipImport } from "@/services/orderApi";
import { supabase } from "@/integrations/supabase/client";
import { useImportProgress } from "@/contexts/ImportProgressContext";

interface ImportCSVDialogProps {
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
    restaurantId: string;
    onSuccess?: () => void;
}

const ImportCSVDialog: React.FC<ImportCSVDialogProps> = ({
    isOpen,
    onOpenChange,
    restaurantId,
    onSuccess,
}) => {
    const [file, setFile] = useState<File | null>(null);
    const [importing, setImporting] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const { toast } = useToast();
    const { addJob, uploadAndStartZIPImport } = useImportProgress();

    const validateAndSetFile = (selectedFile: File) => {
        const isCSV = selectedFile.type === "text/csv" || selectedFile.name.toLowerCase().endsWith(".csv");
        const isZip = selectedFile.type === "application/zip" || selectedFile.type === "application/x-zip-compressed" || selectedFile.name.toLowerCase().endsWith(".zip");

        if (!isCSV && !isZip) {
            toast({
                title: "Invalid file type",
                description: "Please select a CSV or ZIP file.",
                variant: "destructive",
            });
            return;
        }
        setFile(selectedFile);
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files.length > 0) {
            validateAndSetFile(e.target.files[0]);
        }
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(true);
    };

    const handleDragLeave = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(false);
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(false);

        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            validateAndSetFile(e.dataTransfer.files[0]);
        }
    };

    const handleImport = async () => {
        if (!file || !restaurantId) return;

        const isZip = file.name.toLowerCase().endsWith(".zip");
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
            toast({ title: "Error", description: "User not found", variant: "destructive" });
            return;
        }

        if (isZip) {
            // Close dialog immediately and handle everything in background context
            uploadAndStartZIPImport(restaurantId, file, user.id);
            onOpenChange(false);
            setFile(null);
            toast({
                title: "Upload Started",
                description: "Your ZIP bundle is being uploaded and processed in the background.",
            });
        } else {
            // Standard CSV import still shows loading in dialog for now 
            // as it's usually very fast and doesn't use the job queue yet
            setImporting(true);
            try {
                const response = await importPetpoojaData(restaurantId, file, user.id);

                if (response.success) {
                    toast({
                        title: "Import Successful",
                        description: response.message || "Data imported successfully.",
                    });
                    setFile(null);
                    onOpenChange(false);
                    if (onSuccess) onSuccess();
                } else {
                    throw new Error(response.error || "An error occurred during import.");
                }
            } catch (error: any) {
                toast({
                    title: "Error",
                    description: error.message || "Failed to import data.",
                    variant: "destructive",
                });
            } finally {
                setImporting(false);
            }
        }
    };

    const removeFile = () => {
        setFile(null);
    };

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[450px] p-0 overflow-hidden border-none shadow-2xl">
                <div className="bg-gradient-to-r from-red-600 to-red-500 p-6 text-white">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-white text-xl">
                            <Upload className="h-6 w-6" />
                            Import Petpooja Data
                        </DialogTitle>
                        <DialogDescription className="text-red-100 text-sm opacity-90">
                            Upload your Petpooja export (CSV or ZIP bundle) to sync data with your POS.
                        </DialogDescription>
                    </DialogHeader>
                </div>

                <div className="p-6 space-y-4 bg-white">
                    {!file ? (
                        <div
                            className={`group border-2 border-dashed rounded-xl p-12 flex flex-col items-center justify-center gap-4 transition-all cursor-pointer ${isDragging
                                    ? "border-red-500 bg-red-50"
                                    : "border-slate-200 bg-slate-50/50 hover:border-red-300 hover:bg-red-50/30"
                                }`}
                            onClick={() => document.getElementById("csv-upload")?.click()}
                            onDragOver={handleDragOver}
                            onDragLeave={handleDragLeave}
                            onDrop={handleDrop}
                        >
                            <div className={`p-4 rounded-full transition-transform duration-300 ${isDragging ? "bg-red-200 scale-110" : "bg-red-100 group-hover:scale-110"
                                }`}>
                                <FileText className="h-8 w-8 text-red-600" />
                            </div>
                            <div className="text-center">
                                <p className="text-base font-semibold text-slate-700">Select CSV or ZIP file</p>
                                <p className="text-xs text-slate-500 mt-1">Drag and drop or click to browse</p>
                            </div>
                            <Input
                                id="csv-upload"
                                type="file"
                                accept=".csv,.zip"
                                className="hidden"
                                onChange={handleFileChange}
                            />
                        </div>
                    ) : (
                        <div className="border border-slate-200 rounded-xl p-4 flex items-center justify-between bg-slate-50/80 shadow-sm">
                            <div className="flex items-center gap-4 overflow-hidden">
                                <div className="bg-white p-3 rounded-lg border border-slate-100 shadow-sm shrink-0">
                                    <FileText className="h-7 w-7 text-red-600" />
                                </div>
                                <div className="overflow-hidden">
                                    <p className="text-sm font-bold text-slate-700 truncate">{file.name}</p>
                                    <p className="text-xs font-medium text-slate-500">{(file.size / 1024).toFixed(2)} KB</p>
                                </div>
                            </div>
                            {!importing && (
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-9 w-9 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-full transition-colors"
                                    onClick={removeFile}
                                >
                                    <X className="h-5 w-5" />
                                </Button>
                            )}
                        </div>
                    )}

                    {importing && (
                        <div className="flex flex-col gap-3 py-2">
                            <div className="flex items-center justify-between text-sm">
                                <span className="font-semibold text-red-600 flex items-center gap-2">
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    Importing Data...
                                </span>
                                <span className="text-slate-500">Please wait</span>
                            </div>
                            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                                <div className="h-full bg-red-500 animate-progress origin-left w-full"></div>
                            </div>
                        </div>
                    )}
                </div>

                <DialogFooter className="p-6 bg-slate-50/50 border-t flex flex-col sm:flex-row gap-3">
                    <Button
                        variant="ghost"
                        onClick={() => onOpenChange(false)}
                        disabled={importing}
                        className="flex-1 font-semibold text-slate-600 hover:bg-slate-100"
                    >
                        Cancel
                    </Button>
                    <Button
                        onClick={handleImport}
                        disabled={!file || importing}
                        className="flex-1 bg-red-600 hover:bg-red-700 text-white font-bold shadow-lg shadow-red-200"
                    >
                        {importing ? "Processing..." : "Confirm Import"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

export default ImportCSVDialog;
