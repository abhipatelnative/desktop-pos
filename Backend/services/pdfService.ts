import PDFDocument from 'pdfkit';
import fs from 'fs'; // Import fs if you have a local logo file

// --- Interfaces ---
interface BillItem {
    item_name?: string;
    name?: string;
    variant_name?: string;
    quantity?: number | string;
    unit_price?: number | string;
    price?: number | string;
    total_amount?: number | string;
    total_price?: number | string;
}

interface TaxBreakdown {
    title: string;
    rate: number;
    amount: number;
}

interface BillData {
    customer_name?: string;
    created_at?: string | Date;
    cashier_name?: string;
    waiter_name?: string;
    order_type?: string;
    table_number?: string;
    invoice_number?: string;
    bill_number?: string;
    items?: BillItem[];
    subtotal?: number;
    tax_breakdown?: TaxBreakdown[];
    cgst_amount?: number;
    sgst_amount?: number;
    round_off?: number;
    total_amount?: number;
    is_split_bill?: boolean;
    split_percentage?: number;
    split_person_name?: string;
}

interface RestaurantData {
    name?: string;
    tagline?: string;
    address?: string;
    city?: string;
    state?: string;
    gstin?: string;
    hsn_number?: string;
    fssai_number?: string;
    fssai?: string;
    fssai_license?: string;
    logo_path?: string; // Optional: Path to logo file
}

/**
 * Generate Bill PDF - Optimized for A5 (148mm x 210mm)
 * Matches "Red Chillies" Receipt Style
 */
export const generateBillPDF = (bill: BillData, restaurant: RestaurantData): Promise<Buffer> => {
    return new Promise((resolve, reject) => {
        try {
            // A5 Size: 148mm x 210mm (approx 419.53pt x 595.28pt)
            const doc = new PDFDocument({
                size: 'A5',
                margin: 0,
                bufferPages: true
            });

            const buffers: Buffer[] = [];
            doc.on('data', (chunk: Buffer) => buffers.push(chunk));
            doc.on('end', () => {
                const pdfData = Buffer.concat(buffers);
                resolve(pdfData);
            });

            // --- Layout Constants ---
            const margin = 20;
            const pageWidth = doc.page.width;
            const width = pageWidth - (margin * 2);
            const startX = margin;
            const endX = pageWidth - margin;
            let y = 20;

            // Column Positions (Optimized for A5)
            const colQtyX = 250;
            const colPriceX = 300;
            const colAmountX = 370;

            // --- Helpers ---
            const formatCurrency = (amount: number | string | undefined): string =>
                (Number(amount) || 0).toFixed(2);

            const drawLine = (yPos: number) => {
                doc.moveTo(startX, yPos).lineTo(endX, yPos).lineWidth(0.5).strokeColor('#000000').stroke();
            };

            const drawDoubleLine = (yPos: number) => {
                doc.moveTo(startX, yPos).lineTo(endX, yPos).lineWidth(0.5).stroke();
                doc.moveTo(startX, yPos + 3).lineTo(endX, yPos + 3).lineWidth(0.5).stroke();
            };

            const checkPageBreak = (neededHeight: number): boolean => {
                if (y + neededHeight > doc.page.height - margin - 120) { // Reserve space for totals
                    doc.addPage();
                    y = margin;
                    return true;
                }
                return false;
            };

            // ================= HEADER =================

            // LOGO LOGIC: If you have a logo image, use it. Otherwise, use styled text.
            if (restaurant.logo_path && fs.existsSync(restaurant.logo_path)) {
                // Adjust width/height as needed for your specific logo image
                doc.image(restaurant.logo_path, (pageWidth - 80) / 2, y, { width: 80 });
                y += 50; // Move down after image
            } else {
                // Fallback: Stylized Text (Matches your image style)
                doc.font('Times-BoldItalic').fontSize(22)
                    .text(restaurant.name || 'Restaurant Name', startX, y, { align: 'center', width: width });
                y += 24;
            }

            // Tagline
            if (restaurant.tagline) {
                doc.font('Times-Italic').fontSize(10)
                    .text(restaurant.tagline, startX, y, { align: 'center', width: width });
                y += 12;
            }

            // Title
            doc.font('Helvetica-Bold').fontSize(11)
                .text('Tax Invoice', startX, y, { align: 'center', width: width });
            y += 16;

            // Address
            doc.font('Helvetica').fontSize(9);
            const addressParts = [restaurant.address, restaurant.city, restaurant.state].filter(Boolean);
            const addressText = addressParts.join(', ');
            doc.text(addressText, startX, y, { align: 'center', width: width });
            y = doc.y + 2;

            // GST & HSN
            const gstText = `GST NO: ${restaurant.gstin || '-'} , HSN NUMBER : ${restaurant.hsn_number || '996331'}`;
            doc.text(gstText, startX, y, { align: 'center', width: width });
            y += 14;

            // Separator Line
            drawLine(y);
            y += 6;

            // ================= CUSTOMER INFO (Box Style) =================
            // This mimics the "Name: ________________" box in your reference image
            doc.font('Helvetica').fontSize(10);

            // Draw a light background or box if desired, or just the lines
            // Let's do the exact "Name: [Value]" style
            doc.text('Name:', startX, y);

            if (bill.customer_name) {
                doc.font('Helvetica-Bold').text(bill.customer_name, startX + 35, y);
            }
            // Draw the line under the name area
            y += 14;
            drawLine(y);
            y += 6;

            // ================= META DATA =================
            doc.font('Helvetica').fontSize(9);
            const metaStartY = y;

            // Left Side: Date & Cashier
            const billDate = bill.created_at ? new Date(bill.created_at) : new Date();
            const dateStr = billDate.toLocaleDateString('en-GB');
            const timeStr = billDate.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

            doc.text(`Date: ${dateStr} ${timeStr}`, startX, y);
            y += 12;
            doc.text(`Cashier: ${bill.cashier_name || bill.waiter_name || 'Admin'}`, startX, y);

            // Right Side: Order Type & Bill No
            const rightColX = startX + (width / 2);
            const orderTypeLabel = bill.order_type === 'DINE_IN' ? 'Dine In' : (bill.order_type || 'Takeaway');
            const tableLabel = bill.table_number ? `: ${bill.table_number}` : '';

            doc.text(`${orderTypeLabel}${tableLabel}`, rightColX, metaStartY, { align: 'right', width: width / 2 });
            doc.text(`Bill No.: ${bill.bill_number || bill.invoice_number || 'N/A'}`, rightColX, metaStartY + 12, { align: 'right', width: width / 2 });

            if (bill.is_split_bill) {
                doc.font('Helvetica-Bold').fontSize(10);
                const splitText = `SPLIT BILL (${bill.split_percentage}%)`;
                doc.text(splitText, startX, y, { align: 'center', width: width });
                y += 14;
                doc.font('Helvetica').fontSize(9);
            } else {
                y += 18;
            }

            // ================= ITEMS TABLE HEADER =================
            drawDoubleLine(y); // Top double line
            y += 6;

            doc.font('Helvetica-Bold').fontSize(9);
            doc.text('Item', startX, y);
            doc.text('Qty.', colQtyX - 10, y, { width: 30, align: 'center' });
            doc.text('Price', colPriceX - 40, y, { width: 50, align: 'right' });
            doc.text('Amount', colAmountX - 50, y, { width: 50, align: 'right' });
            y += 12;

            drawDoubleLine(y); // Bottom double line
            y += 8;

            // ================= ITEMS LIST =================
            doc.font('Helvetica').fontSize(9);
            let totalQty = 0;
            const items = bill.items || [];

            items.forEach((item: BillItem) => {
                // FIX: Check for duplicate names (e.g. "Item (Item)")
                const baseName = item.item_name || item.name || 'Item';
                const variant = item.variant_name;

                let displayName = baseName;
                // Only add variant if it exists AND is different from the item name
                if (variant && variant.trim().toLowerCase() !== baseName.trim().toLowerCase()) {
                    displayName += ` (${variant})`;
                }

                const splitRatio = bill.is_split_bill && bill.split_percentage ? bill.split_percentage / 100 : 1;
                const qty = (Number(item.quantity) || 0) * splitRatio;
                const price = Number(item.unit_price) || Number(item.price) || 0;
                const total = bill.is_split_bill ? (Number(item.total_amount) || Number(item.total_price) || (Number(item.quantity) * price)) * splitRatio : (Number(item.total_amount) || Number(item.total_price) || (qty * price));

                totalQty += qty;

                // Layout
                const nameWidth = colQtyX - startX - 5;
                const nameHeight = doc.heightOfString(displayName, { width: nameWidth });

                checkPageBreak(nameHeight + 5);
                const rowY = y;

                // Item Name
                doc.text(displayName, startX, rowY, { width: nameWidth });

                // Columns
                doc.text(qty.toString(), colQtyX - 10, rowY, { width: 30, align: 'center' });
                doc.text(formatCurrency(price), colPriceX - 40, rowY, { width: 50, align: 'right' });
                doc.text(formatCurrency(total), colAmountX - 50, rowY, { width: 50, align: 'right' });

                y += nameHeight + 6;
            });

            // ================= TOTALS SECTION =================
            // Anchor to bottom of page (like the reference image)

            const taxLines = (bill.tax_breakdown || []).length;
            const fallbackLines = (!bill.tax_breakdown && (bill.cgst_amount || bill.sgst_amount)) ? 2 : 0;
            const roundOffLine = bill.round_off ? 1 : 0;

            // Calculate height of totals block
            const blockHeight = 10 + 12 + ((taxLines || fallbackLines) * 12) + (roundOffLine * 12) + 20 + 30;
            let totalsY = doc.page.height - margin - blockHeight;

            // Ensure we don't overwrite items
            if (y > totalsY) {
                doc.addPage();
                totalsY = doc.page.height - margin - blockHeight;
            }
            y = totalsY;

            drawLine(y); // Line above totals
            y += 5;

            doc.font('Helvetica').fontSize(9);

            // 1. Total Qty & Subtotal
            // Matches image: Total Qty is slightly left of taxes
            doc.text(`Total Qty: ${totalQty}`, colQtyX - 20, y, { width: 80, align: 'right' });

            doc.text('Sub Total', colPriceX - 30, y, { width: 80, align: 'right' });
            doc.text(formatCurrency(bill.subtotal), colAmountX - 50, y, { width: 50, align: 'right' });
            y += 12;

            // 2. Taxes
            if (bill.tax_breakdown && bill.tax_breakdown.length > 0) {
                bill.tax_breakdown.forEach((tax: TaxBreakdown) => {
                    const label = `${tax.title} ${tax.rate}%`;
                    doc.text(label, colPriceX - 30, y, { width: 80, align: 'right' });
                    doc.text(formatCurrency(tax.amount), colAmountX - 50, y, { width: 50, align: 'right' });
                    y += 12;
                });
            } else {
                if (bill.cgst_amount) {
                    doc.text('CGST', colPriceX - 30, y, { width: 80, align: 'right' });
                    doc.text(formatCurrency(bill.cgst_amount), colAmountX - 50, y, { width: 50, align: 'right' });
                    y += 12;
                }
                if (bill.sgst_amount) {
                    doc.text('SGST', colPriceX - 30, y, { width: 80, align: 'right' });
                    doc.text(formatCurrency(bill.sgst_amount), colAmountX - 50, y, { width: 50, align: 'right' });
                    y += 12;
                }
            }

            // 3. Round Off
            if (bill.round_off) {
                doc.text('Round off', colPriceX - 30, y, { width: 80, align: 'right' });
                doc.text(formatCurrency(bill.round_off), colAmountX - 50, y, { width: 50, align: 'right' });
                y += 12;
            }

            // 4. Grand Total
            drawLine(y);
            y += 4;

            doc.font('Helvetica-Bold').fontSize(11);
            doc.text('Grand Total', colPriceX - 30, y, { width: 80, align: 'right' });
            // Using standard Rupee symbol code if supported, else just Rs or symbol
            doc.text(`₹ ${formatCurrency(bill.total_amount)}`, colAmountX - 50, y, { width: 50, align: 'right' });
            y += 16;

            drawDoubleLine(y);
            y += 6;

            // ================= FOOTER =================
            doc.font('Helvetica').fontSize(9);
            const fssai = restaurant.fssai_number || restaurant.fssai || restaurant.fssai_license;

            if (fssai) {
                doc.text(`fssai lic no : ${fssai}`, startX, y, { align: 'center', width: width });
                y += 12;
            }
            // Note: Removed "Thank you" line if it's not in the reference image footer, 
            // but usually it's safe to keep. The reference image has FSSAI at the very bottom.

            doc.end();

        } catch (error) {
            reject(error);
        }
    });
};