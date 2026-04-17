import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { formatBillCreatedAtDate, formatBillCreatedAtTime } from '@/utils/posDateUtils';


// --- Interfaces ---
export interface BillItem {
    item_name?: string;
    name?: string;
    quantity: number;
    unit_price?: number;
    price?: number;
    total_price?: number;
    variant_name?: string;
    addons?: Array<{ name: string; price: number }>;
    original_quantity?: number; // For split bills
}

export interface TaxBreakdownItem {
    title: string;
    rate: number;
    amount: number;
}

export interface BillData {
    bill_number?: string;
    invoice_number?: string;
    created_at?: string;
    order_type?: string;
    table_number?: string;
    pax?: number;
    customer_name?: string;
    customer_phone?: string;
    customer_address?: string;
    customer_gst?: string;
    cashier_name?: string;
    billed_by?: string;
    items?: BillItem[];
    total_quantity?: number;
    subtotal?: number;
    tax_breakdown?: TaxBreakdownItem[];
    round_off?: number;
    total_amount?: number;
}

export interface RestaurantData {
    id?: string;
    name: string;
    tagline?: string;
    address?: string;
    city?: string;
    state?: string;
    gstin?: string;
    hsn_number?: string;
    fssai_number?: string;
}

/**
 * Generate Bill PDF
 * Features:
 * 1. Supports A4 and A5
 * 2. Anchors Totals section to the BOTTOM of the page (like Red Chillies receipt)
 */
export const generateBillPDF = async (
    billData: BillData,
    restaurantData: RestaurantData,
    mode: 'download' | 'open' | 'print' = 'download',
    pageSize: 'a4' | 'a5' = 'a5'
): Promise<void> => {

    // Get cashier name from billed_by UUID
    let cashierName = billData.cashier_name || 'Staff';
    if (billData.billed_by && billData.billed_by.length > 10) { // Check if it's a UUID
        try {
            const response = await fetch(`/api/pos/${restaurantData.id || 'restaurant'}/users/${billData.billed_by}`);
            if (response.ok) {
                const userData = await response.json();
                if (userData.success && userData.data) {
                    cashierName = `${userData.data.first_name} ${userData.data.last_name}`.trim();
                }
            }
        } catch (error) {
            console.warn('Failed to fetch user name for billed_by:', error);
        }
    } else if (billData.billed_by) {
        cashierName = billData.billed_by; // Already a name
    }

    // 1. Initialize PDF
    const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: pageSize
    });

    // 2. Dimensions & Settings
    const isA5 = pageSize === 'a5';
    const pageWidth = doc.internal.pageSize.width;
    const pageHeight = doc.internal.pageSize.height;
    const margin = isA5 ? 10 : 12;

    // Font scaling for A5
    const fontScale = isA5 ? 0.85 : 1;
    const getFontSize = (size: number) => size * fontScale;

    // --- Helper Functions ---
    const addCenteredText = (text: string, y: number, fontSize: number, font: 'helvetica' | 'times' = 'helvetica', style: string = 'normal') => {
        doc.setFontSize(getFontSize(fontSize));
        doc.setFont(font, style);
        doc.text(text, pageWidth / 2, y, { align: 'center' });
    };

    const addLine = (y: number, thickness: number = 0.5) => {
        doc.setDrawColor(0, 0, 0);
        doc.setLineWidth(thickness);
        doc.line(margin, y, pageWidth - margin, y);
    };

    // --- Pre-Calculate Totals Height ---
    // We need to know how tall the bottom section is to anchor it correctly.
    let totalsHeight = 0;
    totalsHeight += 6; // Space for "Sub Total" line
    if (billData.tax_breakdown) totalsHeight += (billData.tax_breakdown.length * 5); // Tax lines
    totalsHeight += 2; // Padding
    if (billData.round_off) totalsHeight += 5; // Round off line
    totalsHeight += 8; // Grand Total line
    totalsHeight += 15; // Footer (FSSAI) area

    // The Y position where the totals block MUST start to hit the bottom
    const totalsStartY = pageHeight - margin - totalsHeight;

    // ================= HEADER =================
    let yPos = isA5 ? 10 : 15;

    // Restaurant Name
    addCenteredText(restaurantData.name, yPos, 24, 'times', 'bold');
    yPos += isA5 ? 6 : 8;

    // Tagline
    if (restaurantData.tagline) {
        addCenteredText(restaurantData.tagline, yPos, 10, 'times', 'italic');
        yPos += isA5 ? 6 : 8;
    }

    // Title
    addCenteredText("Tax Invoice", yPos, 12, 'helvetica', 'bold');
    yPos += isA5 ? 5 : 7;


    // Address
    doc.setFontSize(getFontSize(9));
    doc.setFont('helvetica', 'normal');
    const address = `${restaurantData.address || ''}, ${restaurantData.city || ''} ${restaurantData.state || ''}.`;
    addCenteredText(address, yPos, 9);
    yPos += 5;


    // GST
    addCenteredText(`GST NO:-${restaurantData.gstin || '-'}, HSN NUMBER : ${restaurantData.hsn_number || '-'}`, yPos, 9);
    yPos += 3;


    addLine(yPos);
    yPos += 5;


    // ================= INFO BLOCK =================
    const lineHeight = isA5 ? 4.5 : 6;
    doc.setFontSize(getFontSize(10));


    // Name
    doc.text("Name:", margin, yPos);
    if (billData.customer_name) doc.text(billData.customer_name, margin + (isA5 ? 12 : 15), yPos);
    yPos += 5;


    // Phone / GST
    if (billData.customer_phone || billData.customer_gst) {
        let phoneGstText = "";
        if (billData.customer_phone) phoneGstText += `Ph: ${billData.customer_phone}`;
        if (billData.customer_gst) phoneGstText += (phoneGstText ? " | " : "") + `GST: ${billData.customer_gst}`;
        doc.text(phoneGstText, margin, yPos);
        yPos += 5;
    }


    // Address
    if (billData.customer_address) {
        const splitAddress = doc.splitTextToSize(`Addr: ${billData.customer_address}`, pageWidth - (margin * 2));
        doc.text(splitAddress, margin, yPos);
        yPos += (splitAddress.length * 5);
    }


    addLine(yPos);
    yPos += 5;


    // Date / Dine In / Bill No — use IST like POS Orders (handles mixed UTC/IST stored created_at)
    const createdAt = billData.created_at || new Date().toISOString();
    const restaurantId = restaurantData.id || null;
    const dateStr = formatBillCreatedAtDate(createdAt, restaurantId);
    const timeStr = formatBillCreatedAtTime(createdAt, restaurantId);
    const rightMetaX = pageWidth - margin;


    doc.text(`Date: ${dateStr} ${timeStr}`, margin, yPos);
    doc.setFont('helvetica', 'bold');
    doc.text(`Dine In: ${billData.table_number || billData.pax || 'N/A'}`, rightMetaX, yPos, { align: 'right' });
    yPos += lineHeight;


    // Cashier / Bill No
    doc.setFont('helvetica', 'normal');
    doc.text(`Cashier: ${cashierName}`, margin, yPos);
    doc.text(`Bill No.: ${billData.invoice_number || billData.bill_number || 'PREVIEW'}`, rightMetaX, yPos, { align: 'right' });
    yPos += 2;


    addLine(yPos, 0.5);
    yPos += 5;


    // ================= ITEMS TABLE =================
    const contentWidth = pageWidth - (margin * 2);
    const colQtyX = pageWidth - margin - (contentWidth * 0.25);
    const colPriceX = pageWidth - margin - (contentWidth * 0.15);
    const colAmountX = pageWidth - margin;


    doc.setFont('helvetica', 'normal');
    doc.text("Item", margin, yPos);
    doc.text("Qty", colQtyX, yPos, { align: 'center' });
    doc.text("Price", colPriceX, yPos, { align: 'right' });
    doc.text("Amount", colAmountX, yPos, { align: 'right' });


    yPos += 2;
    addLine(yPos, 0.1);
    yPos += 5;


    // Render Items
    const items = billData.items || [];
    let calculatedQty = 0;
    let pageCount = 1;


    items.forEach((item, index) => {
        const qty = item.quantity || 0;
        calculatedQty += qty;


        // Dynamic threshold: Only respect totalsStartY on the last item's page
        const isLastItem = index === items.length - 1;
        const pageThreshold = isLastItem ? totalsStartY : (pageHeight - margin - 10);


        if (!isLastItem && yPos + 10 > pageThreshold) {
            doc.addPage();
            pageCount++;
            yPos = margin + 10; // Reset Y to top


            // Re-print headers
            doc.setFont('helvetica', 'normal');
            doc.text("Item", margin, yPos);
            doc.text("Qty", colQtyX, yPos, { align: 'center' });
            doc.text("Price", colPriceX, yPos, { align: 'right' });
            doc.text("Amount", colAmountX, yPos, { align: 'right' });
            yPos += 6;
        }


        const itemName = item.item_name || item.name || 'Item';
        const maxNameWidth = colQtyX - margin - 5;
        const splitName = doc.splitTextToSize(itemName, maxNameWidth);


        doc.text(splitName, margin, yPos);
        doc.text(qty.toString(), colQtyX, yPos, { align: 'center' });
        doc.text((item.unit_price || 0).toFixed(2), colPriceX, yPos, { align: 'right' });
        doc.text((item.total_price || 0).toFixed(2), colAmountX, yPos, { align: 'right' });


        yPos += (splitName.length * 5) + 2;
    });


    // ================= TOTALS SECTION (ANCHORED BOTTOM) =================


    // Safety: If items already passed totalsStartY, we must move totals to a new page
    if (yPos > totalsStartY - 5) {
        doc.addPage();
        pageCount++;
        yPos = margin + 10;
        // IMPORTANT: No headers printed here as no items follow
    } else {
        // Determine if we should anchor to bottom or follow items
        // If it's a multi-page bill and there's a significant gap, let it flow
        if (pageCount > 1 && yPos < totalsStartY - 30) {
            yPos = yPos + 10; // Small gap after items
        } else {
            // Force Y position to the calculated bottom start
            // This creates the gap seen in the Red Chillies image
            yPos = totalsStartY;
        }
    }


    // Separator Line above Totals
    addLine(yPos);
    yPos += 5;


    const labelsStart = isA5 ? margin + 5 : pageWidth - margin - 80;
    const valuesEnd = pageWidth - margin;


    // 1. Total Qty & Subtotal
    const totalQtyStr = `Total Qty: ${billData.total_quantity || calculatedQty}`;


    // Use Red Chillies layout: Qty on left/middle, Subtotal on right
    if (isA5) {
        doc.text(totalQtyStr, margin + 20, yPos); // Slight indent
        doc.text("Sub Total", labelsStart + 35, yPos);
        doc.text((billData.subtotal || 0).toFixed(2), valuesEnd, yPos, { align: 'right' });
    } else {
        doc.text(totalQtyStr, labelsStart, yPos);
        doc.text("Sub Total", labelsStart + 40, yPos);
        doc.text((billData.subtotal || 0).toFixed(2), valuesEnd, yPos, { align: 'right' });
    }
    yPos += 5;


    // 2. Taxes
    if (billData.tax_breakdown) {
        billData.tax_breakdown.forEach(tax => {
            const labelX = isA5 ? labelsStart + 35 : labelsStart + 40;
            doc.text(`${tax.title || ''} ${tax.rate || 0}%`, labelX, yPos);
            doc.text((tax.amount || 0).toFixed(2), valuesEnd, yPos, { align: 'right' });
            yPos += 5;
        });
    }


    // 3. Round Off
    if (billData.round_off) {
        // Small separator for readability if needed
        // yPos += 1;
        const labelX = isA5 ? labelsStart + 35 : labelsStart + 40;
        doc.text("Round off", labelX, yPos);
        doc.text(billData.round_off.toFixed(2), valuesEnd, yPos, { align: 'right' });
        yPos += 5;
    }


    // Separator before Grand Total
    addLine(yPos, 0.5);
    yPos += 6;


    // 4. Grand Total
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(getFontSize(12));


    const grandTotalLabelX = isA5 ? labelsStart + 20 : labelsStart + 25;
    doc.text("Grand Total", grandTotalLabelX, yPos);


    // Add Rupee Symbol manually or just text
    doc.text(`${(billData.total_amount || 0).toFixed(2)}`, valuesEnd, yPos, { align: 'right' });


    yPos += 2;
    // Final bottom line
    addLine(yPos, 0.5);


    // ================= FOOTER =================
    const footerY = pageHeight - 15;
    // Extra safety line just for FSSAI
    addLine(footerY - 5);
    if (restaurantData.fssai_number) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(getFontSize(9));
        addCenteredText(`fssai lic no : ${restaurantData.fssai_number}`, footerY, 9);
    }


    // ================= SAVE =================
    const fileName = `Invoice_${billData.invoice_number || 'new'}.pdf`;
    if (mode === 'download') {
        doc.save(fileName);
    } else if (mode === 'print') {
        // Use HTML-based printing for proper A5 on A4 paper sizing
        printBillHTML(billData, restaurantData);
    } else {
        // 'open' mode - just open in new tab
        window.open(doc.output('bloburl'), '_blank');
    }
};


/**
 * Print Bill using HTML/CSS for proper A5 sizing
 * Creates an iframe with proper @page CSS rules for A5 size
 */
export const printBillHTML = (billData: BillData, restaurantData: RestaurantData): void => {
    // Format date/time in IST like POS Orders (handles mixed UTC/IST stored created_at)
    const createdAt = billData.created_at || new Date().toISOString();
    const restaurantId = restaurantData.id || null;
    const dateStr = formatBillCreatedAtDate(createdAt, restaurantId);
    const timeStr = formatBillCreatedAtTime(createdAt, restaurantId);


    // Build items HTML
    let itemsHTML = '';
    let totalQty = 0;
    if (billData.items && billData.items.length > 0) {
        billData.items.forEach(item => {
            const name = item.item_name || item.name || 'Item';
            const qty = item.quantity || 1;
            const price = item.unit_price || item.price || 0;
            const amount = item.total_price || (qty * price);
            totalQty += qty;
            itemsHTML += `
                <tr>
                    <td style="text-align:left;padding:2px 0;">${name}${item.variant_name ? ` (${item.variant_name})` : ''}</td>
                    <td style="text-align:center;padding:2px 0;">${qty}</td>
                    <td style="text-align:right;padding:2px 0;">${price.toFixed(0)}</td>
                    <td style="text-align:right;padding:2px 0;">${amount.toFixed(2)}</td>
                </tr>`;
        });
    }


    // Build tax breakdown HTML
    let taxHTML = '';
    if (billData.tax_breakdown && billData.tax_breakdown.length > 0) {
        billData.tax_breakdown.forEach(tax => {
            taxHTML += `<tr><td colspan="3" style="text-align:right;padding:1px 0;">${tax.title || ''} ${tax.rate || 0}%</td><td style="text-align:right;padding:1px 0;">${(tax.amount || 0).toFixed(2)}</td></tr>`;
        });
    }


    const orderTypeLabel = billData.order_type === 'DINE_IN' ? 'Dine In' : (billData.order_type || 'DINE_IN').replace('_', ' ');
    const orderMetaLabel = billData.order_type === 'DINE_IN'
        ? `Dine In: ${billData.table_number || billData.pax || 'N/A'}`
        : orderTypeLabel;
    const cashierName = billData.cashier_name || billData.billed_by || '-';


    const html = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Invoice ${billData.invoice_number || ''}</title>
    <style>
        @page {
            size: 148mm 210mm; /* A5 size */
            margin: 8mm;
        }
        @media print {
            html, body {
                width: 148mm;
                height: 210mm;
                margin: 0;
                padding: 0;
            }
        }
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        body {
            font-family: Arial, sans-serif;
            font-size: 10px;
            color: #000;
            width: 148mm;
            height: 210mm;
            padding: 8mm;
            display: flex;
            flex-direction: column;
        }
        .header {
            text-align: center;
            margin-bottom: 6px;
        }
        .restaurant-name {
            font-size: 20px;
            font-weight: bold;
            font-family: 'Times New Roman', serif;
        }
        .restaurant-tagline {
            font-size: 10px;
            font-style: italic;
            font-family: 'Times New Roman', serif;
        }
        .title {
            font-size: 12px;
            font-weight: bold;
            margin: 4px 0;
        }
        .address, .gst-line {
            font-size: 9px;
            margin: 2px 0;
        }
        .separator {
            border-top: 1px solid #000;
            margin: 4px 0;
        }
        .info-row {
            display: flex;
            justify-content: space-between;
            font-size: 9px;
            margin: 2px 0;
        }
        .items-table {
            width: 100%;
            border-collapse: collapse;
            font-size: 9px;
            margin: 4px 0;
            flex-grow: 1;
        }
        .items-table th {
            border-bottom: 1px solid #000;
            padding: 3px 0;
            text-align: left;
            font-weight: bold;
        }
        .items-table th:nth-child(2),
        .items-table th:nth-child(3),
        .items-table th:nth-child(4) {
            text-align: right;
        }
        .totals-section {
            margin-top: auto;
        }
        .total-row {
            display: flex;
            justify-content: space-between;
            padding: 2px 0;
            font-size: 9px;
        }
        .grand-total {
            font-size: 14px;
            font-weight: bold;
            border-top: 1px solid #000;
            border-bottom: 1px solid #000;
            padding: 4px 0;
            margin: 4px 0;
        }
        .footer {
            text-align: center;
            font-size: 8px;
            margin-top: 6px;
            padding-top: 4px;
            border-top: 1px solid #000;
        }
    </style>
</head>
<body>
    <div class="header">
        <div class="restaurant-name">${restaurantData.name || 'Restaurant'}</div>
        ${restaurantData.tagline ? `<div class="restaurant-tagline">${restaurantData.tagline}</div>` : ''}
        <div class="title">Tax Invoice</div>
        <div class="address">${restaurantData.address || ''}, ${restaurantData.city || ''} ${restaurantData.state ? `(${restaurantData.state})` : ''}</div>
        <div class="gst-line">GST NO: ${restaurantData.gstin || '-'} | HSN: ${restaurantData.hsn_number || '996331'}</div>
    </div>
   
    <div class="separator"></div>
   
    <div class="info-row">
        <span>Name: ${billData.customer_name || '-'}</span>
        ${billData.customer_phone ? `<span>Ph: ${billData.customer_phone}</span>` : ''}
    </div>
    ${billData.customer_gst ? `<div class="info-row"><span>GST: ${billData.customer_gst}</span></div>` : ''}
    ${billData.customer_address ? `<div class="info-row"><span>Addr: ${billData.customer_address}</span></div>` : ''}
   
    <div class="separator"></div>
   
    <div class="info-row">
        <span>${dateStr} ${timeStr}</span>
        <span>${orderMetaLabel}</span>
    </div>
    <div class="info-row">
        <span>Cashier: ${cashierName}</span>
        <span>Bill No.: ${billData.bill_number || billData.invoice_number || 'PREVIEW'}</span>
    </div>
   
    <div class="separator"></div>
   
    <table class="items-table">
        <thead>
            <tr>
                <th style="width:50%">Item</th>
                <th style="width:12%;text-align:center">Qty</th>
                <th style="width:18%;text-align:right">Price</th>
                <th style="width:20%;text-align:right">Amount</th>
            </tr>
        </thead>
        <tbody>
            ${itemsHTML}
        </tbody>
    </table>
   
    <div class="totals-section">
        <div class="separator" style="border-top:2px solid #000;"></div>
       
        <div class="total-row">
            <span>Total Qty: ${billData.total_quantity || totalQty}</span>
            <span>Sub Total: ${(billData.subtotal || 0).toFixed(2)}</span>
        </div>
       
        <table style="width:100%;font-size:9px;">
            ${taxHTML}
            ${billData.round_off ? `<tr><td colspan="3" style="text-align:right;padding:1px 0;">Round off</td><td style="text-align:right;padding:1px 0;">${billData.round_off.toFixed(2)}</td></tr>` : ''}
        </table>
       
        <div class="grand-total">
            <div class="total-row" style="font-size:14px;">
                <span>Grand Total</span>
                <span>₹ ${(billData.total_amount || 0).toFixed(2)}</span>
            </div>
        </div>
    </div>
   
    <div class="footer">
        ${restaurantData.fssai_number ? `<div>FSSAI Lic No: ${restaurantData.fssai_number}</div>` : ''}
        <div>Thank you for dining with us!</div>
    </div>
</body>
</html>`;


    // Create hidden iframe for printing
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = 'none';
    document.body.appendChild(iframe);


    const iframeDoc = iframe.contentWindow?.document;
    if (iframeDoc) {
        iframeDoc.open();
        iframeDoc.write(html);
        iframeDoc.close();


        // Wait for content to load then print
        iframe.onload = () => {
            setTimeout(() => {
                iframe.contentWindow?.focus();
                iframe.contentWindow?.print();
                // Remove iframe after print dialog closes
                setTimeout(() => {
                    document.body.removeChild(iframe);
                }, 1000);
            }, 250);
        };
    }
};



