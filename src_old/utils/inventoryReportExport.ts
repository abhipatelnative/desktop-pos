import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

/**
 * Export table rows to CSV and trigger download.
 * @param headers - Column headers (must match keys in row objects)
 * @param rows - Array of row objects (keys match headers)
 */
export function exportTableToCSV(
    headers: string[],
    rows: Record<string, unknown>[],
    filename: string
): void {
    const data: (string | number)[][] = [
        headers,
        ...rows.map((r) =>
            headers.map((h) => {
                const val = r[h];
                return val != null ? String(val) : "";
            })
        ),
    ];
    const csvContent = data
        .map((row) =>
            row
                .map((cell) => {
                    const cellStr = String(cell ?? "");
                    if (cellStr.includes(",") || cellStr.includes('"') || cellStr.includes("\n")) {
                        return `"${cellStr.replace(/"/g, '""')}"`;
                    }
                    return cellStr;
                })
                .join(",")
        )
        .join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
}

export interface PdfSummaryRow {
    label: string;
    value: string;
}

/**
 * Export table to PDF using jsPDF and jspdf-autotable.
 * @param rows - Array of row objects (keys match headers) or array of cell arrays
 */
export function exportTableToPDF(
    title: string,
    headers: string[],
    rows: Record<string, unknown>[] | (string | number)[][],
    filename: string,
    options?: { summary?: PdfSummaryRow[]; dateRange?: string }
): void {
    const body =
        rows.length > 0 && !Array.isArray(rows[0])
            ? (rows as Record<string, unknown>[]).map((r) =>
                  headers.map((h) => String(r[h] ?? ""))
              )
            : (rows as (string | number)[][]);
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text(title, 14, 20);
    if (options?.dateRange) {
        doc.setFontSize(10);
        doc.text(options.dateRange, 14, 28);
    }
    doc.setFontSize(8);
    doc.text(`Generated: ${new Date().toLocaleString()}`, 14, options?.dateRange ? 34 : 28);
    let yPosition = options?.dateRange ? 40 : 34;
    if (options?.summary && options.summary.length > 0) {
        doc.setFontSize(12);
        doc.text("Summary", 14, yPosition);
        yPosition += 6;
        doc.setFontSize(10);
        options.summary.forEach((item) => {
            doc.text(`${item.label}: ${item.value}`, 14, yPosition);
            yPosition += 6;
        });
        yPosition += 4;
    }
    (autoTable as (doc: jsPDF, options: unknown) => void)(doc, {
        head: [headers],
        body,
        startY: yPosition,
        styles: { fontSize: 8, cellPadding: 2 },
        headStyles: { fillColor: [220, 38, 38], textColor: 255 },
        alternateRowStyles: { fillColor: [245, 245, 245] },
        margin: { top: 10 },
    });
    doc.save(filename.endsWith(".pdf") ? filename : `${filename}.pdf`);
}
