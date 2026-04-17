import React from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import {
    History,
    XCircle,
    TrendingDown,
    TrendingUp,
    CreditCard,
    MoveRight,
    AlertCircle,
    FileText
} from 'lucide-react';
import { OrderEditHistoryEntry } from '@/services/orderApi';
import { format } from 'date-fns';

interface OrderEditHistoryDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    history: OrderEditHistoryEntry[];
    orderNumber: string;
}

const getActionIcon = (actionType: string) => {
    switch (actionType) {
        case 'ORDER_CREATED':
            return <History className="h-4 w-4 text-green-500" />;
        case 'ITEM_CANCELLED':
            return <XCircle className="h-4 w-4 text-red-500" />;
        case 'QUANTITY_REDUCED':
            return <TrendingDown className="h-4 w-4 text-orange-500" />;
        case 'QUANTITY_INCREASED':
            return <TrendingUp className="h-4 w-4 text-emerald-500" />;
        case 'PAYMENT_METHOD_CHANGED':
            return <CreditCard className="h-4 w-4 text-blue-500" />;
        case 'TABLE_MOVED':
            return <MoveRight className="h-4 w-4 text-purple-500" />;
        case 'BILL_GENERATED':
            return <FileText className="h-4 w-4 text-indigo-500" />;
        case 'DISCOUNT_CHANGED':
        case 'CUSTOMER_INFO_UPDATED':
        case 'ORDER_CANCELLED':
            return <AlertCircle className="h-4 w-4 text-amber-500" />;
        default:
            return <History className="h-4 w-4 text-slate-500" />;
    }
};

const getActionColor = (actionType: string) => {
    switch (actionType) {
        case 'ORDER_CREATED':
            return 'bg-green-100 text-green-800 border-green-200';
        case 'ITEM_CANCELLED':
            return 'bg-red-100 text-red-800 border-red-200';
        case 'QUANTITY_REDUCED':
            return 'bg-orange-100 text-orange-800 border-orange-200';
        case 'QUANTITY_INCREASED':
            return 'bg-emerald-100 text-emerald-800 border-emerald-200';
        case 'PAYMENT_METHOD_CHANGED':
            return 'bg-blue-100 text-blue-800 border-blue-200';
        case 'TABLE_MOVED':
            return 'bg-purple-100 text-purple-800 border-purple-200';
        case 'BILL_GENERATED':
            return 'bg-indigo-100 text-indigo-800 border-indigo-200';
        case 'DISCOUNT_CHANGED':
        case 'CUSTOMER_INFO_UPDATED':
            return 'bg-amber-100 text-amber-800 border-amber-200';
        case 'ORDER_CANCELLED':
            return 'bg-red-100 text-red-800 border-red-200';
        default:
            return 'bg-slate-100 text-slate-800 border-slate-200';
    }
};

const getActionLabel = (actionType: string) => {
    return actionType.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, l => l.toUpperCase());
};

export const OrderEditHistoryDialog: React.FC<OrderEditHistoryDialogProps> = ({
    open,
    onOpenChange,
    history,
    orderNumber
}) => {
    // Sort history by timestamp descending (newest first)
    const sortedHistory = [...history].sort((a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-2xl max-h-[80vh]">
                <DialogHeader>
                    <div className="flex items-center gap-2">
                        <History className="h-5 w-5 text-slate-600" />
                        <DialogTitle>Order Edit History</DialogTitle>
                    </div>
                    <DialogDescription>
                        Viewing edit history for order <span className="font-mono font-semibold">{orderNumber}</span>
                    </DialogDescription>
                </DialogHeader>

                <ScrollArea className="h-[500px] pr-4">
                    {sortedHistory.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-12 text-center">
                            <History className="h-12 w-12 text-slate-300 mb-3" />
                            <p className="text-slate-500 text-sm">No edit history available</p>
                            <p className="text-slate-400 text-xs mt-1">Changes to this order will appear here</p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {sortedHistory.map((entry, index) => (
                                <div
                                    key={entry.id}
                                    className="relative pl-8 pb-4 border-l-2 border-slate-200 last:border-l-0"
                                >
                                    {/* Timeline dot */}
                                    <div className="absolute left-[-9px] top-0 bg-white p-1 rounded-full border-2 border-slate-200">
                                        {getActionIcon(entry.action_type)}
                                    </div>

                                    {/* Content */}
                                    <div className="space-y-2">
                                        <div className="flex items-start justify-between gap-2">
                                            <Badge
                                                variant="outline"
                                                className={`text-xs ${getActionColor(entry.action_type)}`}
                                            >
                                                {getActionLabel(entry.action_type)}
                                            </Badge>
                                            <span className="text-xs text-slate-500">
                                                {format(new Date(entry.timestamp), 'MMM dd, yyyy HH:mm')}
                                            </span>
                                        </div>

                                        <p className="text-sm text-slate-700">
                                            {entry.details.description}
                                        </p>

                                        {/* Additional details */}
                                        <div className="text-xs text-slate-500 space-y-1">
                                            {entry.details.item_name && (
                                                <div>
                                                    <span className="font-medium">Item:</span> {entry.details.item_name}
                                                    {entry.details.variant_name && ` (${entry.details.variant_name})`}
                                                </div>
                                            )}
                                            {entry.details.cancel_reason && (
                                                <div>
                                                    <span className="font-medium">Reason:</span> {entry.details.cancel_reason}
                                                </div>
                                            )}
                                            {entry.performer_name && (
                                                <div>
                                                    <span className="font-medium">By:</span> {entry.performer_name}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </ScrollArea>
            </DialogContent>
        </Dialog>
    );
};

export default OrderEditHistoryDialog;
