import PDFDocument from 'pdfkit';
import fetch from 'node-fetch';
import fs from 'fs';
import path from 'path';
import { formatBillCreatedAtDate, formatBillCreatedAtTime } from '../utils/posDateUtils';

interface BillItem {
    item_name?: string;
    name?: string;
    variant_name?: string;
    quantity?: number | string;
    unit_price?: number | string;
    price?: number | string;
    total_price?: number | string;
}

interface TaxBreakdown {
    title: string;
    rate: number;
    amount: number;
}

interface BillData {
    customer_name?: string;
    customer_phone?: string;
    customer_email?: string;
    customer_address?: string;
    customer_gst?: string;
    created_at?: string | Date;
    cashier_name?: string;
    waiter_name?: string;
    table_number?: string;
    pax?: string | number;
    bill_number?: string;
    items?: BillItem[];
    subtotal?: number;
    tax_breakdown?: TaxBreakdown[];
    round_off?: number;
    discount_amount?: number;
    total_amount?: number;
}

interface RestaurantData {
    id?: string;
    tagline?: string;
    address?: string;
    city?: string;
    state?: string;
    gstin?: string;
    hsn_number?: string;
    fssai_number?: string;
    fssai?: string;
    logo_url?: string;
}

async function buildPDFStructure(doc: PDFKit.PDFDocument, bill: BillData, restaurant: RestaurantData): Promise<void> {
    const pageWidth = 419.53; // A5 Width
    const margin = 20;
    const contentWidth = pageWidth - (margin * 2);
    let y = 20;

    // Debug Support: Save JSON payload for this bill
    // try {
    //     const debugDir = path.join(process.cwd(), 'debug_bills');
    //     if (!fs.existsSync(debugDir)) fs.mkdirSync(debugDir, { recursive: true });
    //     const jsonFileName = `bill_data_${bill.bill_number?.replace(/\//g, '_') || Date.now()}.json`;
    //     fs.writeFileSync(path.join(debugDir, jsonFileName), JSON.stringify({ bill, restaurant }, null, 2));
    //     console.log(`📂 Debug JSON payload saved to: ${path.join(debugDir, jsonFileName)}`);
    // } catch (e) { console.error('❌ Debug JSON save error:', e); }

    // Font helper: use Arial on Windows to improve symbol coverage.
    const isWindows = process.platform === 'win32';
    let fontsRegistered = false;
    if (isWindows) {
        try {
            doc.registerFont('Arial', 'C:\\Windows\\Fonts\\arial.ttf');
            doc.registerFont('Arial-Bold', 'C:\\Windows\\Fonts\\arialbd.ttf');
            doc.registerFont('Arial-Italic', 'C:\\Windows\\Fonts\\ariali.ttf');
            doc.font('Arial');
            fontsRegistered = true;
        } catch (_e) {
            // Fallback to default PDF fonts.
        }
    }

    const getFont = (bold = false, italic = false) => {
        if (!fontsRegistered) return bold ? (italic ? 'Helvetica-BoldOblique' : 'Helvetica-Bold') : (italic ? 'Helvetica-Oblique' : 'Helvetica');
        return bold ? 'Arial-Bold' : (italic ? 'Arial-Italic' : 'Arial');
    };

    const drawLine = () => {
        doc.moveTo(margin, y).lineTo(pageWidth - margin, y).lineWidth(1).stroke();
        y += 5;
    };

    if (restaurant.logo_url) {
        try {
            const response = await fetch(restaurant.logo_url);
            if (response.ok) {
                const logoBuffer = await response.buffer();
                const logoWidth = 100;
                doc.image(logoBuffer, (pageWidth - logoWidth) / 2, y, { width: logoWidth });
                y += 65;
            } else {
                y += 5;
            }
        } catch (_e) {
            y += 5;
        }
    }


    if (restaurant.tagline) {
        doc.font(getFont(false, true)).fontSize(9).text(restaurant.tagline, margin, y, { width: contentWidth, align: 'center' });
        y += 12;
    }


    doc.font(getFont(true)).fontSize(11).text('Tax Invoice', margin, y, { width: contentWidth, align: 'center' });
    y += 15;


    doc.font(getFont(false)).fontSize(8.5);
    const address = [restaurant.address, restaurant.city, restaurant.state].filter(Boolean).join(', ');
    if (address) {
        doc.text(address, margin, y, { width: contentWidth, align: 'center' });
        y = doc.y + 2;
    }


    const gstText = restaurant.gstin ? `GST NO: ${restaurant.gstin}` : '';
    const hsnText = `HSN NUMBER: ${restaurant.hsn_number || '996331'}`;
    doc.text(`${gstText}${gstText ? ', ' : ''}${hsnText}`, margin, y, { width: contentWidth, align: 'center' });
    y = doc.y + 10;


    drawLine();


    doc.font(getFont(false)).fontSize(9.5).text(`Name: ${bill.customer_name || ''}`, margin, y, { width: contentWidth });
    y = doc.y + 2;


    if (bill.customer_phone) {
        doc.font(getFont(false)).fontSize(9.5).text(`Phone: ${bill.customer_phone}`, margin, y, { width: contentWidth });
        y = doc.y + 2;
    }


    if (bill.customer_email) {
        doc.font(getFont(false)).fontSize(9.5).text(`Email: ${bill.customer_email}`, margin, y, { width: contentWidth });
        y = doc.y + 2;
    }


    if (bill.customer_address) {
        doc.font(getFont(false)).fontSize(9.5).text(`Address: ${bill.customer_address}`, margin, y, { width: contentWidth });
        y = doc.y + 2;
    }


    if (bill.customer_gst) {
        doc.font(getFont(false)).fontSize(9.5).text(`GST: ${bill.customer_gst}`, margin, y, { width: contentWidth });
        y = doc.y + 2;
    }


    y += 2;
    drawLine();


    const createdAt = bill.created_at != null ? String(bill.created_at) : new Date().toISOString();
    const restaurantId = restaurant.id ?? undefined;
    const dateStr = formatBillCreatedAtDate(createdAt, restaurantId);
    const timeStr = formatBillCreatedAtTime(createdAt, restaurantId);
    const metaColumnWidth = contentWidth * 0.4;
    const metaColumnX = margin + contentWidth - metaColumnWidth;
    const dineInValue = bill.table_number || bill.pax || 'N/A';


    doc.fontSize(8.5);
    doc.text(`Date: ${dateStr} ${timeStr}`, margin, y);
    doc.font(getFont(true)).text(`Dine In: ${dineInValue}`, metaColumnX, y, { width: metaColumnWidth, align: 'right' });
    const metaY1 = doc.y;


    y = Math.max(y + 12, metaY1);
    doc.font(getFont(false)).text(`Cashier: ${bill.cashier_name || bill.waiter_name || 'Admin'}`, margin, y);
    doc.text(`Bill No.: ${bill.bill_number || 'N/A'}`, metaColumnX, y, { width: metaColumnWidth, align: 'right' });
    const metaY2 = doc.y;


    y = Math.max(y + 10, metaY2);
    drawLine();


    const printItemHeaders = (currentY: number) => {
        doc.font(getFont(true)).fontSize(9);
        doc.text('Item', margin, currentY);
        doc.text('Qty.', margin + 175, currentY, { width: 45, align: 'center' });
        doc.text('Price', margin + 220, currentY, { width: 60, align: 'right' });
        doc.text('Amount', margin + contentWidth - 60, currentY, { width: 60, align: 'right' });
        let nextY = currentY + 12;
        doc.moveTo(margin, nextY).lineTo(pageWidth - margin, nextY).lineWidth(1).stroke();
        return nextY + 5;
    };


    y = printItemHeaders(y);


    doc.font(getFont(false)).fontSize(7);
    const discountAmount = Number(bill.discount_amount || 0);
    const hasDiscount = discountAmount > 0;
    const summaryLines = (bill.tax_breakdown || []).length + (bill.round_off ? 1 : 0) + (hasDiscount ? 1 : 0) + 1;
    const summaryHeight = (summaryLines * 11) + 60;
    const bottomY = doc.page.height - margin - summaryHeight;


    let totalQty = 0;
    let pageCount = 1;
    const items = bill.items || [];
    items.forEach((item, index) => {
        const name = item.item_name || item.name || 'Item';
        const qty = parseFloat(String(item.quantity ?? 0)) || 0;
        const price = Number(item.unit_price ?? item.price ?? 0);
        const amount = Number(item.total_price ?? (qty * price));
        totalQty += qty;


        const startY = y;
        doc.text(name + (item.variant_name ? ` (${item.variant_name})` : ''), margin, y, { width: 175 });


        // If doc.y < startY, a page break occurred during doc.text
        if (doc.y < startY) {
            y = doc.y;
        }


        doc.text(qty.toString(), margin + 175, y, { width: 45, align: 'center' });
        doc.text(price.toFixed(2), margin + 220, y, { width: 60, align: 'right' });
        doc.text(amount.toFixed(2), margin + contentWidth - 60, y, { width: 60, align: 'right' });
        y = Math.max(doc.y, y + 12);


        // Pagination Check
        const isLastItem = index === items.length - 1;
        const pageThreshold = doc.page.height - margin - 20;


        if (!isLastItem && y > pageThreshold) {
            doc.addPage();
            pageCount++;
            y = margin + 20;
            y = printItemHeaders(y);
            doc.font(getFont(false)).fontSize(7); // Restore item font
        }
    });


    // If we are at the end of the items and the current Y exceeds the threshold for totals,
    // start a new page. IMPORTANT: Do not print item headers here as no items will follow.
    if (y > bottomY) {
        doc.addPage();
        pageCount++;
        y = margin + 20;
    }


    // Determine if we should anchor to bottom or follow items
    // Anchor to bottom for single-page bills or if gap is small
    const footerStartLineGap = 20;
    if (pageCount > 1 && y < bottomY - 100) {
        y = y + footerStartLineGap;
    } else {
        y = bottomY;
    }


    drawLine();
    doc.font(getFont(false)).fontSize(7);
    doc.text(`Total Qty: ${totalQty}`, margin + 150, y);
    doc.text('Sub Total', margin + 240, y);
    doc.text((Number(bill.subtotal || 0)).toFixed(2), margin + 320, y, { width: 60, align: 'right' });
    y += 11;


    if (hasDiscount) {
        doc.text('Discount', margin + 240, y);
        doc.text(`-${discountAmount.toFixed(2)}`, margin + 320, y, { width: 60, align: 'right' });
        y += 11;
    }


    (bill.tax_breakdown || []).forEach((tax) => {
        doc.text(`${tax.title} ${tax.rate}%`, margin + 240, y);
        doc.text(Number(tax.amount || 0).toFixed(2), margin + 320, y, { width: 60, align: 'right' });
        y += 11;
    });


    drawLine();


    if (bill.round_off) {
        doc.text('Round off', margin + 240, y);
        doc.text(Number(bill.round_off).toFixed(2), margin + 320, y, { width: 60, align: 'right' });
        y += 11;
    }


    doc.font(getFont(true)).fontSize(11);
    doc.text('Grand Total', margin + 240, y);
    doc.text(`Rs ${Number(bill.total_amount || 0).toFixed(2)}`, margin + 310, y, { width: 70, align: 'right' });
    y += 16;
    drawLine();


    if (restaurant.fssai_number || restaurant.fssai) {
        y += 5;
        doc.font(getFont(false)).fontSize(8).text(`fssai lic no : ${restaurant.fssai_number || restaurant.fssai}`, margin, y, { width: contentWidth, align: 'center' });
    }
}


export const generateBillPDF = async (bill: BillData, restaurant: RestaurantData): Promise<Buffer> => {
    const buffer = await new Promise<Buffer>((resolve, reject) => {
        const doc = new PDFDocument({ size: 'A5', margin: 30 });
        const buffers: Buffer[] = [];


        doc.on('data', (chunk: Buffer) => buffers.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(buffers)));
        doc.on('error', reject);


        (async () => {
            try {
                await buildPDFStructure(doc, bill, restaurant);
                doc.end();
            } catch (err) {
                reject(err);
            }
        })();
    });


    // Debug Support: Save a copy of the PDF to a debug_bills folder
    // try {
    //     const debugDir = path.join(process.cwd(), 'debug_bills');
    //     if (!fs.existsSync(debugDir)) {
    //         fs.mkdirSync(debugDir, { recursive: true });
    //     }
    //     const fileName = `bill_${bill.bill_number?.replace(/\//g, '_') || Date.now()}.pdf`;
    //     const filePath = path.join(debugDir, fileName);
    //     fs.writeFileSync(filePath, buffer);
    //     console.log(`📂 Debug PDF saved to: ${filePath}`);
    // } catch (debugError) {
    //     console.error('❌ Failed to save debug PDF:', debugError);
    // }


    return buffer;
};





