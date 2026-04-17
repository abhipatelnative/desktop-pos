import React from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Printer, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import MinimalHotelInvoice from "@/components/MinimalHotelInvoice";

const InvoicePreview: React.FC = () => {
  const navigate = useNavigate();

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

  const handleDownload = () => {
    // Convert to PDF and download
    window.print();
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header - Hidden in print */}
      <div className="bg-white shadow-sm border-b print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center space-x-4">
              <Button
                variant="ghost"
                onClick={() => navigate(-1)}
                className="flex items-center space-x-2"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back</span>
              </Button>
              <h1 className="text-xl font-semibold text-gray-900">
                Invoice Preview
              </h1>
            </div>
            <div className="flex items-center space-x-2">
              <Button
                variant="outline"
                onClick={handlePrint}
                className="flex items-center space-x-2"
              >
                <Printer className="h-4 w-4" />
                <span>Print</span>
              </Button>
              <Button
                onClick={handleDownload}
                className="flex items-center space-x-2"
              >
                <Download className="h-4 w-4" />
                <span>Download</span>
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Invoice Content */}
      <div className="py-8 print:py-0">
        <MinimalHotelInvoice {...sampleData} />
      </div>
    </div>
  );
};

export default InvoicePreview;