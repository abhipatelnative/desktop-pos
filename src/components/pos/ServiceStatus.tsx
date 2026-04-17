import React, { useState, useEffect } from 'react';
import { RefreshCw, Database, Server, CheckCircle2, XCircle, AlertCircle } from 'lucide-react';
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const ServiceStatus = () => {
  const [status, setStatus] = useState<{
    backend: boolean;
    supabase: boolean;
    timestamp: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [isElectron, setIsElectron] = useState(false);
  const { toast } = useToast();

  const checkStatus = async () => {
    if (window.electronAPI) {
      try {
        const result = await window.electronAPI.getServiceStatus();
        setStatus(result);
      } catch (error) {
        console.error('Failed to get service status:', error);
      }
    }
  };

  useEffect(() => {
    // Detect if we are in Electron
    if (window.electronAPI) {
      setIsElectron(true);
      checkStatus();
      
      // Poll every 10 seconds
      const interval = setInterval(checkStatus, 10000);
      return () => clearInterval(interval);
    }
  }, []);

  const handleRestart = async () => {
    if (!window.electronAPI) return;
    
    setLoading(true);
    toast({
      title: "Restarting Services",
      description: "Please wait while we re-initialize background services...",
    });

    try {
      const response = await window.electronAPI.restartServices();
      if (response.success) {
        toast({
          title: "Services Restarted",
          description: "Backend and Supabase are now running.",
        });
        await checkStatus();
      } else {
        throw new Error(response.error || "Unknown error during restart");
      }
    } catch (error: any) {
      toast({
        title: "Restart Failed",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  if (!isElectron) return null;

  return (
    <div className="flex flex-col gap-3 p-4 bg-white/50 backdrop-blur-sm rounded-2xl border border-slate-200/50 shadow-sm transition-all hover:shadow-md animate-in fade-in slide-in-from-top-4 duration-500">
      <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
        <AlertCircle className="w-3 h-3" />
        System Diagnostics
      </h3>
      
      <div className="grid grid-cols-2 gap-4">
        {/* Backend Status */}
        <div className="flex items-center gap-3">
          <div className={cn(
            "p-2 rounded-lg",
            status?.backend ? "bg-emerald-50 text-emerald-600" : "bg-red-50 text-red-600"
          )}>
            <Server className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[10px] font-medium text-slate-500 uppercase">Backend</p>
            <div className="flex items-center gap-1.5">
              {status?.backend ? (
                <><CheckCircle2 className="w-3 h-3 text-emerald-500" /> <span className="text-xs font-bold text-emerald-700">Online</span></>
              ) : (
                <><XCircle className="w-3 h-3 text-red-500" /> <span className="text-xs font-bold text-red-700">Offline</span></>
              )}
            </div>
          </div>
        </div>

        {/* Supabase Status */}
        <div className="flex items-center gap-3">
          <div className={cn(
            "p-2 rounded-lg",
            status?.supabase ? "bg-emerald-50 text-emerald-600" : "bg-red-50 text-red-600"
          )}>
            <Database className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[10px] font-medium text-slate-500 uppercase">Database</p>
            <div className="flex items-center gap-1.5">
              {status?.supabase ? (
                <><CheckCircle2 className="w-3 h-3 text-emerald-500" /> <span className="text-xs font-bold text-emerald-700">Online</span></>
              ) : (
                <><XCircle className="w-3 h-3 text-red-500" /> <span className="text-xs font-bold text-red-700">Offline</span></>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="pt-2 border-t border-slate-100 italic text-[9px] text-slate-400">
        Last checked: {status ? new Date(status.timestamp).toLocaleTimeString() : 'Never'}
      </div>

      <Button
        variant="ghost"
        size="sm"
        onClick={handleRestart}
        disabled={loading}
        className={cn(
          "w-full h-9 rounded-xl text-xs font-bold transition-all",
          loading 
            ? "bg-slate-100 text-slate-400" 
            : "text-red-500 hover:text-white hover:bg-red-500 hover:shadow-lg hover:shadow-red-500/20 active:scale-[0.98]"
        )}
      >
        {loading ? (
          <RefreshCw className="w-3.5 h-3.5 mr-2 animate-spin" />
        ) : (
          <RefreshCw className="w-3.5 h-3.5 mr-2" />
        )}
        {loading ? "Restarting Services..." : "Repair & Restart Services"}
      </Button>
    </div>
  );
};

export default ServiceStatus;
