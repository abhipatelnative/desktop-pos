import React, { useEffect, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  billing: any;
  onPaymentUpdated: () => void;
  allBillings?: any[]; // For multiple property billings
}

const PaymentModal: React.FC<PaymentModalProps> = ({
  isOpen,
  onClose,
  billing,
  onPaymentUpdated,
  allBillings,
}) => {
  const navigate = useNavigate();
  const location = useLocation();

  const calculateOutstanding = (record: any) => {
    if (!record) return 0;
    const finalAmount = Number(record.final_amount) || 0;
    const advanceAmount = Number(record.advance_amount) || 0;
    const paidAmount = Number(record.paid_amount) || 0;
    return Math.max(0, finalAmount - advanceAmount - paidAmount);
  };

  const balance = useMemo(() => {
    if (allBillings && allBillings.length > 0) {
      return allBillings.reduce(
        (sum, record) => sum + calculateOutstanding(record),
        0
      );
    }
    return calculateOutstanding(billing);
  }, [allBillings, billing]);

  useEffect(() => {
    const hasBilling = !!billing || (allBillings && allBillings.length > 0);

    if (isOpen && hasBilling && balance > 0) {
      // Navigate to the payment page
      navigate("/update-payment", {
        state: {
          billing,
          allBillings,
          returnPath: location.pathname,
        },
      });
      onClose();
    }
  }, [
    isOpen,
    billing,
    allBillings,
    balance,
    navigate,
    onClose,
    location.pathname,
  ]);

  // Don't render modal - we're navigating to a page instead
  return null;
};

export default PaymentModal;
