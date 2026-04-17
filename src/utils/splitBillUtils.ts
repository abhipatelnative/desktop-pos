import { OrderItem } from "@/services/orderApi";

export interface SplitPerson {
    id: string;
    name: string;
    percentage: number;
    amount: number;
}

/**
 * Generate equal splits for a given number of people
 */
export const generateEqualSplits = (numPeople: number, totalAmount: number): SplitPerson[] => {
    const percentage = 100 / numPeople;
    const splitAmount = totalAmount / numPeople;

    return Array.from({ length: numPeople }, (_, i) => ({
        id: `split_${Date.now()}_${i}`,
        name: `Person ${i + 1}`,
        percentage: Number(percentage.toFixed(2)),
        amount: Number(splitAmount.toFixed(2))
    }));
};

/**
 * Distribute rounding differences to the last split
 */
export const balanceSplits = (splits: SplitPerson[], totalAmount: number): SplitPerson[] => {
    if (splits.length === 0) return [];

    const currentAmountTotal = splits.reduce((sum, s) => sum + s.amount, 0);
    const amountDiff = totalAmount - currentAmountTotal;

    const currentPercentageTotal = splits.reduce((sum, s) => sum + s.percentage, 0);
    const percentageDiff = 100 - currentPercentageTotal;

    // No significant difference returned immediately
    if (Math.abs(amountDiff) < 0.01 && Math.abs(percentageDiff) < 0.01) return splits;

    const newSplits = [...splits];
    const lastIdx = newSplits.length - 1;
    newSplits[lastIdx] = {
        ...newSplits[lastIdx],
        amount: Number((newSplits[lastIdx].amount + amountDiff).toFixed(2)),
        percentage: Number((newSplits[lastIdx].percentage + percentageDiff).toFixed(2))
    };

    return newSplits;
};

/**
 * Validate that total percentage is 100%
 */
export const validateSplits = (splits: SplitPerson[]): { valid: boolean; error?: string } => {
    const totalPercentage = splits.reduce((sum, s) => sum + s.percentage, 0);
    // Increase tolerance to 0.05 to handle common rounding cases like 33.33%
    if (Math.abs(totalPercentage - 100) > 0.05) {
        return { valid: false, error: `Total percentage must be 100% (currently ${totalPercentage.toFixed(2)}%)` };
    }
    return { valid: true };
};

/**
 * Divide item quantities based on split percentage
 * Note: This is mainly used for UI preview
 */
export const divideItemQuantities = (items: OrderItem[], percentage: number): OrderItem[] => {
    const ratio = percentage / 100;
    return items.map(item => ({
        ...item,
        quantity: Number((item.quantity * ratio).toFixed(2)),
        line_total: Number((item.line_total * ratio).toFixed(2)),
        total_amount: Number((item.total_amount * ratio).toFixed(2))
    }));
};
