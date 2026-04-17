import React from "react";

interface InvoiceItem {
  id: number;
  description: string;
  unitPrice: number;
  qty: number;
  tax: number;
  amount: number;
}

interface HotelInvoiceProps {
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
  };
  companyDetails?: {
    name?: string;
    address?: string;
    website?: string;
    contact?: string;
  };
}

const HotelInvoice: React.FC<HotelInvoiceProps> = ({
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
    <div className="max-w-4xl mx-auto bg-white p-8 font-sans text-sm leading-relaxed">
      {/* Header */}
      <div className="flex justify-between items-start mb-8">
        <div>
          <h1 className="text-3xl font-light text-gray-800 mb-2">INVOICE</h1>
        </div>
        <div className="text-right text-xs text-gray-600 space-y-1">
          {bankDetails?.bankName && (
            <div>Bank Name: {bankDetails.bankName}</div>
          )}
          {bankDetails?.branch && (
            <div>Branch: {bankDetails.branch}</div>
          )}
          {bankDetails?.accountNumber && (
            <div>Account Number: {bankDetails.accountNumber}</div>
          )}
          {bankDetails?.ifscCode && (
            <div>IFSC Code: {bankDetails.ifscCode}</div>
          )}
          {bankDetails?.phoneNumber && (
            <div>Phone: {bankDetails.phoneNumber}</div>
          )}
        </div>
      </div>

      {/* Invoice Details and Customer Info */}
      <div className="flex justify-between mb-8">
        <div className="space-y-1">
          <div>Invoice No: {invoiceNo}</div>
          <div>Invoice Date: {invoiceDate}</div>
          <div>Status: {status}</div>
          {gst && <div>GST: {gst}</div>}
          <div className="mt-4 space-y-1">
            <div className="font-medium">{customerName}</div>
            {customerAddress && <div>{customerAddress}</div>}
          </div>
        </div>
      </div>

      {/* Items Table */}
      <div className="mb-6">
        <table className="w-full">
          <thead>
            <tr className="border-b border-gray-300">
              <th className="text-left py-2 font-medium">Item #</th>
              <th className="text-left py-2 font-medium">Description</th>
              <th className="text-right py-2 font-medium">Unit Price</th>
              <th className="text-right py-2 font-medium">Qty</th>
              <th className="text-right py-2 font-medium">Tax (%)</th>
              <th className="text-right py-2 font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-b border-gray-100">
                <td className="py-3">{item.id}</td>
                <td className="py-3">{item.description}</td>
                <td className="py-3 text-right">₹{item.unitPrice.toLocaleString()}</td>
                <td className="py-3 text-right">{item.qty}</td>
                <td className="py-3 text-right">{item.tax}%</td>
                <td className="py-3 text-right">₹{item.amount.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Totals */}
      <div className="flex justify-end mb-8">
        <div className="w-64 space-y-2">
          <div className="flex justify-between">
            <span>Subtotal:</span>
            <span>₹{subtotal.toLocaleString()}</span>
          </div>
          <div className="flex justify-between">
            <span>Tax:</span>
            <span>₹{taxAmount.toLocaleString()}</span>
          </div>
          <div className="flex justify-between font-medium text-lg border-t border-gray-300 pt-2">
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
      <div className="mb-8">
        <div className="space-y-2">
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
        <div className="text-xs text-gray-500 text-center border-t border-gray-200 pt-4">
          {companyDetails.address && <div>{companyDetails.address}</div>}
          {companyDetails.website && <div>{companyDetails.website}</div>}
          {companyDetails.contact && <div>{companyDetails.contact}</div>}
        </div>
      )}
    </div>
  );
};

export default HotelInvoice;