import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Download, Printer, CheckCircle2, AlertCircle, ArrowLeft, FileDown, Info } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { PermissionGuard } from "@/components/PermissionGuard";

const PrinterAgentDownload = () => {
    return (
        <PermissionGuard module="pos_printers" action="view">
            <PrinterAgentDownloadContent />
        </PermissionGuard>
    );
};

const PrinterAgentDownloadContent = () => {
    const navigate = useNavigate();
    const { toast } = useToast();
    const [downloading, setDownloading] = useState(false);

    const handleDownload = async () => {
        try {
            setDownloading(true);

            // ============================================
            // DRIVE LINK CONFIGURATION
            // ============================================
            // Replace this with your Google Drive direct download link
            // To get direct download link:
            // 1. Share the file on Google Drive and get share link: https://drive.google.com/file/d/FILE_ID/view?usp=sharing
            // 2. Extract FILE_ID from the link
            // 3. Use direct download format: https://drive.google.com/uc?export=download&id=FILE_ID
            // Or use with confirmation: https://drive.google.com/uc?export=download&id=FILE_ID&confirm=t
            // ============================================
            const DRIVE_DOWNLOAD_LINK = 'YOUR_GOOGLE_DRIVE_LINK_HERE'; // <-- SET YOUR DRIVE LINK HERE

            // Check if drive link is set (not the placeholder)
            const useDriveLink = DRIVE_DOWNLOAD_LINK &&
                DRIVE_DOWNLOAD_LINK !== 'YOUR_GOOGLE_DRIVE_LINK_HERE' &&
                (DRIVE_DOWNLOAD_LINK as string).startsWith('http');

            if (useDriveLink) {
                // Open drive link in new tab
                window.open(DRIVE_DOWNLOAD_LINK, '_blank');
                toast({
                    title: "Download Started",
                    description: "The printer agent installer is opening in a new tab. Please complete the download from there.",
                    duration: 5000,
                });
            } else {
                // Fallback to backend API
                // Determine backend URL (same logic as socketService)
                const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'https://backend.meadowdejalsa.in/api';
                const apiUrl = (import.meta.env.DEV && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'))
                    ? window.location.origin
                    : BACKEND_URL.replace('/api', '');

                const downloadUrl = `${apiUrl}/api/printers/agent/download`;

                // Create a temporary anchor element to trigger download
                const link = document.createElement('a');
                link.href = downloadUrl;
                link.download = 'POS-Printer-Agent-Setup.exe';
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);

                toast({
                    title: "Download Started",
                    description: "The printer agent installer is downloading. Please wait...",
                    duration: 3000,
                });
            }
        } catch (error: any) {
            console.error("Download error:", error);
            toast({
                title: "Download Failed",
                description: error.message || "Failed to download the printer agent. Please try again.",
                variant: "destructive",
            });
        } finally {
            setDownloading(false);
        }
    };

    return (
        <>
            <div className="container mx-auto p-6 max-w-4xl">
                <div className="mb-6">
                    <Button
                        variant="ghost"
                        onClick={() => navigate("/pos/printers")}
                        className="mb-4"
                    >
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Back to Printers
                    </Button>
                    <h1 className="text-3xl font-bold text-gray-900">Printer Agent Download</h1>
                    <p className="text-gray-600 mt-2">
                        Download and install the printer agent to enable network printer communication
                    </p>
                </div>

                <div className="grid gap-6">
                    {/* Main Download Card */}
                    <Card>
                        <CardHeader>
                            <div className="flex items-center gap-3">
                                <div className="p-3 bg-blue-100 rounded-lg">
                                    <Printer className="h-6 w-6 text-blue-600" />
                                </div>
                                <div>
                                    <CardTitle>POS Printer Agent</CardTitle>
                                    <CardDescription>
                                        Version 1.0.0 • Windows Installer
                                    </CardDescription>
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            <div className="flex items-center justify-center p-8 bg-gray-50 rounded-lg border-2 border-dashed border-gray-300">
                                <div className="text-center">
                                    <FileDown className="h-16 w-16 text-gray-400 mx-auto mb-4" />
                                    <p className="text-lg font-semibold text-gray-700 mb-2">
                                        POS Printer Agent Setup
                                    </p>
                                    <p className="text-sm text-gray-500 mb-6">
                                        Installer Size: ~50 MB
                                    </p>
                                    <Button
                                        onClick={handleDownload}
                                        disabled={downloading}
                                        size="lg"
                                        className="bg-blue-600 hover:bg-blue-700 text-white"
                                    >
                                        {downloading ? (
                                            <>
                                                <Download className="mr-2 h-5 w-5 animate-pulse" />
                                                Downloading...
                                            </>
                                        ) : (
                                            <>
                                                <Download className="mr-2 h-5 w-5" />
                                                Download Installer
                                            </>
                                        )}
                                    </Button>
                                </div>
                            </div>

                            {/* Features List */}
                            <div className="grid md:grid-cols-2 gap-4 pt-6 border-t">
                                <div className="flex items-start gap-3">
                                    <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5 flex-shrink-0" />
                                    <div>
                                        <p className="font-semibold text-sm">Network Printer Support</p>
                                        <p className="text-xs text-gray-600">
                                            Automatically detect and connect to network printers
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-start gap-3">
                                    <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5 flex-shrink-0" />
                                    <div>
                                        <p className="font-semibold text-sm">Automatic Sync</p>
                                        <p className="text-xs text-gray-600">
                                            Syncs printer data with your POS system
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-start gap-3">
                                    <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5 flex-shrink-0" />
                                    <div>
                                        <p className="font-semibold text-sm">Background Service</p>
                                        <p className="text-xs text-gray-600">
                                            Runs automatically in the background
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-start gap-3">
                                    <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5 flex-shrink-0" />
                                    <div>
                                        <p className="font-semibold text-sm">Real-time Printing</p>
                                        <p className="text-xs text-gray-600">
                                            Handles KOT and bill printing in real-time
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Installation Instructions */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Info className="h-5 w-5" />
                                Installation Instructions
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <ol className="space-y-3 list-decimal list-inside">
                                <li className="text-sm text-gray-700">
                                    Download the installer by clicking the "Download Installer" button above
                                </li>
                                <li className="text-sm text-gray-700">
                                    Run the downloaded <code className="bg-gray-100 px-1.5 py-0.5 rounded">POS-Printer-Agent-Setup.exe</code> file
                                </li>
                                <li className="text-sm text-gray-700">
                                    Follow the installation wizard to complete the setup
                                </li>
                                <li className="text-sm text-gray-700">
                                    The printer agent will start automatically after installation
                                </li>
                                <li className="text-sm text-gray-700">
                                    Configure the agent with your restaurant ID in the settings
                                </li>
                            </ol>
                        </CardContent>
                    </Card>

                    {/* Important Notes */}
                    <Alert>
                        <AlertCircle className="h-4 w-4" />
                        <AlertTitle>Important Notes</AlertTitle>
                        <AlertDescription className="mt-2 space-y-2">
                            <ul className="list-disc list-inside space-y-1 text-sm">
                                <li>Make sure your computer is on the same network as your printers</li>
                                <li>The agent requires Windows 10 or later</li>
                                <li>Administrator privileges may be required for installation</li>
                                <li>Keep the agent running for continuous printer connectivity</li>
                            </ul>
                        </AlertDescription>
                    </Alert>
                </div>
            </div>
        </>
    );
};

export default PrinterAgentDownload;

