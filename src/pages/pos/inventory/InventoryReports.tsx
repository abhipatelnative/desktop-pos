import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    AlertTriangle,
    BarChart3,
    ChevronRight,
    Package,
    ScrollText,
    Search,
    Share2,
    ShoppingCart,
    Waypoints,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";

const reportCards = [
    {
        id: "low-stock",
        title: "Low Stock",
        description: "Items at or below minimum stock level so purchase decisions are immediate.",
        path: "/pos/inventory/reports/low-stock",
        icon: AlertTriangle,
        iconBg: "bg-amber-100",
        iconColor: "text-amber-600",
        category: "Alerts",
    },
    {
        id: "current-stock",
        title: "Current Stock",
        description: "Current quantity snapshot for every raw material with unit and threshold status.",
        path: "/pos/inventory/reports/current-stock",
        icon: Package,
        iconBg: "bg-slate-100",
        iconColor: "text-slate-600",
        category: "Stock",
    },
    {
        id: "purchase",
        title: "Purchase Report",
        description: "Purchase totals with item lines, taxes, discounts, TCS, TDS and supplier context.",
        path: "/pos/inventory/reports/purchase",
        icon: ShoppingCart,
        iconBg: "bg-blue-100",
        iconColor: "text-blue-600",
        category: "Purchases",
    },
    {
        id: "raw-materials",
        title: "Raw Material Wise",
        description: "Material by material purchase frequency, values, usage, latest buy date and detailed lines.",
        path: "/pos/inventory/reports/raw-materials",
        icon: ScrollText,
        iconBg: "bg-emerald-100",
        iconColor: "text-emerald-700",
        category: "Analysis",
    },
    {
        id: "stock-assignments",
        title: "Stock Assignment Report",
        description: "Consumption entries by person and department with date and item filters.",
        path: "/pos/inventory/reports/stock-assignments",
        icon: Share2,
        iconBg: "bg-rose-100",
        iconColor: "text-rose-600",
        category: "Consumption",
    },
    {
        id: "running-stock-statement",
        title: "Running Stock Statement",
        description: "One material ledger showing every purchase and assignment with running balance after each movement.",
        path: "/pos/inventory/reports/running-stock-statement",
        icon: Waypoints,
        iconBg: "bg-indigo-100",
        iconColor: "text-indigo-700",
        category: "Analysis",
    },
];

const InventoryReportsContent = () => {
    const navigate = useNavigate();
    const [search, setSearch] = useState("");

    const filteredReports = useMemo(() => {
        const value = search.trim().toLowerCase();
        if (!value) return reportCards;
        return reportCards.filter((report) => {
            const haystack = `${report.title} ${report.description} ${report.category}`.toLowerCase();
            return haystack.includes(value);
        });
    }, [search]);

    return (
        <div className="flex flex-col gap-4 p-4 sm:p-6 bg-slate-50/50 min-h-full">
            <div className="bg-white rounded-xl border shadow-sm px-4 py-4">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex items-start gap-3">
                        <div className="p-2 rounded-lg bg-red-100 shrink-0">
                            <BarChart3 className="w-5 h-5 text-red-600" />
                        </div>
                        <div>
                            <h1
                                className="text-3xl font-bold text-slate-900 tracking-tight"
                                style={{ fontFamily: "'Cormorant Garamond', serif" }}
                            >
                                Inventory <span className="text-red-600">Reports</span>
                            </h1>
                            <p className="text-sm text-slate-500 font-medium mt-1">
                                Organized entry point for stock, purchase and consumption reporting.
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-slate-500">
                        <span><span className="font-semibold text-slate-900">{reportCards.length}</span> report views</span>
                        <span><span className="font-semibold text-slate-900">4</span> operational areas</span>
                    </div>
                </div>
            </div>

            <Card className="border shadow-sm bg-white">
                <CardContent className="p-4 space-y-3">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                        <div className="relative flex-1 max-w-xl">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                            <Input
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search reports by purpose..."
                                className="pl-10 h-10"
                            />
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {Array.from(new Set(reportCards.map((report) => report.category))).map((category) => (
                                <Badge key={category} variant="secondary" className="bg-slate-100 text-slate-600 hover:bg-slate-100">
                                    {category}
                                </Badge>
                            ))}
                        </div>
                    </div>
                    <div className="text-xs text-slate-500">
                        Report cards stay static here; page-level filter fetch behavior is handled inside each report screen.
                    </div>
                </CardContent>
            </Card>

            {filteredReports.length === 0 ? (
                <Card className="border-dashed border-2 border-slate-200 bg-white">
                    <CardContent className="py-16 text-center space-y-3">
                        <p className="text-lg font-semibold text-slate-700">No report matches this search.</p>
                        <p className="text-sm text-slate-500">Try stock, purchase, consumption, supplier or raw material.</p>
                        <Button variant="outline" onClick={() => setSearch("")}>Clear Search</Button>
                    </CardContent>
                </Card>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {filteredReports.map((report) => {
                        const Icon = report.icon;
                        return (
                            <Card
                                key={report.id}
                                className="cursor-pointer border shadow-sm bg-white transition-all hover:shadow-md hover:border-slate-300"
                                onClick={() => navigate(report.path)}
                            >
                                <CardContent className="p-5">
                                    <div className="flex items-start justify-between gap-4">
                                        <div className="flex items-start gap-3 min-w-0">
                                            <div className={`p-3 rounded-xl ${report.iconBg} shrink-0`}>
                                                <Icon className={`w-5 h-5 ${report.iconColor}`} />
                                            </div>
                                            <div className="space-y-2 min-w-0">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <h2 className="text-lg font-semibold text-slate-900">{report.title}</h2>
                                                    <Badge variant="outline" className="text-[10px] uppercase tracking-wide border-slate-200 text-slate-500">
                                                        {report.category}
                                                    </Badge>
                                                </div>
                                                <p className="text-sm text-slate-500 leading-6">{report.description}</p>
                                            </div>
                                        </div>
                                        <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
                                    </div>
                                </CardContent>
                            </Card>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

const InventoryReports = () => (
    <POSPermissionGuard module="pos_inventory_reports">
        <InventoryReportsContent />
    </POSPermissionGuard>
);

export default InventoryReports;
