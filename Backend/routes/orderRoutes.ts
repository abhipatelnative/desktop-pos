import { Router } from 'express';
import { orderController } from '../controllers/orderController';
import { reportController } from '../controllers/reportController';
import { authenticate, verifyIpMiddleware } from '../middlewares';

const router = Router();

// IP-protected routes (critical operations that must be done from restaurant network)
router.post('/restaurants/:restaurantId/orders', authenticate, verifyIpMiddleware, orderController.createOrder);
router.get('/restaurants/:restaurantId/orders', authenticate, orderController.getOrders);
router.get('/restaurants/:restaurantId/cancel-reasons', authenticate, orderController.getCancelReasons);
router.get('/orders/:orderId', authenticate, orderController.getOrder);
router.get('/orders/:orderId/kots', authenticate, orderController.getOrderKOTs);
router.get('/orders/:orderId/summary', authenticate, orderController.getOrderSummary);
router.put('/orders/:orderId/discount', authenticate, orderController.updateOrderDiscount);
router.post('/orders/:orderId/items', authenticate, verifyIpMiddleware, orderController.addItemsToOrder);
router.post('/orders/:orderId/confirm', authenticate, verifyIpMiddleware, orderController.confirmOrder);
router.put('/orders/:orderId/status', authenticate, orderController.updateOrderStatus);
router.put('/orders/:orderId/edit', authenticate, orderController.editOrder);
router.post('/orders/:orderId/settle', authenticate, verifyIpMiddleware, orderController.settleBill);
router.post('/:orderId/split-bill', authenticate, orderController.splitBill);
router.put('/orders/:orderId/payment-method', authenticate, orderController.updatePaymentMethod);
router.put('/orders/:orderId/imported-part-payment', authenticate, orderController.toggleImportedPartPayment);
router.post('/:orderId/mark-paid', authenticate, orderController.markAsPaid);
router.post('/:orderId/record-payment', authenticate, orderController.recordPreBillPayment);
router.post('/orders/:orderId/reprint', authenticate, orderController.reprintBill);
router.post('/order-items/:itemId/cancel', authenticate, orderController.cancelOrderItem);
router.put('/order-items/:itemId/reduce', authenticate, orderController.reduceOrderItemQuantity);
router.get('/:orderId/pdf', authenticate, orderController.getBillPDF);
router.get('/orders/:orderId/bill-pdf', authenticate, orderController.getBillPDF);
router.get('/:orderId/download-pdf', authenticate, orderController.downloadBillPDF);

router.post('/:orderId/mark-split-paid', authenticate, orderController.markSplitPersonAsPaid);
// Mobile APIs
router.post('/:orderId/print-bill-mobile', authenticate, orderController.printBillMobile);
router.post('/:orderId/print-split-bill', authenticate, orderController.printSplitBill);
router.post('/bills/:billId/confirm-payment', authenticate, orderController.confirmPayment);
router.post('/tables/:tableId/empty', authenticate, orderController.emptyTable);

// Table Management
router.post('/orders/:orderId/move-table', authenticate, orderController.moveTable);

// Reports (GET for frontend Sales report, POST for body-based clients)
router.get('/restaurants/:restaurantId/reports', authenticate, reportController.getReportData);
router.post('/restaurants/:restaurantId/reports', authenticate, reportController.getReportData);
router.get('/restaurants/:restaurantId/item-report', authenticate, reportController.getItemReportData);
router.get('/restaurants/:restaurantId/order-summary-report', authenticate, reportController.getOrderSummaryReport);

// Optimized Report Endpoints (fast aggregation)
router.get('/restaurants/:restaurantId/report-summary', authenticate, reportController.getReportSummary);
router.get('/restaurants/:restaurantId/gst-report', authenticate, reportController.getGSTReport);
router.get('/restaurants/:restaurantId/gst-bills-report', authenticate, reportController.getGSTBillsReport);
router.get('/restaurants/:restaurantId/daywise-report', authenticate, reportController.getDayWiseReport);

// Analytics Dashboard
import { analyticsController } from '../controllers/analyticsController';
router.get('/restaurants/:restaurantId/analytics/summary', authenticate, analyticsController.getSummary);

export default router;

