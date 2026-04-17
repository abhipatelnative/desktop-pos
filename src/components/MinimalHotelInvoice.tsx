import React from "react";

interface InvoiceItem {
  id: number;
  description: string;
  unitPrice: number;
  qty: number;
  tax: number;
  amount: number;
}

interface MinimalHotelInvoiceProps {
  invoiceNo: string;
  invoiceDate: string;
  status: string;
  gst?: string;
  customerName: string;
  customerAddress?: string;
  items: InvoiceItem[];
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  advancePayment: number;
  paidAmount: number;
  balanceDue: number;
  bankDetails?: {
    bankName?: string;
    branch?: string;
    accountNumber?: string;
    ifscCode?: string;
    phoneNumber?: string;
    gstNumber?: string;
  };
  companyDetails?: {
    name?: string;
    address?: string;
    website?: string;
    contact?: string;
  };
}

const MinimalHotelInvoice: React.FC<MinimalHotelInvoiceProps> = ({
  invoiceNo,
  invoiceDate,
  status,
  gst,
  customerName,
  customerAddress,
  items,
  subtotal,
  taxAmount,
  totalAmount,
  advancePayment,
  paidAmount,
  balanceDue,
  bankDetails,
  companyDetails,
}) => {
  return (
    <div className="max-w-4xl mx-auto bg-white p-6 font-sans text-sm leading-tight print:p-4 print:text-xs">
      {/* Top Section */}
      <div className="flex justify-between items-start mb-6 print:mb-4">
        {/* Left: Invoice Details + Customer */}
        <div className="flex-1 space-y-3 print:space-y-2">
          <div className="space-y-1">
            <div>Invoice No: <span className="font-medium">{invoiceNo}</span></div>
            <div>Invoice Date: <span className="font-medium">{invoiceDate}</span></div>
            <div>Status: <span className="font-medium">{status}</span></div>
            {gst && <div>GST: <span className="font-medium">{gst}</span></div>}
          </div>
          
          <div className="space-y-1">
            <div className="font-medium text-base print:text-sm">{customerName}</div>
            {customerAddress && <div className="text-gray-700">{customerAddress}</div>}
          </div>
        </div>

        {/* Right: Bank Details */}
        {bankDetails && (
          <div className="text-right text-xs space-y-1 ml-8 print:ml-4">
            {bankDetails.bankName && (
              <div><span className="font-medium">Bank Name:</span> {bankDetails.bankName}</div>
            )}
            {bankDetails.branch && (
              <div><span className="font-medium">Branch:</span> {bankDetails.branch}</div>
            )}
            {bankDetails.accountNumber && (
              <div><span className="font-medium">Account Number:</span> {bankDetails.accountNumber}</div>
            )}
            {bankDetails.ifscCode && (
              <div><span className="font-medium">IFSC Code:</span> {bankDetails.ifscCode}</div>
            )}
            {bankDetails.phoneNumber && (
              <div><span className="font-medium">Phone Number:</span> {bankDetails.phoneNumber}</div>
            )}
            {bankDetails.gstNumber && (
              <div><span className="font-medium">GST:</span> {bankDetails.gstNumber}</div>
            )}
          </div>
        )}
      </div>

      {/* Room & Billing Table */}
      <div className="mb-6 print:mb-4">
        <table className="w-full">
          <thead>
            <tr>
              <th className="text-left py-2 text-xs font-medium border-b border-gray-300">Item #</th>
              <th className="text-left py-2 text-xs font-medium border-b border-gray-300">Description</th>
              <th className="text-right py-2 text-xs font-medium border-b border-gray-300">Unit Price</th>
              <th className="text-right py-2 text-xs font-medium border-b border-gray-300">Qty</th>
              <th className="text-right py-2 text-xs font-medium border-b border-gray-300">Tax (%)</th>
              <th className="text-right py-2 text-xs font-medium border-b border-gray-300">Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td className="py-2">{item.id}</td>
                <td className="py-2">{item.description}</td>
                <td className="py-2 text-right">₹{item.unitPrice.toLocaleString()}</td>
                <td className="py-2 text-right">{item.qty}</td>
                <td className="py-2 text-right">{item.tax}%</td>
                <td className="py-2 text-right">₹{item.amount.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Totals Section */}
      <div className="flex justify-end mb-6 print:mb-4">
        <div className="w-64 space-y-1 text-sm">
          <div className="flex justify-between">
            <span>Subtotal:</span>
            <span>₹{subtotal.toLocaleString()}</span>
          </div>
          <div className="flex justify-between">
            <span>Tax:</span>
            <span>₹{taxAmount.toLocaleString()}</span>
          </div>
          <div className="flex justify-between font-medium border-t border-gray-300 pt-1 mt-2">
            <span>Total Amount:</span>
            <span>₹{totalAmount.toLocaleString()}</span>
          </div>
          <div className="flex justify-between font-bold text-red-600">
            <span>Balance Due:</span>
            <span>₹{balanceDue.toLocaleString()}</span>
          </div>
        </div>
      </div>

      {/* Payment Summary */}
      <div className="mb-6 print:mb-4">
        <div className="space-y-1 text-sm">
          <div className="flex justify-between">
            <span>Advance Payment:</span>
            <span>₹{advancePayment.toLocaleString()}</span>
          </div>
          <div className="flex justify-between">
            <span>Paid Amount:</span>
            <span>₹{paidAmount.toLocaleString()}</span>
          </div>
          <div className="flex justify-between font-medium">
            <span>Total Amount:</span>
            <span>₹{totalAmount.toLocaleString()}</span>
          </div>
          <div className="flex justify-between font-bold text-red-600">
            <span>Balance Due:</span>
            <span>₹{balanceDue.toLocaleString()}</span>
          </div>
        </div>
      </div>

      {/* Footer */}
      {companyDetails && (
        <div className="text-xs text-gray-600 text-center space-y-1 print:text-[10px]">
          {companyDetails.address && <div>{companyDetails.address}</div>}
          <div className="flex justify-center space-x-4">
            {companyDetails.website && <span>{companyDetails.website}</span>}
            {companyDetails.contact && <span>{companyDetails.contact}</span>}
          </div>
        </div>
      )}
    </div>
  );
};

export default MinimalHotelInvoice;