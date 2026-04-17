import React, { useState } from "react";
import { Upload, FileSpreadsheet, AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import * as XLSX from "xlsx";
import { importRawMaterials, RawMaterialImportResult } from "@/services/inventoryApi";

interface ParsedRow {
    name: string;
    unit: string;
}

const RawMaterialImport: React.FC = () => {
    const { toast } = useToast();
    const [file, setFile] = useState<File | null>(null);
    const [hasHeader, setHasHeader] = useState(true);
    const [previewRows, setPreviewRows] = useState<ParsedRow[]>([]);
    const [parsing, setParsing] = useState(false);
    const [importing, setImporting] = useState(false);
    const [result, setResult] = useState<RawMaterialImportResult | null>(null);

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const selected = e.target.files?.[0];
        setResult(null);
        setPreviewRows([]);

        if (!selected) {
            setFile(null);
            return;
        }

        const ext = selected.name.split(".").pop()?.toLowerCase();
        if (!ext || !["xlsx", "xls"].includes(ext)) {
            toast({
                title: "Invalid file",
                description: "Please upload an Excel file (.xlsx or .xls).",
                variant: "destructive",
            });
            setFile(null);
            return;
        }

        setFile(selected);
        await parseFile(selected, hasHeader);
    };

    const parseFile = async (f: File, header: boolean) => {
        setParsing(true);
        setPreviewRows([]);
        try {
            const data = await f.arrayBuffer();
            const workbook = XLSX.read(data, { type: "array" });
            const sheetName = workbook.SheetNames[0];
            const sheet = workbook.Sheets[sheetName];

            const rows = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1 }) as any[][];
            if (!rows || rows.length === 0) {
                toast({
                    title: "Empty sheet",
                    description: "The selected sheet does not contain any data.",
                    variant: "destructive",
                });
                return;
            }

            let dataRows = rows;
            let nameCol = 0;
            let unitCol = 1;

            if (header) {
                const headerRow = rows[0].map((v) => String(v || "").toLowerCase().trim());
                const nameCandidates = ["name", "item", "material", "raw material", "item name"];
                const unitCandidates = ["unit", "uom", "units"];

                const findIndex = (candidates: string[]) =>
                    headerRow.findIndex((h) => candidates.some((c) => h.includes(c)));

                const detectedName = findIndex(nameCandidates);
                const detectedUnit = findIndex(unitCandidates);

                if (detectedName >= 0) nameCol = detectedName;
                if (detectedUnit >= 0) unitCol = detectedUnit;

                dataRows = rows.slice(1);
            }

            const parsed: ParsedRow[] = dataRows
                .map((r) => ({
                    name: String(r[nameCol] ?? "").trim(),
                    unit: String(r[unitCol] ?? "").trim(),
                }))
                .filter((r) => r.name.length > 0);

            if (parsed.length === 0) {
                toast({
                    title: "No valid rows",
                    description: "Could not find any rows with a name value.",
                    variant: "destructive",
                });
                return;
            }

            setPreviewRows(parsed.slice(0, 20));
        } catch (error: any) {
            console.error("Error parsing Excel:", error);
            toast({
                title: "Parse error",
                description: error?.message || "Failed to read Excel file.",
                variant: "destructive",
            });
        } finally {
            setParsing(false);
        }
    };

    const handleHasHeaderToggle = async (checked: boolean) => {
        setHasHeader(checked);
        if (file) {
            await parseFile(file, checked);
        }
    };

    const handleImport = async () => {
        if (!file) {
            toast({
                title: "No file selected",
                description: "Please choose an Excel file before importing.",
                variant: "destructive",
            });
            return;
        }

        setImporting(true);
        try {
            // Re-parse full file to send all rows
            const data = await file.arrayBuffer();
            const workbook = XLSX.read(data, { type: "array" });
            const sheetName = workbook.SheetNames[0];
            const sheet = workbook.Sheets[sheetName];
            const rows = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1 }) as any[][];

            if (!rows || rows.length === 0) {
                throw new Error("The selected sheet does not contain any data.");
            }

            let dataRows = rows;
            let nameCol = 0;
            let unitCol = 1;

            if (hasHeader) {
                const headerRow = rows[0].map((v) => String(v || "").toLowerCase().trim());
                const nameCandidates = ["name", "item", "material", "raw material", "item name"];
                const unitCandidates = ["unit", "uom", "units"];

                const findIndex = (candidates: string[]) =>
                    headerRow.findIndex((h) => candidates.some((c) => h.includes(c)));

                const detectedName = findIndex(nameCandidates);
                const detectedUnit = findIndex(unitCandidates);

                if (detectedName >= 0) nameCol = detectedName;
                if (detectedUnit >= 0) unitCol = detectedUnit;

                dataRows = rows.slice(1);
            }

            const toSend: ParsedRow[] = dataRows
                .map((r) => ({
                    name: String(r[nameCol] ?? "").trim(),
                    unit: String(r[unitCol] ?? "").trim(),
                }))
                .filter((r) => r.name.length > 0);

            if (toSend.length === 0) {
                throw new Error("No valid rows to import (missing names).");
            }

            const response = await importRawMaterials(toSend);

            if (!response.success || !response.data) {
                throw new Error(response.error || "Import failed");
            }

            setResult(response.data);
            toast({
                title: "Import complete",
                description: `Imported ${response.data.importedCount} materials. Skipped ${response.data.skipped.length} rows.`,
            });
        } catch (error: any) {
            console.error("Import error:", error);
            toast({
                title: "Import failed",
                description: error?.message || "Failed to import raw materials.",
                variant: "destructive",
            });
        } finally {
            setImporting(false);
        }
    };

    return (
        <div className="p-6 mx-auto space-y-6 max-w-5xl">
            <div className="space-y-1">
                <h1
                    className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3"
                    style={{ fontFamily: "'Cormorant Garamond', serif" }}
                >
                    <span className="p-2 bg-red-100 rounded-lg">
                        <FileSpreadsheet className="w-6 h-6 text-red-600" />
                    </span>
                    Raw Material <span className="text-red-600">Import</span>
                </h1>
                <p className="text-slate-500 font-medium">
                    Upload an Excel sheet to quickly create raw materials with names and units.
                </p>
            </div>

            <Card className="border-slate-200 shadow-sm rounded-2xl">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-lg">
                        <Upload className="w-4 h-4 text-red-600" />
                        Upload Excel File
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="file">Excel file (.xlsx, .xls)</Label>
                        <Input
                            id="file"
                            type="file"
                            accept=".xlsx,.xls"
                            onChange={handleFileChange}
                        />
                    </div>
                    <div className="flex items-center justify-between py-2 border rounded-xl px-3 bg-slate-50">
                        <div className="space-y-0.5">
                            <Label className="text-sm font-medium">First row is header</Label>
                            <p className="text-xs text-slate-500">
                                Turn off if your sheet does not have a header row.
                            </p>
                        </div>
                        <Switch
                            checked={hasHeader}
                            onCheckedChange={handleHasHeaderToggle}
                        />
                    </div>
                    {parsing && (
                        <div className="flex items-center gap-2 text-sm text-slate-500">
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Reading file...
                        </div>
                    )}
                    {previewRows.length > 0 && (
                        <div className="space-y-2">
                            <p className="text-sm text-slate-500">
                                Previewing first {previewRows.length} rows. Name and Unit columns will be
                                used for import.
                            </p>
                            <div className="border rounded-xl max-h-64 overflow-auto text-sm">
                                <table className="w-full text-left">
                                    <thead className="bg-slate-100 text-xs text-slate-600">
                                        <tr>
                                            <th className="px-3 py-2 border-b">#</th>
                                            <th className="px-3 py-2 border-b">Name</th>
                                            <th className="px-3 py-2 border-b">Unit</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {previewRows.map((row, index) => (
                                            <tr key={index} className="border-b last:border-0">
                                                <td className="px-3 py-1.5 text-xs text-slate-500">{index + 1}</td>
                                                <td className="px-3 py-1.5">{row.name}</td>
                                                <td className="px-3 py-1.5">{row.unit}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                    <div className="flex justify-end pt-2">
                        <Button
                            onClick={handleImport}
                            disabled={!file || importing || parsing}
                            className="bg-red-600 hover:bg-red-700 text-white rounded-xl"
                        >
                            {importing && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                            Start Import
                        </Button>
                    </div>
                </CardContent>
            </Card>

            {result && (
                <Card className="border-slate-200 rounded-2xl">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-lg">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            Import Result
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 text-sm">
                        <p className="text-slate-700">
                            Imported{" "}
                            <span className="font-semibold text-emerald-700">
                                {result.importedCount}
                            </span>{" "}
                            materials. Skipped{" "}
                            <span className="font-semibold text-amber-700">
                                {result.skipped.length}
                            </span>{" "}
                            rows.
                        </p>
                        {result.skipped.length > 0 && (
                            <div className="space-y-2">
                                <div className="flex items-center gap-2 text-amber-700 text-sm font-medium">
                                    <AlertCircle className="w-4 h-4" />
                                    Skipped rows (showing up to 20)
                                </div>
                                <div className="border rounded-xl max-h-64 overflow-auto bg-amber-50/40">
                                    <table className="w-full text-left text-xs">
                                        <thead className="bg-amber-100 text-amber-800">
                                            <tr>
                                                <th className="px-3 py-2 border-b">Name</th>
                                                <th className="px-3 py-2 border-b">Unit</th>
                                                <th className="px-3 py-2 border-b">Reason</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {result.skipped.slice(0, 20).map((s, index) => (
                                                <tr key={index} className="border-b last:border-0">
                                                    <td className="px-3 py-1.5">{s.row.name}</td>
                                                    <td className="px-3 py-1.5">{s.row.unit}</td>
                                                    <td className="px-3 py-1.5 text-amber-800">{s.reason}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
                        <p className="text-xs text-slate-500">
                            Note: This import only creates master records. Stock quantities remain zero and
                            should be managed via Purchase or Add Stock screens.
                        </p>
                    </CardContent>
                </Card>
            )}
        </div>
    );
};

export default RawMaterialImport;

