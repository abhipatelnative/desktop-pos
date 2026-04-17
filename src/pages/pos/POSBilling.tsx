import { POSPermissionGuard } from "@/components/pos/POSPermissionGuard";
import { Receipt } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

const POSBilling = () => {
    return (
        <POSPermissionGuard module="pos_billing">
            <>
                <div className="p-6">
                    <Card className="border-red-200 bg-white shadow-md">
                        <CardContent className="p-12 text-center">
                            <div className="inline-flex p-6 bg-red-50 rounded-2xl mb-4">
                                <Receipt className="w-16 h-16 text-red-400" />
                            </div>
                            <h3 className="text-xl font-semibold text-slate-800 mb-2">Billing</h3>
                            <p className="text-slate-600">Billing and payment management will be implemented here</p>
                        </CardContent>
                    </Card>
                </div>
            </>
        </POSPermissionGuard>
    );
};

export default POSBilling;

