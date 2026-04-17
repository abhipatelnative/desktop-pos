import React from "react";
import MinimalHotelInvoice from "./MinimalHotelInvoice";

const InvoiceExample: React.FC = () => {
  const sampleData = {
    invoiceNo: "INV-1001",
    invoiceDate: "Oct 29, 2024",
    status: "PARTIAL",
    gst: "GST123456789",
    customerName: "John Smith",
    customerAddress: "12 Crescent Close, Fairview, 11027, United States",
    items: [
      {
        id: 1,
        description: "Room 201 – Accommodation",
        unitPrice: 2500,
        qty: 2,
        tax: 12,
        amount: 5000,
      },
      {
        id: 2,
        description: "Room 202 – Accommodation", 
        unitPrice: 2800,
        qty: 1,
        tax: 12,
        amount: 2800,
      },
      {
        id: 3,
        description: "CGST",
        unitPrice: 0,
        qty: 1,
        tax: 0,
        amount: 468,
      },
      {
        id: 4,
        description: "SGST",
        unitPrice: 0,
        qty: 1,
        tax: 0,
        amount: 468,
      },
    ],
    subtotal: 7800,
    taxAmount: 936,
    totalAmount: 8736,
    advancePayment: 2000,
    paidAmount: 3000,
    balanceDue: 3736,
    bankDetails: {
      bankName: "State Bank of India",
      branch: "Main Branch",
      accountNumber: "123456789012",
      ifscCode: "SBIN0001234",
      phoneNumber: "+91 98765 43210",
      gstNumber: "27AABCU9603R1ZX",
    },
    companyDetails: {
      name: "Hotel Paradise",
      address: "123 Hotel Street, City, State - 123456",
      website: "www.hotelparadise.com",
      contact: "contact@hotelparadise.com | +91 12345 67890",
    },
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div>
      <div className="mb-4 text-center print:hidden">
        <button
          onClick={handlePrint}
          className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
        >
          Print Invoice
        </button>
      </div>
      <MinimalHotelInvoice {...sampleData} />
    </div>
  );
};

export default InvoiceExample;