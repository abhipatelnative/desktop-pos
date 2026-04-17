import { Request, Response } from "express";
import { Server } from "socket.io";
import { supabase } from "../config/database";
import { printerQueue } from "../utils/printerQueue";
import { generateBillPDF } from "../services/billPdfService";
import { randomUUID } from "crypto";
import { generateKOTNumber } from "./kotController";
import { resolvePrinterForTable } from "./printerHelpers";
import { sendTopicNotification } from "../services/fcmService";

// ============================================
// FCM TOPIC HELPER — dynamic captain topic per restaurant
// ============================================
const _syncCodeCache = new Map<string, string>();

async function getFcmCaptainTopic(restaurantId: string): Promise<string> {
  // Check cache first
  if (_syncCodeCache.has(restaurantId)) {
    return `captain_${_syncCodeCache.get(restaurantId)}`;
  }
  try {
    const { data, error } = await supabase
      .from("restaurants")
      .select("sync_code")
      .eq("id", restaurantId)
      .single();
    if (error || !data?.sync_code) {
      console.warn(
        `⚠️ FCM: Could not fetch sync_code for restaurant ${restaurantId}, error: ${error?.message}`,
      );
      return `captain_${restaurantId}`; // fallback to restaurant ID
    }
    const syncCode = data.sync_code;
    _syncCodeCache.set(restaurantId, syncCode);
    console.log(
      `📡 FCM: Resolved topic for restaurant ${restaurantId} → captain_${syncCode}`,
    );
    return `captain_${syncCode}`;
  } catch (err) {
    console.error(
      `❌ FCM: Error fetching sync_code for restaurant ${restaurantId}:`,
      err,
    );
    return `captain_${restaurantId}`; // fallback
  }
}

// ============================================
// ORDER EDIT HISTORY HELPER
// ============================================

interface OrderEditHistoryEntry {
  id: string;
  timestamp: string;
  action_type:
    | "ORDER_CREATED"
    | "ITEM_CANCELLED"
    | "QUANTITY_REDUCED"
    | "QUANTITY_INCREASED"
    | "PAYMENT_METHOD_CHANGED"
    | "TABLE_MOVED"
    | "DISCOUNT_CHANGED"
    | "CUSTOMER_INFO_UPDATED"
    | "ORDER_CANCELLED"
    | "BILL_GENERATED";
  performed_by?: string;
  performer_name?: string;
  details: {
    item_name?: string;
    variant_name?: string;
    old_quantity?: number;
    new_quantity?: number;
    cancelled_quantity?: number;
    cancel_reason?: string;
    old_value?: any;
    new_value?: any;
    old_table_number?: string;
    new_table_number?: string;
    payment_method?: string;
    old_payment_method?: string;
    amount?: number;
    description?: string;
    bill_number?: string;
    total_amount?: number;
  };
}

/**
 * Add an entry to the order's edit history
 * Only tracks important changes (cancellations, reductions, payment changes, etc.)
 */
async function addEditHistoryEntry(
  orderId: string,
  actionType: OrderEditHistoryEntry["action_type"],
  details: OrderEditHistoryEntry["details"],
  performedBy?: string,
  performerName?: string,
): Promise<void> {
  try {
    const historyEntry: OrderEditHistoryEntry = {
      id: randomUUID(),
      timestamp: new Date().toISOString(),
      action_type: actionType,
      performed_by: performedBy,
      performer_name: performerName,
      details,
    };

    // Fetch current history
    const { data: order } = await supabase
      .from("pos_orders")
      .select("edit_history")
      .eq("id", orderId)
      .single();

    const currentHistory = order?.edit_history || [];
    const updatedHistory = [...currentHistory, historyEntry];

    // Update order with new history entry
    await supabase
      .from("pos_orders")
      .update({ edit_history: updatedHistory })
      .eq("id", orderId);

    console.log(
      `📝 Added edit history entry: ${actionType} for order ${orderId}`,
    );
  } catch (error) {
    console.error("❌ Failed to add edit history entry:", error);
    // Don't throw - history tracking should not break the main operation
  }
}
/**
 * Resolve captain name from user ID using multiple potential lookups
 */
async function resolveCaptainName(
  userId: string | null | undefined,
): Promise<string> {
  if (!userId) return "Waiter";

  try {
    // 1. Try pos_users by user_id (Auth ID)
    const { data: posUserByAuth } = await supabase
      .from("pos_users")
      .select("users(first_name, last_name)")
      .eq("user_id", userId)
      .maybeSingle();

    if (posUserByAuth?.users) {
      const user = posUserByAuth.users as any;
      return (
        `${user.first_name || ""} ${user.last_name || ""}`.trim() || "Waiter"
      );
    }

    // 2. Try pos_users by its own id (PK)
    const { data: posUserByPK } = await supabase
      .from("pos_users")
      .select("users(first_name, last_name)")
      .eq("id", userId)
      .maybeSingle();

    if (posUserByPK?.users) {
      const user = posUserByPK.users as any;
      return (
        `${user.first_name || ""} ${user.last_name || ""}`.trim() || "Waiter"
      );
    }

    // 3. Try direct users table
    const { data: directUser } = await supabase
      .from("users")
      .select("first_name, last_name")
      .eq("id", userId)
      .maybeSingle();

    if (directUser) {
      return (
        `${directUser.first_name || ""} ${directUser.last_name || ""}`.trim() ||
        "Waiter"
      );
    }
  } catch (err) {
    console.error("❌ Error resolving captain name:", err);
  }

  return "Waiter";
}

function buildOrderItemMatchKey(item: any): string {
  const itemId = item?.item_id || "null";
  const variantId = item?.variant_id || "null";
  const itemName = String(item?.item_name || item?.custom_name || "")
    .trim()
    .toLowerCase();
  const variantName = String(item?.variant_name || "")
    .trim()
    .toLowerCase();
  const unitPrice = Number(
    item?.unit_price ?? item?.custom_price ?? item?.base_price ?? 0,
  ).toFixed(4);
  const notes = String(item?.notes ?? item?.instructions ?? "")
    .trim()
    .toLowerCase();
  const isOpenItem = item?.is_open_item === true;
  return `${itemId}|${variantId}|${itemName}|${variantName}|${unitPrice}|${notes}|${isOpenItem ? "open" : "menu"}`;
}

const ACTIVE_TABLE_ORDER_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "PREPARING",
  "READY",
  "SERVED",
  "OCCUPIED",
  "BILLING",
  "RUNNING",
  "IN_PROGRESS",
];

async function canMutateTableForOrder(
  tableId: string | null | undefined,
  orderId: string | null | undefined,
  source: string,
): Promise<boolean> {
  if (!tableId || !orderId) return false;

  const { data: table, error } = await supabase
    .from("restaurant_tables")
    .select("current_order_id")
    .eq("id", tableId)
    .maybeSingle();

  if (error) {
    console.error(
      `❌ [TABLE-GUARD] ${source} failed to read table ${tableId}:`,
      error,
    );
    return false;
  }

  if (!table) {
    console.warn(`⚠️ [TABLE-GUARD] ${source} table ${tableId} not found`);
    return false;
  }

  const allowed = table.current_order_id === orderId;
  if (!allowed) {
    console.log(
      `⛔ [TABLE-GUARD] ${source} skipped for table ${tableId}: current_order_id=${table.current_order_id}, target_order_id=${orderId}`,
    );
  }

  return allowed;
}

async function setTableAvailableIfCurrentOrder(
  io: Server,
  {
    tableId,
    orderId,
    restaurantId,
    source,
  }: {
    tableId: string | null | undefined;
    orderId: string | null | undefined;
    restaurantId: string;
    source: string;
  },
): Promise<boolean> {
  if (!tableId || !orderId) return false;

  const allowed = await canMutateTableForOrder(tableId, orderId, source);
  if (!allowed) return false;

  const { data: updatedTable, error } = await supabase
    .from("restaurant_tables")
    .update({
      status: "AVAILABLE",
      current_order_id: null,
      occupied_at: null,
      current_covers: 0,
      updated_at: new Date().toISOString(),
    })
    .eq("id", tableId)
    .eq("current_order_id", orderId)
    .select("id")
    .maybeSingle();

  if (error) throw error;
  if (!updatedTable) {
    console.log(
      `⏭️ [TABLE-GUARD] ${source} skipped after recheck (table ownership changed): table=${tableId}, order=${orderId}`,
    );
    return false;
  }

  io.to(`restaurant:${restaurantId}`).emit("table-updated", {
    tableId,
    status: "AVAILABLE",
    orderId: null,
    current_order_id: null,
  });

  return true;
}

async function setTableOccupiedToOrderIfCurrentOrder(
  io: Server,
  {
    tableId,
    expectedCurrentOrderId,
    newCurrentOrderId,
    restaurantId,
    source,
  }: {
    tableId: string | null | undefined;
    expectedCurrentOrderId: string | null | undefined;
    newCurrentOrderId: string;
    restaurantId: string;
    source: string;
  },
): Promise<boolean> {
  if (!tableId || !expectedCurrentOrderId) return false;

  const allowed = await canMutateTableForOrder(
    tableId,
    expectedCurrentOrderId,
    source,
  );
  if (!allowed) return false;

  const { data: updatedTable, error } = await supabase
    .from("restaurant_tables")
    .update({
      status: "OCCUPIED",
      current_order_id: newCurrentOrderId,
      updated_at: new Date().toISOString(),
    })
    .eq("id", tableId)
    .eq("current_order_id", expectedCurrentOrderId)
    .select("id")
    .maybeSingle();

  if (error) throw error;
  if (!updatedTable) {
    console.log(
      `⏭️ [TABLE-GUARD] ${source} skipped after recheck (table ownership changed): table=${tableId}, expected=${expectedCurrentOrderId}`,
    );
    return false;
  }

  io.to(`restaurant:${restaurantId}`).emit("table-updated", {
    tableId,
    status: "OCCUPIED",
    orderId: newCurrentOrderId,
    current_order_id: newCurrentOrderId,
  });

  return true;
}

const parseOptionalQueryParam = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const valueExists = (value: any): boolean =>
  value !== undefined && value !== null && value !== "";

const toNumberSafe = (value: any): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const roundMoney = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

const textEquals = (a: any, b: any): boolean =>
  String(a || "")
    .trim()
    .toLowerCase() ===
  String(b || "")
    .trim()
    .toLowerCase();

const normalizeOpenItemForBill = (item: any) => ({
  ...item,
  item_name:
    item.is_open_item && item.custom_name ? item.custom_name : item.item_name,
  unit_price:
    item.is_open_item && item.custom_price
      ? item.custom_price
      : item.unit_price,
});

const resetBillsForCancelledOrder = async (
  orderId: string,
  updatedAt: string = new Date().toISOString(),
) => {
  const { error: orderCancelError } = await supabase
    .from("pos_orders")
    .update({
      status: "CANCELLED",
      subtotal: 0,
      tax_amount: 0,
      tax_breakdown: [],
      cgst_amount: 0,
      sgst_amount: 0,
      service_charge: 0,
      discount_amount: 0,
      round_off: 0,
      total_amount: 0,
      updated_at: updatedAt,
    })
    .eq("id", orderId);

  if (orderCancelError) {
    console.warn(
      `⚠️ Failed to set order ${orderId} as CANCELLED:`,
      orderCancelError,
    );
  }

  const { error } = await supabase
    .from("pos_bills")
    .update({
      bill_status: "CANCELLED",
      subtotal: 0,
      discount_amount: 0,
      discount_percentage: 0,
      tax_amount: 0,
      tax_breakdown: [],
      cgst_amount: 0,
      sgst_amount: 0,
      service_charge: 0,
      round_off: 0,
      total_amount: 0,
      paid_amount: 0,
      due_amount: 0,
      payment_status: "PENDING",
      updated_at: updatedAt,
    })
    .eq("order_id", orderId);

  if (error) {
    console.warn(
      `⚠️ Failed to reset bills for cancelled order ${orderId}:`,
      error,
    );
  }
};

const logBillSyncSnapshot = async (context: string, orderId: string) => {
  try {
    const { data: bills, error } = await supabase
      .from("pos_bills")
      .select(
        "id, bill_number, bill_status, payment_status, subtotal, tax_amount, total_amount, paid_amount, due_amount, updated_at",
      )
      .eq("order_id", orderId)
      .order("created_at", { ascending: true });

    if (error) {
      console.warn(
        `[BILL-SYNC][${context}] Failed to fetch bills for order ${orderId}:`,
        error,
      );
      return;
    }

    console.log(
      `[BILL-SYNC][${context}] order=${orderId}, bills=${bills?.length || 0}`,
      bills || [],
    );
  } catch (err) {
    console.warn(
      `[BILL-SYNC][${context}] Unexpected snapshot error for order ${orderId}:`,
      err,
    );
  }
};

const buildBillPdfPayload = async (
  orderId: string,
  options: { splitPersonName?: string; billId?: string } = {},
): Promise<{ order: any; restaurant: any; billData: any }> => {
  const { splitPersonName, billId } = options;

  const { data: order, error: orderError } = await supabase
    .from("pos_orders")
    .select(
      `
            *,
            pos_order_items(*)
        `,
    )
    .eq("id", orderId)
    .single();

  if (orderError || !order) throw new Error("Order not found");

  const normalizedItems = (order.pos_order_items || []).map((item: any) =>
    normalizeOpenItemForBill(item),
  );
  order.pos_order_items = normalizedItems;

  const { data: allBills, error: billsError } = await supabase
    .from("pos_bills")
    .select("*")
    .eq("order_id", orderId)
    .order("created_at", { ascending: true });

  if (billsError) throw billsError;

  const bills = allBills || [];
  const splitConfig = Array.isArray(order.split_config)
    ? order.split_config
    : [];

  let targetBill: any = null;
  if (billId) {
    targetBill = bills.find((bill: any) => bill.id === billId) || null;
  }
  if (!targetBill && splitPersonName) {
    targetBill =
      bills.find((bill: any) =>
        textEquals(bill.customer_name, splitPersonName),
      ) || null;
  }

  let targetSplitConfig: any = null;
  if (splitPersonName) {
    targetSplitConfig =
      splitConfig.find((entry: any) =>
        textEquals(entry.customer_name, splitPersonName),
      ) || null;
  }
  if (!targetSplitConfig && targetBill?.id) {
    targetSplitConfig =
      splitConfig.find((entry: any) => entry.bill_id === targetBill.id) || null;
  }
  if (!targetSplitConfig && targetBill?.customer_name) {
    targetSplitConfig =
      splitConfig.find((entry: any) =>
        textEquals(entry.customer_name, targetBill.customer_name),
      ) || null;
  }

  if (!targetBill && targetSplitConfig?.bill_id) {
    targetBill =
      bills.find((bill: any) => bill.id === targetSplitConfig.bill_id) || null;
  }

  if (!targetBill && bills.length > 0) {
    targetBill = bills[0];
    if (!targetSplitConfig) {
      targetSplitConfig =
        splitConfig.find(
          (entry: any) =>
            entry.bill_id === targetBill.id ||
            textEquals(entry.customer_name, targetBill.customer_name),
        ) || null;
    }
  }

  const billSplitPercentage = toNumberSafe(targetBill?.split_percentage);
  let splitRatio = targetSplitConfig
    ? toNumberSafe(targetSplitConfig.percentage) / 100
    : billSplitPercentage > 0
      ? billSplitPercentage / 100
      : 1;
  if (!Number.isFinite(splitRatio) || splitRatio <= 0) splitRatio = 1;

  const shouldRenderSplit = !!(
    order.is_split_bill &&
    (targetSplitConfig ||
      splitPersonName ||
      billId ||
      targetBill?.customer_name ||
      billSplitPercentage > 0)
  );

  const splitSourceItems = normalizedItems.filter(
    (item: any) => !item.is_cancelled,
  );
  const splitItems = splitSourceItems.map((item: any) => {
    const baseQty = toNumberSafe(item.quantity);
    const unitPrice = toNumberSafe(item.unit_price);
    const baseLineTotal = valueExists(item.line_total)
      ? toNumberSafe(item.line_total)
      : baseQty * unitPrice;
    const baseTotal = valueExists(item.total_amount)
      ? toNumberSafe(item.total_amount)
      : baseLineTotal;
    return {
      ...item,
      quantity: roundMoney(baseQty * splitRatio),
      line_total: roundMoney(baseLineTotal * splitRatio),
      total_amount: roundMoney(baseTotal * splitRatio),
      total_price: roundMoney(baseLineTotal * splitRatio),
    };
  });

  const itemsForBill = shouldRenderSplit ? splitItems : normalizedItems;
  const totalQuantity = itemsForBill.reduce(
    (sum: number, item: any) => sum + toNumberSafe(item.quantity),
    0,
  );

  const splitTaxBreakdownFallback =
    shouldRenderSplit && Array.isArray(order.tax_breakdown)
      ? order.tax_breakdown.map((tax: any) => ({
          ...tax,
          amount: roundMoney(toNumberSafe(tax?.amount) * splitRatio),
        }))
      : Array.isArray(order.tax_breakdown)
        ? order.tax_breakdown
        : [];
  const splitTaxAmountFallback =
    splitTaxBreakdownFallback.length > 0
      ? roundMoney(
          splitTaxBreakdownFallback.reduce(
            (sum: number, tax: any) => sum + toNumberSafe(tax?.amount),
            0,
          ),
        )
      : roundMoney(
          toNumberSafe(order.tax_amount) * (shouldRenderSplit ? splitRatio : 1),
        );
  const splitSubtotalFallback = shouldRenderSplit
    ? roundMoney(
        splitItems.reduce(
          (sum: number, item: any) => sum + toNumberSafe(item.line_total),
          0,
        ),
      )
    : roundMoney(toNumberSafe(order.subtotal));
  const splitDiscountFallback = roundMoney(
    toNumberSafe(order.discount_amount) * (shouldRenderSplit ? splitRatio : 1),
  );
  const splitServiceFallback = roundMoney(
    toNumberSafe(order.service_charge) * (shouldRenderSplit ? splitRatio : 1),
  );
  const splitRoundOffFallback = roundMoney(
    toNumberSafe(order.round_off) * (shouldRenderSplit ? splitRatio : 1),
  );
  const splitTotalFallback = shouldRenderSplit
    ? roundMoney(
        splitSubtotalFallback -
          splitDiscountFallback +
          splitTaxAmountFallback +
          splitServiceFallback +
          splitRoundOffFallback,
      )
    : roundMoney(toNumberSafe(order.total_amount));

  const splitDetails =
    targetSplitConfig?.details && typeof targetSplitConfig.details === "object"
      ? targetSplitConfig.details
      : {};

  const { data: restaurant, error: restError } = await supabase
    .from("restaurants")
    .select("*")
    .eq("id", order.restaurant_id)
    .single();

  if (restError || !restaurant) throw new Error("Restaurant not found");

  let tableNumber = null;
  if (order.table_id) {
    const { data: tableData } = await supabase
      .from("restaurant_tables")
      .select("table_number")
      .eq("id", order.table_id)
      .maybeSingle();
    if (tableData) tableNumber = tableData.table_number;
  }

  if (targetBill) {
    const billTaxBreakdown = Array.isArray(targetBill.tax_breakdown)
      ? targetBill.tax_breakdown
      : [];
    const resolvedTaxBreakdown =
      billTaxBreakdown.length > 0
        ? billTaxBreakdown
        : splitTaxBreakdownFallback;
    const resolvedTaxAmount = valueExists(targetBill.tax_amount)
      ? toNumberSafe(targetBill.tax_amount)
      : resolvedTaxBreakdown.length > 0
        ? roundMoney(
            resolvedTaxBreakdown.reduce(
              (sum: number, tax: any) => sum + toNumberSafe(tax?.amount),
              0,
            ),
          )
        : splitTaxAmountFallback;
    const resolvedSubtotal = valueExists(targetBill.subtotal)
      ? toNumberSafe(targetBill.subtotal)
      : splitSubtotalFallback;
    const resolvedDiscount = valueExists(targetBill.discount_amount)
      ? toNumberSafe(targetBill.discount_amount)
      : splitDiscountFallback;
    const resolvedService = valueExists(targetBill.service_charge)
      ? toNumberSafe(targetBill.service_charge)
      : splitServiceFallback;
    const resolvedRoundOff = valueExists(targetBill.round_off)
      ? toNumberSafe(targetBill.round_off)
      : splitRoundOffFallback;
    const resolvedTotal = valueExists(targetBill.total_amount)
      ? toNumberSafe(targetBill.total_amount)
      : splitTotalFallback;

    return {
      order,
      restaurant,
      billData: {
        ...targetBill,
        customer_name:
          targetBill.customer_name ||
          targetSplitConfig?.customer_name ||
          order.customer_name,
        customer_phone:
          targetBill.customer_phone ||
          splitDetails.customer_phone ||
          order.customer_phone,
        customer_email:
          targetBill.customer_email ||
          splitDetails.customer_email ||
          order.customer_email,
        customer_address:
          targetBill.customer_address ||
          splitDetails.customer_address ||
          order.customer_address,
        customer_gst:
          targetBill.customer_gst ||
          targetBill.customer_gstin ||
          splitDetails.customer_gst ||
          order.customer_gst,
        cashier_name:
          targetBill.cashier_name || order.cashier_name || order.waiter_name,
        waiter_name: targetBill.waiter_name || order.waiter_name,
        items: itemsForBill,
        table_number: tableNumber || targetBill.table_number,
        subtotal: resolvedSubtotal,
        tax_breakdown: resolvedTaxBreakdown,
        tax_amount: resolvedTaxAmount,
        discount_amount: resolvedDiscount,
        service_charge: resolvedService,
        round_off: resolvedRoundOff,
        total_amount: resolvedTotal,
        total_quantity: totalQuantity,
      },
    };
  }

  return {
    order,
    restaurant,
    billData: {
      ...order,
      bill_number: "PREVIEW",
      items: itemsForBill,
      table_number: tableNumber,
      subtotal: splitSubtotalFallback,
      tax_breakdown: splitTaxBreakdownFallback,
      tax_amount: splitTaxAmountFallback,
      discount_amount: splitDiscountFallback,
      service_charge: splitServiceFallback,
      round_off: splitRoundOffFallback,
      total_amount: splitTotalFallback,
      total_quantity: totalQuantity,
    },
  };
};

export const orderController = {
  // Create new order
  createOrder: async (req: Request, res: Response) => {
    const io: Server = req.app.get("io");
    const { restaurantId } = req.params;
    const orderData = req.body;
    const userId = req.headers["x-user-id"] as string | undefined;
    const source = req.body.source || "POS_TERMINAL"; // Default to POS_TERMINAL for backward compatibility

    console.log(`📍 createOrder called with source: ${source}`);

    try {
      console.log(`📝 Creating/Updating order for restaurant: ${restaurantId}`);

      // Get restaurant rounding settings
      const { data: restaurant, error: restError } = await supabase
        .from("restaurants")
        .select("taxes, rounding_enabled, rounding_method, rounding_to")
        .eq("id", restaurantId)
        .single();

      if (restError) throw restError;

      // Calculate proper rounding if enabled
      let finalTotalAmount = orderData.total_amount;
      let finalRoundOff = orderData.round_off || 0;

      if (
        restaurant?.rounding_enabled &&
        restaurant.rounding_method !== "NONE"
      ) {
        const roundingTo = restaurant.rounding_to || 1;
        const method = restaurant.rounding_method || "ROUND_NEAREST";

        let roundedTotal: number;
        if (method === "ROUND_UP") {
          roundedTotal = Math.ceil(finalTotalAmount / roundingTo) * roundingTo;
        } else if (method === "ROUND_DOWN") {
          roundedTotal = Math.floor(finalTotalAmount / roundingTo) * roundingTo;
        } else if (method === "ROUND_NEAREST") {
          roundedTotal = Math.round(finalTotalAmount / roundingTo) * roundingTo;
        } else {
          // NONE or unknown method - no rounding
          roundedTotal = finalTotalAmount;
        }

        finalRoundOff = parseFloat(
          (roundedTotal - finalTotalAmount).toFixed(2),
        );
        finalTotalAmount = roundedTotal;

        console.log(
          `💰 Rounding applied: ${orderData.total_amount} → ${finalTotalAmount}, round_off: ${finalRoundOff}`,
        );
      } else {
        // Rounding disabled or method is NONE - ensure round_off is 0
        finalRoundOff = 0;
      }

      let order;
      let isNewOrder = !orderData.order_id;

      // ============================================
      // TABLE-ORDER LINKAGE CHECK
      // ============================================
      // If this is a new order request for a table, check if the table is already occupied
      // If occupied, redirect to addItemsToOrder instead of creating a new order
      if (
        isNewOrder &&
        orderData.table_id &&
        (orderData.order_type === "DINE_IN" || !orderData.order_type)
      ) {
        console.log(
          `🔍 Checking table status for linkage: ${orderData.table_id}`,
        );
        const { data: table } = await supabase
          .from("restaurant_tables")
          .select("status, current_order_id")
          .eq("id", orderData.table_id)
          .single();

        if (table?.status === "OCCUPIED" && table.current_order_id) {
          console.log(
            `📍 Table ${orderData.table_id} is already OCCUPIED with order ${table.current_order_id}.`,
          );
          console.log(
            `🔄 Redirecting to addItemsToOrder to merge items into existing order.`,
          );

          // Set the orderId param for addItemsToOrder
          req.params.orderId = table.current_order_id;

          // Call addItemsToOrder and return its response
          return orderController.addItemsToOrder(req, res);
        }
      }

      let calculatedTaxAmount = 0; // Initialize in outer scope
      let oldDiscountAmount = 0; // Persist old discount amount for payment adjustment

      if (orderData.order_id) {
        console.log(`🔄 Updating existing order: ${orderData.order_id}`);

        // Fetch current order data for history comparison
        const { data: oldOrder } = await supabase
          .from("pos_orders")
          .select(
            "status, discount_amount, customer_name, customer_phone, table_id",
          )
          .eq("id", orderData.order_id)
          .single();

        if (oldOrder) {
          oldDiscountAmount = parseFloat(oldOrder.discount_amount || 0);
        }

        // Recalculate tax based on discount
        const discountAmount = orderData.discount_amount || 0;
        const taxableAmount = Math.max(0, orderData.subtotal - discountAmount);
        calculatedTaxAmount = 0;
        let calculatedTaxBreakdown: any[] = [];

        if (restaurant?.taxes && Array.isArray(restaurant.taxes)) {
          for (const tax of restaurant.taxes.filter((t: any) => t.is_active)) {
            let taxAmount = 0;
            if (tax.type === "PERCENTAGE") {
              if (tax.tax_type === "FORWARD") {
                taxAmount = (taxableAmount * tax.amount) / 100;
              } else {
                const baseAmount = taxableAmount / (1 + tax.amount / 100);
                taxAmount = taxableAmount - baseAmount;
              }
            } else {
              taxAmount = tax.amount;
            }
            calculatedTaxAmount += taxAmount;
            calculatedTaxBreakdown.push({
              ...tax,
              rate: tax.amount,
              amount: parseFloat(taxAmount.toFixed(2)),
            });
          }
        } else {
          // Fallback to frontend-provided tax if no restaurant config
          calculatedTaxAmount = orderData.tax_amount || 0;
          calculatedTaxBreakdown = orderData.tax_breakdown || [];
        }

        calculatedTaxAmount = parseFloat(calculatedTaxAmount.toFixed(2));

        // Recalculate total with rounding
        const serviceCharge = orderData.service_charge || 0;
        let calculatedTotal =
          orderData.subtotal +
          calculatedTaxAmount +
          serviceCharge -
          discountAmount;
        let calculatedRoundOff = 0;

        if (
          restaurant?.rounding_enabled &&
          restaurant.rounding_method !== "NONE"
        ) {
          const roundingTo = restaurant.rounding_to || 1;
          const method = restaurant.rounding_method || "ROUND_NEAREST";
          let roundedTotal: number;
          if (method === "ROUND_UP") {
            roundedTotal = Math.ceil(calculatedTotal / roundingTo) * roundingTo;
          } else if (method === "ROUND_DOWN") {
            roundedTotal =
              Math.floor(calculatedTotal / roundingTo) * roundingTo;
          } else {
            roundedTotal =
              Math.round(calculatedTotal / roundingTo) * roundingTo;
          }
          calculatedRoundOff = parseFloat(
            (roundedTotal - calculatedTotal).toFixed(2),
          );
          calculatedTotal = roundedTotal;
        }

        const customDate = orderData.custom_date
          ? new Date(orderData.custom_date)
          : new Date();
        const { data: updatedOrder, error: updateError } = await supabase
          .from("pos_orders")
          .update({
            subtotal: orderData.subtotal,
            tax_amount: calculatedTaxAmount,
            cgst_amount:
              calculatedTaxBreakdown.find(
                (t: any) => t.title === "CGST" || t.title.includes("Central"),
              )?.amount || calculatedTaxAmount / 2,
            sgst_amount:
              calculatedTaxBreakdown.find(
                (t: any) => t.title === "SGST" || t.title.includes("State"),
              )?.amount || calculatedTaxAmount / 2,
            tax_breakdown: calculatedTaxBreakdown,
            service_charge: serviceCharge,
            discount_amount: discountAmount,
            discount_percentage: orderData.discount_percentage || 0,
            discount_reason: orderData.discount_reason || null,
            discount_code: orderData.discount_code || null,
            round_off: calculatedRoundOff,
            total_amount: calculatedTotal,
            status: orderData.status || undefined,
            customer_name: orderData.customer_name || undefined,
            customer_phone: orderData.customer_phone || undefined,
            customer_email: orderData.customer_email || undefined,
            customer_gst: orderData.customer_gst || undefined,
            customer_address: orderData.customer_address || undefined,
            is_gst_bill:
              orderData.is_gst_bill !== undefined
                ? orderData.is_gst_bill
                : undefined,
            number_of_person:
              orderData.number_of_person !== undefined
                ? orderData.number_of_person
                : undefined,
            birthday: orderData.birthday || undefined,
            anniversary: orderData.anniversary || undefined,
            locality: orderData.locality || undefined,
            table_id: orderData.table_id || undefined,
            order_type: orderData.order_type || undefined,
            notes: orderData.cancel_reason
              ? `${orderData.notes || ""}\n[CANCEL REASON]: ${orderData.cancel_reason}`.trim()
              : orderData.notes,
            updated_at: customDate.toISOString(),
          })
          .eq("id", orderData.order_id)
          .select()
          .single();

        if (updateError) throw updateError;
        order = updatedOrder;

        // Sync bill amounts only if a bill has already been generated for this order.
        if (orderData.status !== "CANCELLED") {
          const { data: existingBills, error: billCheckError } = await supabase
            .from("pos_bills")
            .select("id")
            .eq("order_id", orderData.order_id);

            if (orderData.order_id) {
                console.log(`🔄 Updating existing order: ${orderData.order_id}`);

                // Fetch current order data for history comparison
                const { data: oldOrder } = await supabase
                    .from('pos_orders')
                    .select('status, discount_amount, customer_name, customer_phone, table_id')
                    .eq('id', orderData.order_id)
                    .single();

                if (oldOrder) {
                    oldDiscountAmount = parseFloat(oldOrder.discount_amount || 0);
                }

                // Recalculate tax based on discount
                const discountAmount = orderData.discount_amount || 0;
                const taxableAmount = Math.max(0, orderData.subtotal - discountAmount);
                calculatedTaxAmount = 0;
                let calculatedTaxBreakdown: any[] = [];

                if (restaurant?.taxes && Array.isArray(restaurant.taxes)) {
                    for (const tax of restaurant.taxes.filter((t: any) => t.is_active)) {
                        let taxAmount = 0;
                        if (tax.type === 'PERCENTAGE') {
                            if (tax.tax_type === 'FORWARD') {
                                taxAmount = (taxableAmount * tax.amount) / 100;
                            } else {
                                const baseAmount = taxableAmount / (1 + tax.amount / 100);
                                taxAmount = taxableAmount - baseAmount;
                            }
                        } else {
                            taxAmount = tax.amount;
                        }
                        calculatedTaxAmount += taxAmount;
                        calculatedTaxBreakdown.push({
                            ...tax,
                            rate: tax.amount,
                            amount: parseFloat(taxAmount.toFixed(2))
                        });
                    }
                } else {
                    // Fallback to frontend-provided tax if no restaurant config
                    calculatedTaxAmount = orderData.tax_amount || 0;
                    calculatedTaxBreakdown = orderData.tax_breakdown || [];
                }

                calculatedTaxAmount = parseFloat(calculatedTaxAmount.toFixed(2));

                // Recalculate total with rounding
                const serviceCharge = orderData.service_charge || 0;
                let calculatedTotal = orderData.subtotal + calculatedTaxAmount + serviceCharge - discountAmount;
                let calculatedRoundOff = 0;

                if (restaurant?.rounding_enabled && restaurant.rounding_method !== 'NONE') {
                    const roundingTo = restaurant.rounding_to || 1;
                    const method = restaurant.rounding_method || 'ROUND_NEAREST';
                    let roundedTotal: number;
                    if (method === 'ROUND_UP') {
                        roundedTotal = Math.ceil(calculatedTotal / roundingTo) * roundingTo;
                    } else if (method === 'ROUND_DOWN') {
                        roundedTotal = Math.floor(calculatedTotal / roundingTo) * roundingTo;
                    } else {
                        roundedTotal = Math.round(calculatedTotal / roundingTo) * roundingTo;
                    }
                    calculatedRoundOff = parseFloat((roundedTotal - calculatedTotal).toFixed(2));
                    calculatedTotal = roundedTotal;
                }

                const customDate = orderData.custom_date ? new Date(orderData.custom_date) : new Date();
                const { data: updatedOrder, error: updateError } = await supabase
                    .from('pos_orders')
                    .update({
                        subtotal: orderData.subtotal,
                        tax_amount: calculatedTaxAmount,
                        cgst_amount: calculatedTaxBreakdown.find((t: any) => t.title === 'CGST' || t.title.includes('Central'))?.amount || (calculatedTaxAmount / 2),
                        sgst_amount: calculatedTaxBreakdown.find((t: any) => t.title === 'SGST' || t.title.includes('State'))?.amount || (calculatedTaxAmount / 2),
                        tax_breakdown: calculatedTaxBreakdown,
                        service_charge: serviceCharge,
                        discount_amount: discountAmount,
                        discount_percentage: orderData.discount_percentage || 0,
                        discount_reason: orderData.discount_reason || null,
                        discount_code: orderData.discount_code || null,
                        round_off: calculatedRoundOff,
                        total_amount: calculatedTotal,
                        status: orderData.status || undefined,
                        customer_name: orderData.customer_name || undefined,
                        customer_phone: orderData.customer_phone || undefined,
                        customer_email: orderData.customer_email || undefined,
                        customer_gst: orderData.customer_gst || undefined,
                        customer_address: orderData.customer_address || undefined,
                        is_gst_bill: orderData.is_gst_bill !== undefined ? orderData.is_gst_bill : undefined,
                        number_of_person: orderData.number_of_person !== undefined ? orderData.number_of_person : undefined,
                        birthday: orderData.birthday || undefined,
                        anniversary: orderData.anniversary || undefined,
                        locality: orderData.locality || undefined,
                        table_id: orderData.table_id || undefined,
                        order_type: orderData.order_type || undefined,
                        notes: orderData.cancel_reason
                            ? `${orderData.notes || ''}\n[CANCEL REASON]: ${orderData.cancel_reason}`.trim()
                            : orderData.notes,
                        updated_at: customDate.toISOString()
                    })
                    .eq('id', orderData.order_id)
                    .select()
                    .single();

                if (updateError) throw updateError;
                order = updatedOrder;

                // Sync bill amounts only if a bill has already been generated for this order.
                if (orderData.status !== 'CANCELLED') {
                    const { data: existingBills, error: billCheckError } = await supabase
                        .from('pos_bills')
                        .select('id')
                        .eq('order_id', orderData.order_id);

                    if (billCheckError) {
                        console.error('Warning: Failed to check generated bill during order update:', billCheckError);
                    } else if (existingBills && existingBills.length > 0) {
                        if (existingBills.length > 1) {
                            console.log(`Skipping bill amount sync for order ${orderData.order_id} (multiple bills found: ${existingBills.length})`);
                        } else {
                            const billId = existingBills[0].id;
                            console.log(`Syncing amounts to generated bill ${billId} for order: ${orderData.order_id}`);
                            const { error: billUpdateError } = await supabase
                                .from('pos_bills')
                                .update({
                                    subtotal: orderData.subtotal,
                                    tax_amount: calculatedTaxAmount,
                                    tax_breakdown: calculatedTaxBreakdown,
                                    cgst_amount: calculatedTaxBreakdown.find((t: any) => t.title === 'CGST' || t.title.includes('Central'))?.amount || (calculatedTaxAmount / 2),
                                    sgst_amount: calculatedTaxBreakdown.find((t: any) => t.title === 'SGST' || t.title.includes('State'))?.amount || (calculatedTaxAmount / 2),
                                    discount_amount: discountAmount,
                                    discount_percentage: orderData.discount_percentage || 0,
                                    discount_reason: orderData.discount_reason || null,
                                    discount_code: orderData.discount_code || null,
                                    service_charge: serviceCharge,
                                    round_off: calculatedRoundOff,
                                    total_amount: calculatedTotal,
                                    customer_name: orderData.customer_name || null,
                                    customer_phone: orderData.customer_phone || null,
                                    customer_email: orderData.customer_email || null,
                                    customer_address: orderData.customer_address || null,
                                    customer_gstin: orderData.customer_gst || null,
                                    is_gst_bill: orderData.is_gst_bill || false,
                                    updated_at: customDate.toISOString()
                                })
                                .eq('id', billId);

                            if (billUpdateError) {
                                console.error('Warning: Failed to sync bill during order update:', billUpdateError);
                            }
                        }
                    } else {
                        console.log(`No generated bill found for order ${orderData.order_id}; skipping bill amount sync`);
                    }
                }

                // If cancelled, release the table
                if (orderData.status === 'CANCELLED') {
                    if (updatedOrder?.table_id) {
                        await setTableAvailableIfCurrentOrder(io, {
                            tableId: updatedOrder.table_id,
                            orderId: updatedOrder.id,
                            restaurantId,
                            source: 'createOrder:cancel'
                        });
                    }


                }

                // Fetch old items BEFORE deletion to preserve KOT linkage
                const { data: oldItems } = await supabase
                    .from('pos_order_items')
                    .select('*')
                    .eq('order_id', orderData.order_id);

                // Store old items for later sync
                (order as any).oldItems = oldItems || [];

                // Delete old items to prevent duplication
                console.log(`🗑️ Deleting old items for order: ${orderData.order_id}`);
                await supabase.from('pos_order_items').delete().eq('order_id', orderData.order_id);

                // ============================================
                // ADD TO EDIT HISTORY
                // ============================================
                if (oldOrder) {
                    // 1. Order Cancelled
                    if (oldOrder.status !== 'CANCELLED' && orderData.status === 'CANCELLED') {
                        await addEditHistoryEntry(
                            orderData.order_id,
                            'ORDER_CANCELLED',
                            {
                                cancel_reason: orderData.cancel_reason,
                                description: `Order status changed to CANCELLED. Reason: ${orderData.cancel_reason || 'Not specified'}`
                            },
                            userId
                        );
                    }

                    // 2. Discount Changed
                    if (parseFloat(oldOrder.discount_amount || 0) !== parseFloat(orderData.discount_amount || 0)) {
                        await addEditHistoryEntry(
                            orderData.order_id,
                            'DISCOUNT_CHANGED',
                            {
                                old_value: oldOrder.discount_amount,
                                new_value: orderData.discount_amount,
                                description: `Discount changed from ₹${oldOrder.discount_amount || 0} to ₹${orderData.discount_amount || 0}`
                            },
                            userId
                        );
                    }

                    // 3. Customer Info Updated
                    if (oldOrder.customer_name !== (orderData.customer_name || null) && orderData.customer_name !== undefined) {
                        await addEditHistoryEntry(
                            orderData.order_id,
                            'CUSTOMER_INFO_UPDATED',
                            {
                                old_value: oldOrder.customer_name,
                                new_value: orderData.customer_name,
                                description: `Customer name updated: "${oldOrder.customer_name || 'N/A'}" → "${orderData.customer_name || 'N/A'}"`
                            },
                            userId
                        );
                    }

                    // 4. Item Quantity Changes - compare old items with new items
                    // NOTE: createOrder updates come from POS Terminal - only track DECREASES and CANCELLATIONS
                    if (oldItems && oldItems.length > 0) {
                        // Create a map of old items by item_id + variant_id
                        const oldItemsMap = new Map();
                        oldItems.forEach((item: any) => {
                            const key = `${item.item_id}_${item.variant_id || 'null'}`;
                            oldItemsMap.set(key, item);
                        });

                        // Check each new item for quantity changes
                        for (const newItem of orderData.items) {
                            const key = `${newItem.item_id}_${newItem.variant_id || 'null'}`;
                            const oldItem = oldItemsMap.get(key);

                            if (oldItem && parseFloat(oldItem.quantity) !== parseFloat(newItem.quantity)) {
                                const oldQty = parseFloat(oldItem.quantity);
                                const newQty = parseFloat(newItem.quantity);

                                console.log(`📊 Quantity change detected in createOrder: ${newItem.item_name}, oldQty: ${oldQty}, newQty: ${newQty}, source: ${source}`);

                                // Quantity changed
                                if (newQty === 0) {
                                    // Item cancelled (qty set to 0)
                                    console.log(`❌ Logging ITEM_CANCELLED`);
                                    await addEditHistoryEntry(
                                        orderData.order_id,
                                        'ITEM_CANCELLED',
                                        {
                                            item_name: newItem.item_name,
                                            variant_name: newItem.variant_name || undefined,
                                            cancelled_quantity: oldQty,
                                            description: `Cancelled ${newItem.item_name}${newItem.variant_name ? ` (${newItem.variant_name})` : ''} (qty: ${oldQty})`
                                        },
                                        userId
                                    ).catch(err => console.error('Failed to log item cancellation:', err));
                                } else if (newQty < oldQty) {
                                    // Quantity reduced (but not to 0)
                                    console.log(`📉 Logging QUANTITY_REDUCED`);
                                    await addEditHistoryEntry(
                                        orderData.order_id,
                                        'QUANTITY_REDUCED',
                                        {
                                            item_name: newItem.item_name,
                                            variant_name: newItem.variant_name || undefined,
                                            old_quantity: oldQty,
                                            new_quantity: newQty,
                                            cancelled_quantity: oldQty - newQty,
                                            description: `Reduced ${newItem.item_name}${newItem.variant_name ? ` (${newItem.variant_name})` : ''} from ${oldQty} to ${newQty}`
                                        },
                                        userId
                                    ).catch(err => console.error('Failed to log quantity decrease:', err));
                                } else if (newQty > oldQty) {
                                    // Quantity increased - track from all sources
                                    console.log(`📈 Logging QUANTITY_INCREASED (source: ${source})`);
                                    await addEditHistoryEntry(
                                        orderData.order_id,
                                        'QUANTITY_INCREASED',
                                        {
                                            item_name: newItem.item_name,
                                            variant_name: newItem.variant_name || undefined,
                                            old_quantity: oldQty,
                                            new_quantity: newQty,
                                            description: `Increased ${newItem.item_name}${newItem.variant_name ? ` (${newItem.variant_name})` : ''} from ${oldQty} to ${newQty}`
                                        },
                                        userId
                                    ).catch(err => console.error('Failed to log quantity increase:', err));
                                }
                            }
                        }

                        // Check for completely removed items (items in old but not in new)
                        const newItemKeys = new Set(orderData.items.map((item: any) =>
                            `${item.item_id}_${item.variant_id || 'null'}`
                        ));

                        for (const oldItem of oldItems) {
                            const key = `${oldItem.item_id}_${oldItem.variant_id || 'null'}`;
                            if (!newItemKeys.has(key) && parseFloat(oldItem.quantity) > 0) {
                                // Item was completely removed from order
                                await addEditHistoryEntry(
                                    orderData.order_id,
                                    'ITEM_CANCELLED',
                                    {
                                        item_name: oldItem.item_name,
                                        variant_name: oldItem.variant_name || undefined,
                                        cancelled_quantity: parseFloat(oldItem.quantity),
                                        description: `Deleted ${oldItem.item_name}${oldItem.variant_name ? ` (${oldItem.variant_name})` : ''} (qty: ${oldItem.quantity})`
                                    },
                                    userId
                                ).catch(err => console.error('Failed to log item deletion:', err));
                            }
                        }
                    }
                }
            } else {
              const billId = existingBills[0].id;
              console.log(
                `Syncing amounts to generated bill ${billId} for order: ${orderData.order_id}`,
              );
              const { error: billUpdateError } = await supabase
                .from("pos_bills")
                .update({
                  subtotal: orderData.subtotal,
                  tax_amount: calculatedTaxAmount,
                  tax_breakdown: calculatedTaxBreakdown,
                  cgst_amount:
                    calculatedTaxBreakdown.find(
                      (t: any) =>
                        t.title === "CGST" || t.title.includes("Central"),
                    )?.amount || calculatedTaxAmount / 2,
                  sgst_amount:
                    calculatedTaxBreakdown.find(
                      (t: any) =>
                        t.title === "SGST" || t.title.includes("State"),
                    )?.amount || calculatedTaxAmount / 2,
                  discount_amount: discountAmount,
                  discount_percentage: orderData.discount_percentage || 0,
                  discount_reason: orderData.discount_reason || null,
                  discount_code: orderData.discount_code || null,
                  service_charge: serviceCharge,
                  round_off: calculatedRoundOff,
                  total_amount: calculatedTotal,
                  customer_name: orderData.customer_name || null,
                  customer_phone: orderData.customer_phone || null,
                  customer_email: orderData.customer_email || null,
                  customer_address: orderData.customer_address || null,
                  customer_gstin: orderData.customer_gst || null,
                  is_gst_bill: orderData.is_gst_bill || false,
                  updated_at: customDate.toISOString(),
                })
                .eq("id", billId);

              if (billUpdateError) {
                console.error(
                  "Warning: Failed to sync bill during order update:",
                  billUpdateError,
                );
              }
            }
          } else {
            console.log(
              `No generated bill found for order ${orderData.order_id}; skipping bill amount sync`,
            );
          }
        }

        // If cancelled, release the table
        if (orderData.status === "CANCELLED") {
          if (updatedOrder?.table_id) {
            await setTableAvailableIfCurrentOrder(io, {
              tableId: updatedOrder.table_id,
              orderId: updatedOrder.id,
              restaurantId,
              source: "createOrder:cancel",
            });
          }
        }

        // Fetch old items BEFORE deletion to preserve KOT linkage
        const { data: oldItems } = await supabase
          .from("pos_order_items")
          .select("*")
          .eq("order_id", orderData.order_id);

        // Store old items for later sync
        (order as any).oldItems = oldItems || [];

        // Delete old items to prevent duplication
        console.log(`🗑️ Deleting old items for order: ${orderData.order_id}`);
        await supabase
          .from("pos_order_items")
          .delete()
          .eq("order_id", orderData.order_id);

        // ============================================
        // ADD TO EDIT HISTORY
        // ============================================
        if (oldOrder) {
          // 1. Order Cancelled
          if (
            oldOrder.status !== "CANCELLED" &&
            orderData.status === "CANCELLED"
          ) {
            await addEditHistoryEntry(
              orderData.order_id,
              "ORDER_CANCELLED",
              {
                cancel_reason: orderData.cancel_reason,
                description: `Order status changed to CANCELLED. Reason: ${orderData.cancel_reason || "Not specified"}`,
              },
              userId,
            );
          }

          // 2. Discount Changed
          if (
            parseFloat(oldOrder.discount_amount || 0) !==
            parseFloat(orderData.discount_amount || 0)
          ) {
            await addEditHistoryEntry(
              orderData.order_id,
              "DISCOUNT_CHANGED",
              {
                old_value: oldOrder.discount_amount,
                new_value: orderData.discount_amount,
                description: `Discount changed from ₹${oldOrder.discount_amount || 0} to ₹${orderData.discount_amount || 0}`,
              },
              userId,
            );
          }

          // 3. Customer Info Updated
          if (
            oldOrder.customer_name !== (orderData.customer_name || null) &&
            orderData.customer_name !== undefined
          ) {
            await addEditHistoryEntry(
              orderData.order_id,
              "CUSTOMER_INFO_UPDATED",
              {
                old_value: oldOrder.customer_name,
                new_value: orderData.customer_name,
                description: `Customer name updated: "${oldOrder.customer_name || "N/A"}" → "${orderData.customer_name || "N/A"}"`,
              },
              userId,
            );
          }

          // 4. Item Quantity Changes - compare old items with new items
          // NOTE: createOrder updates come from POS Terminal - only track DECREASES and CANCELLATIONS
          if (oldItems && oldItems.length > 0) {
            // Create a map of old items by item_id + variant_id
            const oldItemsMap = new Map();
            oldItems.forEach((item: any) => {
              const key = `${item.item_id}_${item.variant_id || "null"}`;
              oldItemsMap.set(key, item);
            });

            // Check each new item for quantity changes
            for (const newItem of orderData.items) {
              const key = `${newItem.item_id}_${newItem.variant_id || "null"}`;
              const oldItem = oldItemsMap.get(key);

              if (
                oldItem &&
                parseFloat(oldItem.quantity) !== parseFloat(newItem.quantity)
              ) {
                const oldQty = parseFloat(oldItem.quantity);
                const newQty = parseFloat(newItem.quantity);

                console.log(
                  `📊 Quantity change detected in createOrder: ${newItem.item_name}, oldQty: ${oldQty}, newQty: ${newQty}, source: ${source}`,
                );

                // Quantity changed
                if (newQty === 0) {
                  // Item cancelled (qty set to 0)
                  console.log(`❌ Logging ITEM_CANCELLED`);
                  await addEditHistoryEntry(
                    orderData.order_id,
                    "ITEM_CANCELLED",
                    {
                      item_name: newItem.item_name,
                      variant_name: newItem.variant_name || undefined,
                      cancelled_quantity: oldQty,
                      description: `Cancelled ${newItem.item_name}${newItem.variant_name ? ` (${newItem.variant_name})` : ""} (qty: ${oldQty})`,
                    },
                    userId,
                  ).catch((err) =>
                    console.error("Failed to log item cancellation:", err),
                  );
                } else if (newQty < oldQty) {
                  // Quantity reduced (but not to 0)
                  console.log(`📉 Logging QUANTITY_REDUCED`);
                  await addEditHistoryEntry(
                    orderData.order_id,
                    "QUANTITY_REDUCED",
                    {
                      item_name: newItem.item_name,
                      variant_name: newItem.variant_name || undefined,
                      old_quantity: oldQty,
                      new_quantity: newQty,
                      cancelled_quantity: oldQty - newQty,
                      description: `Reduced ${newItem.item_name}${newItem.variant_name ? ` (${newItem.variant_name})` : ""} from ${oldQty} to ${newQty}`,
                    },
                    userId,
                  ).catch((err) =>
                    console.error("Failed to log quantity decrease:", err),
                  );
                } else if (newQty > oldQty) {
                  // Quantity increased - track from all sources
                  console.log(
                    `📈 Logging QUANTITY_INCREASED (source: ${source})`,
                  );
                  await addEditHistoryEntry(
                    orderData.order_id,
                    "QUANTITY_INCREASED",
                    {
                      item_name: newItem.item_name,
                      variant_name: newItem.variant_name || undefined,
                      old_quantity: oldQty,
                      new_quantity: newQty,
                      description: `Increased ${newItem.item_name}${newItem.variant_name ? ` (${newItem.variant_name})` : ""} from ${oldQty} to ${newQty}`,
                    },
                    userId,
                  ).catch((err) =>
                    console.error("Failed to log quantity increase:", err),
                  );
                }
              }
            }

            // Check for completely removed items (items in old but not in new)
            const newItemKeys = new Set(
              orderData.items.map(
                (item: any) => `${item.item_id}_${item.variant_id || "null"}`,
              ),
            );

            for (const oldItem of oldItems) {
              const key = `${oldItem.item_id}_${oldItem.variant_id || "null"}`;
              if (!newItemKeys.has(key) && parseFloat(oldItem.quantity) > 0) {
                // Item was completely removed from order
                await addEditHistoryEntry(
                  orderData.order_id,
                  "ITEM_CANCELLED",
                  {
                    item_name: oldItem.item_name,
                    variant_name: oldItem.variant_name || undefined,
                    cancelled_quantity: parseFloat(oldItem.quantity),
                    description: `Deleted ${oldItem.item_name}${oldItem.variant_name ? ` (${oldItem.variant_name})` : ""} (qty: ${oldItem.quantity})`,
                  },
                  userId,
                ).catch((err) =>
                  console.error("Failed to log item deletion:", err),
                );
              }
            }
          }
        }
      } else {
        // Recalculate tax based on discount for new order
        const discountAmount = orderData.discount_amount || 0;
        const taxableAmount = Math.max(0, orderData.subtotal - discountAmount);
        calculatedTaxAmount = 0;
        let calculatedTaxBreakdown: any[] = [];

        if (restaurant?.taxes && Array.isArray(restaurant.taxes)) {
          for (const tax of restaurant.taxes.filter((t: any) => t.is_active)) {
            let taxAmount = 0;
            if (tax.type === "PERCENTAGE") {
              if (tax.tax_type === "FORWARD") {
                taxAmount = (taxableAmount * tax.amount) / 100;
              } else {
                const baseAmount = taxableAmount / (1 + tax.amount / 100);
                taxAmount = taxableAmount - baseAmount;
              }
            } else {
              taxAmount = tax.amount;
            }
            calculatedTaxAmount += taxAmount;
            calculatedTaxBreakdown.push({
              ...tax,
              rate: tax.amount,
              amount: parseFloat(taxAmount.toFixed(2)),
            });
          }
        } else {
          // Fallback to frontend-provided tax if no restaurant config
          calculatedTaxAmount = orderData.tax_amount || 0;
          calculatedTaxBreakdown = orderData.tax_breakdown || [];
        }

        calculatedTaxAmount = parseFloat(calculatedTaxAmount.toFixed(2));

        // Recalculate total with rounding
        const serviceCharge = orderData.service_charge || 0;
        let calculatedTotal =
          orderData.subtotal +
          calculatedTaxAmount +
          serviceCharge -
          discountAmount;
        let calculatedRoundOff = 0;

        if (
          restaurant?.rounding_enabled &&
          restaurant.rounding_method !== "NONE"
        ) {
          const roundingTo = restaurant.rounding_to || 1;
          const method = restaurant.rounding_method || "ROUND_NEAREST";
          let roundedTotal: number;
          if (method === "ROUND_UP") {
            roundedTotal = Math.ceil(calculatedTotal / roundingTo) * roundingTo;
          } else if (method === "ROUND_DOWN") {
            roundedTotal =
              Math.floor(calculatedTotal / roundingTo) * roundingTo;
          } else {
            roundedTotal =
              Math.round(calculatedTotal / roundingTo) * roundingTo;
          }
          calculatedRoundOff = parseFloat(
            (roundedTotal - calculatedTotal).toFixed(2),
          );
          calculatedTotal = roundedTotal;
        }

        const customDate = orderData.custom_date
          ? new Date(orderData.custom_date)
          : new Date();
        const orderNumber = await generateOrderNumber(restaurantId, customDate);

        const { data: newOrder, error: orderError } = await supabase
          .from("pos_orders")
          .insert({
            restaurant_id: restaurantId,
            order_number: orderNumber,
            table_id: orderData.table_id,
            order_type: orderData.order_type,
            customer_name: orderData.customer_name,
            customer_phone: orderData.customer_phone,
            customer_email: orderData.customer_email,
            customer_gst: orderData.customer_gst,
            customer_address: orderData.customer_address,
            is_gst_bill: orderData.is_gst_bill || false,
            number_of_person: orderData.number_of_person || 1,
            birthday: orderData.birthday || null,
            anniversary: orderData.anniversary || null,
            locality: orderData.locality || null,
            captain_id: orderData.captain_id,
            created_by:
              userId || orderData.created_by || orderData.captain_id || null,
            confirmed_by: userId || null,
            served_by: userId || null,
            subtotal: orderData.subtotal,
            tax_amount: calculatedTaxAmount,
            cgst_amount:
              calculatedTaxBreakdown.find(
                (t: any) => t.title === "CGST" || t.title.includes("Central"),
              )?.amount || calculatedTaxAmount / 2,
            sgst_amount:
              calculatedTaxBreakdown.find(
                (t: any) => t.title === "SGST" || t.title.includes("State"),
              )?.amount || calculatedTaxAmount / 2,
            tax_breakdown: calculatedTaxBreakdown,
            service_charge: serviceCharge,
            discount_amount: discountAmount,
            discount_percentage: orderData.discount_percentage || 0,
            discount_reason: orderData.discount_reason || null,
            discount_code: orderData.discount_code || null,
            round_off: calculatedRoundOff,
            total_amount: calculatedTotal,
            status: "PENDING",
            notes: orderData.notes,
            order_time: customDate.toISOString(),
            created_at: customDate.toISOString(),
            updated_at: customDate.toISOString(),
          })
          .select()
          .single();

        if (orderError) throw orderError;
        order = newOrder;
      }

      // Calculate tax for new items proportionally using recalculated tax
      const globalTaxAmount = calculatedTaxAmount || 0;
      const globalSubtotal = orderData.subtotal || 1; // Avoid division by zero

      // Fetch menu items with their department information to get valid department_id
      const itemIds = orderData.items
        .filter((item: any) => item.item_id && !item.is_open_item)
        .map((item: any) => item.item_id);

      let validDepartmentMap: Record<string, string | null> = {};

      if (itemIds.length > 0) {
        // Get menu items with their departments from menu_item_departments junction table
        const { data: menuItemsWithDepts } = await supabase
          .from("menu_items")
          .select(
            `
                        id,
                        department_id,
                        menu_item_departments (
                            department_id
                        )
                    `,
          )
          .in("id", itemIds);

        if (menuItemsWithDepts) {
          menuItemsWithDepts.forEach((menuItem: any) => {
            // Use first department from menu_item_departments, or fallback to legacy department_id
            const deptIds = menuItem.menu_item_departments || [];
            const validDeptId =
              deptIds.length > 0
                ? deptIds[0].department_id
                : menuItem.department_id && menuItem.department_id.trim() !== ""
                  ? menuItem.department_id
                  : null;

            // Validate department exists
            if (validDeptId) {
              validDepartmentMap[menuItem.id] = validDeptId;
            } else {
              validDepartmentMap[menuItem.id] = null;
            }
          });
        }
      }

      const customDate = orderData.custom_date
        ? new Date(orderData.custom_date)
        : undefined;
      const orderItems = orderData.items.map((item: any) => {
        const itemUnitPrice = parseFloat(
          item.unit_price || item.base_price || 0,
        );
        const lineTotal =
          item.line_total != null && parseFloat(item.line_total) > 0
            ? parseFloat(item.line_total)
            : itemUnitPrice * parseFloat(item.quantity || 0) || 0;
        const itemProportion =
          globalSubtotal > 0 ? lineTotal / globalSubtotal : 0;
        const itemTax = globalTaxAmount * itemProportion;

        // Get valid department_id from map, or use null for open items
        const validDepartmentId = item.is_open_item
          ? null
          : validDepartmentMap[item.item_id] || null;

        return {
          order_id: order.id,
          item_id: item.item_id,
          variant_id: item.variant_id || null,
          department_id: validDepartmentId,
          item_name: item.item_name,
          variant_name: item.variant_name,
          quantity: item.quantity,
          unit_price: item.unit_price || item.base_price,
          line_total: lineTotal,
          tax_amount: itemTax,
          total_amount: (item.total_amount || item.final_price) + itemTax,
          addons: item.addons || [],
          instructions: item.notes,
          is_cancelled: item.is_cancelled || false,
          cancel_reason: item.cancel_reason || null,
          cancelled_at: item.is_cancelled
            ? customDate?.toISOString() || new Date().toISOString()
            : null,
          is_open_item: item.is_open_item || false,
          custom_name: item.is_open_item ? item.item_name : null,
          custom_price: item.is_open_item
            ? item.unit_price || item.base_price
            : null,
          price_change_reason: item.price_change_reason || null,
          original_unit_price:
            item.original_unit_price != null ? item.original_unit_price : null,
          ...(customDate && { created_at: customDate.toISOString() }),
        };
      });

      const { data: items, error: itemsError } = await supabase
        .from("pos_order_items")
        .insert(orderItems)
        .select();

      if (itemsError) throw itemsError;

      let kotTickets = [];

      // Check if we should sync with latest KOT or generate new KOT
      // Sync if: updating existing order AND (no generate_kot OR only quantity changes)
      let shouldSyncWithLatestKOT = false;
      let hasNewItems = false;

      if (!isNewOrder) {
        // Check if there are any NEW items (items not in old order)
        const oldItems = (order as any).oldItems || [];
        const oldItemKeys = new Set(
          oldItems.map(
            (item: any) => `${item.item_id}_${item.variant_id || "null"}`,
          ),
        );

        hasNewItems = items.some((newItem: any) => {
          const key = `${newItem.item_id}_${newItem.variant_id || "null"}`;
          return !oldItemKeys.has(key);
        });

        // Sync if no new items (only quantity changes) OR explicitly not generating KOT
        shouldSyncWithLatestKOT = !hasNewItems || !orderData.generate_kot;

        console.log(`📊 Order Update Analysis:`);
        console.log(`   - Old items: ${oldItems.length}`);
        console.log(`   - New items: ${items.length}`);
        console.log(`   - Has new items: ${hasNewItems}`);
        console.log(`   - Generate KOT requested: ${orderData.generate_kot}`);
        console.log(
          `   - Will sync with latest KOT: ${shouldSyncWithLatestKOT}`,
        );
      }

      if (shouldSyncWithLatestKOT) {
        // Sync cart quantities with latest KOT instead of creating new KOT
        console.log(
          `🔄 Syncing cart quantities with latest KOT for order: ${order.id}`,
        );
        const oldItems = (order as any).oldItems || [];
        await syncCartQuantitiesWithLatestKOTV2(
          order.id,
          restaurantId,
          items,
          oldItems,
          io,
        );
      } else if (orderData.generate_kot) {
        // Generate new KOT (for new items or initial order)
        console.log(
          `📝 Generating new KOT for order: ${order.id} (${hasNewItems ? "has new items" : "initial order"})`,
        );
        const printKOT = orderData.print_kot !== false;
        const customDate = orderData.custom_date
          ? new Date(orderData.custom_date)
          : undefined;
        const kotComment = orderData.kot_comment || undefined;
        kotTickets = await generateKOTForOrderV2(
          order.id,
          restaurantId,
          items,
          io,
          printKOT,
          customDate,
          kotComment,
          userId,
        );
      }

      if (isNewOrder && order.table_id) {
        await supabase
          .from("restaurant_tables")
          .update({
            status: "OCCUPIED",
            current_order_id: order.id,
            occupied_at: new Date().toISOString(),
          })
          .eq("id", order.table_id);

        io.to(`restaurant:${restaurantId}`).emit("table-updated", {
          tableId: order.table_id,
          status: "OCCUPIED",
          orderId: order.id,
        });
      } else if (!isNewOrder) {
        // ============================================
        // ADJUST PAYMENTS ON DISCOUNT CHANGE
        // ============================================
        // If discount has changed, we need to adjust existing payments to match the new total
        try {
          const oldDiscount = oldDiscountAmount;
          const newDiscount = parseFloat(orderData.discount_amount || 0);
          const discountDiff = newDiscount - oldDiscount;

          if (Math.abs(discountDiff) > 0.01) {
            console.log(
              `💰 Discount changed (${oldDiscount} -> ${newDiscount}). Adjusting payments...`,
            );

            // 1. Fetch existing bills and payments
            const { data: bills } = await supabase
              .from("pos_bills")
              .select(
                `
                                    id,
                                    bill_number,
                                    total_amount,
                                    pos_payments (
                                        id,
                                        payment_method,
                                        amount
                                    )
                                `,
              )
              .eq("order_id", orderData.order_id);

            if (bills && bills.length > 0) {
              const bill = bills[0]; // Assuming single bill per order
              const payments = bill.pos_payments || [];

              // 2. [REMOVED] DISCOUNT payments are no longer stored in pos_payments.
              // They are already tracked in pos_bills.discount_amount.

              // Find a malleable payment method (CASH preferred)
              const otherPayments = payments.filter(
                (p: any) => p.payment_method !== "DISCOUNT",
              );
              const paymentToAdjust =
                otherPayments.find((p: any) => p.payment_method === "CASH") ||
                otherPayments[0];

              if (paymentToAdjust) {
                const currentAmount = parseFloat(paymentToAdjust.amount);
                const newAmount = currentAmount - discountDiff; // Reduce if discount increased

                if (newAmount > 0) {
                  console.log(
                    `   📉 Adjusting ${paymentToAdjust.payment_method} payment: ${currentAmount} -> ${newAmount}`,
                  );
                  await supabase
                    .from("pos_payments")
                    .update({ amount: newAmount })
                    .eq("id", paymentToAdjust.id);
                } else if (newAmount <= 0) {
                  // Payment completely covered by discount or invalid state
                  // If exact 0, remove. If negative, it implies chaos.
                  if (newAmount === 0) {
                    console.log(
                      `   🗑️ Removing ${paymentToAdjust.payment_method} payment (amount became 0)`,
                    );
                    await supabase
                      .from("pos_payments")
                      .delete()
                      .eq("id", paymentToAdjust.id);
                  } else {
                    console.warn(
                      `   ⚠️ Payment adjustment resulted in negative amount (${newAmount}). Skipping adjustment.`,
                    );
                  }
                }
              }
            }
          }
        } catch (err) {
          console.error("❌ Error adjusting payments for discount:", err);
          // Don't fail the order update for this side effect
        }
      }

      // Add ORDER_CREATED history entry for new orders
      if (isNewOrder) {
        // Transform items to include 'notes' field for frontend consistency
        const transformedItems = items.map((item: any) => ({
          ...item,
          notes: item.instructions, // Map instructions to notes for frontend
        }));
        await addEditHistoryEntry(
          order.id,
          "ORDER_CREATED" as any, // Add to the type later
          {
            description: `Order ${order.order_number} created with ${transformedItems.length} item(s)`,
          },
          userId,
        ).catch((err) => console.error("Failed to log order creation:", err));
      }
      // Bill creation removed from here as per request.
      // Bill will only be created when user explicitly calls create/print/settle API.

      const eventData = { order, items };
      io.to(`restaurant:${restaurantId}`).emit(
        isNewOrder ? "new-order" : "order-updated",
        eventData,
      );

      // Send FCM notification for new orders
      if (isNewOrder) {
        // Send same data as socket event + event key (FCM data values must be strings)
        const fcmData = {
          event: "new-order",
          order: JSON.stringify(order),
          items: JSON.stringify(items),
        };

        const fcmTopic = await getFcmCaptainTopic(restaurantId);
        console.log(
          `📡 FCM: Sending new-order notification to topic: ${fcmTopic} for order ${order.order_number}`,
        );
        // sendTopicNotification(
        //     fcmTopic,
        //     'New Order Received',
        //     `Order #${order.order_number} created for ${order.order_type === 'DINE_IN' && order.table_id ? 'Table ' + order.table_id : order.order_type}`,
        //     fcmData
        // ).catch(err => console.error('FCM Notification error (new-order):', err));
      }

      console.log(
        `✅ Order ${isNewOrder ? "created" : "updated"}: ${order.order_number}`,
      );

      // Transform items to include 'notes' field for frontend consistency
      const transformedItems = items.map((item: any) => ({
        ...item,
        notes: item.instructions, // Map instructions to notes for frontend
      }));

      res.status(201).json({
        success: true,
        data: { order, items: transformedItems, kots: kotTickets },
      });
    } catch (error: any) {
      console.error("❌ Order creation error:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  },

  // ============================================
  // EDIT ORDER (Dedicated API for POSOrders page)
  // ============================================
  editOrder: async (req: Request, res: Response) => {
    const io: Server = req.app.get("io");
    const { orderId } = req.params;
    const orderData = req.body;
    const userId = req.headers["x-user-id"] as string | undefined;

    console.log(`✏️ editOrder called for order: ${orderId}`);

    try {
      // 1. Fetch current order for comparison
      const { data: oldOrder, error: fetchError } = await supabase
        .from("pos_orders")
        .select("*, pos_order_items(*)")
        .eq("id", orderId)
        .single();

      if (fetchError || !oldOrder) {
        return res
          .status(404)
          .json({ success: false, error: "Order not found" });
      }

      const restaurantId = oldOrder.restaurant_id;

      // 2. Get restaurant settings (taxes, rounding)
      const { data: restaurant } = await supabase
        .from("restaurants")
        .select("taxes, rounding_enabled, rounding_method, rounding_to")
        .eq("id", restaurantId)
        .single();

      // 3. Recalculate tax based on discount
      const discountAmount = parseFloat(orderData.discount_amount || 0);
      const subtotal = parseFloat(orderData.subtotal || 0);
      const taxableAmount = Math.max(0, subtotal - discountAmount);
      let calculatedTaxAmount = 0;
      let calculatedTaxBreakdown: any[] = [];

      if (restaurant?.taxes && Array.isArray(restaurant.taxes)) {
        for (const tax of restaurant.taxes.filter((t: any) => t.is_active)) {
          let taxAmount = 0;
          if (tax.type === "PERCENTAGE") {
            if (tax.tax_type === "FORWARD") {
              taxAmount = (taxableAmount * tax.amount) / 100;
            } else {
              const baseAmount = taxableAmount / (1 + tax.amount / 100);
              taxAmount = taxableAmount - baseAmount;
            }
          } else {
            taxAmount = tax.amount;
          }
          calculatedTaxAmount += taxAmount;
          calculatedTaxBreakdown.push({
            ...tax,
            rate: tax.amount,
            amount: parseFloat(taxAmount.toFixed(2)),
          });
        }
      } else {
        calculatedTaxAmount = orderData.tax_amount || 0;
        calculatedTaxBreakdown = orderData.tax_breakdown || [];
      }

      calculatedTaxAmount = parseFloat(calculatedTaxAmount.toFixed(2));

      // 4. Recalculate total with rounding
      const serviceCharge = parseFloat(orderData.service_charge || 0);
      let calculatedTotal =
        subtotal + calculatedTaxAmount + serviceCharge - discountAmount;
      let calculatedRoundOff = 0;

      if (
        restaurant?.rounding_enabled &&
        restaurant.rounding_method !== "NONE"
      ) {
        const roundingTo = restaurant.rounding_to || 1;
        const method = restaurant.rounding_method || "ROUND_NEAREST";
        let roundedTotal: number;
        if (method === "ROUND_UP") {
          roundedTotal = Math.ceil(calculatedTotal / roundingTo) * roundingTo;
        } else if (method === "ROUND_DOWN") {
          roundedTotal = Math.floor(calculatedTotal / roundingTo) * roundingTo;
        } else {
          roundedTotal = Math.round(calculatedTotal / roundingTo) * roundingTo;
        }
        calculatedRoundOff = parseFloat(
          (roundedTotal - calculatedTotal).toFixed(2),
        );
        calculatedTotal = roundedTotal;
      }

      const customDate = orderData.custom_date
        ? new Date(orderData.custom_date)
        : new Date();

      // 5. Update pos_orders
      const updatePayload: any = {
        subtotal: subtotal,
        tax_amount: calculatedTaxAmount,
        cgst_amount:
          calculatedTaxBreakdown.find(
            (t: any) => t.title === "CGST" || t.title.includes("Central"),
          )?.amount || calculatedTaxAmount / 2,
        sgst_amount:
          calculatedTaxBreakdown.find(
            (t: any) => t.title === "SGST" || t.title.includes("State"),
          )?.amount || calculatedTaxAmount / 2,
        tax_breakdown: calculatedTaxBreakdown,
        service_charge: serviceCharge,
        discount_amount: discountAmount,
        discount_percentage: orderData.discount_percentage || 0,
        discount_reason: orderData.discount_reason || null,
        discount_code: orderData.discount_code || null,
        round_off: calculatedRoundOff,
        total_amount: calculatedTotal,
        updated_at: customDate.toISOString(),
      };

      // Only include fields that were explicitly provided
      if (orderData.status !== undefined)
        updatePayload.status = orderData.status;
      if (orderData.customer_name !== undefined)
        updatePayload.customer_name = orderData.customer_name;
      if (orderData.customer_phone !== undefined)
        updatePayload.customer_phone = orderData.customer_phone;
      if (orderData.customer_email !== undefined)
        updatePayload.customer_email = orderData.customer_email;
      if (orderData.customer_gst !== undefined)
        updatePayload.customer_gst = orderData.customer_gst;
      if (orderData.customer_address !== undefined)
        updatePayload.customer_address = orderData.customer_address;
      if (orderData.is_gst_bill !== undefined)
        updatePayload.is_gst_bill = orderData.is_gst_bill;
      if (orderData.number_of_person !== undefined)
        updatePayload.number_of_person = orderData.number_of_person;
      if (orderData.table_id !== undefined)
        updatePayload.table_id = orderData.table_id;
      if (orderData.order_type !== undefined)
        updatePayload.order_type = orderData.order_type;
      if (orderData.cancel_reason) {
        updatePayload.notes =
          `${orderData.notes || ""}\n[CANCEL REASON]: ${orderData.cancel_reason}`.trim();
      } else if (orderData.notes !== undefined) {
        updatePayload.notes = orderData.notes;
      }

      const { data: updatedOrder, error: updateError } = await supabase
        .from("pos_orders")
        .update(updatePayload)
        .eq("id", orderId)
        .select()
        .single();

      if (updateError) throw updateError;

      // 6. Sync changes to pos_bills
      if (orderData.status === "CANCELLED") {
        await resetBillsForCancelledOrder(orderId, customDate.toISOString());
      } else {
        const { data: existingBills, error: billCheckError } = await supabase
          .from("pos_bills")
          .select("id")
          .eq("order_id", orderId);

        if (billCheckError) {
          console.error(
            "Warning: Failed to check generated bill during order edit:",
            billCheckError,
          );
        } else if (existingBills && existingBills.length > 0) {
          if (existingBills.length > 1) {
            console.log(
              `Skipping bill amount sync for order ${orderId} (multiple bills found: ${existingBills.length})`,
            );
          } else {
            const billId = existingBills[0].id;
            console.log(
              `Syncing amounts to generated bill ${billId} for order: ${orderId}`,
            );
            const { error: billUpdateError } = await supabase
              .from("pos_bills")
              .update({
                subtotal: subtotal,
                tax_amount: calculatedTaxAmount,
                tax_breakdown: calculatedTaxBreakdown,
                cgst_amount:
                  calculatedTaxBreakdown.find(
                    (t: any) =>
                      t.title === "CGST" || t.title.includes("Central"),
                  )?.amount || calculatedTaxAmount / 2,
                sgst_amount:
                  calculatedTaxBreakdown.find(
                    (t: any) => t.title === "SGST" || t.title.includes("State"),
                  )?.amount || calculatedTaxAmount / 2,
                discount_amount: discountAmount,
                discount_percentage: orderData.discount_percentage || 0,
                discount_reason: orderData.discount_reason || null,
                discount_code: orderData.discount_code || null,
                service_charge: serviceCharge,
                round_off: calculatedRoundOff,
                total_amount: calculatedTotal,
                customer_name: updatedOrder.customer_name || null,
                customer_phone: updatedOrder.customer_phone || null,
                customer_email: updatedOrder.customer_email || null,
                customer_address: updatedOrder.customer_address || null,
                customer_gstin: updatedOrder.customer_gst || null,
                is_gst_bill: updatedOrder.is_gst_bill || false,
                updated_at: customDate.toISOString(),
              })
              .eq("id", billId);

            if (billUpdateError) {
              console.error(
                "Warning: Failed to sync bill during order edit:",
                billUpdateError,
              );
            }
          }
        } else {
          console.log(
            `No generated bill found for order ${orderId}; skipping bill amount sync`,
          );
        }
      }

      // 7. Handle cancellation — release table
      if (orderData.status === "CANCELLED" && updatedOrder?.table_id) {
        await setTableAvailableIfCurrentOrder(io, {
          tableId: updatedOrder.table_id,
          orderId: updatedOrder.id,
          restaurantId,
          source: "editOrder:cancel",
        });
      }

      // 8. Update order items in-place (keep existing IDs, insert only new rows)
      const oldItems = oldOrder.pos_order_items || [];

      // Existing rows are updated in-place; new rows are inserted.
      console.log(`Updating order items in-place for order: ${orderId}`);
      // Removed full-row delete; we upsert below to preserve existing item IDs.

      // Fetch department mapping for items
      const itemIds = (orderData.items || [])
        .filter((item: any) => item.item_id && !item.is_open_item)
        .map((item: any) => item.item_id);

      let validDepartmentMap: Record<string, string | null> = {};
      if (itemIds.length > 0) {
        const { data: menuItemsWithDepts } = await supabase
          .from("menu_items")
          .select(`id, department_id, menu_item_departments (department_id)`)
          .in("id", itemIds);

        if (menuItemsWithDepts) {
          menuItemsWithDepts.forEach((menuItem: any) => {
            const deptIds = menuItem.menu_item_departments || [];
            const validDeptId =
              deptIds.length > 0
                ? deptIds[0].department_id
                : menuItem.department_id && menuItem.department_id.trim() !== ""
                  ? menuItem.department_id
                  : null;
            validDepartmentMap[menuItem.id] = validDeptId || null;
          });
        }
      }

      // Calculate proportional tax per item
      const globalTaxAmount = calculatedTaxAmount || 0;
      const globalSubtotal = subtotal || 1;

      const orderItems = (orderData.items || []).map((item: any) => {
        const itemUnitPrice = parseFloat(
          item.unit_price || item.base_price || 0,
        );
        const lineTotal =
          item.line_total != null && parseFloat(item.line_total) > 0
            ? parseFloat(item.line_total)
            : itemUnitPrice * parseFloat(item.quantity || 0) || 0;
        const itemProportion =
          globalSubtotal > 0 ? lineTotal / globalSubtotal : 0;
        const itemTax = globalTaxAmount * itemProportion;

        const validDepartmentId = item.is_open_item
          ? null
          : validDepartmentMap[item.item_id] || null;

        return {
          order_id: orderId,
          item_id: item.item_id,
          variant_id: item.variant_id || null,
          department_id: validDepartmentId,
          item_name: item.item_name,
          variant_name: item.variant_name,
          quantity: item.quantity,
          unit_price: item.unit_price || item.base_price,
          line_total: lineTotal,
          tax_amount: itemTax,
          total_amount:
            (item.total_amount || item.final_price || lineTotal) + itemTax,
          addons: item.addons || [],
          instructions: item.notes,
          is_cancelled: item.is_cancelled || false,
          cancel_reason: item.cancel_reason || null,
          cancelled_at: item.is_cancelled ? customDate.toISOString() : null,
          is_open_item: item.is_open_item || false,
          custom_name: item.is_open_item ? item.item_name : null,
          custom_price: item.is_open_item
            ? item.unit_price || item.base_price
            : null,
          price_change_reason: item.price_change_reason || null,
          original_unit_price:
            item.original_unit_price != null ? item.original_unit_price : null,
        };
      });

      const oldItemsById = new Map<string, any>();
      const oldItemsByKey = new Map<string, any[]>();

      oldItems.forEach((item: any) => {
        if (item?.id) {
          oldItemsById.set(item.id, item);
        }
        const key = buildOrderItemMatchKey({
          ...item,
          notes: item.instructions,
        });
        if (!oldItemsByKey.has(key)) {
          oldItemsByKey.set(key, []);
        }
        oldItemsByKey.get(key)!.push(item);
      });

      const retainedOldItemIds = new Set<string>();
      const newItems: any[] = [];

      for (let idx = 0; idx < orderItems.length; idx++) {
        const itemPayload = orderItems[idx];
        const sourceItem = (orderData.items || [])[idx] || {};
        const quantity = parseFloat(itemPayload.quantity || 0);

        if (quantity <= 0) {
          continue;
        }

        const explicitOrderItemId =
          sourceItem.order_item_id ||
          sourceItem.orderItemId ||
          sourceItem.id ||
          null;
        let matchedOldItem: any = null;

        if (
          explicitOrderItemId &&
          oldItemsById.has(explicitOrderItemId) &&
          !retainedOldItemIds.has(explicitOrderItemId)
        ) {
          matchedOldItem = oldItemsById.get(explicitOrderItemId);
        } else {
          const key = buildOrderItemMatchKey(sourceItem);
          const queue = oldItemsByKey.get(key) || [];
          while (queue.length > 0) {
            const candidate = queue.shift();
            if (candidate?.id && !retainedOldItemIds.has(candidate.id)) {
              matchedOldItem = candidate;
              break;
            }
          }
        }

        if (matchedOldItem?.id) {
          const { data: updatedItem, error: updateItemError } = await supabase
            .from("pos_order_items")
            .update(itemPayload)
            .eq("id", matchedOldItem.id)
            .select()
            .single();

          if (updateItemError) throw updateItemError;
          retainedOldItemIds.add(matchedOldItem.id);
          newItems.push(updatedItem);
        } else {
          const { data: insertedItem, error: insertItemError } = await supabase
            .from("pos_order_items")
            .insert(itemPayload)
            .select()
            .single();

          if (insertItemError) throw insertItemError;
          newItems.push(insertedItem);
        }
      }

      const staleItemIds = oldItems
        .filter((item: any) => item?.id && !retainedOldItemIds.has(item.id))
        .map((item: any) => item.id);

      if (staleItemIds.length > 0) {
        const { error: deleteStaleItemsError } = await supabase
          .from("pos_order_items")
          .delete()
          .in("id", staleItemIds);

        if (deleteStaleItemsError) throw deleteStaleItemsError;
      }

      // 9. Edit history
      try {
        // Cancellation
        if (
          oldOrder.status !== "CANCELLED" &&
          orderData.status === "CANCELLED"
        ) {
          await addEditHistoryEntry(
            orderId,
            "ORDER_CANCELLED",
            {
              cancel_reason: orderData.cancel_reason,
              description: `Order status changed to CANCELLED. Reason: ${orderData.cancel_reason || "Not specified"}`,
            },
            userId,
          );
        }

        // Discount changed
        if (parseFloat(oldOrder.discount_amount || 0) !== discountAmount) {
          await addEditHistoryEntry(
            orderId,
            "DISCOUNT_CHANGED",
            {
              old_value: oldOrder.discount_amount,
              new_value: discountAmount,
              description: `Discount changed from ₹${oldOrder.discount_amount || 0} to ₹${discountAmount}`,
            },
            userId,
          );
        }

        // Customer info
        if (
          oldOrder.customer_name !== (orderData.customer_name || null) &&
          orderData.customer_name !== undefined
        ) {
          await addEditHistoryEntry(
            orderId,
            "CUSTOMER_INFO_UPDATED",
            {
              old_value: oldOrder.customer_name,
              new_value: orderData.customer_name,
              description: `Customer name updated: "${oldOrder.customer_name || "N/A"}" → "${orderData.customer_name || "N/A"}"`,
            },
            userId,
          );
        }

        // Item quantity changes
        if (oldItems.length > 0) {
          const oldItemsMap = new Map();
          oldItems.forEach((item: any) => {
            const key = `${item.item_id}_${item.variant_id || "null"}`;
            oldItemsMap.set(key, item);
          });

          for (const newItem of orderData.items || []) {
            const key = `${newItem.item_id}_${newItem.variant_id || "null"}`;
            const oldItem = oldItemsMap.get(key);

            if (
              oldItem &&
              parseFloat(oldItem.quantity) !== parseFloat(newItem.quantity)
            ) {
              const oldQty = parseFloat(oldItem.quantity);
              const newQty = parseFloat(newItem.quantity);

              if (newQty === 0) {
                await addEditHistoryEntry(
                  orderId,
                  "ITEM_CANCELLED",
                  {
                    item_name: newItem.item_name,
                    variant_name: newItem.variant_name || undefined,
                    cancelled_quantity: oldQty,
                    description: `Cancelled ${newItem.item_name}${newItem.variant_name ? ` (${newItem.variant_name})` : ""} (qty: ${oldQty})`,
                  },
                  userId,
                ).catch((err) =>
                  console.error("Failed to log item cancellation:", err),
                );
              } else if (newQty < oldQty) {
                await addEditHistoryEntry(
                  orderId,
                  "QUANTITY_REDUCED",
                  {
                    item_name: newItem.item_name,
                    variant_name: newItem.variant_name || undefined,
                    old_quantity: oldQty,
                    new_quantity: newQty,
                    cancelled_quantity: oldQty - newQty,
                    description: `Reduced ${newItem.item_name}${newItem.variant_name ? ` (${newItem.variant_name})` : ""} from ${oldQty} to ${newQty}`,
                  },
                  userId,
                ).catch((err) =>
                  console.error("Failed to log quantity decrease:", err),
                );
              } else if (newQty > oldQty) {
                await addEditHistoryEntry(
                  orderId,
                  "QUANTITY_INCREASED",
                  {
                    item_name: newItem.item_name,
                    variant_name: newItem.variant_name || undefined,
                    old_quantity: oldQty,
                    new_quantity: newQty,
                    description: `Increased ${newItem.item_name}${newItem.variant_name ? ` (${newItem.variant_name})` : ""} from ${oldQty} to ${newQty}`,
                  },
                  userId,
                ).catch((err) =>
                  console.error("Failed to log quantity increase:", err),
                );
              }
            }
          }

          // Items removed entirely
          const newItemKeys = new Set(
            (orderData.items || []).map(
              (item: any) => `${item.item_id}_${item.variant_id || "null"}`,
            ),
          );

          for (const oldItem of oldItems) {
            const key = `${oldItem.item_id}_${oldItem.variant_id || "null"}`;
            if (!newItemKeys.has(key) && parseFloat(oldItem.quantity) > 0) {
              await addEditHistoryEntry(
                orderId,
                "ITEM_CANCELLED",
                {
                  item_name: oldItem.item_name,
                  variant_name: oldItem.variant_name || undefined,
                  cancelled_quantity: parseFloat(oldItem.quantity),
                  description: `Deleted ${oldItem.item_name}${oldItem.variant_name ? ` (${oldItem.variant_name})` : ""} (qty: ${oldItem.quantity})`,
                },
                userId,
              ).catch((err) =>
                console.error("Failed to log item deletion:", err),
              );
            }
          }
        }
      } catch (historyErr) {
        console.error("⚠️ Failed to record edit history:", historyErr);
      }

      // For cancelled orders, keep cancelled/zeroed billing state and skip KOT/payment resync.
      if (orderData.status === "CANCELLED") {
        const { data: cancelledOrderSnapshot } = await supabase
          .from("pos_orders")
          .select("id, status, updated_at")
          .eq("id", orderId)
          .single();

        const { data: cancelledBillsSnapshot } = await supabase
          .from("pos_bills")
          .select(
            "id, bill_number, bill_status, payment_status, subtotal, tax_amount, tax_breakdown, total_amount, paid_amount, due_amount",
          )
          .eq("order_id", orderId);

        console.log("🧾 [CANCEL-VERIFY] editOrder cancellation applied", {
          orderId,
          order: cancelledOrderSnapshot || null,
          bills: cancelledBillsSnapshot || [],
        });

        const transformedItems = (newItems || []).map((item: any) => ({
          ...item,
          notes: item.instructions,
        }));

        io.to(`restaurant:${restaurantId}`).emit("order-updated", {
          order: updatedOrder,
          items: transformedItems,
        });

        return res.status(200).json({
          success: true,
          data: { order: updatedOrder, items: transformedItems },
        });
      }

      // 10. KOT Sync — sync quantities with latest KOT
      try {
        console.log(
          `🔄 Syncing cart quantities with latest KOT for order: ${orderId}`,
        );
        await syncCartQuantitiesWithLatestKOTV3(
          orderId,
          restaurantId,
          newItems || [],
          oldItems,
          io,
        );
      } catch (kotErr) {
        console.error("⚠️ Failed to sync KOT:", kotErr);
      }

      // 11. Payment adjustment — auto-sync payments to new total
      try {
        const { data: bills, error: billFetchErr } = await supabase
          .from("pos_bills")
          .select(
            `id, bill_number, total_amount, pos_payments (id, payment_method, amount)`,
          )
          .eq("order_id", orderId);

        if (billFetchErr) {
          console.error(
            "❌ Failed to fetch bills for payment sync:",
            billFetchErr,
          );
        } else if (bills && bills.length > 0) {
          const bill = bills[0];
          const payments = bill.pos_payments || [];

          console.log(
            `💰 Syncing payments for edited order. New total: ₹${calculatedTotal}, Discount: ₹${discountAmount}, Existing payments: ${payments.length}`,
          );
          console.log(
            `   📋 Payment breakdown:`,
            payments
              .map((p: any) => `${p.payment_method}: ₹${p.amount}`)
              .join(", "),
          );

          // 11a. [REMOVED] Handle DISCOUNT payment record (Discounts are tracked in pos_bills)
          const moneyPayments = payments.filter(
            (p: any) => p.payment_method !== "DISCOUNT",
          );
          console.log(`   💵 Money payments found: ${moneyPayments.length}`);

          if (moneyPayments.length === 1) {
            // Single payment: update amount to new total
            const payment = moneyPayments[0];
            console.log(
              `   💵 Single payment (${payment.payment_method}): ₹${payment.amount} -> ₹${calculatedTotal}`,
            );
            const { error: payUpdateErr } = await supabase
              .from("pos_payments")
              .update({ amount: calculatedTotal })
              .eq("id", payment.id);
            if (payUpdateErr)
              console.error(
                "❌ Failed to update single payment:",
                payUpdateErr,
              );
          } else if (moneyPayments.length > 1) {
            // Part payment: delete all, create single CASH entry
            const paymentIds = moneyPayments.map((p: any) => p.id);
            console.log(
              `   💵 Part payment (${moneyPayments.length} entries): deleting IDs: ${paymentIds.join(", ")}`,
            );

            const { error: deleteErr } = await supabase
              .from("pos_payments")
              .delete()
              .in("id", paymentIds);
            if (deleteErr) {
              console.error("❌ Failed to delete part payments:", deleteErr);
            } else {
              console.log(
                `   ✅ Deleted ${moneyPayments.length} part payment entries`,
              );
            }

            // Create single CASH entry for full amount
            console.log(
              `   💵 Creating single CASH entry: ₹${calculatedTotal}`,
            );
            const { data: newPayment, error: insertErr } = await supabase
              .from("pos_payments")
              .insert({
                bill_id: bill.id,
                order_id: orderId,
                restaurant_id: restaurantId,
                payment_method: "CASH",
                amount: calculatedTotal,
                status: "SUCCESS",
                created_at: new Date().toISOString(),
                // created_by removed as it doesn't exist in schema
              })
              .select();

            if (insertErr) {
              console.error("❌ Failed to insert CASH payment:", insertErr);
            } else {
              console.log(
                `   ✅ Created CASH payment: ₹${calculatedTotal}, ID: ${newPayment?.[0]?.id}`,
              );
            }
          } else if (moneyPayments.length === 0) {
            // No money payments exist — create one CASH entry
            console.log(
              `   💵 No money payments found, creating CASH entry: ₹${calculatedTotal}`,
            );
            const { error: insertErr } = await supabase
              .from("pos_payments")
              .insert({
                bill_id: bill.id,
                order_id: orderId,
                restaurant_id: restaurantId,
                payment_method: "CASH",
                amount: calculatedTotal,
                status: "SUCCESS",
                created_at: new Date().toISOString(),
                // created_by removed as it doesn't exist in schema
              });
            if (insertErr)
              console.error(
                "❌ Failed to insert CASH payment (no existing):",
                insertErr,
              );
            else console.log(`   ✅ Created CASH payment: ₹${calculatedTotal}`);
          }

          // 11c. Sync pos_bills subtotal / tax / discount / paid / due / status
          const { error: billSyncErr } = await supabase
            .from("pos_bills")
            .update({
              subtotal: subtotal,
              tax_amount: calculatedTaxAmount,
              discount_amount: discountAmount,
              total_amount: calculatedTotal,
              paid_amount: calculatedTotal,
              due_amount: 0,
              payment_status: "PAID",
            })
            .eq("id", bill.id);

          if (billSyncErr)
            console.error("❌ Failed to sync bill:", billSyncErr);
          else
            console.log(
              `   💳 Bill synced: subtotal=₹${subtotal}, tax=₹${calculatedTaxAmount}, discount=₹${discountAmount}, total=₹${calculatedTotal}, paid=₹${calculatedTotal}, due=₹0, status=PAID`,
            );
        } else {
          console.log(
            `   ⚠️ No bills found for order ${orderId}, skipping payment sync`,
          );
        }
      } catch (paymentErr) {
        console.error("❌ Error adjusting payments:", paymentErr);
      }

      // 12. Emit socket event
      const transformedItems = (newItems || []).map((item: any) => ({
        ...item,
        notes: item.instructions,
      }));

      io.to(`restaurant:${restaurantId}`).emit("order-updated", {
        order: updatedOrder,
        items: transformedItems,
      });

      console.log(`✅ Order edited successfully: ${updatedOrder.order_number}`);

      res.status(200).json({
        success: true,
        data: { order: updatedOrder, items: transformedItems },
      });
    } catch (error: any) {
      console.error("❌ Order edit error:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  },

  // Toggle imported_part_payment flag

  toggleImportedPartPayment: async (req: Request, res: Response) => {
    const { orderId } = req.params;
    const { imported_part_payment } = req.body;

    try {
      const { data, error } = await supabase
        .from("pos_orders")
        .update({ imported_part_payment: imported_part_payment })
        .eq("id", orderId)
        .select()
        .single();

      if (error) throw error;

      return res.json({ success: true, data });
    } catch (error: any) {
      console.error("Toggle imported part payment error:", error);
      return res.status(500).json({ success: false, error: error.message });
    }
  },

  // Get orders with pagination support (OPTIMIZED FOR PERFORMANCE)
  getOrders: async (req: Request, res: Response) => {
    const { restaurantId } = req.params;
    if (!restaurantId) {
      return res
        .status(400)
        .json({ success: false, error: "Restaurant ID is required" });
    }
    const {
      status,
      table_id,
      order_type,
      date,
      start_date,
      end_date,
      page = "1",
      limit = "20",
      search,
      imported_part_payment,
      view_type,
      order_number,
      bill_number,
      customer_name,
      customer_phone,
      customer_gstin,
      table_number,
      assigned_to,
      payment_type,
      bill_status,
      payment_status,
      total_amount,
      total_amount_op,
      is_gst_bill,
      modified_only,
    } = req.query;

    try {
      // Parse pagination parameters
      const pageNum = parseInt(page as string) || 1;
      const limitNum = Math.min(parseInt(limit as string) || 20, 100); // Max 100 per page to prevent timeouts
      const startRange = (pageNum - 1) * limitNum;
      const endRange = startRange + limitNum - 1;

      const assignedToFilter =
        typeof assigned_to === "string" ? assigned_to.trim() : "";
      let matchingAssignedUserIds: string[] = [];
      let matchingOrderIdsFromAssignedFilter: string[] | null = null;

      if (assignedToFilter) {
        const normalizedAssignedTo = assignedToFilter.toLowerCase();
        const { data: posUsersForFilter } = await supabase
          .from("pos_users")
          .select("user_id, users(first_name, last_name, email, phone)")
          .eq("restaurant_id", restaurantId)
          .eq("is_deleted", false)
          .eq("is_active", true);

        matchingAssignedUserIds = (posUsersForFilter || [])
          .filter((posUser: any) => {
            const user = posUser?.users || {};
            const fullName = `${user.first_name || ""} ${user.last_name || ""}`
              .trim()
              .toLowerCase();
            const email = String(user.email || "").toLowerCase();
            const phone = String(user.phone || "").toLowerCase();
            return (
              fullName.includes(normalizedAssignedTo) ||
              email.includes(normalizedAssignedTo) ||
              phone.includes(normalizedAssignedTo)
            );
          })
          .map((posUser: any) => posUser.user_id)
          .filter(Boolean);

        if (matchingAssignedUserIds.length > 0) {
          const cappedAssignedIds = matchingAssignedUserIds.slice(0, 100);
          const { data: assignedOrders } = await supabase
            .from("pos_orders")
            .select("id")
            .eq("restaurant_id", restaurantId)
            .or(
              `captain_id.in.(${cappedAssignedIds.join(",")}),created_by.in.(${cappedAssignedIds.join(",")})`,
            );

          matchingOrderIdsFromAssignedFilter = (assignedOrders || [])
            .map((order: any) => order.id)
            .filter(Boolean);
        } else {
          matchingOrderIdsFromAssignedFilter = [];
        }
      }

      // SEARCH: If search query provided, first find matching bill/invoice numbers
      let matchingOrderIdsFromBills: string[] = [];
      let matchingOrderIdsFromItems: string[] = [];
      const searchTerm = search ? (search as string).trim() : "";

      if (searchTerm) {
        console.log(`🔍 Searching for: "${searchTerm}"...`);
        // Search in pos_bills for bill_number or invoice_number
        const { data: matchingBills, error: billSearchErr } = await supabase
          .from("pos_bills")
          .select("order_id")
          .eq("restaurant_id", restaurantId)
          .or(
            `bill_number.ilike.%${searchTerm}%,invoice_number.ilike.%${searchTerm}%,customer_name.ilike.%${searchTerm}%,customer_phone.ilike.%${searchTerm}%,customer_gstin.ilike.%${searchTerm}%,table_number.ilike.%${searchTerm}%`,
          );

        if (billSearchErr) {
          console.error("❌ Error searching bills:", billSearchErr);
          throw billSearchErr;
        }
        if (matchingBills) {
          matchingOrderIdsFromBills = matchingBills
            .map((b) => b.order_id)
            .filter(Boolean);
        }

        // Search in pos_order_items for item_name
        const { data: matchingItems, error: itemSearchErr } = await supabase
          .from("pos_order_items")
          .select("order_id")
          .ilike("item_name", `%${searchTerm}%`);

        if (itemSearchErr) {
          console.error("❌ Error searching order items:", itemSearchErr);
          throw itemSearchErr;
        }
        if (matchingItems) {
          matchingOrderIdsFromItems = matchingItems
            .map((i) => i.order_id)
            .filter(Boolean);
        }
      }

      // === ADVANCED FILTER: payment_type / bill_status / total_amount / is_gst_bill ===
      // These filters act on pos_bills, so we resolve matching order_ids upfront
      const payment_type_filter = payment_type as string | undefined;
      const bill_status_filter = bill_status as string | undefined;
      const payment_status_filter = payment_status as string | undefined;
      const total_amount_raw = total_amount as string | undefined;
      const total_amount_op_filter =
        (total_amount_op as string | undefined) || "=";
      const is_gst_bill_raw = is_gst_bill as string | undefined;
      const customer_name_filter = customer_name as string | undefined;
      const customer_phone_filter = customer_phone as string | undefined;
      const customer_gstin_filter = customer_gstin as string | undefined;
      const table_number_filter = table_number as string | undefined;
      const order_number_filter = order_number as string | undefined;
      const bill_number_filter = bill_number as string | undefined;

      const hasBillLevelFilter = !!(
        payment_type_filter ||
        bill_status_filter ||
        payment_status_filter ||
        total_amount_raw ||
        is_gst_bill_raw ||
        customer_name_filter ||
        customer_phone_filter ||
        customer_gstin_filter ||
        table_number_filter ||
        bill_number_filter
      );
      let matchingOrderIdsFromBillFilter: string[] | null = null; // null means "no restriction"
      let matchingBillIdsSet: Set<string> | null = null;

      if (hasBillLevelFilter) {
        // PUSH DOWN order-level filters to the bill query to ensure we only get relevant bills
        let billSelect =
          "id, order_id, pos_orders!inner(status, table_id, order_type, created_at)";
        if (payment_type_filter && payment_type_filter !== "All") {
          billSelect += ", pos_payments!inner(payment_method, restaurant_id)";
        }

        let billFilterQuery = supabase
          .from("pos_bills")
          .select(billSelect)
          .eq("restaurant_id", restaurantId)
          .eq("pos_orders.restaurant_id", restaurantId);

        // Apply ORDER-LEVEL filters inside BILL query
        if (status) {
          if (typeof status === "string" && status.includes(",")) {
            const statusArray = status.split(",").map((s) => s.trim());
            billFilterQuery = billFilterQuery.in(
              "pos_orders.status",
              statusArray,
            );
          } else if (Array.isArray(status)) {
            billFilterQuery = billFilterQuery.in(
              "pos_orders.status",
              status as string[],
            );
          } else {
            billFilterQuery = billFilterQuery.eq("pos_orders.status", status);
          }
        }
        if (table_id)
          billFilterQuery = billFilterQuery.eq("pos_orders.table_id", table_id);
        if (order_type && order_type !== "All") {
          if (typeof order_type === "string" && order_type.includes(",")) {
            const types = order_type.split(",").map((t) => t.trim());
            billFilterQuery = billFilterQuery.in(
              "pos_orders.order_type",
              types,
            );
          } else if (Array.isArray(order_type)) {
            billFilterQuery = billFilterQuery.in(
              "pos_orders.order_type",
              order_type as string[],
            );
          } else {
            billFilterQuery = billFilterQuery.eq(
              "pos_orders.order_type",
              order_type,
            );
          }
        }

        if (payment_type_filter && payment_type_filter !== "All") {
          if (
            typeof payment_type_filter === "string" &&
            payment_type_filter.includes(",")
          ) {
            const types = payment_type_filter.split(",").map((t) => t.trim());
            billFilterQuery = billFilterQuery.in(
              "pos_payments.payment_method",
              types,
            );
          } else if (Array.isArray(payment_type_filter)) {
            billFilterQuery = billFilterQuery.in(
              "pos_payments.payment_method",
              payment_type_filter as string[],
            );
          } else {
            billFilterQuery = billFilterQuery.eq(
              "pos_payments.payment_method",
              payment_type_filter,
            );
          }
          billFilterQuery = billFilterQuery.eq(
            "pos_payments.restaurant_id",
            restaurantId,
          );
        }

        // Apply ALL other order-level filters to the bill query for accuracy
        if (date) {
          const startDateStr = new Date(date as string);
          const endDateStr = new Date(startDateStr);
          endDateStr.setDate(endDateStr.getDate() + 1);
          billFilterQuery = billFilterQuery
            .gte("pos_orders.created_at", startDateStr.toISOString())
            .lt("pos_orders.created_at", endDateStr.toISOString());
        }
        if (start_date) {
          billFilterQuery = billFilterQuery.gte(
            "pos_orders.created_at",
            new Date(start_date as string).toISOString(),
          );
        }
        if (end_date) {
          const endDateObj = new Date(end_date as string);
          endDateObj.setDate(endDateObj.getDate() + 1);
          billFilterQuery = billFilterQuery.lt(
            "pos_orders.created_at",
            endDateObj.toISOString(),
          );
        }
        if (imported_part_payment !== undefined) {
          billFilterQuery = billFilterQuery.eq(
            "pos_orders.imported_part_payment",
            imported_part_payment === "true",
          );
        }
        if (order_number_filter) {
          billFilterQuery = billFilterQuery.ilike(
            "pos_orders.order_number",
            `%${order_number_filter}%`,
          );
        }
        if (bill_number_filter) {
          billFilterQuery = billFilterQuery.ilike(
            "bill_number",
            `%${bill_number_filter}%`,
          );
        }

        if (bill_status_filter && bill_status_filter !== "All") {
          // SMART MAPPING: Route the filter value to the correct DB column
          const statuses = bill_status_filter
            .split(",")
            .map((s) => s.trim().toUpperCase());
          const paymentRelatedStatuses = [
            "PAID",
            "PENDING",
            "PARTIAL",
            "UNPAID",
          ];
          const printedRelatedStatuses = ["GENERATED", "PRINTED", "BILLED"];

          const payStatuses = statuses.filter((s) =>
            paymentRelatedStatuses.includes(s),
          );
          const billStatuses = statuses.filter((s) =>
            printedRelatedStatuses.includes(s),
          );
          const otherStatuses = statuses.filter(
            (s) =>
              !paymentRelatedStatuses.includes(s) &&
              !printedRelatedStatuses.includes(s),
          );

          let orConditions: string[] = [];
          if (payStatuses.length > 0)
            orConditions.push(`payment_status.in.(${payStatuses.join(",")})`);
          if (billStatuses.length > 0)
            orConditions.push(`bill_status.eq.PRINTED`);
          if (otherStatuses.length > 0)
            orConditions.push(`bill_status.in.(${otherStatuses.join(",")})`);

          if (orConditions.length > 0) {
            billFilterQuery = billFilterQuery.or(orConditions.join(","));
          }
        }

        if (payment_status_filter && payment_status_filter !== "All") {
          billFilterQuery = billFilterQuery.eq(
            "payment_status",
            payment_status_filter.toUpperCase(),
          );
        }

        if (total_amount_raw) {
          const totalAmountNum = parseFloat(total_amount_raw);
          if (!isNaN(totalAmountNum)) {
            switch (total_amount_op_filter) {
              case ">":
                billFilterQuery = billFilterQuery.gt(
                  "total_amount",
                  totalAmountNum,
                );
                break;
              case "<":
                billFilterQuery = billFilterQuery.lt(
                  "total_amount",
                  totalAmountNum,
                );
                break;
              case ">=":
                billFilterQuery = billFilterQuery.gte(
                  "total_amount",
                  totalAmountNum,
                );
                break;
              case "<=":
                billFilterQuery = billFilterQuery.lte(
                  "total_amount",
                  totalAmountNum,
                );
                break;
              default:
                billFilterQuery = billFilterQuery.eq(
                  "total_amount",
                  totalAmountNum,
                );
                break;
            }
          }
        }

        if (is_gst_bill_raw !== undefined && is_gst_bill_raw !== "All") {
          billFilterQuery = billFilterQuery.eq(
            "is_gst_bill",
            is_gst_bill_raw === "true",
          );
        }
        if (customer_name_filter)
          billFilterQuery = billFilterQuery.ilike(
            "customer_name",
            `%${customer_name_filter}%`,
          );
        if (customer_phone_filter)
          billFilterQuery = billFilterQuery.ilike(
            "customer_phone",
            `%${customer_phone_filter}%`,
          );
        if (customer_gstin_filter)
          billFilterQuery = billFilterQuery.ilike(
            "customer_gstin",
            `%${customer_gstin_filter}%`,
          );
        if (table_number_filter)
          billFilterQuery = billFilterQuery.ilike(
            "table_number",
            `%${table_number_filter}%`,
          );

        const { data: filteredBills } = await billFilterQuery;
        if (filteredBills && filteredBills.length > 0) {
          matchingBillIdsSet = new Set(filteredBills.map((b: any) => b.id));
          // Deduplicate order IDs to keep the .in() clause smaller and more efficient
          matchingOrderIdsFromBillFilter = [
            ...new Set(
              filteredBills
                .map((b: any) => b.order_id)
                .filter(Boolean) as string[],
            ),
          ];
        } else {
          matchingOrderIdsFromBillFilter = [];
        }
      }

      // Apply sorting parameters early to decide on join type
      const sortBy = (req.query.sort_by as string) || "created_at";
      const sortOrder = (req.query.sort_order as string) || "desc";
      const isAsc = sortOrder === "asc";
      const isBillSort = sortBy === "bill_number" || sortBy === "bill_date";

      // Max IDs per .in() clause to avoid 414 Request-URI Too Long (Apache/default ~8K limit)
      const IN_CLAUSE_MAX_IDS = 80;

      // Helper to apply order-list filters to a query (used for single and chunked fetches)
      const applyOrderListFilters = (q: any) => {
        if (status) {
          if (typeof status === "string" && status.includes(",")) {
            const statusArray = status.split(",").map((s: string) => s.trim());
            q = q.in("status", statusArray);
          } else if (Array.isArray(status)) {
            q = q.in("status", status as string[]);
          } else {
            q = q.eq("status", status);
          }
        }
        if (table_id) q = q.eq("table_id", table_id);
        if (order_type && order_type !== "All") {
          if (typeof order_type === "string" && order_type.includes(",")) {
            const typeArray = order_type
              .split(",")
              .map((t: string) => t.trim());
            q = q.in("order_type", typeArray);
          } else if (Array.isArray(order_type)) {
            q = q.in("order_type", order_type as string[]);
          } else {
            q = q.eq("order_type", order_type);
          }
        }
        if (date) {
          const startDateStr = new Date(date as string);
          const endDateStr = new Date(startDateStr);
          endDateStr.setDate(endDateStr.getDate() + 1);
          q = q
            .gte("created_at", startDateStr.toISOString())
            .lt("created_at", endDateStr.toISOString());
        }
        if (start_date)
          q = q.gte("created_at", new Date(start_date as string).toISOString());
        if (end_date) {
          const endDateObj = new Date(end_date as string);
          endDateObj.setDate(endDateObj.getDate() + 1);
          q = q.lt("created_at", endDateObj.toISOString());
        }
        if (imported_part_payment !== undefined) {
          q = q.eq("imported_part_payment", imported_part_payment === "true");
        }
        if (modified_only === "true") q = q.not("edit_history->1", "is", null);
        if (order_number_filter)
          q = q.ilike("order_number", `%${order_number_filter}%`);
        return q;
      };

      // Build search orFilters once (used for single and chunked paths)
      let searchOrFilters: string | null = null;
      if (searchTerm) {
        const allMatchingIds = [
          ...new Set([
            ...matchingOrderIdsFromBills,
            ...matchingOrderIdsFromItems,
          ]),
        ];
        searchOrFilters = `order_number.ilike.%${searchTerm}%,customer_name.ilike.%${searchTerm}%,customer_phone.ilike.%${searchTerm}%`;
        if (allMatchingIds.length > 0) {
          const cappedIds = allMatchingIds.slice(0, IN_CLAUSE_MAX_IDS);
          searchOrFilters += `,id.in.(${cappedIds.join(",")})`;
        }
      }

      // OPTIMIZATION: First, get order IDs with filters
      // We fetch ALL matching IDs + sort keys because PostgREST doesn't support sorting parents by children
      let baseQuery = supabase
        .from("pos_orders")
        .select("id, created_at, pos_bills(id, bill_number, created_at)")
        .eq("restaurant_id", restaurantId);
      baseQuery = applyOrderListFilters(baseQuery);

      let constrainedOrderIds: string[] | null = matchingOrderIdsFromBillFilter;
      if (matchingOrderIdsFromAssignedFilter !== null) {
        constrainedOrderIds =
          constrainedOrderIds === null
            ? matchingOrderIdsFromAssignedFilter
            : constrainedOrderIds.filter((id) =>
                matchingOrderIdsFromAssignedFilter!.includes(id),
              );
      }

      let allOrderIds: any[] = [];
      let countError: any = null;

      if (constrainedOrderIds !== null) {
        console.log(
          `📏 Filters applied. Constrained Order IDs count: ${constrainedOrderIds.length}`,
        );
        if (constrainedOrderIds.length === 0) {
          return res.json({
            success: true,
            data: [],
            pagination: {
              page: pageNum,
              limit: limitNum,
              total: 0,
              totalPages: 0,
            },
          });
        }
        if (constrainedOrderIds.length > IN_CLAUSE_MAX_IDS) {
          // Chunked fetch to avoid 414 Request-URI Too Long when filtering (e.g. by payment_type)
          console.log("📦 Fetching orders in chunks...");
          for (
            let i = 0;
            i < constrainedOrderIds.length;
            i += IN_CLAUSE_MAX_IDS
          ) {
            const chunk = constrainedOrderIds.slice(i, i + IN_CLAUSE_MAX_IDS);
            let chunkQuery = supabase
              .from("pos_orders")
              .select("id, created_at, pos_bills(id, bill_number, created_at)")
              .eq("restaurant_id", restaurantId);
            chunkQuery = applyOrderListFilters(chunkQuery).in("id", chunk);
            if (searchOrFilters) chunkQuery = chunkQuery.or(searchOrFilters);
            const { data: chunkData, error: chunkErr } = await chunkQuery;
            if (chunkErr) {
              console.error("❌ Error fetching order chunk:", chunkErr);
              countError = chunkErr;
              break;
            }
            allOrderIds = allOrderIds.concat(chunkData || []);
          }
        } else {
          console.log("🔍 Executing constrained base query...");
          baseQuery = baseQuery.in("id", constrainedOrderIds);
          if (searchOrFilters) baseQuery = baseQuery.or(searchOrFilters);
          const result = await baseQuery;
          allOrderIds = result.data || [];
          countError = result.error;
          if (countError)
            console.error(
              "❌ Error executing constrained base query:",
              countError,
            );
        }
      } else {
        console.log("🔍 Executing default base query...");
        if (searchOrFilters) baseQuery = baseQuery.or(searchOrFilters);
        const result = await baseQuery;
        allOrderIds = result.data || [];
        countError = result.error;
        if (countError)
          console.error("❌ Error executing default base query:", countError);
      }

      if (countError) throw countError;

      if (!allOrderIds || allOrderIds.length === 0) {
        return res.json({
          success: true,
          data: [],
          pagination: {
            page: pageNum,
            limit: limitNum,
            total: 0,
            totalPages: 0,
          },
        });
      }

      // IN-MEMORY SORTING & EXPANSION
      let recordsToPaginate: any[] = [];
      if (view_type === "bills") {
        // Expand orders into one row per bill, or one row per order if no bill
        (allOrderIds || []).forEach((o: any) => {
          const bills = o.pos_bills || [];
          if (bills.length > 0) {
            bills.forEach((b: any) => {
              // If bill-level filters are active, only include matching bills
              if (matchingBillIdsSet && !matchingBillIdsSet.has(b.id)) {
                return;
              }

              recordsToPaginate.push({
                id: o.id,
                bill_id: b.id,
                created_at: b.created_at || o.created_at,
                bill_number: b.bill_number,
                is_bill: true,
              });
            });
          } else if (!hasBillLevelFilter) {
            // Only add orders without bills if we aren't filtering by bill properties
            recordsToPaginate.push({
              id: o.id,
              bill_id: null,
              created_at: o.created_at,
              bill_number: null,
              is_bill: false,
            });
          }
        });
      } else {
        recordsToPaginate = (allOrderIds || []).map((o) => ({
          ...o,
          is_bill: false,
        }));
      }

      const sortedRecords = [...recordsToPaginate].sort((a: any, b: any) => {
        let valA: any;
        let valB: any;

        if (sortBy === "bill_number") {
          valA = a.bill_number || "";
          valB = b.bill_number || "";
          const numA = parseInt(valA);
          const numB = parseInt(valB);
          if (!isNaN(numA) && !isNaN(numB)) {
            return isAsc ? numA - numB : numB - numA;
          }
        } else if (sortBy === "bill_date") {
          valA = a.created_at;
          valB = b.created_at;
        } else {
          valA = a.created_at;
          valB = b.created_at;
        }

        if (valA < valB) return isAsc ? -1 : 1;
        if (valA > valB) return isAsc ? 1 : -1;
        return 0;
      });

      // Pagination
      const totalCount = sortedRecords.length;
      const paginatedSlice = sortedRecords.slice(
        startRange,
        startRange + limitNum,
      );
      const orderIdList = [...new Set(paginatedSlice.map((o) => o.id))];

      if (paginatedSlice.length === 0) {
        return res.json({
          success: true,
          data: [],
          pagination: {
            page: pageNum,
            limit: limitNum,
            total: totalCount,
            totalPages: Math.ceil(totalCount / limitNum),
          },
        });
      }

      // SECOND PASS: Fetch full data
      let finalQuery = supabase
        .from("pos_orders")
        .select(
          `
                    *,
                    edit_history,
                    pos_order_items(id, item_id, item_name, variant_name, quantity, unit_price, line_total, total_amount, instructions),
                    pos_bills(
                        id, bill_number, invoice_number, subtotal, discount_amount, tax_amount, tax_breakdown,
                        cgst_amount, sgst_amount, service_charge, round_off, total_amount, paid_amount,
                        payment_status, bill_status, created_at, billed_by, customer_name, customer_phone,
                        customer_email, customer_address, customer_gstin, table_number, order_type
                    ),
                    kot_tickets(id, kot_number, status, created_at, printed_at, acknowledged_at, served_at),
                    restaurant_tables!table_id(table_number)
                `,
        )
        .in("id", orderIdList);

      console.log(`📄 Fetching full data for ${orderIdList.length} orders...`);
      const { data: orders, error: ordersError } = await finalQuery;

      if (ordersError) {
        console.error("❌ Error in finalQuery (orders fetch):", ordersError);
        throw ordersError;
      }

      // OPTIMIZATION: Fetch payments separately in batch (more efficient than nested query)
      const billIds = new Set<string>();
      (orders || []).forEach((order: any) => {
        if (order.pos_bills) {
          order.pos_bills.forEach((bill: any) => {
            billIds.add(bill.id);
          });
        }
      });

      let paymentsMap = new Map<string, any[]>();
      if (billIds.size > 0) {
        const { data: payments, error: paymentsError } = await supabase
          .from("pos_payments")
          .select("*")
          .in("bill_id", Array.from(billIds));

        if (!paymentsError && payments) {
          payments.forEach((payment: any) => {
            if (!paymentsMap.has(payment.bill_id)) {
              paymentsMap.set(payment.bill_id, []);
            }
            paymentsMap.get(payment.bill_id)!.push(payment);
          });
        }
      }

      // Transform data and attach payments
      const unsortedOrdersWithDetails = await Promise.all(
        (orders || []).map(async (order: any) => ({
          ...order,
          captain_name: await resolveCaptainName(
            order.captain_id || order.created_by,
          ),
          pos_bills: (order.pos_bills || []).map((bill: any) => ({
            ...bill,
            pos_payments: paymentsMap.get(bill.id) || [],
          })),
          restaurant_tables: order.restaurant_tables,
          pos_order_items:
            order.pos_order_items?.map((item: any) => ({
              ...item,
              notes: item.notes || item.instructions,
            })) || [],
        })),
      );

      // Re-sort and Expand final result to EXACTLY match the sequence from the sorted records
      const results = paginatedSlice
        .map((sliceRow) => {
          const order = unsortedOrdersWithDetails.find(
            (o) => o.id === sliceRow.id,
          );
          if (!order) return null;

          if (view_type === "bills") {
            // Return a "Bill-Unit": Order with ONLY the relevant bill
            const targetBill = sliceRow.bill_id
              ? (order.pos_bills || []).find(
                  (b: any) => b.id === sliceRow.bill_id,
                )
              : null;

            return {
              ...order,
              pos_bills: targetBill ? [targetBill] : [],
              is_bill_row: !!targetBill,
            };
          }

          return order;
        })
        .filter(Boolean);

      // Check if there are any orders with imported_part_payment flag (for warning banner)
      const { count: partPaymentCount } = await supabase
        .from("pos_orders")
        .select("id", { count: "exact", head: true })
        .eq("restaurant_id", restaurantId)
        .eq("imported_part_payment", true);

      res.json({
        success: true,
        data: results,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total: totalCount,
          totalPages: Math.ceil(totalCount / limitNum),
        },
        has_part_payment_orders: (partPaymentCount || 0) > 0,
        part_payment_count: partPaymentCount || 0,
      });
    } catch (error: any) {
      console.error("Error fetching orders:", error);
      res.status(500).json({
        success: false,
        error:
          error.message ||
          "Failed to fetch orders. Please try with more specific filters or contact support.",
      });
    }
  },

  // Get single order
  getOrder: async (req: Request, res: Response) => {
    const { orderId } = req.params;

    try {
      const { data: order, error } = await supabase
        .from("pos_orders")
        .select("*, pos_order_items(*), kot_tickets(*), pos_bills(*)")
        .eq("id", orderId)
        .single();

      if (error) throw error;

      // Fetch payments for each bill
      if (order.pos_bills && order.pos_bills.length > 0) {
        const billIds = order.pos_bills.map((b: any) => b.id);
        const { data: payments } = await supabase
          .from("pos_payments")
          .select("*")
          .in("bill_id", billIds);

        if (payments) {
          order.pos_bills = order.pos_bills.map((bill: any) => ({
            ...bill,
            pos_payments: payments.filter((p: any) => p.bill_id === bill.id),
          }));
        }
      }

      // Get table number separately if needed
      let tableNumber = null;
      if (order?.table_id) {
        const { data: tableData } = await supabase
          .from("restaurant_tables")
          .select("table_number")
          .eq("id", order.table_id)
          .single();
        if (tableData) {
          tableNumber = tableData.table_number;
        }
      }

      // Transform order items to include 'notes' field
      const transformedOrder = order
        ? {
            ...order,
            captain_name: await resolveCaptainName(
              order.captain_id || order.created_by,
            ),
            restaurant_tables: tableNumber
              ? { table_number: tableNumber }
              : null,
            pos_order_items:
              order.pos_order_items?.map((item: any) => ({
                ...item,
                notes: item.instructions,
              })) || [],
          }
        : null;

      res.json({ success: true, data: transformedOrder });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  },

  // Confirm order (for mobile app captains)
  confirmOrder: async (req: Request, res: Response) => {
    const io: Server = req.app.get("io");
    const { orderId } = req.params;
    const { confirmed_by } = req.body;

    try {
      const { data: order, error } = await supabase
        .from("pos_orders")
        .update({
          confirmed_by,
          status: "CONFIRMED",
          confirmed_at: new Date().toISOString(),
        })
        .eq("id", orderId)
        .select()
        .single();

      if (error) throw error;

      io.to(`restaurant:${order.restaurant_id}`).emit("order-confirmed", order);

      res.json({ success: true, data: order });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  },

  // Update order status
  updateOrderStatus: async (req: Request, res: Response) => {
    const io: Server = req.app.get("io");
    const { orderId } = req.params;
    const { status } = req.body;

    try {
      const { data: order, error } = await supabase
        .from("pos_orders")
        .update({ status })
        .eq("id", orderId)
        .select()
        .single();

      if (error) throw error;

      io.to(`restaurant:${order.restaurant_id}`).emit("order-updated", order);

      res.json({ success: true, data: order });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  },

  /**
   * Record pre-bill payment - Save payment against order BEFORE bill is generated
   * Payment records will have order_id set but bill_id = NULL
   * When bill is generated later, these payments will be linked to the bill
   */
  recordPreBillPayment: async (req: Request, res: Response) => {
    const io: Server = req.app.get("io");
    const { orderId } = req.params;
    const { payments, payment_mode, paid_amount } = req.body;

    try {
      console.log(`💰 Recording pre-bill payment for order: ${orderId}`);

      // 1. Get the order
      const { data: order, error: orderError } = await supabase
        .from("pos_orders")
        .select("*")
        .eq("id", orderId)
        .single();

      if (orderError) throw orderError;
      if (!order) {
        return res
          .status(404)
          .json({ success: false, error: "Order not found" });
      }

      // 2. Validate order is not yet completed/settled
      if (["COMPLETED", "CANCELLED"].includes(order.status)) {
        return res.status(400).json({
          success: false,
          error:
            "Cannot record pre-bill payment for completed or cancelled orders",
        });
      }

      // 3. Check if bill already exists for this order
      const { data: existingBill } = await supabase
        .from("pos_bills")
        .select("id, bill_status")
        .eq("order_id", orderId)
        .maybeSingle();

      if (existingBill && existingBill.bill_status === "SETTLED") {
        return res.status(400).json({
          success: false,
          error: "Bill already settled. Cannot record pre-bill payment.",
        });
      }

      // 4. Delete existing pre-bill payments for this order (to allow updates)
      // Only delete payments that are NOT linked to a bill yet
      const { data: existingPreBillPayments } = await supabase
        .from("pos_payments")
        .select("id")
        .eq("order_id", orderId)
        .is("bill_id", null);

      if (existingPreBillPayments && existingPreBillPayments.length > 0) {
        console.log(
          `🗑️ Deleting ${existingPreBillPayments.length} existing pre-bill payment(s) to update`,
        );
        const { error: deleteError } = await supabase
          .from("pos_payments")
          .delete()
          .eq("order_id", orderId)
          .is("bill_id", null);

        if (deleteError) {
          console.error(
            "Error deleting existing pre-bill payments:",
            deleteError,
          );
          // Continue anyway - will try to insert new ones
        }
      }

      // 5. Record payment(s) with order_id but bill_id = NULL
      let paymentRecords: any[] = [];
      let totalAmount = 0;

      if (payments && Array.isArray(payments) && payments.length > 0) {
        // Multiple payment splits (part payment mode)
        console.log(
          `💳 Recording ${payments.length} payment splits as pre-bill payments`,
        );
        paymentRecords = payments.map((paymentSplit: any) => ({
          order_id: orderId,
          bill_id: null, // Pre-bill payment - bill not yet generated
          restaurant_id: order.restaurant_id,
          payment_method: paymentSplit.method || "CASH",
          amount: Number(paymentSplit.amount) || 0,
          customer_paid:
            Number(paymentSplit.customer_paid || paymentSplit.amount) || 0,
          return_to_customer: Math.max(
            0,
            (Number(paymentSplit.customer_paid || paymentSplit.amount) || 0) -
              (Number(paymentSplit.amount) || 0),
          ),
          status: "SUCCESS",
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }));
        totalAmount = payments.reduce(
          (sum: number, p: any) => sum + (Number(p.amount) || 0),
          0,
        );
      } else if (paid_amount || payment_mode) {
        // Single payment (allow saving payment method even with 0 amount)
        const amount = Number(paid_amount) || 0;
        console.log(
          `💵 Recording single pre-bill payment: ${payment_mode || "CASH"} - ₹${amount}`,
        );
        paymentRecords = [
          {
            order_id: orderId,
            bill_id: null,
            restaurant_id: order.restaurant_id,
            payment_method: payment_mode || "CASH",
            amount: amount,
            customer_paid: amount,
            return_to_customer: 0,
            status: "SUCCESS",
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        ];
        totalAmount = amount;
      } else {
        return res.status(400).json({
          success: false,
          error: "No payment data provided",
        });
      }

      // 6. Insert payment records
      const { data: createdPayments, error: paymentsError } = await supabase
        .from("pos_payments")
        .insert(paymentRecords)
        .select();

      if (paymentsError) throw paymentsError;

      console.log(
        `✅ Recorded ${createdPayments?.length || 0} pre-bill payment(s) totaling ₹${totalAmount.toFixed(2)}`,
      );

      // 6. Emit socket event
      io.to(`restaurant:${order.restaurant_id}`).emit(
        "order-payment-recorded",
        {
          orderId,
          totalAmount,
          payments: createdPayments,
        },
      );

      res.json({
        success: true,
        data: {
          orderId,
          payments: createdPayments,
          totalAmount,
        },
        message: `Pre-bill payment recorded: ₹${totalAmount.toFixed(2)}`,
      });
    } catch (error: any) {
      console.error("Error recording pre-bill payment:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  },

  // Mark order as PAID (payment confirmed but not settled)
  // Mark order as PAID (payment confirmed but not settled)
  // Mark order as PAID (payment confirmed but not settled) or UNPAID (revert)
  markAsPaid: async (req: Request, res: Response) => {
    const io: Server = req.app.get("io");
    const { orderId } = req.params;
    const {
      is_unpaid,
      paid_amount,
      payment_mode,
      customer_name,
      customer_phone,
      customer_email,
      customer_address,
      customer_gst,
      is_gst_bill,
    } = req.body;

    try {
      // Revert logic if is_unpaid is true
      if (is_unpaid) {
        const { bill_id } = req.body;
        console.log(
          `💵 Marking order/bill as UNPAID (reverting): Order=${orderId}, Bill=${bill_id || "ALL"}`,
        );

        // Get the order first
        const { data: order, error: orderError } = await supabase
          .from("pos_orders")
          .select("*")
          .eq("id", orderId)
          .single();

        if (orderError) throw orderError;
        if (!order) {
          return res
            .status(404)
            .json({ success: false, error: "Order not found" });
        }

        // Get bill(s) for this order
        let billsQuery = supabase
          .from("pos_bills")
          .select("*")
          .eq("order_id", orderId);

        if (bill_id) {
          billsQuery = billsQuery.eq("id", bill_id);
        }

        const { data: bills, error: billsError } = await billsQuery;

        if (billsError) throw billsError;
        if (!bills || bills.length === 0) {
          return res
            .status(404)
            .json({ success: false, error: "Bill(s) not found" });
        }

        const billIds = bills.map((b) => b.id);

        // 1. Delete all payments associated with these bill(s)
        console.log(`🗑️ Deleting payments for bills: ${billIds.join(", ")}`);
        await supabase.from("pos_payments").delete().in("bill_id", billIds);

        // 2. Revert the bill status
        console.log(
          `📝 Reverting bill status to PENDING/PRINTED for bills: ${billIds.join(", ")}`,
        );
        await supabase
          .from("pos_bills")
          .update({
            payment_status: "PENDING",
            bill_status: "PRINTED",
            paid_amount: 0,
            due_amount: 0, // Will be updated by frontend/sum logic or kept as is
            settled_at: null,
            updated_at: new Date().toISOString(),
          })
          .in("id", billIds);

        // If specific bills were targeted, we need to correct the due_amount to total_amount
        // This is because settled bills had due_amount = 0
        for (const b of bills) {
          await supabase
            .from("pos_bills")
            .update({ due_amount: b.total_amount })
            .eq("id", b.id);
        }

        // 3. Update split_config if it's a split bill
        let updatedConfig = order.split_config;
        if (order.is_split_bill && order.split_config) {
          const billNames = bills.map((b) => b.customer_name);
          updatedConfig = (order.split_config as any[]).map((s) =>
            billNames.includes(s.customer_name)
              ? { ...s, is_paid: false, is_settled: false }
              : s,
          );
        }

        // 4. Revert the order status
        // If it's a split bill and not all are being reverted, check if order should still be 'PAID' or 'COMPLETED'
        let newStatus = "BILLING";
        if (order.is_split_bill && updatedConfig) {
          const anyPaid = updatedConfig.some((s: any) => s.is_paid);
          const allPaid = updatedConfig.every((s: any) => s.is_paid);

          if (allPaid) newStatus = "COMPLETED";
          else if (anyPaid)
            newStatus = "BILLING"; // Keep as billing if some are paid
          else newStatus = "BILLING";
        }

        const { data: updatedOrder, error: updateError } = await supabase
          .from("pos_orders")
          .update({
            status: newStatus,
            split_config: updatedConfig,
            updated_at: new Date().toISOString(),
          })
          .eq("id", orderId)
          .select()
          .single();

        if (updateError) throw updateError;

        io.to(`restaurant:${order.restaurant_id}`).emit(
          "order-updated",
          updatedOrder,
        );
        return res.json({
          success: true,
          data: updatedOrder,
          message: "Order reverted to unpaid status",
        });
      }

      // Standard Mark as Paid logic
      console.log(`💵 Marking order as PAID: ${orderId}`);
      console.time(`⏱️ markAsPaid:${orderId}`);
      const { payments, append_payment } = req.body;

      // Parallelize independent initial queries
      const [orderResult, unsentResult, allBillsResult] = await Promise.all([
        supabase.from("pos_orders").select("*").eq("id", orderId).single(),
        supabase
          .from("pos_order_items")
          .select("*")
          .eq("order_id", orderId)
          .is("kot_number", null)
          .eq("is_cancelled", false),
        supabase
          .from("pos_bills")
          .select("*")
          .eq("order_id", orderId)
          .order("created_at", { ascending: false }),
      ]);

      const { data: order, error: orderError } = orderResult;
      if (orderError) throw orderError;
      if (!order) {
        return res
          .status(404)
          .json({ success: false, error: "Order not found" });
      }

      const { data: unsentItems, error: unsentError } = unsentResult;
      if (unsentError) {
        console.error(
          "Error checking for unsent items in markAsPaid:",
          unsentError,
        );
      }

      if (unsentItems && unsentItems.length > 0) {
        console.log(
          `🍳 Found ${unsentItems.length} unsent items in markAsPaid. Auto-generating KOT...`,
        );

        // Auto-generate KOT for unsent items
        try {
          const userId = req.headers["x-user-id"] as string | undefined;
          await generateKOTForOrderV2(
            orderId,
            order.restaurant_id,
            unsentItems,
            io,
            true, // print KOT
            undefined,
            undefined,
            userId,
          );
          console.log(
            `✅ Auto-generated KOT for ${unsentItems.length} items in markAsPaid`,
          );
        } catch (kotError) {
          console.error(
            "❌ Error auto-generating KOT in markAsPaid:",
            kotError,
          );
        }
      }

      // Get bill for this order - handle multiple bills by selecting PRINTED over SETTLED
      console.log(`🔍 Searching for bill for order: ${orderId}`);

      const { data: allBills, error: allBillsError } = allBillsResult;

      if (allBillsError) {
        console.error("❌ Error querying bills:", allBillsError);
        throw allBillsError;
      }

      console.log(
        `📊 Found ${allBills?.length || 0} bill(s) for order ${orderId}`,
      );
      if (allBills && allBills.length > 0) {
        allBills.forEach((b, i) => {
          console.log(
            `   Bill ${i + 1}: ${b.bill_number} - Status: ${b.bill_status}, Payment: ${b.payment_status}`,
          );
        });
      }

      // Select the appropriate bill: prefer PRINTED bills over SETTLED
      let existingBill = null;
      if (allBills && allBills.length > 0) {
        existingBill =
          allBills.find((b) => b.bill_status === "PRINTED") ||
          allBills.find((b) => b.bill_status !== "SETTLED") ||
          allBills[0];
      }

      if (!existingBill) {
        console.error(`❌ No bill found for order ${orderId}`);
        return res.status(404).json({
          success: false,
          error:
            "Bill not found for this order. Please print the bill first before marking as paid.",
        });
      }

      console.log(
        `✅ Using bill: ${existingBill.bill_number} (Status: ${existingBill.bill_status}, Payment: ${existingBill.payment_status})`,
      );
      if (allBills && allBills.length > 1) {
        console.warn(
          `⚠️ WARNING: Found ${allBills.length} bills for order ${orderId}. Using bill: ${existingBill.bill_number}`,
        );
      }

      // === PRE-BILL PAYMENT LINKING ===
      // Link any existing pre-bill payments (payments with order_id but bill_id = NULL) to this bill
      const { data: preBillPayments } = await supabase
        .from("pos_payments")
        .select("*")
        .eq("order_id", orderId)
        .is("bill_id", null);

      if (preBillPayments && preBillPayments.length > 0) {
        console.log(
          `🔗 markAsPaid: Linking ${preBillPayments.length} pre-bill payment(s) to bill ${existingBill.id}`,
        );
        const { error: linkError } = await supabase
          .from("pos_payments")
          .update({
            bill_id: existingBill.id,
            updated_at: new Date().toISOString(),
          })
          .eq("order_id", orderId)
          .is("bill_id", null);

        if (linkError) {
          console.error(
            "Error linking pre-bill payments in markAsPaid:",
            linkError,
          );
        } else {
          console.log(`✅ Successfully linked pre-bill payments in markAsPaid`);
        }
      }

      // Handle payment splits (part payment)
      if (payments && Array.isArray(payments) && payments.length > 0) {
        console.log(
          `💰 Processing ${payments.length} payment splits for part payment`,
        );
        const appendMode = append_payment === true;

        // Get existing payments if append mode
        let existingTotal = 0;
        if (appendMode) {
          const { data: existingPayments } = await supabase
            .from("pos_payments")
            .select("amount")
            .eq("bill_id", existingBill.id);
          existingTotal =
            existingPayments?.reduce(
              (sum: number, p: any) => sum + (Number(p.amount) || 0),
              0,
            ) || 0;
          console.log(
            `💰 Existing payments total: ₹${existingTotal.toFixed(2)}`,
          );
        } else {
          // Delete existing payments (replace mode)
          console.log(
            `🗑️ Deleting existing payments for bill: ${existingBill.id}`,
          );
          const { error: deleteError } = await supabase
            .from("pos_payments")
            .delete()
            .eq("bill_id", existingBill.id);
          if (deleteError) throw deleteError;
        }

        // Create payment records from splits
        const paymentRecords = payments.map((paymentSplit: any) => ({
          bill_id: existingBill.id,
          restaurant_id: order.restaurant_id,
          payment_method: paymentSplit.method || "CASH",
          amount: Number(paymentSplit.amount) || 0,
          customer_paid:
            Number(paymentSplit.customer_paid || paymentSplit.amount) || 0,
          return_to_customer: Math.max(
            0,
            (Number(paymentSplit.customer_paid || paymentSplit.amount) || 0) -
              (Number(paymentSplit.amount) || 0),
          ),
          status: "SUCCESS",
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }));

        const { error: paymentsError } = await supabase
          .from("pos_payments")
          .insert(paymentRecords);

        if (paymentsError) throw paymentsError;

        // Calculate total paid
        const newPaymentsTotal = payments.reduce(
          (sum: number, p: any) => sum + (Number(p.amount) || 0),
          0,
        );
        const totalPaid = existingTotal + newPaymentsTotal;
        const dueAmount = Math.max(
          0,
          (existingBill.total_amount || 0) - totalPaid,
        );
        const paymentStatus =
          dueAmount === 0 ? "PAID" : totalPaid > 0 ? "PARTIAL" : "PENDING";

        console.log(
          `💰 Total paid: ₹${totalPaid.toFixed(2)}, Due: ₹${dueAmount.toFixed(2)}, Status: ${paymentStatus}`,
        );

        // Update bill
        // Only set is_part_payment: true if it's actually a partial payment (not fully paid)
        const billUpdateData: any = {
          paid_amount: totalPaid,
          due_amount: dueAmount,
          payment_status: paymentStatus,
          is_part_payment: paymentStatus === "PARTIAL",
          updated_at: new Date().toISOString(),
        };

        // Add customer details if provided
        if (customer_name) billUpdateData.customer_name = customer_name;
        if (customer_phone) billUpdateData.customer_phone = customer_phone;
        if (customer_email) billUpdateData.customer_email = customer_email;
        if (customer_address)
          billUpdateData.customer_address = customer_address;
        if (customer_gst !== undefined)
          billUpdateData.customer_gstin = customer_gst;
        if (is_gst_bill !== undefined) billUpdateData.is_gst_bill = is_gst_bill;

        const { error: billUpdateError } = await supabase
          .from("pos_bills")
          .update(billUpdateData)
          .eq("id", existingBill.id);

        if (billUpdateError) throw billUpdateError;

        // Update order status: PAID if fully paid, BILLING if partial payment, otherwise keep current status
        let orderStatus: string;
        if (paymentStatus === "PAID") {
          orderStatus = "PAID";
        } else if (paymentStatus === "PARTIAL") {
          // For partial payments, ensure order status is BILLING (not PAID)
          // This allows the order to be accessed again to pay remaining amount
          orderStatus = "BILLING";
        } else {
          orderStatus = order.status;
        }

        const { data: updatedOrder, error: updateError } = await supabase
          .from("pos_orders")
          .update({
            status: orderStatus,
            updated_at: new Date().toISOString(),
          })
          .eq("id", orderId)
          .select()
          .single();

        if (updateError) throw updateError;

        // Update customer details if provided
        if (
          customer_name ||
          customer_phone ||
          customer_email ||
          customer_address ||
          customer_gst !== undefined ||
          is_gst_bill !== undefined
        ) {
          const orderUpdateData: any = {};
          if (customer_name) orderUpdateData.customer_name = customer_name;
          if (customer_phone) orderUpdateData.customer_phone = customer_phone;
          if (customer_email) orderUpdateData.customer_email = customer_email;
          if (customer_address)
            orderUpdateData.delivery_address = customer_address;
          if (customer_gst !== undefined)
            orderUpdateData.customer_gst = customer_gst;
          if (is_gst_bill !== undefined)
            orderUpdateData.is_gst_bill = is_gst_bill;

          if (Object.keys(orderUpdateData).length > 0) {
            await supabase
              .from("pos_orders")
              .update(orderUpdateData)
              .eq("id", orderId);
          }
        }

        // Handle table status (same logic as single payment)
        if (order.table_id && order.order_type === "DINE_IN") {
          if (paymentStatus === "PAID") {
            await setTableAvailableIfCurrentOrder(io, {
              tableId: order.table_id,
              orderId,
              restaurantId: order.restaurant_id,
              source: "markAsPaid:part-payment",
            });
          }
        }

        io.to(`restaurant:${order.restaurant_id}`).emit(
          "order-updated",
          updatedOrder,
        );
        io.to(`restaurant:${order.restaurant_id}`).emit("bill-paid", {
          orderId,
          tableId: order.table_id,
        });

        console.log(
          `✅ Order ${orderId} marked with part payment - Status: ${paymentStatus}`,
        );

        return res.json({
          success: true,
          data: updatedOrder,
          message:
            paymentStatus === "PAID"
              ? "Order marked as paid"
              : `Partial payment recorded. ₹${dueAmount.toFixed(2)} remaining.`,
        });
      }

      // Single payment logic (existing)
      const finalPaidAmount =
        paid_amount || order.total_amount || existingBill.total_amount;

      // Update order with customer details if provided
      // Build bill update data
      const billUpdateData: any = {
        payment_status: "PAID",
        paid_amount: finalPaidAmount,
        due_amount: Math.max(
          0,
          (existingBill.total_amount || 0) - finalPaidAmount,
        ),
        is_part_payment: false,
        updated_at: new Date().toISOString(),
      };
      if (customer_name) billUpdateData.customer_name = customer_name;
      if (customer_phone) billUpdateData.customer_phone = customer_phone;
      if (customer_email) billUpdateData.customer_email = customer_email;
      if (customer_address) billUpdateData.customer_address = customer_address;
      if (customer_gst !== undefined)
        billUpdateData.customer_gstin = customer_gst;
      if (is_gst_bill !== undefined) billUpdateData.is_gst_bill = is_gst_bill;

      // Parallelize: update bill + update order customer details (different tables)
      const billUpdatePromise = supabase
        .from("pos_bills")
        .update(billUpdateData)
        .eq("id", existingBill.id);

      const customerUpdatePromise =
        customer_name ||
        customer_phone ||
        customer_email ||
        customer_address ||
        customer_gst !== undefined ||
        is_gst_bill !== undefined
          ? (() => {
              const orderUpdateData: any = {};
              if (customer_name) orderUpdateData.customer_name = customer_name;
              if (customer_phone)
                orderUpdateData.customer_phone = customer_phone;
              if (customer_email)
                orderUpdateData.customer_email = customer_email;
              if (customer_address)
                orderUpdateData.delivery_address = customer_address;
              if (customer_gst !== undefined)
                orderUpdateData.customer_gst = customer_gst;
              if (is_gst_bill !== undefined)
                orderUpdateData.is_gst_bill = is_gst_bill;
              if (Object.keys(orderUpdateData).length > 0) {
                return supabase
                  .from("pos_orders")
                  .update(orderUpdateData)
                  .eq("id", orderId);
              }
              return Promise.resolve(null);
            })()
          : Promise.resolve(null);

      const [billUpdateResult] = await Promise.all([
        billUpdatePromise,
        customerUpdatePromise,
      ]);

      if (billUpdateResult.error) {
        console.error("Error updating bill:", billUpdateResult.error);
        throw billUpdateResult.error;
      }

      // Check if payment already exists for this bill
      const { data: existingPayments } = await supabase
        .from("pos_payments")
        .select("*")
        .eq("bill_id", existingBill.id)
        .order("created_at", { ascending: true });

      if (existingPayments && existingPayments.length > 1) {
        console.log(
          `[PAYMENT] markAsPaid(single): consolidating ${existingPayments.length} payment rows for bill: ${existingBill.id}`,
        );

        const { error: deleteExtraPaymentsError } = await supabase
          .from("pos_payments")
          .delete()
          .eq("bill_id", existingBill.id);

        if (deleteExtraPaymentsError) {
          console.error(
            "Error deleting old payment rows before consolidation:",
            deleteExtraPaymentsError,
          );
          throw deleteExtraPaymentsError;
        }

        const singlePaymentMethod =
          payment_mode || existingPayments[0]?.payment_method || "CASH";
        const { error: consolidatedInsertError } = await supabase
          .from("pos_payments")
          .insert({
            bill_id: existingBill.id,
            order_id: orderId,
            restaurant_id: order.restaurant_id,
            payment_method: singlePaymentMethod,
            amount: finalPaidAmount,
            customer_paid: finalPaidAmount,
            return_to_customer: 0,
            status: "SUCCESS",
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          });

        if (consolidatedInsertError) {
          console.error(
            "Error creating consolidated payment:",
            consolidatedInsertError,
          );
          throw consolidatedInsertError;
        }
        console.log(
          `[PAYMENT] Consolidated payment rows to single payment for bill: ${existingBill.id}`,
        );
      } else if (existingPayments && existingPayments.length === 1) {
        // Update existing payment record
        console.log(
          `[PAYMENT] Updating existing payment record for bill: ${existingBill.id}`,
        );
        const existingPayment = existingPayments[0];

        const { error: paymentUpdateError } = await supabase
          .from("pos_payments")
          .update({
            payment_method:
              payment_mode || existingPayment.payment_method || "CASH",
            amount: finalPaidAmount,
            customer_paid: finalPaidAmount,
            return_to_customer: 0,
            status: "SUCCESS",
            updated_at: new Date().toISOString(),
          })
          .eq("id", existingPayment.id);

        if (paymentUpdateError) {
          console.error("Error updating payment:", paymentUpdateError);
          throw paymentUpdateError;
        }
        console.log(`[PAYMENT] Updated payment record: ${existingPayment.id}`);
      } else {
        // Create new payment record
        console.log(
          `[PAYMENT] Creating new payment record for bill: ${existingBill.id}`,
        );
        const { error: paymentCreateError } = await supabase
          .from("pos_payments")
          .insert({
            bill_id: existingBill.id,
            order_id: orderId,
            restaurant_id: order.restaurant_id,
            payment_method: payment_mode || "CASH",
            amount: finalPaidAmount,
            customer_paid: finalPaidAmount,
            return_to_customer: 0,
            status: "SUCCESS",
            created_at: new Date().toISOString(),
          });

        if (paymentCreateError) {
          console.error("Error creating payment:", paymentCreateError);
          throw paymentCreateError;
        }
        console.log(`[PAYMENT] Created new payment record`);
      }

      // Parallelize: update order status + table status (independent operations)
      const orderStatusPromise = supabase
        .from("pos_orders")
        .update({ status: "PAID", updated_at: new Date().toISOString() })
        .eq("id", orderId)
        .select(
          "id, order_number, status, total_amount, table_id, restaurant_id, order_type",
        )
        .single();

      const tableStatusPromise =
        order.table_id && order.order_type === "DINE_IN"
          ? setTableAvailableIfCurrentOrder(io, {
              tableId: order.table_id,
              orderId,
              restaurantId: order.restaurant_id,
              source: "markAsPaid:single-payment",
            })
          : Promise.resolve(null);

      const [orderStatusResult] = await Promise.all([
        orderStatusPromise,
        tableStatusPromise,
      ]);
      const { data: updatedOrder, error: updateError } = orderStatusResult;
      if (updateError) throw updateError;

      // Emit socket event
      io.to(`restaurant:${order.restaurant_id}`).emit(
        "order-updated",
        updatedOrder,
      );
      io.to(`restaurant:${order.restaurant_id}`).emit("bill-paid", {
        orderId,
        tableId: order.table_id,
      });

      console.timeEnd(`⏱️ markAsPaid:${orderId}`);
      console.log(
        `✅ Order ${orderId} marked as PAID - both pos_orders.status and pos_bills.payment_status updated`,
      );

      res.json({
        success: true,
        data: {
          id: updatedOrder.id,
          order_number: updatedOrder.order_number,
          status: updatedOrder.status,
          total_amount: updatedOrder.total_amount,
        },
        message: "Order marked as paid",
      });
    } catch (error: any) {
      console.error("Error marking order as paid:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  },

  // Mark a specific person's split bill as PAID
  markSplitPersonAsPaid: async (req: Request, res: Response) => {
    const io: Server = req.app.get("io");
    const { orderId } = req.params;
    const { split_person_name, paid_amount, payment_mode } = req.body;

    try {
      console.log(
        `💵 Marking split person ${split_person_name} as PAID in order: ${orderId}`,
      );

      if (!split_person_name) {
        return res
          .status(400)
          .json({ success: false, error: "Split person name is required" });
      }

      // 1. Get the order
      const { data: order, error: orderError } = await supabase
        .from("pos_orders")
        .select("*")
        .eq("id", orderId)
        .single();

      if (orderError) throw orderError;
      if (!order)
        return res
          .status(404)
          .json({ success: false, error: "Order not found" });

      // 2. Identify the specific bill for this person
      const { data: splitBill, error: billError } = await supabase
        .from("pos_bills")
        .select("*")
        .eq("order_id", orderId)
        .eq("customer_name", split_person_name)
        .maybeSingle();

      if (billError) throw billError;
      if (!splitBill)
        return res
          .status(404)
          .json({
            success: false,
            error: `Bill for ${split_person_name} not found`,
          });

      const finalPaidAmount = paid_amount || splitBill.total_amount;

      // 3. Update the bill status to PAID
      const { error: billUpdateError } = await supabase
        .from("pos_bills")
        .update({
          payment_status: "PAID",
          paid_amount: finalPaidAmount,
          due_amount: Math.max(0, splitBill.total_amount - finalPaidAmount),
          updated_at: new Date().toISOString(),
        })
        .eq("id", splitBill.id);

      if (billUpdateError) throw billUpdateError;

      // 4. Update the split_config in the order
      const splitConfig = (order.split_config || []) as any[];
      const updatedConfig = splitConfig.map((s) =>
        s.customer_name === split_person_name ? { ...s, is_paid: true } : s,
      );

      // Check payment/finalization states
      const allPaid = updatedConfig.every((s) => s.is_paid === true);
      const allSettled = updatedConfig.every((s) => s.is_settled === true);

      const orderUpdateData: any = {
        split_config: updatedConfig,
        updated_at: new Date().toISOString(),
      };

      // Only move status forward when all splits are fully settled (not just marked paid).
      if (allSettled) {
        orderUpdateData.status = "PAID";
      }

      const { data: updatedOrder, error: updateOrderError } = await supabase
        .from("pos_orders")
        .update(orderUpdateData)
        .eq("id", orderId)
        .select()
        .single();

      if (updateOrderError) throw updateOrderError;

      // 5. Create payment record
      const { error: paymentError } = await supabase
        .from("pos_payments")
        .insert({
          bill_id: splitBill.id,
          order_id: orderId,
          restaurant_id: order.restaurant_id,
          payment_method: payment_mode || "CASH",
          amount: finalPaidAmount,
          customer_paid: finalPaidAmount,
          return_to_customer: 0,
          status: "SUCCESS",
          created_at: new Date().toISOString(),
        });

      if (paymentError) {
        console.error(
          "Error creating payment record for split person:",
          paymentError,
        );
        // We continue as the bill/order are already updated
      }

      // 6. Handle table status only when all splits are settled
      if (allSettled && order.table_id && order.order_type === "DINE_IN") {
        await setTableAvailableIfCurrentOrder(io, {
          tableId: order.table_id,
          orderId,
          restaurantId: order.restaurant_id,
          source: "markSplitPersonAsPaid:all-settled",
        });
      }

      // 7. Emit events
      io.to(`restaurant:${order.restaurant_id}`).emit(
        "order-updated",
        updatedOrder,
      );
      io.to(`restaurant:${order.restaurant_id}`).emit("split-bill-paid", {
        orderId,
        personName: split_person_name,
        billId: splitBill.id,
      });

      console.log(
        `✅ Split person ${split_person_name} marked as PAID in order ${orderId}`,
      );

      res.json({
        success: true,
        data: updatedOrder,
        message: `Split person ${split_person_name} marked as paid`,
      });
    } catch (error: any) {
      console.error("Error marking split person as paid:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  },

  // Settle bill and process payment
  settleBill: async (req: Request, res: Response) => {
    const io: Server = req.app.get("io");
    const { orderId } = req.params;
    const settlementData = req.body;
    const userId = req.headers["x-user-id"] as string;

    try {
      console.log(`💰 Settling bill for order: ${orderId}`);

      // Get the order first
      const { data: order, error: orderError } = await supabase
        .from("pos_orders")
        .select("*")
        .eq("id", orderId)
        .single();

      if (orderError) throw orderError;
      if (!order) {
        return res
          .status(404)
          .json({ success: false, error: "Order not found" });
      }

      // Check for unsent items (items without KOT) and auto-generate KOT
      const { data: unsentItems, error: unsentError } = await supabase
        .from("pos_order_items")
        .select("*")
        .eq("order_id", orderId)
        .is("kot_number", null)
        .eq("is_cancelled", false);

      if (unsentError) {
        console.error("Error checking for unsent items:", unsentError);
      }

      if (unsentItems && unsentItems.length > 0) {
        // console.log(`🍳 Found ${unsentItems.length} unsent items. Auto-generating KOT...`);

        // Auto-generate KOT for unsent items
        try {
          const userId = req.headers["x-user-id"] as string | undefined;
          await generateKOTForOrderV2(
            orderId,
            order.restaurant_id,
            unsentItems,
            io,
            settlementData.print_kot !== false, // Respect print_kot flag
            settlementData.custom_date
              ? new Date(settlementData.custom_date)
              : undefined,
            undefined,
            userId,
          );
        } catch (kotError) {
          console.error("❌ Error auto-generating KOT:", kotError);
          // Continue with settlement even if KOT generation fails
        }
      }

      // Get table number if table_id exists
      let tableNumber = settlementData.table_number;
      if (order.table_id && !tableNumber) {
        const { data: tableData } = await supabase
          .from("restaurant_tables")
          .select("table_number")
          .eq("id", order.table_id)
          .single();
        if (tableData) {
          tableNumber = tableData.table_number;
        }
      }

      // Generate sequential Invoice Number with custom date support
      // If custom_bill_number is provided but no custom_date, use order's created_at
      const customDate = settlementData.custom_date
        ? new Date(settlementData.custom_date)
        : settlementData.custom_bill_number
          ? new Date(order.created_at)
          : new Date();

      // Update order with latest customer details if provided in settlement data
      if (
        settlementData.customer_name ||
        settlementData.customer_phone ||
        settlementData.customer_email ||
        settlementData.customer_gst !== undefined ||
        settlementData.is_gst_bill !== undefined
      ) {
        const orderUpdateData: any = {};
        if (settlementData.customer_name)
          orderUpdateData.customer_name = settlementData.customer_name;
        if (settlementData.customer_phone)
          orderUpdateData.customer_phone = settlementData.customer_phone;
        if (settlementData.customer_email)
          orderUpdateData.customer_email = settlementData.customer_email;
        if (settlementData.customer_gst !== undefined)
          orderUpdateData.customer_gst = settlementData.customer_gst;
        if (settlementData.is_gst_bill !== undefined)
          orderUpdateData.is_gst_bill = settlementData.is_gst_bill;

        if (Object.keys(orderUpdateData).length > 0) {
          await supabase
            .from("pos_orders")
            .update(orderUpdateData)
            .eq("id", order.id);
        }
      }

      // Check if bill already exists for this order/split person - get ALL bills
      let existingBillQuery = supabase
        .from("pos_bills")
        .select("*")
        .eq("order_id", order.id)
        .order("created_at", { ascending: false });

      // For split bills, filter by customer name
      if (order.is_split_bill && settlementData.split_person_name) {
        existingBillQuery = existingBillQuery.eq(
          "customer_name",
          settlementData.split_person_name,
        );
      }

      const { data: allExistingBills } = await existingBillQuery;

      // Select the most recent PRINTED or PENDING bill (not SETTLED)
      const existingBill =
        allExistingBills && allExistingBills.length > 0
          ? allExistingBills.find((b) => b.bill_status === "PRINTED") ||
            allExistingBills.find((b) => b.bill_status !== "SETTLED") ||
            null
          : null;

      if (allExistingBills && allExistingBills.length > 1) {
        console.warn(
          `⚠️ settleBill: Found ${allExistingBills.length} bills for order ${order.id}`,
        );
      }

      // Calculate amounts
      const hasValue = (value: any) =>
        value !== undefined && value !== null && value !== "";
      const toNum = (value: any) => {
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : 0;
      };
      const round2 = (value: number) =>
        Math.round((value + Number.EPSILON) * 100) / 100;

      const isSplitPersonSettlement =
        order.is_split_bill && !!settlementData.split_person_name;
      const splitConfigEntry = isSplitPersonSettlement
        ? order.split_config?.find(
            (s: any) => s.customer_name === settlementData.split_person_name,
          )
        : null;
      const splitRatio = splitConfigEntry
        ? toNum(splitConfigEntry.percentage) / 100
        : 1;

      let splitFallback = {
        subtotal: round2(toNum(order.subtotal) * splitRatio),
        tax_amount: round2(toNum(order.tax_amount) * splitRatio),
        service_charge: round2(toNum(order.service_charge) * splitRatio),
        discount_amount: round2(toNum(order.discount_amount) * splitRatio),
        round_off: round2(toNum(order.round_off) * splitRatio),
        total_amount: round2(toNum(order.total_amount) * splitRatio),
      };
      let splitFallbackTaxBreakdown = (
        Array.isArray(order.tax_breakdown) ? order.tax_breakdown : []
      ).map((tax: any) => ({
        ...tax,
        amount: round2(toNum(tax?.amount) * splitRatio),
      }));
      if (isSplitPersonSettlement) {
        // Recompute from live order data so split settlement/print always reflects latest discount and taxes.
        const { data: orderItemsForTotals, error: orderItemsError } =
          await supabase
            .from("pos_order_items")
            .select(
              "line_total, unit_price, custom_price, quantity, is_cancelled",
            )
            .eq("order_id", order.id);

        if (orderItemsError) throw orderItemsError;

        const { data: restaurantForTotals, error: restaurantForTotalsError } =
          await supabase
            .from("restaurants")
            .select("taxes, rounding_enabled, rounding_method, rounding_to")
            .eq("id", order.restaurant_id)
            .single();

        if (restaurantForTotalsError) throw restaurantForTotalsError;

        const activeOrderItems = (orderItemsForTotals || []).filter(
          (item: any) => !item.is_cancelled,
        );
        const fullOrderSubtotal = round2(
          activeOrderItems.reduce((sum: number, item: any) => {
            const itemLineTotal =
              item.line_total != null && toNum(item.line_total) > 0
                ? toNum(item.line_total)
                : toNum(item.unit_price || item.custom_price) *
                  toNum(item.quantity);
            return sum + itemLineTotal;
          }, 0),
        );
        const fullOrderDiscountAmount = Math.max(
          0,
          round2(toNum(order.discount_amount)),
        );
        const fullOrderServiceCharge = round2(toNum(order.service_charge));
        const discountedAmount = Math.max(
          0,
          fullOrderSubtotal - fullOrderDiscountAmount,
        );

        const orderType = order.order_type || "DINE_IN";
        const orderTypeKey =
          orderType === "DINE_IN"
            ? "dine_in"
            : orderType === "DELIVERY"
              ? "delivery"
              : orderType === "TAKEAWAY"
                ? "pickup"
                : orderType === "PICKUP"
                  ? "pickup"
                  : orderType === "ROOM_SERVICE"
                    ? "dine_in"
                    : orderType === "ONLINE"
                      ? "delivery"
                      : "dine_in";

        const restaurantTaxes = Array.isArray(restaurantForTotals?.taxes)
          ? restaurantForTotals.taxes
          : [];
        const applicableTaxes = restaurantTaxes.filter(
          (tax: any) =>
            tax.is_active !== false &&
            (tax.order_types?.[orderTypeKey] === true || !tax.order_types),
        );

        const fullOrderTaxBreakdown = applicableTaxes.map((tax: any) => {
          const taxRate = toNum(tax.amount);
          let taxAmount = 0;

          if (tax.type === "PERCENTAGE") {
            if (tax.tax_type === "FORWARD") {
              taxAmount = (discountedAmount * taxRate) / 100;
            } else {
              const baseAmount = discountedAmount / (1 + taxRate / 100);
              taxAmount = discountedAmount - baseAmount;
            }
          } else {
            taxAmount = taxRate;
          }

          return {
            id: tax.id,
            title: tax.title,
            type: tax.type,
            tax_type: tax.tax_type,
            rate: taxRate,
            amount: round2(taxAmount),
          };
        });

        const fullOrderTaxAmount = round2(
          fullOrderTaxBreakdown.reduce(
            (sum: number, tax: any) => sum + toNum(tax.amount),
            0,
          ),
        );
        const splitSubtotal = round2(fullOrderSubtotal * splitRatio);
        const splitTaxAmount = round2(fullOrderTaxAmount * splitRatio);
        const splitServiceCharge = round2(fullOrderServiceCharge * splitRatio);
        const splitDiscountAmount = round2(
          fullOrderDiscountAmount * splitRatio,
        );
        const splitTotalBeforeRounding = round2(
          splitSubtotal -
            splitDiscountAmount +
            splitTaxAmount +
            splitServiceCharge,
        );
        let splitTotalAmount = splitTotalBeforeRounding;
        let splitRoundOff = 0;

        if (
          restaurantForTotals?.rounding_enabled &&
          restaurantForTotals.rounding_method !== "NONE"
        ) {
          const roundingTo = toNum(restaurantForTotals.rounding_to) || 1;
          const method = restaurantForTotals.rounding_method || "ROUND_NEAREST";
          let roundedTotal = splitTotalBeforeRounding;

          if (method === "ROUND_UP") {
            roundedTotal =
              Math.ceil(splitTotalBeforeRounding / roundingTo) * roundingTo;
          } else if (method === "ROUND_DOWN") {
            roundedTotal =
              Math.floor(splitTotalBeforeRounding / roundingTo) * roundingTo;
          } else if (method === "ROUND_NEAREST") {
            roundedTotal =
              Math.round(splitTotalBeforeRounding / roundingTo) * roundingTo;
          }

          roundedTotal = round2(roundedTotal);
          splitRoundOff = round2(roundedTotal - splitTotalBeforeRounding);
          splitTotalAmount = roundedTotal;
        }

        splitFallback = {
          subtotal: splitSubtotal,
          tax_amount: splitTaxAmount,
          service_charge: splitServiceCharge,
          discount_amount: splitDiscountAmount,
          round_off: splitRoundOff,
          total_amount: splitTotalAmount,
        };
        splitFallbackTaxBreakdown = fullOrderTaxBreakdown.map((tax: any) => ({
          ...tax,
          amount: round2(toNum(tax?.amount) * splitRatio),
        }));
      }
      const shouldUseFreshSplitValues =
        isSplitPersonSettlement &&
        (!existingBill || existingBill.bill_status !== "SETTLED");

      const taxBreakdown = shouldUseFreshSplitValues
        ? splitFallbackTaxBreakdown
        : hasValue(settlementData.tax_breakdown)
          ? settlementData.tax_breakdown
          : isSplitPersonSettlement
            ? Array.isArray(existingBill?.tax_breakdown) &&
              existingBill.tax_breakdown.length > 0
              ? existingBill.tax_breakdown
              : splitFallbackTaxBreakdown
            : settlementData.tax_breakdown || order.tax_breakdown || [];

      const subtotal = shouldUseFreshSplitValues
        ? splitFallback.subtotal
        : hasValue(settlementData.subtotal)
          ? toNum(settlementData.subtotal)
          : isSplitPersonSettlement
            ? hasValue(existingBill?.subtotal)
              ? toNum(existingBill.subtotal)
              : splitFallback.subtotal
            : toNum(order.subtotal);
      const taxAmount = shouldUseFreshSplitValues
        ? splitFallback.tax_amount
        : hasValue(settlementData.tax_amount)
          ? toNum(settlementData.tax_amount)
          : isSplitPersonSettlement
            ? hasValue(existingBill?.tax_amount)
              ? toNum(existingBill.tax_amount)
              : splitFallback.tax_amount
            : toNum(order.tax_amount);
      const serviceCharge = shouldUseFreshSplitValues
        ? splitFallback.service_charge
        : hasValue(settlementData.service_charge)
          ? toNum(settlementData.service_charge)
          : isSplitPersonSettlement
            ? hasValue(existingBill?.service_charge)
              ? toNum(existingBill.service_charge)
              : splitFallback.service_charge
            : toNum(order.service_charge);
      const discountAmount = shouldUseFreshSplitValues
        ? splitFallback.discount_amount
        : hasValue(settlementData.discount_amount)
          ? toNum(settlementData.discount_amount)
          : isSplitPersonSettlement
            ? hasValue(existingBill?.discount_amount)
              ? toNum(existingBill.discount_amount)
              : splitFallback.discount_amount
            : toNum(order.discount_amount);
      const discountPercentage = shouldUseFreshSplitValues
        ? toNum(order.discount_percentage)
        : hasValue(settlementData.discount_percentage)
          ? toNum(settlementData.discount_percentage)
          : hasValue(existingBill?.discount_percentage)
            ? toNum(existingBill.discount_percentage)
            : toNum(order.discount_percentage);
      const discountReason = shouldUseFreshSplitValues
        ? (order.discount_reason ?? null)
        : (settlementData.discount_reason ??
          existingBill?.discount_reason ??
          order.discount_reason ??
          null);
      const discountCode = shouldUseFreshSplitValues
        ? (order.discount_code ?? null)
        : (settlementData.discount_code ??
          existingBill?.discount_code ??
          order.discount_code ??
          null);
      const roundOff = shouldUseFreshSplitValues
        ? splitFallback.round_off
        : hasValue(settlementData.round_off)
          ? toNum(settlementData.round_off)
          : isSplitPersonSettlement
            ? hasValue(existingBill?.round_off)
              ? toNum(existingBill.round_off)
              : splitFallback.round_off
            : 0;
      const totalAmount = shouldUseFreshSplitValues
        ? splitFallback.total_amount
        : hasValue(settlementData.total_amount)
          ? toNum(settlementData.total_amount)
          : isSplitPersonSettlement
            ? hasValue(existingBill?.total_amount)
              ? toNum(existingBill.total_amount)
              : splitFallback.total_amount
            : toNum(order.total_amount);
      const paidAmount = hasValue(settlementData.paid_amount)
        ? toNum(settlementData.paid_amount)
        : totalAmount;
      const customerPaidAmount = hasValue(settlementData.customer_paid)
        ? toNum(settlementData.customer_paid)
        : paidAmount;
      const changeAmount = Math.max(0, customerPaidAmount - paidAmount);
      const dueAmount = Math.max(0, totalAmount - paidAmount);

      // Determine payment status
      let paymentStatus = "PENDING";
      if (dueAmount === 0) {
        paymentStatus = "PAID";
      } else if (paidAmount > 0) {
        paymentStatus = "PARTIAL";
      }

      let bill: any;
      let billNumber: string = "";

      // 4. Determine Bill Number (Reuse reserved number if available)
      let reservedBillNumber: string | null = null;
      if (order.is_split_bill && settlementData.split_person_name) {
        const personSplit = order.split_config?.find(
          (s: any) => s.customer_name === settlementData.split_person_name,
        );
        if (personSplit?.reserved_bill_number) {
          reservedBillNumber =
            personSplit.reserved_bill_number?.replace(/^BILL-/, "") ||
            personSplit.reserved_bill_number;
        }
      }

      if (existingBill) {
        // Update existing bill instead of creating new one
        billNumber =
          existingBill.bill_number?.replace(/^BILL-/, "") ||
          existingBill.bill_number; // Keep existing bill number (strip BILL- prefix)

        const { data: updatedBill, error: billError } = await supabase
          .from("pos_bills")
          .update({
            customer_name: settlementData.customer_name || order.customer_name,
            customer_phone:
              settlementData.customer_phone || order.customer_phone,
            customer_email:
              settlementData.customer_email || order.customer_email,
            customer_address:
              settlementData.customer_address || order.customer_address,
            customer_gstin: settlementData.customer_gst || order.customer_gst,
            is_gst_bill:
              settlementData.is_gst_bill !== undefined
                ? settlementData.is_gst_bill
                : false,
            table_number: tableNumber,
            subtotal: subtotal,
            discount_amount: discountAmount,
            discount_percentage: discountPercentage,
            discount_reason: discountReason,
            discount_code: discountCode,
            tax_amount: taxAmount,
            tax_breakdown: taxBreakdown,
            cgst_amount: taxBreakdown
              ? taxBreakdown.find(
                  (t: any) => t.title === "CGST" || t.title.includes("Central"),
                )?.amount || 0
              : taxAmount / 2,
            sgst_amount: taxBreakdown
              ? taxBreakdown.find(
                  (t: any) => t.title === "SGST" || t.title.includes("State"),
                )?.amount || 0
              : taxAmount / 2,
            service_charge: taxBreakdown
              ? taxBreakdown.find(
                  (t: any) =>
                    t.title === "Service Charge" || t.title.includes("Service"),
                )?.amount || 0
              : serviceCharge,
            round_off: roundOff,
            total_amount: totalAmount,
            paid_amount: paidAmount,
            due_amount: dueAmount,
            payment_status: paymentStatus,
            bill_status: "SETTLED",
            billed_by: userId || null,
            is_part_payment: paymentStatus === "PARTIAL",
            settled_at: customDate.toISOString(),
            updated_at: customDate.toISOString(),
          })
          .eq("id", existingBill.id)
          .select()
          .single();

        if (billError) throw billError;
        bill = updatedBill;
      } else {
        // Create new bill only if it doesn't exist
        // Use retry logic to handle race conditions with bill number generation
        // Create new bill atomically (generates number AND inserts in single transaction)
        const { data: newBill, error: billError } = (await supabase.rpc(
          "create_bill_atomic",
          {
            p_restaurant_id: order.restaurant_id,
            p_order_id: order.id,
            p_customer_name:
              settlementData.customer_name || order.customer_name,
            p_customer_phone:
              settlementData.customer_phone || order.customer_phone,
            p_customer_email:
              settlementData.customer_email || order.customer_email,
            p_customer_address:
              settlementData.customer_address || order.customer_address,
            p_customer_gstin: settlementData.customer_gst || order.customer_gst,
            p_is_gst_bill:
              settlementData.is_gst_bill !== undefined
                ? settlementData.is_gst_bill
                : false,
            p_table_number: tableNumber,
            p_order_type: order.order_type,
            p_subtotal: subtotal,
            p_discount_amount: discountAmount,
            p_discount_percentage: discountPercentage,
            p_discount_reason: discountReason,
            p_discount_code: discountCode,
            p_tax_amount: taxAmount,
            p_tax_breakdown: taxBreakdown,
            p_cgst_amount: taxBreakdown
              ? taxBreakdown.find(
                  (t: any) => t.title === "CGST" || t.title.includes("Central"),
                )?.amount || 0
              : taxAmount / 2,
            p_sgst_amount: taxBreakdown
              ? taxBreakdown.find(
                  (t: any) => t.title === "SGST" || t.title.includes("State"),
                )?.amount || 0
              : taxAmount / 2,
            p_service_charge: taxBreakdown
              ? taxBreakdown.find(
                  (t: any) =>
                    t.title === "Service Charge" || t.title.includes("Service"),
                )?.amount || 0
              : serviceCharge,
            p_round_off: roundOff,
            p_total_amount: totalAmount,
            p_paid_amount: paidAmount,
            p_due_amount: dueAmount,
            p_payment_status: paymentStatus,
            p_bill_status: "SETTLED",
            p_billed_by: userId || null,
            p_custom_bill_number:
              reservedBillNumber || settlementData.custom_bill_number || null,
            p_is_part_payment: paymentStatus === "PARTIAL",
            p_custom_created_at: customDate.toISOString(),
            p_custom_settled_at: customDate.toISOString(),
          },
        )) as { data: any; error: any };

        if (billError) {
          console.error(
            "❌ [Settlement] Error creating atomic bill:",
            billError,
          );
          throw billError;
        }

        bill = newBill;
        billNumber =
          newBill.bill_number?.replace(/^BILL-/, "") || newBill.bill_number;
      }

      // Ensure bill is assigned
      if (!bill) {
        throw new Error("Bill was not created or updated");
      }

      // === EDIT HISTORY: Track bill generation ===
      // Only track for newly created bills (not updates)
      if (!existingBill) {
        await addEditHistoryEntry(
          orderId,
          "BILL_GENERATED" as any,
          {
            bill_number: bill.bill_number || billNumber,
            total_amount: bill.total_amount || totalAmount,
            description: `Bill ${bill.bill_number || billNumber} generated (Total: ₹${bill.total_amount || totalAmount})`,
          },
          userId,
        ).catch((err) => console.error("Failed to log bill generation:", err));
      }
      // === END EDIT HISTORY ===

      // === PRE-BILL PAYMENT LINKING ===
      // Link any existing pre-bill payments (payments with order_id but bill_id = NULL) to this bill
      const { data: preBillPayments, error: preBillPaymentsError } =
        await supabase
          .from("pos_payments")
          .select("*")
          .eq("order_id", orderId)
          .is("bill_id", null);

      if (preBillPaymentsError) {
        console.error(
          "Error fetching pre-bill payments:",
          preBillPaymentsError,
        );
        // Don't throw - continue with settlement
      }

      if (preBillPayments && preBillPayments.length > 0) {
        const { error: linkError } = await supabase
          .from("pos_payments")
          .update({ bill_id: bill.id, updated_at: customDate.toISOString() })
          .eq("order_id", orderId)
          .is("bill_id", null);

        if (linkError) {
          console.error("Error linking pre-bill payments:", linkError);
          // Don't throw - continue with settlement
        } else {
          console.log(`✅ Successfully linked pre-bill payments to bill`);
        }
      }

      // Handle multiple payments (Part Payment) or single payment
      // Check if payments already exist for this bill
      const { data: existingPayments } = await supabase
        .from("pos_payments")
        .select("*")
        .eq("bill_id", bill.id);

      let payments = [];

      if (
        settlementData.payments &&
        Array.isArray(settlementData.payments) &&
        settlementData.payments.length > 0
      ) {
        // Part Payment: Update or create multiple payment records
        if (existingPayments && existingPayments.length > 0) {
          // Delete existing payments and create new ones (for part payment changes)
          const { error: deleteError } = await supabase
            .from("pos_payments")
            .delete()
            .eq("bill_id", bill.id);

          if (deleteError) throw deleteError;
        }

        const paymentRecords = settlementData.payments.map(
          (paymentSplit: any) => ({
            bill_id: bill.id,
            order_id: orderId,
            restaurant_id: order.restaurant_id,
            payment_method: paymentSplit.method || "CASH",
            amount: paymentSplit.amount || 0,
            customer_paid:
              paymentSplit.customer_paid || paymentSplit.amount || 0,
            return_to_customer: Math.max(
              0,
              (paymentSplit.customer_paid || paymentSplit.amount || 0) -
                (paymentSplit.amount || 0),
            ),
            reference_number: settlementData.reference_number || null,
            status: "SUCCESS",
            created_at: customDate.toISOString(),
            updated_at: customDate.toISOString(),
          }),
        );

        const { data: createdPayments, error: paymentsError } = await supabase
          .from("pos_payments")
          .insert(paymentRecords)
          .select();

        if (paymentsError) throw paymentsError;
        payments = createdPayments || [];
      } else {
        // Single Payment: Update existing or create new payment record
        if (existingPayments && existingPayments.length > 0) {
          // Update existing payment (usually only one for single payment)
          const existingPayment = existingPayments[0];

          const { data: updatedPayment, error: paymentError } = await supabase
            .from("pos_payments")
            .update({
              payment_method: settlementData.payment_mode || "CASH",
              amount: paidAmount,
              customer_paid: customerPaidAmount,
              return_to_customer: customerPaidAmount - paidAmount,
              reference_number: settlementData.reference_number,
              status: "SUCCESS",
              updated_at: customDate.toISOString(),
            })
            .eq("id", existingPayment.id)
            .select()
            .single();

          if (paymentError) throw paymentError;
          payments = [updatedPayment];
        } else {
          // Create new payment record
          const { data: payment, error: paymentError } = await supabase
            .from("pos_payments")
            .insert({
              bill_id: bill.id,
              order_id: orderId,
              restaurant_id: order.restaurant_id,
              payment_method: settlementData.payment_mode || "CASH",
              amount: paidAmount,
              customer_paid: customerPaidAmount,
              return_to_customer: customerPaidAmount - paidAmount,
              reference_number: settlementData.reference_number,
              status: "SUCCESS",
              created_at: customDate.toISOString(),
            })
            .select()
            .single();

          if (paymentError) throw paymentError;
          payments = [payment];
        }
      }

      // Use first payment for backward compatibility in response
      const payment = payments[0];

      // --- SPLIT BILL HANDLING ---
      let all_paid = !order.is_split_bill;
      let remaining_splits = [];
      let updatedSplitConfig = order.split_config;

      if (order.is_split_bill) {
        if (settlementData.split_person_name) {
          const splitConfig = order.split_config || [];
          updatedSplitConfig = splitConfig.map((split: any) => {
            if (split.customer_name === settlementData.split_person_name) {
              return {
                ...split,
                is_paid: true,
                is_settled: true,
                bill_id: bill.id,
              };
            }
            return split;
          });
        }

        // For split orders, completion should be based on settlement state.
        // A split can be paid but not yet settled/finalized.
        const currentConfig = updatedSplitConfig || [];
        remaining_splits = currentConfig.filter((s: any) => !s.is_settled);
        all_paid = currentConfig.length > 0 && remaining_splits.length === 0;
      }

      // Update order status
      const orderUpdateData: any = {
        updated_at: customDate.toISOString(),
      };

      // For per-person split settlements, keep master order totals untouched.
      if (!isSplitPersonSettlement) {
        orderUpdateData.subtotal = subtotal;
        orderUpdateData.tax_amount = taxAmount;
        orderUpdateData.total_amount = totalAmount;
        orderUpdateData.tax_breakdown = taxBreakdown;
        orderUpdateData.discount_amount = discountAmount;
        orderUpdateData.discount_percentage = discountPercentage;
        orderUpdateData.discount_reason = discountReason;
        orderUpdateData.discount_code = discountCode;
        orderUpdateData.round_off = roundOff;
      }

      if (order.is_split_bill) {
        orderUpdateData.split_config = updatedSplitConfig;
      }

      if (all_paid) {
        orderUpdateData.status = "COMPLETED";
        orderUpdateData.completed_at = customDate.toISOString();
      }

      const { data: updatedOrder, error: updateError } = await supabase
        .from("pos_orders")
        .update(orderUpdateData)
        .eq("id", orderId)
        .select()
        .single();

      if (updateError) throw updateError;

      // Update KOT status to SERVED when bill is settled
      const { error: kotUpdateError } = await supabase
        .from("kot_tickets")
        .update({
          status: "SERVED",
          served_at: customDate.toISOString(),
          updated_at: customDate.toISOString(),
        })
        .eq("order_id", orderId)
        .in("status", [
          "PENDING",
          "PRINTED",
          "ACKNOWLEDGED",
          "PREPARING",
          "READY",
        ]);

      if (kotUpdateError) {
        console.error("❌ Error updating KOT status:", kotUpdateError);
        // Don't throw error - settlement should still succeed
      } else {
        console.log(`✅ KOTs marked as SERVED for order: ${orderId}`);
      }

      // If dine-in order, update table status only when settlement is fully complete
      if (order.table_id && order.order_type === "DINE_IN" && all_paid) {
        const canMutate = await canMutateTableForOrder(
          order.table_id,
          orderId,
          "settleBill:table-update",
        );

        if (canMutate) {
          // Check if there's another active order on this table (other than the one we just settled)
          const { data: otherOrders } = await supabase
            .from("pos_orders")
            .select("id, status")
            .eq("table_id", order.table_id)
            .eq("restaurant_id", order.restaurant_id)
            .neq("id", orderId)
            .in("status", ACTIVE_TABLE_ORDER_STATUSES)
            .order("created_at", { ascending: false })
            .limit(1);

          if (otherOrders && otherOrders.length > 0) {
            // There is another active order on this table – keep it occupied
            const newOrder = otherOrders[0];
            await setTableOccupiedToOrderIfCurrentOrder(io, {
              tableId: order.table_id,
              expectedCurrentOrderId: orderId,
              newCurrentOrderId: newOrder.id,
              restaurantId: order.restaurant_id,
              source: "settleBill:handover-active-order",
            });
          } else {
            // No other active orders – table truly becomes available
            await setTableAvailableIfCurrentOrder(io, {
              tableId: order.table_id,
              orderId,
              restaurantId: order.restaurant_id,
              source: "settleBill:all-paid-no-active-order",
            });
          }
        }
      }

      // --- AUTO PRINT BILL LOGIC ---
      // Fetch order items for the bill with proper open item handling
      const { data: fullOrder } = await supabase
        .from("pos_orders")
        .select("*, pos_order_items(*)")
        .eq("id", orderId)
        .single();

      // Transform order items to use custom names/prices for open items
      if (fullOrder && fullOrder.pos_order_items) {
        fullOrder.pos_order_items = fullOrder.pos_order_items.map(
          (item: any) => ({
            ...item,
            // Use custom name if it's an open item, otherwise use original item_name
            item_name:
              item.is_open_item && item.custom_name
                ? item.custom_name
                : item.item_name,
            // Use custom price if it's an open item, otherwise use original unit_price
            unit_price:
              item.is_open_item && item.custom_price
                ? item.custom_price
                : item.unit_price,
          }),
        );
      }

      // Fetch restaurant details
      const { data: restaurant } = await supabase
        .from("restaurants")
        .select("*")
        .eq("id", order.restaurant_id)
        .single();

      // Fetch bill printers - use both default printer and table-assigned printer (if available)
      const billPrinters: any[] = [];
      const printerIds = new Set<string>(); // Track printer IDs to avoid duplicates

      // Always fetch and use default bill printer
      const { data: defaultBillPrinter } = await supabase
        .from("printers")
        .select("*")
        .eq("restaurant_id", order.restaurant_id)
        .eq("is_bill_printer", true)
        .eq("is_default", true)
        .eq("is_active", true)
        .maybeSingle();

      if (defaultBillPrinter) {
        billPrinters.push(defaultBillPrinter);
        printerIds.add(defaultBillPrinter.id);
      }

      // Additionally, check if table has a BILL printer assigned (table-wise assignment)
      if (order.table_id) {
        const tableBillPrinter = await resolvePrinterForTable(
          order.table_id,
          "BILL",
        );
        if (tableBillPrinter && !printerIds.has(tableBillPrinter.id)) {
          billPrinters.push(tableBillPrinter);
          printerIds.add(tableBillPrinter.id);
        }
      }

      // ⚠️ Check if no printers found and printing is requested
      if (billPrinters.length === 0 && settlementData.print_bill !== false) {
        console.warn(`⚠️ No BILL printer found for settlement`);
        io.to(`restaurant:${order.restaurant_id}`).emit("toast", {
          type: "warning",
          message: `⚠️ No BILL printer assigned to this table. Bill will not be printed. Please assign a printer in Table Assignment settings.`,
        });
      }

      // Use the first printer (default) for the main bill payload
      const billPrinter = billPrinters.length > 0 ? billPrinters[0] : null;

      // Fetch default Bill template
      const { data: billTemplate } = await supabase
        .from("print_templates")
        .select("*")
        .eq("restaurant_id", order.restaurant_id)
        .eq("template_type", "BILL") // Changed 'type' to 'template_type'
        .eq("is_default", true)
        .maybeSingle();

      if (billPrinter && fullOrder && settlementData.print_bill !== false) {
        // Lookup cashier name from billed_by user ID
        let cashierName = "Admin";
        if (userId) {
          // userId from header is users.id, so we need to query pos_users by user_id
          const { data: posUser } = await supabase
            .from("pos_users")
            .select("user_id, users(first_name, last_name)")
            .eq("user_id", userId)
            .eq("restaurant_id", order.restaurant_id)
            .maybeSingle();

          if (posUser && posUser.users) {
            const user = posUser.users as any;
            cashierName =
              `${user.first_name || ""} ${user.last_name || ""}`.trim() ||
              "Admin";
          } else {
            // Fallback: query users table directly if not found in pos_users
            const { data: user } = await supabase
              .from("users")
              .select("first_name, last_name")
              .eq("id", userId)
              .maybeSingle();

            if (user) {
              cashierName =
                `${user.first_name || ""} ${user.last_name || ""}`.trim() ||
                "Admin";
            }
          }
        }

        // Group items for printed bill, but keep changed-price lines separate.
        const groupedItemsMap = new Map();
        (fullOrder.pos_order_items || []).forEach((item: any) => {
          if (item.is_cancelled) return; // Skip cancelled items

          const name =
            item.is_open_item && item.custom_name
              ? item.custom_name
              : item.item_name;
          const variantKey = item.variant_id || item.variant_name || "";
          const isOpenItem = item.is_open_item === true;
          const openItemPrice = Number(
            item.custom_price ?? item.unit_price ?? 0,
          );
          const priceChangeReason = String(
            item.price_change_reason || "",
          ).trim();
          const hasExplicitPriceChangeReason = priceChangeReason.length > 0;
          const currentUnitPrice = Number(item.unit_price ?? 0);
          const originalUnitPrice = Number(
            item.original_unit_price ?? item.unit_price ?? 0,
          );
          const hasPriceDifference =
            item.original_unit_price != null &&
            Math.abs(originalUnitPrice - currentUnitPrice) > 0.0001;
          const hasPriceChange =
            hasExplicitPriceChangeReason || hasPriceDifference;
          const priceChangeSignature = hasPriceChange
            ? `PC_${currentUnitPrice.toFixed(2)}_${originalUnitPrice.toFixed(2)}_${priceChangeReason.toLowerCase()}`
            : "BASE";
          const itemKey = isOpenItem
            ? `OPEN_${(name || "").trim().toLowerCase()}_${openItemPrice.toFixed(2)}`
            : item.item_id || (name || "").trim().toLowerCase();
          const key = isOpenItem
            ? `${itemKey}-${variantKey}`
            : `${itemKey}-${variantKey}-${priceChangeSignature}`;

          if (groupedItemsMap.has(key)) {
            const existing = groupedItemsMap.get(key);
            existing.quantity = (existing.quantity || 0) + (item.quantity || 0);
            // Amount is usually quantity * unit_price
            existing.total_price =
              (existing.total_price || 0) +
              (item.total_price || item.quantity * item.unit_price || 0);
          } else {
            groupedItemsMap.set(key, {
              ...item,
              item_name: name,
              total_price:
                item.total_price || item.quantity * item.unit_price || 0,
            });
          }
        });

        // Emit print-bill event for each printer
        billPrinters.forEach((printer: any) => {
          const billPayload = {
            ...bill,
            // Explicitly pass monetary fields to ensure they are available even if RPC returns partial object
            subtotal: bill.subtotal ?? subtotal,
            discount_amount: bill.discount_amount ?? discountAmount,
            discount_percentage: bill.discount_percentage ?? discountPercentage,
            discount_reason: bill.discount_reason ?? discountReason,
            discount_code: bill.discount_code ?? discountCode,
            tax_amount: bill.tax_amount ?? taxAmount,
            tax_breakdown: bill.tax_breakdown ?? taxBreakdown,
            cgst_amount:
              bill.cgst_amount ??
              taxBreakdown?.find(
                (t: any) => t.title === "CGST" || t.title?.includes("Central"),
              )?.amount ??
              taxAmount / 2,
            sgst_amount:
              bill.sgst_amount ??
              taxBreakdown?.find(
                (t: any) => t.title === "SGST" || t.title?.includes("State"),
              )?.amount ??
              taxAmount / 2,
            service_charge: bill.service_charge ?? serviceCharge,
            round_off: bill.round_off ?? roundOff,
            total_amount: bill.total_amount ?? totalAmount,

            items: Array.from(groupedItemsMap.values()),
            printer: printer,
            template: billTemplate,
            restaurant: restaurant,
            table_number: tableNumber, // Ensure table number is passed
            table_id: order.table_id, // Added table_id
            order_type: order.order_type,
            cashier_name: cashierName, // Add cashier name for bill printing
            customer_name: bill.customer_name || order.customer_name,
            customer_phone: bill.customer_phone || order.customer_phone,
            customer_email: bill.customer_email || order.customer_email,
            customer_address: bill.customer_address || order.customer_address,
            customer_gst: bill.customer_gstin || order.customer_gst,
          };

          io.to(`restaurant:${order.restaurant_id}`).emit(
            "print-bill",
            billPayload,
          );
        });

        // Send FCM notification for print-bill (settleBill)
        const fcmSettleTopic = await getFcmCaptainTopic(order.restaurant_id);
        console.log(
          `📡 FCM: Sending settle-bill notification to topic: ${fcmSettleTopic} for bill ${bill.bill_number}`,
        );
        // sendTopicNotification(
        //     fcmSettleTopic,
        //     'Bill Printed',
        //     `Bill #${bill.bill_number} settled for Order #${order.order_number}`,
        //     {
        //         event: 'print-bill',
        //         order_id: order.id,
        //         bill_number: bill.bill_number || '',
        //         restaurant_id: order.restaurant_id,
        //         table_id: order.table_id || '',
        //         order_type: order.order_type || '',
        //         total_amount: String(bill.total_amount || totalAmount),
        //         subtotal: String(bill.subtotal || subtotal),
        //         tax_amount: String(bill.tax_amount || taxAmount),
        //         discount_amount: String(bill.discount_amount || discountAmount),
        //         customer_name: order.customer_name || 'Guest'
        //     }
        // ).catch(err => console.error('FCM error (print-bill settle):', err));
      }
      // -----------------------------

      // Emit socket events
      io.to(`restaurant:${order.restaurant_id}`).emit("bill-settled", {
        order: updatedOrder,
        bill,
        payment, // First payment for backward compatibility
        payments, // All payments array
      });

      // Fetch complete table object for order-settled event
      let tableObject = null;
      if (order.table_id) {
        const { data: tableData } = await supabase
          .from("restaurant_tables")
          .select("*")
          .eq("id", order.table_id)
          .single();
        tableObject = tableData;
      }

      // Emit new order-settled event with complete data
      io.to(`restaurant:${order.restaurant_id}`).emit("order-settled", {
        orderId: orderId,
        billId: bill.id,
        tableId: order.table_id,
        order: updatedOrder,
        table: tableObject,
        bill: bill,
      });

      // Emit KOT status update event
      io.to(`restaurant:${order.restaurant_id}`).emit("kots-served", {
        orderId: orderId,
        status: "SERVED",
      });

      console.log(
        `✅ Bill settled: ${billNumber}, Payment: ${paidAmount}, Change: ${changeAmount}`,
      );

      res.json({
        success: true,
        data: {
          order: updatedOrder,
          bill,
          payment, // First payment for backward compatibility
          payments, // All payments array (for part payments)
          change_amount: changeAmount,
          due_amount: dueAmount,
          all_paid,
          remaining_splits,
        },
      });
    } catch (error: any) {
      console.error("❌ Bill settlement error:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  },

  // Update payment method for a bill
  updatePaymentMethod: async (req: Request, res: Response) => {
    const { orderId } = req.params;
    const { paymentMethod, payments, billId, splitPersonName } = req.body;

    try {
      console.log(`💳 Updating payment method for order: ${orderId}`);

      // Find target bill for this order.
      // Priority: explicit billId -> split person bill -> latest bill
      let billQuery = supabase
        .from("pos_bills")
        .select("*")
        .eq("order_id", orderId);

      if (billId) {
        billQuery = billQuery.eq("id", billId);
      } else if (splitPersonName) {
        billQuery = billQuery.eq("customer_name", splitPersonName);
      } else {
        billQuery = billQuery
          .order("created_at", { ascending: false })
          .limit(1);
      }

      const { data: bill, error: billError } = await billQuery.maybeSingle();

      if (billError) throw billError;
      if (!bill) {
        return res
          .status(404)
          .json({ success: false, error: "Bill not found" });
      }

      if (payments && Array.isArray(payments) && payments.length > 0) {
        // PART PAYMENT UPDATE: Replace existing payments with new splits
        console.log(
          `💰 Updating to Part Payment for bill: ${bill.id} (${payments.length} splits)`,
        );

        // Get old payment methods for history
        const { data: oldPayments } = await supabase
          .from("pos_payments")
          .select("payment_method, amount")
          .eq("bill_id", bill.id);

        const { error: deleteError } = await supabase
          .from("pos_payments")
          .delete()
          .eq("bill_id", bill.id);

        if (deleteError) throw deleteError;

        const paymentRecords = payments.map((p: any) => ({
          bill_id: bill.id,
          order_id: orderId,
          restaurant_id: bill.restaurant_id,
          payment_method: p.method || "CASH",
          amount: p.amount || 0,
          customer_paid: p.customer_paid || p.amount || 0,
          return_to_customer: Math.max(
            0,
            (p.customer_paid || 0) - (p.amount || 0),
          ),
          status: "SUCCESS",
        }));

        const { error: insertError } = await supabase
          .from("pos_payments")
          .insert(paymentRecords);

        if (insertError) throw insertError;

        // Sync bill totals and status
        const totalPaid = payments.reduce(
          (sum: number, p: any) => sum + (p.amount || 0),
          0,
        );
        const dueAmount = Math.max(0, (bill.total_amount || 0) - totalPaid);
        const paymentStatus =
          dueAmount === 0 ? "PAID" : totalPaid > 0 ? "PARTIAL" : "PENDING";

        // Sync bill totals and status
        // Variables already declared above, reuse them or remove redeclaration if logic flow permits
        // Re-calculating for the new payments array
        const newTotalPaid = payments.reduce(
          (sum: number, p: any) => sum + (p.amount || 0),
          0,
        );
        const newDueAmount = Math.max(
          0,
          (bill.total_amount || 0) - newTotalPaid,
        );
        const newPaymentStatus =
          newDueAmount === 0
            ? "PAID"
            : newTotalPaid > 0
              ? "PARTIAL"
              : "PENDING";

        await supabase
          .from("pos_bills")
          .update({
            paid_amount: newTotalPaid,
            due_amount: newDueAmount,
            payment_status: newPaymentStatus,
            is_part_payment: newPaymentStatus === "PARTIAL",
          })
          .eq("id", bill.id);

        // Add to edit history
        const oldMethodsStr =
          oldPayments
            ?.map((p) => `${p.payment_method}: ₹${p.amount}`)
            .join(", ") || "None";
        const newMethodsStr = payments
          .map((p: any) => `${p.method}: ₹${p.amount}`)
          .join(", ");

        await addEditHistoryEntry(orderId, "PAYMENT_METHOD_CHANGED", {
          old_value: oldMethodsStr,
          new_value: newMethodsStr,
          description: `Payment method changed from ${oldMethodsStr} to ${newMethodsStr}`,
        });
      } else if (paymentMethod) {
        // SINGLE METHOD UPDATE: Update all existing payment records to the new method

        // Get existing payment records and old method for history
        const { data: existingBillPayments, error: existingBillPaymentsError } =
          await supabase
            .from("pos_payments")
            .select("id, payment_method, amount, customer_paid")
            .eq("bill_id", bill.id)
            .order("created_at", { ascending: true });

        if (existingBillPaymentsError) throw existingBillPaymentsError;

        const oldPaymentMethod = existingBillPayments?.[0]?.payment_method;

        if (existingBillPayments && existingBillPayments.length > 1) {
          const consolidatedAmount = existingBillPayments.reduce(
            (sum: number, p: any) => sum + (Number(p.amount) || 0),
            0,
          );
          const consolidatedCustomerPaid = existingBillPayments.reduce(
            (sum: number, p: any) =>
              sum + (Number(p.customer_paid) || Number(p.amount) || 0),
            0,
          );

          console.log(
            `[PAYMENT] Consolidating ${existingBillPayments.length} payment rows into single payment for bill: ${bill.id}`,
          );

          const { error: deleteExistingError } = await supabase
            .from("pos_payments")
            .delete()
            .eq("bill_id", bill.id);
          if (deleteExistingError) throw deleteExistingError;

          const { error: consolidatedInsertError } = await supabase
            .from("pos_payments")
            .insert({
              bill_id: bill.id,
              order_id: orderId,
              restaurant_id: bill.restaurant_id,
              payment_method: paymentMethod,
              amount: consolidatedAmount,
              customer_paid: consolidatedCustomerPaid,
              return_to_customer: Math.max(
                0,
                consolidatedCustomerPaid - consolidatedAmount,
              ),
              status: "SUCCESS",
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            });
          if (consolidatedInsertError) throw consolidatedInsertError;
        } else if (existingBillPayments && existingBillPayments.length === 1) {
          const existingPayment = existingBillPayments[0];
          const { error: paymentUpdateError } = await supabase
            .from("pos_payments")
            .update({
              payment_method: paymentMethod,
              updated_at: new Date().toISOString(),
            })
            .eq("id", existingPayment.id);

          if (paymentUpdateError) throw paymentUpdateError;
        } else {
          // If no payment row exists yet for this bill, create one so the new method persists.
          const baseAmount = Number(bill.paid_amount || 0);
          const { error: paymentInsertError } = await supabase
            .from("pos_payments")
            .insert({
              bill_id: bill.id,
              order_id: orderId,
              restaurant_id: bill.restaurant_id,
              payment_method: paymentMethod,
              amount: baseAmount,
              customer_paid: baseAmount,
              return_to_customer: 0,
              status: "SUCCESS",
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            });

          if (paymentInsertError) throw paymentInsertError;
        }

        // Update bill's flag in case we switched from Multi to Single
        const { error: billUpdateError } = await supabase
          .from("pos_bills")
          .update({
            is_part_payment: false,
            updated_at: new Date().toISOString(),
          })
          .eq("id", bill.id);

        if (billUpdateError) throw billUpdateError;

        // Add to edit history only if payment method actually changed
        if (oldPaymentMethod && oldPaymentMethod !== paymentMethod) {
          await addEditHistoryEntry(orderId, "PAYMENT_METHOD_CHANGED", {
            old_payment_method: oldPaymentMethod,
            payment_method: paymentMethod,
            description: `Payment method changed from ${oldPaymentMethod} to ${paymentMethod}`,
          });
        }
      }

      res.status(200).json({
        success: true,
        message: "Payment method updated successfully",
      });
    } catch (error: any) {
      console.error("❌ Update payment method error:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  },

  // Reprint Bill
  reprintBill: async (req: Request, res: Response) => {
    const io: Server = req.app.get("io");
    const { orderId } = req.params;

    try {
      console.log(`🖨️ Reprinting Bill for Order: ${orderId}`);

      // Fetch order with items
      const { data: order, error: orderError } = await supabase
        .from("pos_orders")
        .select("*")
        .eq("id", orderId)
        .maybeSingle();

      if (orderError) {
        console.error("❌ Error fetching order:", orderError);
        throw orderError;
      }

      if (!order) {
        console.error(`❌ Order not found: ${orderId}`);
        return res
          .status(404)
          .json({ success: false, error: "Order not found" });
      }

      // Fetch order items separately
      const { data: orderItems } = await supabase
        .from("pos_order_items")
        .select("*")
        .eq("order_id", orderId);

      // Fetch table info if exists
      let tableNumber = null;
      if (order.table_id) {
        const { data: tableData } = await supabase
          .from("restaurant_tables")
          .select("table_number")
          .eq("id", order.table_id)
          .maybeSingle();
        if (tableData) {
          tableNumber = tableData.table_number;
        }
      }

      // Attach items and table to order
      order.pos_order_items = orderItems || [];
      if (tableNumber) {
        order.restaurant_tables = { table_number: tableNumber };
      }

      // Fetch Bill Record
      const { data: bill, error: billError } = await supabase
        .from("pos_bills")
        .select("*")
        .eq("order_id", orderId)
        .single();

      if (billError || !bill) throw new Error("Bill not found for this order");

      // Fetch bill printers - use both default printer and table-assigned printer (if available)
      const billPrinters: any[] = [];
      const printerIds = new Set<string>(); // Track printer IDs to avoid duplicates

      // Always fetch and use default bill printer
      const { data: defaultBillPrinter } = await supabase
        .from("printers")
        .select("*")
        .eq("restaurant_id", order.restaurant_id)
        .eq("is_bill_printer", true)
        .eq("is_default", true)
        .eq("is_active", true)
        .maybeSingle();

      if (defaultBillPrinter) {
        billPrinters.push(defaultBillPrinter);
        printerIds.add(defaultBillPrinter.id);
        console.log(
          `🖨️ Bill Reprint: Default BILL printer added - ${defaultBillPrinter.name}`,
        );
      }

      // Additionally, check if table has a BILL printer assigned (table-wise assignment)
      if (order.table_id) {
        const tableBillPrinter = await resolvePrinterForTable(
          order.table_id,
          "BILL",
        );
        if (tableBillPrinter && !printerIds.has(tableBillPrinter.id)) {
          billPrinters.push(tableBillPrinter);
          printerIds.add(tableBillPrinter.id);
          console.log(
            `🖨️ Bill Reprint: Table-assigned BILL printer added - ${tableBillPrinter.name}`,
          );
        }
      }

      // ⚠️ Check if no printers found
      if (billPrinters.length === 0) {
        console.warn(`⚠️ No BILL printer found for reprint`);
        io.to(`restaurant:${order.restaurant_id}`).emit("toast", {
          type: "warning",
          message: `⚠️ No BILL printer assigned to this table. Please assign a printer in Table Assignment settings.`,
        });
        return res.status(400).json({
          success: false,
          error: "No BILL printer assigned to this table",
        });
      }

      // Fetch Template
      const { data: billTemplate } = await supabase
        .from("print_templates")
        .select("*")
        .eq("restaurant_id", order.restaurant_id)
        .eq("template_type", "BILL")
        .eq("is_default", true)
        .maybeSingle();

      if (billPrinters.length > 0) {
        // Lookup cashier name from billed_by user ID
        let cashierName = "Admin";
        if (bill.billed_by) {
          const { data: posUser } = await supabase
            .from("pos_users")
            .select("user_id, users(first_name, last_name)")
            .eq("id", bill.billed_by)
            .maybeSingle();

          if (posUser && posUser.users) {
            const user = posUser.users as any;
            cashierName =
              `${user.first_name || ""} ${user.last_name || ""}`.trim() ||
              "Admin";
          }
        }

        // Fetch restaurant details
        const { data: restaurant } = await supabase
          .from("restaurants")
          .select("*")
          .eq("id", order.restaurant_id)
          .single();

        // Emit print-bill event for each printer
        billPrinters.forEach((printer: any) => {
          const billPayload = {
            ...bill,
            items: (order.pos_order_items || []).map((item: any) => ({
              ...item,
              quantity: parseFloat(item.quantity || 0).toFixed(2),
            })),
            printer: printer,
            template: billTemplate,
            restaurant: restaurant,
            restaurant_id: order.restaurant_id,
            table_number: order.restaurant_tables?.table_number,
            table_id: order.table_id, // Added table_id
            order_type: order.order_type,
            cashier_name: cashierName, // Add cashier name for bill printing
            customer_name: bill.customer_name || order.customer_name,
            customer_phone: bill.customer_phone || order.customer_phone,
            customer_email: bill.customer_email || order.customer_email,
            customer_address: bill.customer_address || order.customer_address,
            customer_gst: bill.customer_gstin || order.customer_gst,
          };

          io.to(`restaurant:${order.restaurant_id}`).emit(
            "print-bill",
            billPayload,
          );
          console.log(
            `🖨️ Reprint signal sent to: ${printer.name} (${printer.ip_address})`,
          );
        });

        // Send FCM notification for print-bill (reprint)
        const fcmReprintTopic = await getFcmCaptainTopic(order.restaurant_id);
        console.log(
          `📡 FCM: Sending reprint-bill notification to topic: ${fcmReprintTopic} for bill ${bill.bill_number}`,
        );
        // sendTopicNotification(
        //     fcmReprintTopic,
        //     'Bill Reprinted',
        //     `Bill #${bill.bill_number} reprinted for Order #${order.order_number}`,
        //     {
        //         event: 'print-bill',
        //         order_id: order.id,
        //         bill_number: bill.bill_number || '',
        //         restaurant_id: order.restaurant_id,
        //         table_id: order.table_id || '',
        //         order_type: order.order_type || '',
        //         total_amount: String(bill.total_amount),
        //         customer_name: order.customer_name || 'Guest'
        //     }
        // ).catch(err => console.error('FCM error (print-bill reprint):', err));

        console.log(`✅ Reprint signal sent for bill ${bill.bill_number}`);
        res.json({ success: true, message: "Reprint signal sent" });
      } else {
        throw new Error("No active Bill Printer found");
      }
    } catch (error: any) {
      console.error("❌ Bill reprint error:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  },

  // Cancel/Remove order item (full deletion from order and all KOTs)
  cancelOrderItem: async (req: Request, res: Response) => {
    const io: Server = req.app.get("io");
    const { itemId } = req.params;
    const { reason, cancel_all_matching } = req.body;

    try {
      console.log(
        `🗑️ Removing order item: ${itemId}, cancel_all_matching: ${cancel_all_matching}`,
      );

      if (!reason) {
        return res
          .status(400)
          .json({ success: false, error: "Reason is required" });
      }

      // Get the order item with order details
      const { data: orderItem, error: itemError } = await supabase
        .from("pos_order_items")
        .select(
          "*, pos_orders(restaurant_id, order_number, table_id, subtotal, tax_amount)",
        )
        .eq("id", itemId)
        .single();

      if (itemError || !orderItem) {
        return res
          .status(404)
          .json({ success: false, error: "Order item not found" });
      }

      const orderId = orderItem.order_id;
      const itemName = orderItem.item_name;
      const itemQty = orderItem.quantity;
      let cancelledLineTotal = Number(orderItem.line_total) || 0;
      await logBillSyncSnapshot("cancelOrderItem:before", orderId);

      // Determine which order_item_ids to cancel
      let orderItemIdsToCancel: string[] = [itemId];
      let totalCancelledQty = itemQty;

      if (cancel_all_matching) {
        // Find ALL pos_order_items with the same item_id + variant_id in this order
        let query = supabase
          .from("pos_order_items")
          .select("id, quantity, variant_id, line_total")
          .eq("order_id", orderId)
          .eq("item_id", orderItem.item_id)
          .eq("is_cancelled", false);

        // Match variant_id (handle null case)
        if (orderItem.variant_id) {
          query = query.eq("variant_id", orderItem.variant_id);
        } else {
          query = query.is("variant_id", null);
        }

        // For open items, also match by custom_name and custom_price
        if (orderItem.is_open_item) {
          if (orderItem.custom_name) {
            query = query.eq("custom_name", orderItem.custom_name);
          }
          if (orderItem.custom_price != null) {
            query = query.eq("custom_price", orderItem.custom_price);
          }
        }

        const { data: matchingItems, error: matchError } = await query;

        if (!matchError && matchingItems && matchingItems.length > 0) {
          orderItemIdsToCancel = matchingItems.map((i: any) => i.id);
          totalCancelledQty = matchingItems.reduce(
            (sum: number, i: any) => sum + (Number(i.quantity) || 0),
            0,
          );
          cancelledLineTotal = matchingItems.reduce(
            (sum: number, i: any) => sum + (Number(i.line_total) || 0),
            0,
          );
          console.log(
            `🔍 Found ${orderItemIdsToCancel.length} matching items to cancel for ${itemName} (total qty: ${totalCancelledQty})`,
          );
        }
      }

      // ✅ GUARD: Prevent cancelling the last active item(s) in the order
      const { data: remainingAfterCancel, error: guardError } = await supabase
        .from("pos_order_items")
        .select("id")
        .eq("order_id", orderId)
        .eq("is_cancelled", false)
        .gt("quantity", 0)
        .not("id", "in", `(${orderItemIdsToCancel.join(",")})`);

      if (
        !guardError &&
        (!remainingAfterCancel || remainingAfterCancel.length === 0)
      ) {
        console.log(
          `🛡️ [LAST-ITEM-GUARD] Blocked cancelOrderItem — would leave 0 active items in order ${orderId}`,
        );
        return res.status(400).json({
          success: false,
          error:
            "Cannot cancel the last item in the order. Please add another item before cancelling this one.",
        });
      }

      // 1. Delete the order item(s) from pos_order_items
      const { error: deleteError } = await supabase
        .from("pos_order_items")
        .delete()
        .in("id", orderItemIdsToCancel);

      if (deleteError) throw deleteError;
      console.log(
        `✅ Deleted ${orderItemIdsToCancel.length} item(s) from pos_order_items: ${itemName}`,
      );

      // 2. Find all KOTs for this order (exclude CANCEL type KOTs)
      const { data: kotTickets } = await supabase
        .from("kot_tickets")
        .select("*")
        .eq("order_id", orderId)
        .neq("ticket_type", "CANCEL");

      // 3. Remove matching items from each KOT
      // Use a Set for O(1) lookup of order_item_ids to remove
      const idsToRemove = new Set(orderItemIdsToCancel);

      for (const kot of kotTickets || []) {
        const kotItems = kot.items || [];
        const updatedItems = kotItems.filter(
          (item: any) => !idsToRemove.has(item.order_item_id),
        );

        if (updatedItems.length === 0) {
          // KOT is now empty - delete it
          console.log(`🗑️ Deleting empty KOT: ${kot.kot_number}`);
          await supabase.from("kot_tickets").delete().eq("id", kot.id);
        } else if (updatedItems.length < kotItems.length) {
          // KOT still has items - update it
          const newTotal = updatedItems.reduce(
            (sum: number, i: any) => sum + (Number(i.quantity) || 0),
            0,
          );
          console.log(
            `✏️ Updating KOT ${kot.kot_number}: removed ${kotItems.length - updatedItems.length} item(s), ${updatedItems.length} items remaining`,
          );
          await supabase
            .from("kot_tickets")
            .update({
              items: updatedItems,
              total_items: newTotal,
            })
            .eq("id", kot.id);
        }
      }

      // 4. Recalculate order totals after removing items
      try {
        const { data: remainingItems } = await supabase
          .from("pos_order_items")
          .select("line_total, tax_amount, total_amount")
          .eq("order_id", orderId)
          .eq("is_cancelled", false)
          .gt("quantity", 0);

        const newSubtotal =
          remainingItems?.reduce(
            (sum: number, i: any) => sum + (i.line_total || 0),
            0,
          ) || 0;
        let newTaxAmount =
          remainingItems?.reduce(
            (sum: number, i: any) => sum + (i.tax_amount || 0),
            0,
          ) || 0;
        const orderSubtotalBeforeCancel =
          Number(orderItem.pos_orders?.subtotal) || 0;
        const orderTaxBeforeCancel =
          Number(orderItem.pos_orders?.tax_amount) || 0;

        // Simple proportional tax reduction for cancelled item(s).
        if (
          orderSubtotalBeforeCancel > 0 &&
          orderTaxBeforeCancel > 0 &&
          cancelledLineTotal > 0
        ) {
          const cancelledTaxShare =
            (orderTaxBeforeCancel * cancelledLineTotal) /
            orderSubtotalBeforeCancel;
          newTaxAmount = Math.max(0, orderTaxBeforeCancel - cancelledTaxShare);
        }

        const newTotalAmount = newSubtotal + newTaxAmount;
        const now = new Date().toISOString();
        const hasActiveItems = (remainingItems?.length || 0) > 0;

        if (!hasActiveItems || newTotalAmount <= 0) {
          await resetBillsForCancelledOrder(orderId, now);

          if (orderItem.pos_orders?.table_id) {
            await setTableAvailableIfCurrentOrder(io, {
              tableId: orderItem.pos_orders.table_id,
              orderId,
              restaurantId: orderItem.pos_orders.restaurant_id,
              source: "cancelOrderItem:order-empty",
            });
          }

          const { data: cancelledOrderSnapshot } = await supabase
            .from("pos_orders")
            .select("id, status, updated_at")
            .eq("id", orderId)
            .single();

          const { data: cancelledBillsSnapshot } = await supabase
            .from("pos_bills")
            .select(
              "id, bill_number, bill_status, payment_status, subtotal, tax_amount, tax_breakdown, total_amount, paid_amount, due_amount",
            )
            .eq("order_id", orderId);

          console.log("[CANCEL-VERIFY] cancelOrderItem cancellation applied", {
            orderId,
            order: cancelledOrderSnapshot || null,
            bills: cancelledBillsSnapshot || [],
          });
        } else {
          await supabase
            .from("pos_orders")
            .update({
              subtotal: newSubtotal,
              tax_amount: newTaxAmount,
              total_amount: newTotalAmount,
              updated_at: now,
            })
            .eq("id", orderId);

          console.log(
            `Recalculated order totals: subtotal=${newSubtotal}, total=${newTotalAmount}`,
          );
        }
      } catch (recalcError) {
        console.error("⚠️ Failed to recalculate order totals:", recalcError);
      }

      console.log(
        `✅ Order item(s) removed: ${itemName} x${totalCancelledQty} (${orderItemIdsToCancel.length} rows)`,
      );

      await logBillSyncSnapshot("cancelOrderItem:after", orderId);
      res.json({
        success: true,
        data: {
          removedItemIds: orderItemIdsToCancel,
          removedItemId: itemId, // backward compatibility
          itemName,
          quantity: totalCancelledQty,
        },
      });
    } catch (error: any) {
      console.error("❌ Remove order item error:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  },

  // Get Bill PDF
  getBillPDF: async (req: Request, res: Response) => {
    const { orderId } = req.params;
    const splitPersonName = parseOptionalQueryParam(
      req.query.split_person_name,
    );
    const billId = parseOptionalQueryParam(req.query.bill_id);

    try {
      console.log(`Generating Bill PDF for Order: ${orderId}`);

      const { order, restaurant, billData } = await buildBillPdfPayload(
        orderId,
        {
          splitPersonName,
          billId,
        },
      );

      const pdfBuffer = await generateBillPDF(billData, restaurant);

      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `inline; filename="Bill_${billData.bill_number || billData.invoice_number || order.order_number}.pdf"`,
      );
      res.send(pdfBuffer);
    } catch (error: any) {
      console.error("Bill PDF generation error:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  },

  // Download Bill PDF (Attachment)
  downloadBillPDF: async (req: Request, res: Response) => {
    const { orderId } = req.params;
    const splitPersonName = parseOptionalQueryParam(
      req.query.split_person_name,
    );
    const billId = parseOptionalQueryParam(req.query.bill_id);

    try {
      console.log(`Downloading Bill PDF for Order: ${orderId}`);

      const { order, restaurant, billData } = await buildBillPdfPayload(
        orderId,
        {
          splitPersonName,
          billId,
        },
      );

      const pdfBuffer = await generateBillPDF(billData, restaurant);

      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="Bill_${billData.bill_number || billData.invoice_number || order.order_number}.pdf"`,
      );
      res.send(pdfBuffer);
    } catch (error: any) {
      console.error("Bill PDF download error:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  },

  // Reduce order item quantity (partial cancellation)
  reduceOrderItemQuantity: async (req: Request, res: Response) => {
    const io: Server = req.app.get("io");
    const { itemId } = req.params;
    const { new_quantity, reason, notes, cancelled_by } = req.body;

    try {
      console.log(
        `📉 Reducing order item quantity: ${itemId} to ${new_quantity}`,
      );

      if (!reason) {
        return res
          .status(400)
          .json({ success: false, error: "Cancel reason is required" });
      }

      if (typeof new_quantity !== "number" || new_quantity < 0) {
        return res
          .status(400)
          .json({ success: false, error: "Invalid new quantity" });
      }

      // Get the order item
      const { data: orderItem, error: itemError } = await supabase
        .from("pos_order_items")
        .select("*, pos_orders(restaurant_id, order_number, table_id)")
        .eq("id", itemId)
        .single();

      if (itemError || !orderItem) {
        return res
          .status(404)
          .json({ success: false, error: "Order item not found" });
      }

      const currentQty = orderItem.quantity;
      const cancelledQty = orderItem.cancelled_quantity || 0;
      const effectiveQty = currentQty - cancelledQty;

      if (new_quantity >= effectiveQty) {
        return res.status(400).json({
          success: false,
          error: "New quantity must be less than current quantity",
        });
      }

      const quantityToCancel = effectiveQty - new_quantity;
      const restaurantId = orderItem.pos_orders.restaurant_id;
      const orderId = orderItem.order_id;
      await logBillSyncSnapshot("reduceOrderItemQuantity:before", orderId);

      // Get table number if exists
      let tableNumber = null;
      if (orderItem.pos_orders.table_id) {
        const { data: tableData } = await supabase
          .from("restaurant_tables")
          .select("table_number")
          .eq("id", orderItem.pos_orders.table_id)
          .single();
        if (tableData) tableNumber = tableData.table_number;
      }

      // Update quantity (keep original, track cancelled)
      const newCancelledQty = cancelledQty + quantityToCancel;
      const isFullyCancelled = new_quantity === 0;

      const { data: updatedItem, error: updateError } = await supabase
        .from("pos_order_items")
        .update({
          cancelled_quantity: newCancelledQty,
          is_cancelled: isFullyCancelled,
          cancel_reason: reason,
          cancel_notes: notes || null,
          cancelled_at: new Date().toISOString(),
          cancelled_by: cancelled_by || null,
        })
        .eq("id", itemId)
        .select()
        .single();

      if (updateError) throw updateError;

      // Generate cancel KOT number
      const cancelKOTNumber = await generateCancelKOTNumber(restaurantId);

      // Create Cancel KOT ticket for the reduced quantity
      const cancelItems = [
        {
          item_id: orderItem.item_id,
          item_name: orderItem.item_name,
          variant_name: orderItem.variant_name,
          quantity: quantityToCancel, // Only the cancelled amount
          instructions: orderItem.instructions,
          addons: orderItem.addons || [],
        },
      ];

      const { data: cancelKOT, error: kotError } = await supabase
        .from("kot_tickets")
        .insert({
          restaurant_id: restaurantId,
          order_id: orderId,
          department_id: orderItem.department_id || "unknown",
          kot_number: cancelKOTNumber,
          ticket_type: "CANCEL",
          table_number: tableNumber,
          items: cancelItems,
          total_items: quantityToCancel,
          cancel_reason: reason,
          cancel_notes: notes || null,
          cancelled_by: cancelled_by || null,
          status: "PENDING",
        })
        .select()
        .single();

      if (kotError) {
        console.error("Error creating cancel KOT:", kotError);
      }

      // Fetch printer for this department
      const { data: deptPrinter } = await supabase
        .from("department_printers")
        .select("printer_id, printers(*)")
        .eq("department_id", orderItem.department_id || "unknown")
        .maybeSingle();

      // Fetch restaurant details for print agent
      const { data: restaurant } = await supabase
        .from("restaurants")
        .select("*")
        .eq("id", restaurantId)
        .single();

      // Fetch KOT template
      const { data: template } = await supabase
        .from("print_templates")
        .select("*")
        .eq("restaurant_id", restaurantId)
        .eq("template_type", "KOT")
        .eq("is_default", true)
        .maybeSingle();

      // Attach template, restaurant, and printer info
      if (cancelKOT) {
        if (template) cancelKOT.template = template;
        if (restaurant) cancelKOT.restaurant = restaurant;
        if (deptPrinter?.printers) cancelKOT.printers = deptPrinter.printers;

        // Emit cancel-kot event for printing
        console.log(`📤 Emitting 'cancel-kot' event for ${cancelKOTNumber}`);
        io.to(`restaurant:${restaurantId}`).emit("cancel-kot", cancelKOT);
      }

      // Transform response
      const transformedItem = {
        ...updatedItem,
        notes: updatedItem.instructions,
        effective_quantity:
          updatedItem.quantity - updatedItem.cancelled_quantity,
      };

      // Add to edit history
      await addEditHistoryEntry(
        orderId,
        "QUANTITY_REDUCED",
        {
          item_name: orderItem.item_name,
          variant_name: orderItem.variant_name || undefined,
          old_quantity: effectiveQty,
          new_quantity: new_quantity,
          cancelled_quantity: quantityToCancel,
          cancel_reason: reason,
          description: `Reduced ${orderItem.item_name}${orderItem.variant_name ? ` (${orderItem.variant_name})` : ""} from ${effectiveQty} to ${new_quantity} - ${reason}`,
        },
        cancelled_by,
      );

      console.log(
        `✅ Order item quantity reduced: ${orderItem.item_name} from ${effectiveQty} to ${new_quantity}`,
      );
      await logBillSyncSnapshot("reduceOrderItemQuantity:after", orderId);

      res.json({
        success: true,
        data: {
          updatedItem: transformedItem,
          cancelledQuantity: quantityToCancel,
          cancelKOT: cancelKOT,
        },
      });
    } catch (error: any) {
      console.error("❌ Reduce quantity error:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  },

  // Get cancel reasons for a restaurant
  getCancelReasons: async (req: Request, res: Response) => {
    const { restaurantId } = req.params;

    try {
      const { data: reasons, error } = await supabase
        .from("cancel_reasons")
        .select("*")
        .eq("restaurant_id", restaurantId)
        .eq("is_active", true)
        .order("display_order", { ascending: true });

      if (error) throw error;

      // If no custom reasons, return defaults
      if (!reasons || reasons.length === 0) {
        const defaultReasons = [
          {
            id: "1",
            reason_text: "Customer changed mind",
            reason_type: "CUSTOMER",
          },
          {
            id: "2",
            reason_text: "Item not available",
            reason_type: "KITCHEN",
          },
          {
            id: "3",
            reason_text: "Wrong item ordered",
            reason_type: "CUSTOMER",
          },
          { id: "4", reason_text: "Long wait time", reason_type: "CUSTOMER" },
          { id: "5", reason_text: "Quality issue", reason_type: "KITCHEN" },
          { id: "6", reason_text: "Duplicate order", reason_type: "SYSTEM" },
          { id: "7", reason_text: "Customer left", reason_type: "CUSTOMER" },
          { id: "99", reason_text: "Other", reason_type: "GENERAL" },
        ];
        return res.json({ success: true, data: defaultReasons });
      }

      res.json({ success: true, data: reasons });
    } catch (error: any) {
      console.error("Error fetching cancel reasons:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  },

  // Add new items to existing order (for subsequent KOTs)
  // Also allows updating order details (discount, customer info, etc.) without adding items
  addItemsToOrder: async (req: Request, res: Response) => {
    const io: Server = req.app.get("io");
    const { orderId } = req.params;
    const {
      items,
      generate_kot = true,
      print_kot = true,
      kot_comment,
      tax_amount,
      tax_breakdown,
      table_id,
    } = req.body;
    const incomingItems = Array.isArray(items) ? items : [];

    try {
      // ============================================
      // TABLE STATUS VALIDATION
      // ============================================
      if (table_id) {
        const { data: table } = await supabase
          .from("restaurant_tables")
          .select("status, current_order_id")
          .eq("id", table_id)
          .single();

        if (table) {
          if (table.status === "AVAILABLE") {
            return res.status(400).json({
              success: false,
              message:
                "Table is currently available. Please create a new order first.",
            });
          }

          if (
            table.status === "OCCUPIED" &&
            table.current_order_id !== orderId
          ) {
            return res.status(400).json({
              success: false,
              message:
                "This table has a different active order. Please use the correct order.",
            });
          }
        }
      }

      // Check if this is just an update request (no items but has discount/customer info)
      const hasItems = incomingItems.length > 0;
      const hasDiscountUpdate =
        req.body.discount_amount !== undefined ||
        req.body.discount_reason !== undefined ||
        req.body.discount_code !== undefined;
      const hasCustomerUpdate =
        req.body.customer_name !== undefined ||
        req.body.customer_phone !== undefined ||
        req.body.customer_email !== undefined ||
        req.body.customer_address !== undefined ||
        req.body.customer_gst !== undefined ||
        req.body.is_gst_bill !== undefined ||
        req.body.number_of_person !== undefined ||
        req.body.captain_id !== undefined ||
        req.body.notes !== undefined ||
        req.body.split_person_name !== undefined;
      const isUpdateOnly =
        !hasItems && (hasDiscountUpdate || hasCustomerUpdate);

      if (!hasItems && !isUpdateOnly) {
        return res
          .status(400)
          .json({ success: false, error: "No items or update data provided" });
      }

      // Get the existing order
      const { data: order, error: orderError } = await supabase
        .from("pos_orders")
        .select("*")
        .eq("id", orderId)
        .single();

      if (orderError || !order) {
        return res
          .status(404)
          .json({ success: false, error: "Order not found" });
      }

      if (order.status === "COMPLETED" || order.status === "CANCELLED") {
        return res
          .status(400)
          .json({
            success: false,
            error: "Cannot add items to completed/cancelled order",
          });
      }
      await logBillSyncSnapshot("addItemsToOrder:before", orderId);

      // Fetch restaurant details for tax and rounding configuration
      const { data: restaurant } = await supabase
        .from("restaurants")
        .select("taxes, rounding_enabled, rounding_method, rounding_to")
        .eq("id", order.restaurant_id)
        .single();

      // Calculate tax for new items proportionally
      const globalTaxAmount = tax_amount || 0;
      const newItemsSubtotal = incomingItems.reduce(
        (sum: number, item: any) =>
          sum + (item.unit_price || item.base_price) * item.quantity,
        0,
      );

      // Fetch menu items with their department information to get valid department_id
      const itemIds = incomingItems
        .filter((item: any) => item.item_id && !item.is_open_item)
        .map((item: any) => item.item_id);

      let validDepartmentMap: Record<string, string | null> = {};

      if (itemIds.length > 0) {
        // Get menu items with their departments from menu_item_departments junction table
        const { data: menuItemsWithDepts } = await supabase
          .from("menu_items")
          .select(
            `
                        id,
                        department_id,
                        menu_item_departments (
                            department_id
                        )
                    `,
          )
          .in("id", itemIds);

        if (menuItemsWithDepts) {
          menuItemsWithDepts.forEach((menuItem: any) => {
            // Use first department from menu_item_departments, or fallback to legacy department_id
            const deptIds = menuItem.menu_item_departments || [];
            const validDeptId =
              deptIds.length > 0
                ? deptIds[0].department_id
                : menuItem.department_id && menuItem.department_id.trim() !== ""
                  ? menuItem.department_id
                  : null;

            // Validate department exists
            if (validDeptId) {
              validDepartmentMap[menuItem.id] = validDeptId;
            } else {
              validDepartmentMap[menuItem.id] = null;
            }
          });
        }
      }

      // Prepare new order items (only if items are provided)
      let newItems: any[] = [];
      let kotTickets: any[] = [];

      if (hasItems) {
        const customDate = req.body.custom_date
          ? new Date(req.body.custom_date)
          : undefined;
        const orderItems = incomingItems.map((item: any) => {
          const itemUnitPrice = parseFloat(
            item.unit_price || item.base_price || 0,
          );
          const lineTotal =
            item.line_total != null && parseFloat(item.line_total) > 0
              ? parseFloat(item.line_total)
              : itemUnitPrice * parseFloat(item.quantity || 0) || 0;
          const itemProportion =
            newItemsSubtotal > 0 ? lineTotal / newItemsSubtotal : 0;
          const itemTax = globalTaxAmount * itemProportion;

          // Get valid department_id from map, or use null for open items
          const validDepartmentId = item.is_open_item
            ? null
            : validDepartmentMap[item.item_id] || null;

          return {
            order_id: orderId,
            item_id: item.item_id,
            variant_id: item.variant_id || null,
            department_id: validDepartmentId,
            item_name: item.item_name,
            variant_name: item.variant_name,
            quantity: item.quantity,
            unit_price: item.unit_price || item.base_price,
            line_total: lineTotal,
            tax_amount: itemTax,
            total_amount: lineTotal + itemTax,
            addons: item.addons || [],
            instructions: item.notes,
            is_open_item: item.is_open_item || false,
            custom_name: item.is_open_item ? item.item_name : null,
            custom_price: item.is_open_item
              ? item.unit_price || item.base_price
              : null,
            price_change_reason: item.price_change_reason || null,
            original_unit_price:
              item.original_unit_price != null
                ? item.original_unit_price
                : null,
            ...(customDate && { created_at: customDate.toISOString() }),
          };
        });

        // Insert new items
        const { data: insertedItems, error: itemsError } = await supabase
          .from("pos_order_items")
          .insert(orderItems)
          .select();

        if (itemsError) throw itemsError;
        newItems = insertedItems || [];

        // Generate KOT for new items only
        if (generate_kot && newItems.length > 0) {
          const userId = req.headers["x-user-id"] as string | undefined;
          const customDate = req.body.custom_date
            ? new Date(req.body.custom_date)
            : undefined;
          const kotComment = kot_comment || undefined;
          kotTickets = await generateKOTForOrderV2(
            orderId,
            order.restaurant_id,
            newItems,
            io,
            print_kot,
            customDate,
            kotComment,
            userId,
          );
        }
      } else {
        console.log(
          "ℹ️ No items to add - this is an update-only request (discount/customer info)",
        );
      }

      // Recalculate order totals based on ALL current items
      const { data: allItems } = await supabase
        .from("pos_order_items")
        .select("*")
        .eq("order_id", orderId)
        .eq("is_cancelled", false);

      const calculatedSubtotal = (allItems || []).reduce(
        (sum: number, item: any) => sum + (item.line_total || 0),
        0,
      );

      // Determine final discount amount first as tax depends on it
      let finalDiscountAmount =
        req.body.discount_amount != null
          ? req.body.discount_amount
          : order.discount_amount || 0;

      // Validate discount doesn't exceed subtotal
      if (finalDiscountAmount > calculatedSubtotal) {
        console.warn(
          `⚠️ Discount amount (${finalDiscountAmount}) exceeds subtotal (${calculatedSubtotal}), capping to subtotal`,
        );
        finalDiscountAmount = calculatedSubtotal;
      }

      // Recalculate tax based on subtotal - discount
      const taxableAmount = Math.max(
        0,
        calculatedSubtotal - finalDiscountAmount,
      );
      let calculatedTaxAmount = 0;
      let recalculatedTaxBreakdown: any[] = [];

      if (restaurant?.taxes && Array.isArray(restaurant.taxes)) {
        for (const tax of restaurant.taxes.filter((t: any) => t.is_active)) {
          let taxAmount = 0;
          if (tax.type === "PERCENTAGE") {
            if (tax.tax_type === "FORWARD") {
              taxAmount = (taxableAmount * tax.amount) / 100;
            } else {
              // Backward tax: amount is included in taxable amount
              const baseAmount = taxableAmount / (1 + tax.amount / 100);
              taxAmount = taxableAmount - baseAmount;
            }
          } else {
            taxAmount = tax.amount;
          }
          calculatedTaxAmount += taxAmount;
          recalculatedTaxBreakdown.push({
            ...tax,
            rate: tax.amount,
            amount: parseFloat(taxAmount.toFixed(2)),
          });
        }
      } else {
        // Fallback to summing if no restaurant taxes found (legacy behavior)
        calculatedTaxAmount = (allItems || []).reduce(
          (sum: number, item: any) => sum + (item.tax_amount || 0),
          0,
        );
        recalculatedTaxBreakdown = order.tax_breakdown || [];
      }

      calculatedTaxAmount = parseFloat(calculatedTaxAmount.toFixed(2));

      const finalServiceCharge = order.service_charge || 0;
      let finalTotalAmount =
        calculatedSubtotal +
        calculatedTaxAmount +
        finalServiceCharge -
        finalDiscountAmount;
      let finalRoundOff = 0;

      // Apply rounding if enabled
      if (
        restaurant?.rounding_enabled &&
        restaurant.rounding_method !== "NONE"
      ) {
        const roundingTo = restaurant.rounding_to || 1;
        const method = restaurant.rounding_method || "ROUND_NEAREST";

        let roundedTotal: number;
        if (method === "ROUND_UP") {
          roundedTotal = Math.ceil(finalTotalAmount / roundingTo) * roundingTo;
        } else if (method === "ROUND_DOWN") {
          roundedTotal = Math.floor(finalTotalAmount / roundingTo) * roundingTo;
        } else if (method === "ROUND_NEAREST") {
          roundedTotal = Math.round(finalTotalAmount / roundingTo) * roundingTo;
        } else {
          roundedTotal = finalTotalAmount;
        }

        finalRoundOff = parseFloat(
          (roundedTotal - finalTotalAmount).toFixed(2),
        );
        finalTotalAmount = roundedTotal;
      }

      // Prepare update object
      const updateData: any = {
        subtotal: calculatedSubtotal,
        tax_amount: calculatedTaxAmount,
        tax_breakdown: recalculatedTaxBreakdown,
        cgst_amount:
          recalculatedTaxBreakdown.find(
            (t: any) => t.title === "CGST" || t.title.includes("Central"),
          )?.amount || calculatedTaxAmount / 2,
        sgst_amount:
          recalculatedTaxBreakdown.find(
            (t: any) => t.title === "SGST" || t.title.includes("State"),
          )?.amount || calculatedTaxAmount / 2,
        total_amount: finalTotalAmount,
        discount_amount: finalDiscountAmount,
        round_off: finalRoundOff,
      };

      // Add discount details to update if provided (handle both undefined and null)
      if (req.body.discount_percentage !== undefined) {
        updateData.discount_percentage = req.body.discount_percentage;
      }
      if (req.body.discount_reason !== undefined) {
        updateData.discount_reason = req.body.discount_reason;
      }
      if (req.body.discount_code !== undefined) {
        updateData.discount_code = req.body.discount_code;
      }

      // Add customer details only when they carry meaningful values.
      // This prevents mobile add-items/KOT calls from erasing existing customer data
      // by sending empty strings/null.
      const hasText = (value: any) =>
        typeof value === "string" && value.trim().length > 0;
      const hasOwn = (key: string) =>
        Object.prototype.hasOwnProperty.call(req.body, key);
      const toNullableText = (value: any) =>
        hasText(value) ? value.trim() : null;
      const clearCustomerFields = req.body.clear_customer_fields === true;

      const splitPersonName = hasText(req.body.split_person_name)
        ? req.body.split_person_name.trim()
        : null;
      const isSplitPersonProfileUpdate = !!(
        order.is_split_bill && splitPersonName
      );
      const shouldApplyOrderLevelCustomerUpdate = !isSplitPersonProfileUpdate;

      if (shouldApplyOrderLevelCustomerUpdate) {
        if (hasText(req.body.customer_name))
          updateData.customer_name = req.body.customer_name.trim();
        else if (clearCustomerFields && req.body.customer_name === null)
          updateData.customer_name = null;

        if (hasText(req.body.customer_phone))
          updateData.customer_phone = req.body.customer_phone.trim();
        else if (clearCustomerFields && req.body.customer_phone === null)
          updateData.customer_phone = null;

        if (hasText(req.body.customer_email))
          updateData.customer_email = req.body.customer_email.trim();
        else if (clearCustomerFields && req.body.customer_email === null)
          updateData.customer_email = null;

        if (hasText(req.body.customer_address))
          updateData.customer_address = req.body.customer_address.trim();
        else if (clearCustomerFields && req.body.customer_address === null)
          updateData.customer_address = null;

        if (hasText(req.body.customer_gst))
          updateData.customer_gst = req.body.customer_gst.trim();
        else if (clearCustomerFields && req.body.customer_gst === null)
          updateData.customer_gst = null;

        if (
          req.body.is_gst_bill !== undefined &&
          req.body.is_gst_bill !== null
        ) {
          updateData.is_gst_bill = req.body.is_gst_bill;
        }

        if (hasText(req.body.captain_id))
          updateData.captain_id = req.body.captain_id.trim();
        else if (clearCustomerFields && req.body.captain_id === null)
          updateData.captain_id = null;

        if (
          req.body.number_of_person !== undefined &&
          req.body.number_of_person !== null
        ) {
          const parsedPersons = Number(req.body.number_of_person);
          if (!Number.isNaN(parsedPersons) && parsedPersons > 0) {
            updateData.number_of_person = parsedPersons;
          }
        }
        if (
          req.body.birthday !== undefined &&
          req.body.birthday !== "" &&
          req.body.birthday !== null
        )
          updateData.birthday = req.body.birthday;
        if (
          req.body.anniversary !== undefined &&
          req.body.anniversary !== "" &&
          req.body.anniversary !== null
        )
          updateData.anniversary = req.body.anniversary;
      }

      let updatedSplitPerson: any = null;
      let updatedSplitBill: any = null;
      let splitBillToUpdate: any = null;
      let splitBillUpdateDataToApply: any = null;

      if (isSplitPersonProfileUpdate) {
        const splitConfig = Array.isArray(order.split_config)
          ? [...order.split_config]
          : [];
        const splitPersonIndex = splitConfig.findIndex(
          (person: any) =>
            String(person?.customer_name || "")
              .trim()
              .toLowerCase() === splitPersonName!.toLowerCase(),
        );

        if (splitPersonIndex === -1) {
          return res
            .status(400)
            .json({
              success: false,
              error: `Split person "${splitPersonName}" not found`,
            });
        }

        const existingSplitPerson = splitConfig[splitPersonIndex] || {};
        const existingPersonName = String(
          existingSplitPerson.customer_name || splitPersonName,
        ).trim();
        let nextPersonName = existingPersonName;

        if (hasOwn("customer_name")) {
          if (!hasText(req.body.customer_name)) {
            return res
              .status(400)
              .json({
                success: false,
                error: "Split person name cannot be empty",
              });
          }
          nextPersonName = req.body.customer_name.trim();
        }

        const duplicateName = splitConfig.some(
          (person: any, idx: number) =>
            idx !== splitPersonIndex &&
            String(person?.customer_name || "")
              .trim()
              .toLowerCase() === nextPersonName.toLowerCase(),
        );

        if (duplicateName) {
          return res
            .status(400)
            .json({
              success: false,
              error: `Split person name "${nextPersonName}" already exists`,
            });
        }

        let splitBill: any = null;
        if (existingSplitPerson.bill_id) {
          const { data, error } = await supabase
            .from("pos_bills")
            .select("*")
            .eq("id", existingSplitPerson.bill_id)
            .eq("order_id", orderId)
            .maybeSingle();
          if (error) throw error;
          splitBill = data;
        }

        if (!splitBill) {
          const { data, error } = await supabase
            .from("pos_bills")
            .select("*")
            .eq("order_id", orderId)
            .eq("customer_name", existingPersonName)
            .maybeSingle();
          if (error) throw error;
          splitBill = data;
        }

        const existingDetails =
          existingSplitPerson.details &&
          typeof existingSplitPerson.details === "object"
            ? existingSplitPerson.details
            : {};
        const detailsUpdate: any = {};

        if (hasOwn("customer_phone"))
          detailsUpdate.customer_phone = toNullableText(
            req.body.customer_phone,
          );
        if (hasOwn("customer_email"))
          detailsUpdate.customer_email = toNullableText(
            req.body.customer_email,
          );
        if (hasOwn("customer_address"))
          detailsUpdate.customer_address = toNullableText(
            req.body.customer_address,
          );
        if (hasOwn("customer_gst"))
          detailsUpdate.customer_gst = toNullableText(req.body.customer_gst);
        if (hasOwn("is_gst_bill"))
          detailsUpdate.is_gst_bill = req.body.is_gst_bill ?? null;
        if (hasOwn("captain_id"))
          detailsUpdate.captain_id = toNullableText(req.body.captain_id);
        if (hasOwn("notes"))
          detailsUpdate.notes = toNullableText(req.body.notes);
        if (hasOwn("number_of_person")) {
          const parsedCovers = Number(req.body.number_of_person);
          detailsUpdate.number_of_person =
            Number.isFinite(parsedCovers) && parsedCovers > 0
              ? parsedCovers
              : null;
        }

        const nextSplitPerson = {
          ...existingSplitPerson,
          customer_name: nextPersonName,
          details: {
            ...existingDetails,
            ...detailsUpdate,
          },
          ...(existingSplitPerson.bill_id
            ? {}
            : splitBill?.id
              ? { bill_id: splitBill.id }
              : {}),
        };

        splitConfig[splitPersonIndex] = nextSplitPerson;
        updateData.split_config = splitConfig;
        updatedSplitPerson = nextSplitPerson;

        if (splitBill) {
          splitBillToUpdate = splitBill;
          const splitBillUpdateData: any = {};
          if (hasOwn("customer_name"))
            splitBillUpdateData.customer_name = nextPersonName;
          if (hasOwn("customer_phone"))
            splitBillUpdateData.customer_phone = toNullableText(
              req.body.customer_phone,
            );
          if (hasOwn("customer_email"))
            splitBillUpdateData.customer_email = toNullableText(
              req.body.customer_email,
            );
          if (hasOwn("customer_address"))
            splitBillUpdateData.customer_address = toNullableText(
              req.body.customer_address,
            );
          if (hasOwn("customer_gst"))
            splitBillUpdateData.customer_gstin = toNullableText(
              req.body.customer_gst,
            );
          if (hasOwn("is_gst_bill"))
            splitBillUpdateData.is_gst_bill = req.body.is_gst_bill ?? null;
          if (hasOwn("number_of_person")) {
            const parsedCovers = Number(req.body.number_of_person);
            splitBillUpdateData.covers =
              Number.isFinite(parsedCovers) && parsedCovers > 0
                ? parsedCovers
                : null;
          }
          splitBillUpdateDataToApply = splitBillUpdateData;
          if (Object.keys(splitBillUpdateData).length === 0) {
            updatedSplitBill = splitBill;
          }
        }
      }

      const { data: updatedOrder, error: updateError } = await supabase
        .from("pos_orders")
        .update(updateData)
        .eq("id", orderId)
        .select()
        .single();

      if (updateError) throw updateError;

      // ✅ Sync financial totals + customer data to pos_bills for non-split orders
      if (!order.is_split_bill) {
        const { data: existingBills, error: billFetchError } = await supabase
          .from("pos_bills")
          .select("id")
          .eq("order_id", orderId);

        if (billFetchError) {
          console.error(
            `⚠️ Failed to fetch bills for order ${orderId}:`,
            billFetchError,
          );
        } else if (existingBills && existingBills.length === 1) {
          const billId = existingBills[0].id;
          const billSyncData: any = {
            subtotal: calculatedSubtotal,
            tax_amount: calculatedTaxAmount,
            tax_breakdown: recalculatedTaxBreakdown,
            cgst_amount:
              recalculatedTaxBreakdown.find(
                (t: any) => t.title === "CGST" || t.title.includes("Central"),
              )?.amount || calculatedTaxAmount / 2,
            sgst_amount:
              recalculatedTaxBreakdown.find(
                (t: any) => t.title === "SGST" || t.title.includes("State"),
              )?.amount || calculatedTaxAmount / 2,
            discount_amount: finalDiscountAmount,
            discount_percentage: updateData.discount_percentage ?? 0,
            discount_reason:
              updateData.discount_reason !== undefined
                ? updateData.discount_reason
                : undefined,
            discount_code:
              updateData.discount_code !== undefined
                ? updateData.discount_code
                : undefined,
            service_charge: finalServiceCharge,
            round_off: finalRoundOff,
            total_amount: finalTotalAmount,
            updated_at: new Date().toISOString(),
          };

          // Also sync customer data if present in updateData
          if (updateData.customer_name !== undefined)
            billSyncData.customer_name = updateData.customer_name;
          if (updateData.customer_phone !== undefined)
            billSyncData.customer_phone = updateData.customer_phone;
          if (updateData.customer_email !== undefined)
            billSyncData.customer_email = updateData.customer_email;
          if (updateData.customer_address !== undefined)
            billSyncData.customer_address = updateData.customer_address;
          if (updateData.customer_gst !== undefined)
            billSyncData.customer_gstin = updateData.customer_gst;
          if (updateData.is_gst_bill !== undefined)
            billSyncData.is_gst_bill = updateData.is_gst_bill;

          // Clean undefined values
          Object.keys(billSyncData).forEach((key) => {
            if (billSyncData[key] === undefined) delete billSyncData[key];
          });

          const { error: billUpdateError } = await supabase
            .from("pos_bills")
            .update(billSyncData)
            .eq("id", billId);

          if (billUpdateError) {
            console.error(`⚠️ Failed to sync bill ${billId}:`, billUpdateError);
          } else {
            console.log(
              `✅ Bill ${billId} synced with updated totals and discount`,
            );
          }
        } else if (existingBills && existingBills.length > 1) {
          console.log(
            `⚠️ Multiple bills found for order ${orderId} (${existingBills.length}); skipping auto bill sync`,
          );
        } else {
          console.log(
            `ℹ️ No bill found for order ${orderId}; no bill sync needed`,
          );
        }
      }

      if (
        splitBillToUpdate &&
        splitBillUpdateDataToApply &&
        Object.keys(splitBillUpdateDataToApply).length > 0
      ) {
        const { data: billAfterUpdate, error: splitBillUpdateError } =
          await supabase
            .from("pos_bills")
            .update({
              ...splitBillUpdateDataToApply,
              updated_at: new Date().toISOString(),
            })
            .eq("id", splitBillToUpdate.id)
            .select()
            .maybeSingle();

        if (splitBillUpdateError) throw splitBillUpdateError;
        updatedSplitBill = billAfterUpdate || {
          ...splitBillToUpdate,
          ...splitBillUpdateDataToApply,
        };
      }
      await logBillSyncSnapshot("addItemsToOrder:after", orderId);

      // Emit socket event
      io.to(`restaurant:${order.restaurant_id}`).emit("order-updated", {
        order: updatedOrder,
        newItems: newItems,
      });

      res.json({
        success: true,
        data: {
          order: updatedOrder,
          newItems: newItems.map((item: any) => ({
            ...item,
            notes: item.instructions,
          })),
          kots: kotTickets,
          updated_split_person: updatedSplitPerson,
          updated_split_bill: updatedSplitBill,
        },
      });
    } catch (error: any) {
      console.error("❌ Add items error:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  },

  // Get all KOTs for an order
  getOrderKOTs: async (req: Request, res: Response) => {
    const { orderId } = req.params;

    try {
      console.log(`📋 Fetching KOTs for order: ${orderId}`);

      const { data: kots, error } = await supabase
        .from("kot_tickets")
        .select("*")
        .eq("order_id", orderId)
        .order("created_at", { ascending: true });

      if (error) throw error;

      // Transform KOTs: rename 'instructions' to 'notes' if 'instructions' exists
      // If 'notes' already exists, keep it as is
      // Transform KOTs: resolve captain names and rename 'instructions' to 'notes'
      const transformedKots = await Promise.all(
        (kots || []).map(async (kot: any) => {
          const captainName = await resolveCaptainName(kot.created_by);

          let items = kot.items;
          if (items && Array.isArray(items)) {
            items = items.map((item: any) => {
              if ("notes" in item) {
                return item;
              }
              // Otherwise, rename 'instructions' to 'notes'
              const { instructions, ...rest } = item;
              return {
                ...rest,
                notes: instructions || null,
              };
            });

            return {
              ...kot,
              items,
              captain_name: captainName,
            };
          }
        }),
      );

      res.json({ success: true, data: transformedKots });
    } catch (error: any) {
      console.error("Error fetching order KOTs:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  },

  // Get order summary with combined items
  getOrderSummary: async (req: Request, res: Response) => {
    const { orderId } = req.params;

    try {
      console.log(`📊 Fetching order summary: ${orderId}`);

      // Get orde r with items and bills
      const { data: order, error: orderError } = await supabase
        .from("pos_orders")
        .select("*, pos_bills(*)")
        .eq("id", orderId)
        .single();

      if (orderError || !order) {
        return res
          .status(404)
          .json({ success: false, error: "Order not found" });
      }

      // Get all items with proper handling of open items
      const { data: items, error: itemsError } = await supabase
        .from("pos_order_items")
        .select("*")
        .eq("order_id", orderId)
        .order("created_at", { ascending: true });

      if (itemsError) throw itemsError;

      // Transform items to use custom names/prices for open items
      const transformedItems = (items || []).map((item: any) => ({
        ...item,
        // Use custom name if it's an open item, otherwise use original item_name
        display_name:
          item.is_open_item && item.custom_name
            ? item.custom_name
            : item.item_name,
        // Use custom price if it's an open item, otherwise use original unit_price
        display_price:
          item.is_open_item && item.custom_price
            ? item.custom_price
            : item.unit_price,
        notes: item.instructions,
      }));

      // Get all KOTs
      const { data: kots, error: kotsError } = await supabase
        .from("kot_tickets")
        .select("*")
        .eq("order_id", orderId)
        .eq("ticket_type", "NEW")
        .order("created_at", { ascending: true });

      if (kotsError) throw kotsError;
      // Transform KOTs: resolve captain names
      const transformedKotsSummary = await Promise.all(
        (kots || []).map(async (kot: any) => {
          let captainName = "Waiter";
          const effectiveUserId = kot.created_by;

          if (effectiveUserId) {
            // Try to resolve name
            // 1. Try pos_users by user_id (Auth ID)
            const { data: posUserByAuth } = await supabase
              .from("pos_users")
              .select("users(first_name, last_name)")
              .eq("user_id", effectiveUserId)
              .maybeSingle();

            if (posUserByAuth?.users) {
              const user = posUserByAuth.users as any;
              captainName =
                `${user.first_name || ""} ${user.last_name || ""}`.trim() ||
                "Waiter";
            } else {
              // 2. Try pos_users by its own id (PK)
              const { data: posUserByPK } = await supabase
                .from("pos_users")
                .select("users(first_name, last_name)")
                .eq("id", effectiveUserId)
                .maybeSingle();

              if (posUserByPK?.users) {
                const user = posUserByPK.users as any;
                captainName =
                  `${user.first_name || ""} ${user.last_name || ""}`.trim() ||
                  "Waiter";
              } else {
                // 3. Try direct users table
                const { data: directUser } = await supabase
                  .from("users")
                  .select("first_name, last_name")
                  .eq("id", effectiveUserId)
                  .maybeSingle();

                if (directUser) {
                  captainName =
                    `${directUser.first_name || ""} ${directUser.last_name || ""}`.trim() ||
                    "Waiter";
                }
              }
            }
          }

          return {
            ...kot,
            captain_name: captainName,
          };
        }),
      );

      // Combine items while preserving changed-price lines as separate entries.
      const combinedItems: { [key: string]: any } = {};

      transformedItems.forEach((item: any) => {
        if (item.is_cancelled) return; // Skip cancelled items

        // For open items, combine by custom_name + custom_price.
        // For regular items, keep changed-price entries separate from normal entries.
        const priceChangeReason = String(item.price_change_reason || "").trim();
        const hasExplicitPriceChangeReason = priceChangeReason.length > 0;
        const effectiveUnitPrice = Number(
          item.display_price ?? item.unit_price ?? 0,
        );
        const originalUnitPrice = Number(
          item.original_unit_price ?? item.unit_price ?? 0,
        );
        const hasPriceDifference =
          item.original_unit_price != null &&
          Math.abs(originalUnitPrice - effectiveUnitPrice) > 0.0001;
        const hasPriceChange =
          hasExplicitPriceChangeReason || hasPriceDifference;
        const priceChangeSignature = hasPriceChange
          ? `pc_${effectiveUnitPrice.toFixed(2)}_${originalUnitPrice.toFixed(2)}_${priceChangeReason.toLowerCase()}`
          : "base";
        const key = item.is_open_item
          ? `open_${item.custom_name}_${item.custom_price}` // Combine open items with same name+price
          : `${item.item_id}-${item.variant_id || "default"}-${priceChangeSignature}`;

        const effectiveQty = item.quantity - (item.cancelled_quantity || 0);
        const prorationFactor =
          item.quantity > 0 ? effectiveQty / item.quantity : 0;
        const proratedLineTotal = (item.line_total || 0) * prorationFactor;
        const proratedTaxAmount = (item.tax_amount || 0) * prorationFactor;
        const proratedTotalAmount =
          item.total_amount != null
            ? item.total_amount * prorationFactor
            : proratedLineTotal + proratedTaxAmount;

        if (effectiveQty <= 0) return;

        if (combinedItems[key]) {
          combinedItems[key].quantity += effectiveQty;
          combinedItems[key].line_total += proratedLineTotal;
          combinedItems[key].tax_amount += proratedTaxAmount;
          combinedItems[key].total_amount += proratedTotalAmount;
          if (!Array.isArray(combinedItems[key].order_item_ids)) {
            combinedItems[key].order_item_ids = [];
          }
          if (item.id && !combinedItems[key].order_item_ids.includes(item.id)) {
            combinedItems[key].order_item_ids.push(item.id);
          }
        } else {
          combinedItems[key] = {
            ...item,
            quantity: effectiveQty,
            line_total: proratedLineTotal,
            tax_amount: proratedTaxAmount,
            total_amount: proratedTotalAmount,
            item_name: item.display_name,
            unit_price: item.display_price,
            original_item_name: item.item_name,
            original_unit_price:
              item.original_unit_price != null
                ? item.original_unit_price
                : item.unit_price,
            price_change_reason: item.price_change_reason || undefined,
            order_item_ids: item.id ? [item.id] : [],
          };
        }
      });

      // Calculate totals
      const activeItems = Object.values(combinedItems);
      const subtotal = activeItems.reduce(
        (sum: number, item: any) => sum + (item.line_total || 0),
        0,
      );
      const taxAmount = activeItems.reduce(
        (sum: number, item: any) => sum + (item.tax_amount || 0),
        0,
      );

      res.json({
        success: true,
        data: {
          order,
          items: transformedItems || [],
          combinedItems: activeItems,
          kots: transformedKotsSummary || [],
          totals: {
            subtotal,
            tax_amount: taxAmount,
            service_charge: order.service_charge || 0,
            discount_amount: order.discount_amount || 0,
            total_amount:
              subtotal +
              taxAmount +
              (order.service_charge || 0) -
              (order.discount_amount || 0),
          },
        },
      });
    } catch (error: any) {
      console.error("Error fetching order summary:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  },

  // Update order discount fields
  updateOrderDiscount: async (req: Request, res: Response) => {
    const { orderId } = req.params;
    const {
      discount_amount,
      discount_percentage,
      discount_reason,
      discount_code,
    } = req.body;

    try {
      console.log(`💰 Updating discount for order: ${orderId}`, {
        discount_amount,
        discount_percentage,
        discount_reason,
        discount_code,
      });

      const { data: order, error: orderError } = await supabase
        .from("pos_orders")
        .update({
          discount_amount: discount_amount || 0,
          discount_percentage: discount_percentage || 0,
          discount_reason: discount_reason || null,
          discount_code: discount_code || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", orderId)
        .select()
        .single();

      if (orderError) throw orderError;

      console.log(`✅ Discount updated for order: ${orderId}`);

      res.json({
        success: true,
        message: "Order discount updated",
        data: order,
      });
    } catch (error: any) {
      console.error("Error updating order discount:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  },

  // Mobile Print Bill - Only requires orderId, calculates everything from database
  // Mobile Print Bill - Only requires orderId, calculates everything from database
  printBillMobile: async (req: Request, res: Response) => {
    const io: Server = req.app.get("io");
    const { orderId } = req.params;
    const userId = req.headers["x-user-id"] as string;

    try {
      // Get order with items
      const { data: order, error: orderError } = await supabase
        .from("pos_orders")
        .select("*, pos_order_items(*)")
        .eq("id", orderId)
        .single();

      if (orderError) throw orderError;
      if (!order) {
        return res
          .status(404)
          .json({ success: false, error: "Order not found" });
      }

      // Check for unsent items (items without KOT) and auto-generate KOT
      const unsentItems = (order.pos_order_items || []).filter(
        (item: any) => !item.kot_number && !item.is_cancelled,
      );

      if (unsentItems.length > 0) {
        try {
          const userId = req.headers["x-user-id"] as string | undefined;
          await generateKOTForOrderV2(
            orderId,
            order.restaurant_id,
            unsentItems,
            io,
            false,
            undefined,
            undefined,
            userId,
          );
        } catch (kotError) {
          console.error(
            "❌ Error auto-generating KOT in printBillMobile:",
            kotError,
          );
        }
      }

      // Get restaurant with taxes configuration
      const { data: restaurant, error: restError } = await supabase
        .from("restaurants")
        .select("*, taxes, rounding_enabled, rounding_method, rounding_to")
        .eq("id", order.restaurant_id)
        .single();

      if (restError) throw restError;

      // Get table info
      let tableNumber = null;
      if (order.table_id) {
        const { data: tableData } = await supabase
          .from("restaurant_tables")
          .select("table_number")
          .eq("id", order.table_id)
          .single();
        if (tableData) {
          tableNumber = tableData.table_number;
        }
      }

      // Calculate subtotal from order items (active items only)
      const activeItems = (order.pos_order_items || []).filter(
        (item: any) => !item.is_cancelled,
      );

      // Robust subtotal calculation with fallbacks for line_total
      const subtotal = activeItems.reduce((sum: number, item: any) => {
        const itemLineTotal =
          item.line_total != null && parseFloat(item.line_total) > 0
            ? parseFloat(item.line_total)
            : parseFloat(item.unit_price || item.custom_price || 0) *
                parseFloat(item.quantity || 0) || 0;
        return sum + itemLineTotal;
      }, 0);

      // Get applicable taxes based on order type - expand mapping for all types
      const orderType = order.order_type || "DINE_IN";
      const orderTypeKey =
        orderType === "DINE_IN"
          ? "dine_in"
          : orderType === "DELIVERY"
            ? "delivery"
            : orderType === "TAKEAWAY"
              ? "pickup"
              : orderType === "PICKUP"
                ? "pickup"
                : orderType === "ROOM_SERVICE"
                  ? "dine_in"
                  : orderType === "ONLINE"
                    ? "delivery"
                    : "dine_in"; // Default to dine_in for safety

      const restaurantTaxes = restaurant.taxes || [];
      const applicableTaxes = restaurantTaxes.filter(
        (tax: any) =>
          tax.is_active !== false &&
          (tax.order_types?.[orderTypeKey] === true || !tax.order_types), // If no order_types specified, apply to all
      );

      // Calculate tax breakdown
      const discountAmount = order.discount_amount || 0;
      const discountPercentage = order.discount_percentage || 0;
      const discountReason = order.discount_reason || null;
      const discountCode = order.discount_code || null;
      const discountedAmount = Math.max(0, subtotal - discountAmount);
      const taxBreakdown: any[] = [];
      let totalTaxAmount = 0;

      applicableTaxes.forEach((tax: any) => {
        let taxAmount = 0;
        const taxRate = parseFloat(tax.amount || 0);

        if (tax.type === "PERCENTAGE") {
          if (tax.tax_type === "FORWARD") {
            taxAmount = (discountedAmount * taxRate) / 100;
          } else {
            // BACKWARD tax
            const baseAmount = discountedAmount / (1 + taxRate / 100);
            taxAmount = discountedAmount - baseAmount;
          }
        } else {
          taxAmount = taxRate;
        }

        const roundedTax = parseFloat(taxAmount.toFixed(2));
        taxBreakdown.push({
          id: tax.id,
          title: tax.title,
          type: tax.type,
          tax_type: tax.tax_type,
          rate: taxRate,
          amount: roundedTax,
        });
        totalTaxAmount += roundedTax;
      });

      // Calculate total
      let totalAmount = subtotal - discountAmount + totalTaxAmount;

      // Apply rounding if enabled
      let roundOff = 0;
      if (restaurant.rounding_enabled) {
        const roundingTo = restaurant.rounding_to || 1;
        const method = restaurant.rounding_method || "ROUND_NEAREST";

        let roundedTotal: number;
        if (method === "ROUND_UP") {
          roundedTotal = Math.ceil(totalAmount / roundingTo) * roundingTo;
        } else if (method === "ROUND_DOWN") {
          roundedTotal = Math.floor(totalAmount / roundingTo) * roundingTo;
        } else if (method === "ROUND_NEAREST") {
          roundedTotal = Math.round(totalAmount / roundingTo) * roundingTo;
        } else {
          roundedTotal = totalAmount; // Default to no rounding if method is NONE or unknown
        }
        roundOff = parseFloat((roundedTotal - totalAmount).toFixed(2));
        totalAmount = roundedTotal;
      }

      // Check if bill already exists for this order - get ALL bills
      const { data: allExistingBills } = await supabase
        .from("pos_bills")
        .select("*")
        .eq("order_id", order.id)
        .order("created_at", { ascending: false });

      // If a bill already exists for this order, reuse it (keep same bill number)
      const existingBill = allExistingBills?.[0] || null;

      let bill: any;
      let billNumber: string = "";

      // Calculate individual CGST/SGST for field updates
      const cgstAmount =
        taxBreakdown.find(
          (t: any) => t.title.includes("CGST") || t.title.includes("Central"),
        )?.amount || 0;
      const sgstAmount =
        taxBreakdown.find(
          (t: any) => t.title.includes("SGST") || t.title.includes("State"),
        )?.amount || 0;

      if (existingBill) {
        // Update existing bill instead of creating new one
        billNumber =
          existingBill.bill_number?.replace(/^BILL-/, "") ||
          existingBill.bill_number;

        const { data: updatedBill, error: billError } = await supabase
          .from("pos_bills")
          .update({
            customer_name: order.customer_name,
            customer_phone: order.customer_phone,
            customer_email: order.customer_email,
            customer_address: order.customer_address,
            customer_gstin: order.customer_gst,
            is_gst_bill: order.is_gst_bill || false,
            table_number: tableNumber,
            subtotal: subtotal,
            discount_amount: discountAmount,
            discount_percentage: discountPercentage,
            discount_reason: discountReason,
            discount_code: discountCode,
            tax_amount: parseFloat(totalTaxAmount.toFixed(2)),
            tax_breakdown: taxBreakdown,
            cgst_amount: cgstAmount,
            sgst_amount: sgstAmount,
            round_off: roundOff,
            total_amount: parseFloat(totalAmount.toFixed(2)),
            due_amount:
              parseFloat(totalAmount.toFixed(2)) -
              (existingBill.paid_amount || 0),
            bill_status:
              existingBill.bill_status === "SETTLED" ? "SETTLED" : "PRINTED",
            billed_by: userId || existingBill.billed_by,
            updated_at: new Date().toISOString(),
          })
          .eq("id", existingBill.id)
          .select()
          .maybeSingle();

        if (billError) throw billError;

        if (!updatedBill) {
          console.log(`⚠️ Bill was deleted, creating new bill instead`);
          bill = null;
        } else {
          bill = updatedBill;
        }
      }

      // Create new bill if it doesn't exist OR if update failed
      if (!existingBill || !bill) {
        const { data: newBill, error: billError } = (await supabase.rpc(
          "create_bill_atomic",
          {
            p_restaurant_id: order.restaurant_id,
            p_order_id: order.id,
            p_customer_name: order.customer_name,
            p_customer_phone: order.customer_phone,
            p_customer_email: order.customer_email,
            p_customer_address: order.customer_address,
            p_customer_gstin: order.customer_gst,
            p_is_gst_bill: order.is_gst_bill || false,
            p_table_number: tableNumber,
            p_order_type: order.order_type,
            p_subtotal: subtotal,
            p_discount_amount: discountAmount,
            p_discount_percentage: discountPercentage,
            p_discount_reason: discountReason,
            p_discount_code: discountCode,
            p_tax_amount: parseFloat(totalTaxAmount.toFixed(2)),
            p_tax_breakdown: taxBreakdown,
            p_cgst_amount: cgstAmount,
            p_sgst_amount: sgstAmount,
            p_round_off: roundOff,
            p_total_amount: parseFloat(totalAmount.toFixed(2)),
            p_paid_amount: 0,
            p_due_amount: parseFloat(totalAmount.toFixed(2)),
            p_payment_status: "PENDING",
            p_bill_status: "PRINTED",
            p_billed_by: userId || null,
          },
        )) as { data: any; error: any };

        if (billError) {
          console.error("❌ Error creating bill:", billError);
          throw billError;
        }

        bill = newBill;
        billNumber =
          newBill.bill_number?.replace(/^BILL-/, "") || newBill.bill_number;
      }

      // === PRE-BILL PAYMENT LINKING ===
      // Link any existing pre-bill payments (payments with order_id but bill_id = NULL) to this bill
      const { data: preBillPayments, error: preBillPaymentsError } =
        await supabase
          .from("pos_payments")
          .select("*")
          .eq("order_id", orderId)
          .is("bill_id", null);

      if (
        !preBillPaymentsError &&
        preBillPayments &&
        preBillPayments.length > 0
      ) {
        const { error: linkError } = await supabase
          .from("pos_payments")
          .update({ bill_id: bill.id, updated_at: new Date().toISOString() })
          .eq("order_id", orderId)
          .is("bill_id", null);

        if (linkError) {
          console.error(
            "Error linking pre-bill payments in printBillMobile:",
            linkError,
          );
        } else {
          const totalLinkedAmount = preBillPayments.reduce(
            (sum: number, p: any) => sum + (Number(p.amount) || 0),
            0,
          );

          // Update bill with linked payment amounts
          const totalPaid = (bill.paid_amount || 0) + totalLinkedAmount;
          const dueAmt = Math.max(
            0,
            parseFloat((totalAmount - totalPaid).toFixed(2)),
          );
          const payStatus =
            dueAmt === 0 ? "PAID" : totalPaid > 0 ? "PARTIAL" : "PENDING";

          const { data: finalBill, error: finalBillError } = await supabase
            .from("pos_bills")
            .update({
              paid_amount: totalPaid,
              due_amount: dueAmt,
              payment_status: payStatus,
              updated_at: new Date().toISOString(),
            })
            .eq("id", bill.id)
            .select()
            .maybeSingle();

          if (!finalBillError && finalBill) {
            bill = finalBill;
          }
        }
      }

      // Update order status to BILLING (not PAID - that happens on settle)
      await supabase
        .from("pos_orders")
        .update({
          status: "BILLING",
          customer_name: order.customer_name,
          customer_phone: order.customer_phone,
          customer_email: order.customer_email,
          customer_address: order.customer_address,
          customer_gst: order.customer_gst,
          is_gst_bill: order.is_gst_bill || false,
          subtotal: subtotal,
          tax_amount: parseFloat(totalTaxAmount.toFixed(2)),
          tax_breakdown: taxBreakdown,
          cgst_amount: cgstAmount,
          sgst_amount: sgstAmount,
          round_off: roundOff,
          total_amount: parseFloat(totalAmount.toFixed(2)),
        })
        .eq("id", orderId);
      // Keep table AVAILABLE so waiter can take new orders
      if (order.table_id) {
        const isSplitBill = order.is_split_bill || false;

        if (!isSplitBill) {
          await setTableAvailableIfCurrentOrder(io, {
            tableId: order.table_id,
            orderId,
            restaurantId: order.restaurant_id,
            source: "printBillMobile:release-table",
          });
        }
      }
      // Fetch complete table object to send with event
      let tableObject = null;
      if (order.table_id) {
        const { data: tableData } = await supabase
          .from("restaurant_tables")
          .select("*")
          .eq("id", order.table_id)
          .single();
        tableObject = tableData;
      }

      // Emit bill-printed event
      io.to(`restaurant:${order.restaurant_id}`).emit("bill-printed", {
        orderId: order.id,
        billId: bill.id,
        billNumber: billNumber,
        totalAmount: totalAmount,
        table: tableObject,
      });

      // --- AUTO PRINT BILL LOGIC ---
      const billPrinters: any[] = [];
      const printerIds = new Set<string>(); // Track printer IDs to avoid duplicates

      // 1. Always fetch and use default bill printer
      const { data: defaultBillPrinter } = await supabase
        .from("printers")
        .select("*")
        .eq("restaurant_id", order.restaurant_id)
        .eq("is_bill_printer", true)
        .eq("is_default", true)
        .eq("is_active", true)
        .maybeSingle();

      if (defaultBillPrinter) {
        billPrinters.push(defaultBillPrinter);
        printerIds.add(defaultBillPrinter.id);
      }

      // 2. Additionally, check if table has a BILL printer assigned (table-wise assignment)
      if (order.table_id) {
        const tableBillPrinter = await resolvePrinterForTable(
          order.table_id,
          "BILL",
        );
        if (tableBillPrinter && !printerIds.has(tableBillPrinter.id)) {
          billPrinters.push(tableBillPrinter);
          printerIds.add(tableBillPrinter.id);
        }
      }

      // ⚠️ Check if no printers found - send toast notification
      if (billPrinters.length === 0) {
        console.warn(`⚠️ No BILL printer found for order ${orderId}`);
        io.to(`restaurant:${order.restaurant_id}`).emit("toast", {
          type: "warning",
          message: `⚠️ No BILL printer assigned to this table. Please assign a printer in Table Assignment settings.`,
        });
        return res.status(400).json({
          success: false,
          error: "No BILL printer assigned to this table",
        });
      }

      // Fetch default Bill template
      const { data: billTemplate } = await supabase
        .from("print_templates")
        .select("*")
        .eq("restaurant_id", order.restaurant_id)
        .eq("template_type", "BILL")
        .eq("is_default", true)
        .maybeSingle();

      // Lookup cashier name
      let cashierName = "Admin";
      const userToLookup = bill.billed_by || userId;

      if (userToLookup) {
        const { data: user } = await supabase
          .from("users")
          .select("first_name, last_name")
          .eq("id", userToLookup)
          .maybeSingle();

        if (user) {
          cashierName =
            `${user.first_name || ""} ${user.last_name || ""}`.trim() ||
            "Admin";
        }
      }

      // Group items for printed bill, but keep changed-price lines separate.
      const groupedItemsMap = new Map();
      (activeItems || []).forEach((item: any) => {
        const name =
          item.is_open_item && item.custom_name
            ? item.custom_name
            : item.item_name;
        const variantKey = item.variant_id || item.variant_name || "";
        const isOpenItem = item.is_open_item === true;
        const openItemPrice = Number(item.custom_price ?? item.unit_price ?? 0);
        const priceChangeReason = String(item.price_change_reason || "").trim();
        const hasExplicitPriceChangeReason = priceChangeReason.length > 0;
        const currentUnitPrice = Number(item.unit_price ?? 0);
        const originalUnitPrice = Number(
          item.original_unit_price ?? item.unit_price ?? 0,
        );
        const hasPriceDifference =
          item.original_unit_price != null &&
          Math.abs(originalUnitPrice - currentUnitPrice) > 0.0001;
        const hasPriceChange =
          hasExplicitPriceChangeReason || hasPriceDifference;
        const priceChangeSignature = hasPriceChange
          ? `PC_${currentUnitPrice.toFixed(2)}_${originalUnitPrice.toFixed(2)}_${priceChangeReason.toLowerCase()}`
          : "BASE";
        const itemKey = isOpenItem
          ? `OPEN_${(name || "").trim().toLowerCase()}_${openItemPrice.toFixed(2)}`
          : item.item_id || (name || "").trim().toLowerCase();
        const key = isOpenItem
          ? `${itemKey}-${variantKey}`
          : `${itemKey}-${variantKey}-${priceChangeSignature}`;

        const itemUnitPrice = parseFloat(
          item.unit_price || item.custom_price || 0,
        );
        const itemQty = parseFloat(item.quantity || 0);
        const itemAmount =
          item.line_total != null && parseFloat(item.line_total) > 0
            ? parseFloat(item.line_total)
            : itemUnitPrice * itemQty;

        if (groupedItemsMap.has(key)) {
          const existing = groupedItemsMap.get(key);
          existing.quantity = (existing.quantity || 0) + itemQty;
          existing.total_price = (existing.total_price || 0) + itemAmount;
        } else {
          groupedItemsMap.set(key, {
            ...item,
            item_name: name,
            unit_price: itemUnitPrice,
            total_price: itemAmount,
            quantity: itemQty,
          });
        }
      });

      // Emit print-bill event for each printer
      billPrinters.forEach((printer: any) => {
        const billPayload = {
          ...bill,
          // Explicitly pass monetary fields to ensure they are available even if RPC returns partial object
          subtotal: bill.subtotal || subtotal,
          tax_amount: bill.tax_amount || totalTaxAmount,
          tax_breakdown: bill.tax_breakdown || taxBreakdown,
          cgst_amount: bill.cgst_amount || cgstAmount,
          sgst_amount: bill.sgst_amount || sgstAmount,
          round_off: bill.round_off || roundOff,
          total_amount: bill.total_amount || totalAmount,

          items: Array.from(groupedItemsMap.values()).map((item: any) => ({
            ...item,
            quantity: parseFloat(item.quantity || 0).toFixed(2),
          })),
          printer: printer,
          template: billTemplate,
          restaurant: restaurant,
          table_number: tableNumber,
          table_id: order.table_id,
          order_type: order.order_type,
          cashier_name: cashierName,
          customer_name: bill.customer_name || order.customer_name,
          customer_phone: bill.customer_phone || order.customer_phone,
          customer_email: bill.customer_email || order.customer_email,
          customer_address: bill.customer_address || order.customer_address,
          customer_gst: bill.customer_gstin || order.customer_gst,
        };

        io.to(`restaurant:${order.restaurant_id}`).emit(
          "print-bill",
          billPayload,
        );
      });

      // Send FCM notification for print-bill (mobile)
      const fcmMobileTopic = await getFcmCaptainTopic(order.restaurant_id);
      console.log(
        `📡 FCM: Sending print-bill notification to topic: ${fcmMobileTopic} for bill ${billNumber}`,
      );
      // sendTopicNotification(
      //     fcmMobileTopic,
      //     'Bill Printed',
      //     `Bill #${billNumber} printed for Order #${order.order_number}`,
      //     {
      //         event: 'print-bill',
      //         order_id: order.id,
      //         bill_number: billNumber || '',
      //         restaurant_id: order.restaurant_id,
      //         table_id: order.table_id || '',
      //         order_type: order.order_type || '',
      //         total_amount: String(totalAmount),
      //         subtotal: String(subtotal),
      //         tax_amount: String(totalTaxAmount),
      //         customer_name: order.customer_name || 'Guest'
      //     }
      // ).catch(err => console.error('FCM error (print-bill mobile):', err));

      // Trigger debug PDF save
      // (async () => {
      //     try {
      //         const { restaurant, billData } = await buildBillPdfPayload(orderId);
      //         await generateBillPDF(billData, restaurant);
      //     } catch (pdfErr) {
      //         console.error('❌ Error generating debug PDF in printBillMobile:', pdfErr);
      //     }
      // })();

      console.log(
        `✅ Mobile Bill Printed: ${billNumber}, Total: ${totalAmount}`,
      );

      res.json({
        success: true,
        data: {
          bill,
          items: Array.from(groupedItemsMap.values()),
          totals: {
            subtotal,
            discount_amount: discountAmount,
            tax_amount: parseFloat(totalTaxAmount.toFixed(2)),
            tax_breakdown: taxBreakdown,
            round_off: roundOff,
            total_amount: parseFloat(totalAmount.toFixed(2)),
          },
          restaurant: {
            name: restaurant.name,
            address: restaurant.address,
            phone: restaurant.phone,
            gst_number: restaurant.gst_number,
          },
          table_number: tableNumber,
        },
      });
    } catch (error: any) {
      console.error("❌ Mobile Print Bill error:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  },

  printSplitBill: async (req: Request, res: Response) => {
    const io: Server = req.app.get("io");
    const { orderId } = req.params;
    const { split_person_name, bill_id } = req.body;
    const userId = req.headers["x-user-id"] as string;

    try {
      console.log(
        `📱 Mobile Print Split Bill for order: ${orderId}, Person: ${split_person_name}`,
      );

      // 1. Get order with items
      const { data: order, error: orderError } = await supabase
        .from("pos_orders")
        .select("*, pos_order_items(*)")
        .eq("id", orderId)
        .single();

      if (orderError) throw orderError;
      if (!order)
        return res
          .status(404)
          .json({ success: false, error: "Order not found" });

      // 2. Find the specific bill for this split person
      let billQuery = supabase
        .from("pos_bills")
        .select("*")
        .eq("order_id", orderId);

      if (bill_id) {
        billQuery = billQuery.eq("id", bill_id);
      } else if (split_person_name) {
        billQuery = billQuery.eq("customer_name", split_person_name);
      } else {
        return res
          .status(400)
          .json({
            success: false,
            error: "Split person name or bill ID is required",
          });
      }

      const { data: bill, error: billError } = await billQuery.maybeSingle();
      if (billError) throw billError;
      if (!bill)
        return res
          .status(404)
          .json({
            success: false,
            error: "Split bill not found for this person.",
          });

      // 3. Get restaurant and environment info
      const { data: restaurant, error: restError } = await supabase
        .from("restaurants")
        .select("*, taxes, rounding_enabled, rounding_method, rounding_to")
        .eq("id", order.restaurant_id)
        .single();

      if (restError) throw restError;

      let tableNumber = null;
      if (order.table_id) {
        const { data: tableData } = await supabase
          .from("restaurant_tables")
          .select("table_number")
          .eq("id", order.table_id)
          .single();
        if (tableData) tableNumber = tableData.table_number;
      }

      // 4. Calculate proportional items for printed bill
      // We use the bill's customer name to find the split percentage
      const personConfig = (order.split_config || []).find(
        (s: any) => s.customer_name === bill.customer_name,
      );
      const ratio = personConfig
        ? parseFloat(personConfig.percentage) / 100
        : 1;

      const activeItems = (order.pos_order_items || []).filter(
        (item: any) => !item.is_cancelled,
      );

      // Transform items to reflect the split portion
      const splitItems = activeItems.map((item: any) => {
        const name =
          item.is_open_item && item.custom_name
            ? item.custom_name
            : item.item_name;
        const unitPrice =
          item.is_open_item && item.custom_price
            ? item.custom_price
            : item.unit_price;
        const qty = item.quantity * ratio;

        return {
          ...item,
          item_name: name,
          unit_price: unitPrice,
          quantity: parseFloat(qty.toString()).toFixed(2),
          line_total: (item.line_total || item.quantity * unitPrice) * ratio,
          total_price: (item.total_price || item.quantity * unitPrice) * ratio,
        };
      });

      // Fallback totals for split bills that may not have full monetary fields stored.
      // Recalculate from current order items + discount + taxes so grand total always reflects latest discount.
      const toNum = (value: any) => {
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : 0;
      };
      const hasValue = (value: any) =>
        value !== undefined && value !== null && value !== "";
      const round2 = (value: number) =>
        Math.round((value + Number.EPSILON) * 100) / 100;
      const fullOrderSubtotal = round2(
        activeItems.reduce((sum: number, item: any) => {
          const itemLineTotal =
            item.line_total != null && toNum(item.line_total) > 0
              ? toNum(item.line_total)
              : toNum(item.unit_price || item.custom_price) *
                toNum(item.quantity);
          return sum + itemLineTotal;
        }, 0),
      );
      const fullOrderDiscountAmount = Math.max(
        0,
        round2(toNum(order.discount_amount)),
      );
      const fullOrderServiceCharge = round2(toNum(order.service_charge));
      const discountedAmount = Math.max(
        0,
        fullOrderSubtotal - fullOrderDiscountAmount,
      );

      const orderType = order.order_type || "DINE_IN";
      const orderTypeKey =
        orderType === "DINE_IN"
          ? "dine_in"
          : orderType === "DELIVERY"
            ? "delivery"
            : orderType === "TAKEAWAY"
              ? "pickup"
              : orderType === "PICKUP"
                ? "pickup"
                : orderType === "ROOM_SERVICE"
                  ? "dine_in"
                  : orderType === "ONLINE"
                    ? "delivery"
                    : "dine_in";

      const restaurantTaxes = Array.isArray(restaurant.taxes)
        ? restaurant.taxes
        : [];
      const applicableTaxes = restaurantTaxes.filter(
        (tax: any) =>
          tax.is_active !== false &&
          (tax.order_types?.[orderTypeKey] === true || !tax.order_types),
      );

      const fullOrderTaxBreakdown = applicableTaxes.map((tax: any) => {
        const taxRate = toNum(tax.amount);
        let taxAmount = 0;

        if (tax.type === "PERCENTAGE") {
          if (tax.tax_type === "FORWARD") {
            taxAmount = (discountedAmount * taxRate) / 100;
          } else {
            const baseAmount = discountedAmount / (1 + taxRate / 100);
            taxAmount = discountedAmount - baseAmount;
          }
        } else {
          taxAmount = taxRate;
        }

        return {
          id: tax.id,
          title: tax.title,
          type: tax.type,
          tax_type: tax.tax_type,
          rate: taxRate,
          amount: round2(taxAmount),
        };
      });

      const fullOrderTaxAmount = round2(
        fullOrderTaxBreakdown.reduce(
          (sum: number, tax: any) => sum + toNum(tax.amount),
          0,
        ),
      );

      const fallbackSubtotal = round2(fullOrderSubtotal * ratio);
      const fallbackDiscountAmount = round2(fullOrderDiscountAmount * ratio);
      const fallbackServiceCharge = round2(fullOrderServiceCharge * ratio);
      const fallbackTaxBreakdown = fullOrderTaxBreakdown.map((tax: any) => ({
        ...tax,
        amount: round2(toNum(tax?.amount) * ratio),
      }));
      const fallbackTaxAmount = round2(
        fallbackTaxBreakdown.reduce(
          (sum: number, tax: any) => sum + toNum(tax.amount),
          0,
        ),
      );
      const splitTotalBeforeRounding = round2(
        fallbackSubtotal -
          fallbackDiscountAmount +
          fallbackTaxAmount +
          fallbackServiceCharge,
      );
      let fallbackTotalAmount = splitTotalBeforeRounding;
      let fallbackRoundOff = 0;

      if (
        restaurant.rounding_enabled &&
        restaurant.rounding_method !== "NONE"
      ) {
        const roundingTo = toNum(restaurant.rounding_to) || 1;
        const method = restaurant.rounding_method || "ROUND_NEAREST";
        let roundedTotal = splitTotalBeforeRounding;

        if (method === "ROUND_UP") {
          roundedTotal =
            Math.ceil(splitTotalBeforeRounding / roundingTo) * roundingTo;
        } else if (method === "ROUND_DOWN") {
          roundedTotal =
            Math.floor(splitTotalBeforeRounding / roundingTo) * roundingTo;
        } else if (method === "ROUND_NEAREST") {
          roundedTotal =
            Math.round(splitTotalBeforeRounding / roundingTo) * roundingTo;
        }

        roundedTotal = round2(roundedTotal);
        fallbackRoundOff = round2(roundedTotal - splitTotalBeforeRounding);
        fallbackTotalAmount = roundedTotal;
      }

      const shouldUseOrderSplitValues = bill.bill_status !== "SETTLED";
      const hasBillTaxBreakdown = Array.isArray(bill.tax_breakdown);
      const resolvedTaxBreakdown = shouldUseOrderSplitValues
        ? fallbackTaxBreakdown
        : hasBillTaxBreakdown
          ? bill.tax_breakdown
          : fallbackTaxBreakdown;
      const resolvedTaxAmount = shouldUseOrderSplitValues
        ? fallbackTaxAmount
        : hasValue(bill.tax_amount)
          ? toNum(bill.tax_amount)
          : fallbackTaxAmount;
      const resolvedCgstAmount = shouldUseOrderSplitValues
        ? toNum(
            resolvedTaxBreakdown.find(
              (t: any) => t.title === "CGST" || t.title?.includes("Central"),
            )?.amount,
          ) || round2(resolvedTaxAmount / 2)
        : hasValue(bill.cgst_amount)
          ? toNum(bill.cgst_amount)
          : toNum(
              resolvedTaxBreakdown.find(
                (t: any) => t.title === "CGST" || t.title?.includes("Central"),
              )?.amount,
            ) || round2(resolvedTaxAmount / 2);
      const resolvedSgstAmount = shouldUseOrderSplitValues
        ? toNum(
            resolvedTaxBreakdown.find(
              (t: any) => t.title === "SGST" || t.title?.includes("State"),
            )?.amount,
          ) || round2(resolvedTaxAmount / 2)
        : hasValue(bill.sgst_amount)
          ? toNum(bill.sgst_amount)
          : toNum(
              resolvedTaxBreakdown.find(
                (t: any) => t.title === "SGST" || t.title?.includes("State"),
              )?.amount,
            ) || round2(resolvedTaxAmount / 2);
      const resolvedSubtotal = shouldUseOrderSplitValues
        ? fallbackSubtotal
        : hasValue(bill.subtotal)
          ? toNum(bill.subtotal)
          : fallbackSubtotal;
      const resolvedDiscountAmount = shouldUseOrderSplitValues
        ? fallbackDiscountAmount
        : hasValue(bill.discount_amount)
          ? toNum(bill.discount_amount)
          : fallbackDiscountAmount;
      const resolvedServiceCharge = shouldUseOrderSplitValues
        ? fallbackServiceCharge
        : hasValue(bill.service_charge)
          ? toNum(bill.service_charge)
          : fallbackServiceCharge;
      const resolvedRoundOff = shouldUseOrderSplitValues
        ? fallbackRoundOff
        : hasValue(bill.round_off)
          ? toNum(bill.round_off)
          : fallbackRoundOff;
      const resolvedTotalAmount = shouldUseOrderSplitValues
        ? fallbackTotalAmount
        : hasValue(bill.total_amount)
          ? toNum(bill.total_amount)
          : fallbackTotalAmount;

      if (shouldUseOrderSplitValues) {
        const { error: syncSplitBillError } = await supabase
          .from("pos_bills")
          .update({
            subtotal: resolvedSubtotal,
            tax_amount: resolvedTaxAmount,
            tax_breakdown: resolvedTaxBreakdown,
            cgst_amount: resolvedCgstAmount,
            sgst_amount: resolvedSgstAmount,
            discount_amount: resolvedDiscountAmount,
            discount_percentage: order.discount_percentage || 0,
            discount_reason: order.discount_reason || null,
            discount_code: order.discount_code || null,
            service_charge: resolvedServiceCharge,
            round_off: resolvedRoundOff,
            total_amount: resolvedTotalAmount,
            updated_at: new Date().toISOString(),
          })
          .eq("id", bill.id);

        if (syncSplitBillError) {
          console.warn(
            `⚠️ Failed to sync split bill totals before print (${bill.id}):`,
            syncSplitBillError.message,
          );
        }
      }

      // 5. Setup Printing - Get both default and table-assigned printers
      const billPrinters: any[] = [];
      const printerIds = new Set<string>(); // Track printer IDs to avoid duplicates

      // Get default bill printer
      const { data: defaultBillPrinter } = await supabase
        .from("printers")
        .select("*")
        .eq("restaurant_id", order.restaurant_id)
        .eq("is_bill_printer", true)
        .eq("is_default", true)
        .eq("is_active", true)
        .maybeSingle();

      if (defaultBillPrinter) {
        billPrinters.push(defaultBillPrinter);
        printerIds.add(defaultBillPrinter.id);
        console.log(
          `🖨️ Split Bill Printer: Default BILL printer added - ${defaultBillPrinter.name}`,
        );
      }

      // Get table-assigned bill printer if available
      if (order.table_id) {
        const tableBillPrinter = await resolvePrinterForTable(
          order.table_id,
          "BILL",
        );
        if (tableBillPrinter && !printerIds.has(tableBillPrinter.id)) {
          billPrinters.push(tableBillPrinter);
          printerIds.add(tableBillPrinter.id);
          console.log(
            `🖨️ Split Bill Printer: Table-assigned BILL printer added - ${tableBillPrinter.name}`,
          );
        }
      }

      // ⚠️ Check if no printers found - send toast notification
      if (billPrinters.length === 0) {
        console.warn(`⚠️ No BILL printer found for split bill`);
        io.to(`restaurant:${order.restaurant_id}`).emit("toast", {
          type: "warning",
          message: `⚠️ No BILL printer assigned to this table. Please assign a printer in Table Assignment settings.`,
        });
        return res.status(400).json({
          success: false,
          error: "No BILL printer assigned to this table",
        });
      }

      const { data: billTemplate } = await supabase
        .from("print_templates")
        .select("*")
        .eq("restaurant_id", order.restaurant_id)
        .eq("template_type", "BILL")
        .eq("is_default", true)
        .maybeSingle();

      // Cashier Lookup
      let cashierName = "Admin";
      const userToLookup = userId || bill.billed_by;
      if (userToLookup) {
        const { data: posUser } = await supabase
          .from("pos_users")
          .select("user_id, users(first_name, last_name)")
          .eq("user_id", userToLookup)
          .eq("restaurant_id", order.restaurant_id)
          .maybeSingle();

        if (posUser && posUser.users) {
          const user = posUser.users as any;
          cashierName =
            `${user.first_name || ""} ${user.last_name || ""}`.trim() ||
            "Admin";
        }
      }

      // 6. Emit Print Event to all printers
      billPrinters.forEach((printer: any) => {
        const billPayload = {
          ...bill,
          subtotal: resolvedSubtotal,
          discount_amount: resolvedDiscountAmount,
          discount: resolvedDiscountAmount,
          discount_percentage: shouldUseOrderSplitValues
            ? (order.discount_percentage ?? 0)
            : (bill.discount_percentage ?? order.discount_percentage ?? null),
          discount_reason: shouldUseOrderSplitValues
            ? (order.discount_reason ?? null)
            : (bill.discount_reason ?? order.discount_reason ?? null),
          discount_code: shouldUseOrderSplitValues
            ? (order.discount_code ?? null)
            : (bill.discount_code ?? order.discount_code ?? null),
          tax_amount: resolvedTaxAmount,
          tax_breakdown: resolvedTaxBreakdown,
          cgst_amount: resolvedCgstAmount,
          sgst_amount: resolvedSgstAmount,
          service_charge: resolvedServiceCharge,
          round_off: resolvedRoundOff,
          total_amount: resolvedTotalAmount,
          items: splitItems,
          printer: printer,
          template: billTemplate,
          restaurant: restaurant,
          table_number: tableNumber,
          table_id: order.table_id,
          order_type: order.order_type,
          cashier_name: cashierName,
          is_split_print: true,
          split_person: bill.customer_name,
          split_percentage: personConfig?.percentage || 100,
          customer_name: bill.customer_name || order.customer_name,
          customer_phone: bill.customer_phone || order.customer_phone,
          customer_email: bill.customer_email || order.customer_email,
          customer_address: bill.customer_address || order.customer_address,
          customer_gst: bill.customer_gstin || order.customer_gst,
        };

        io.to(`restaurant:${order.restaurant_id}`).emit(
          "print-bill",
          billPayload,
        );
      });

      // Send FCM notification for print-bill (split bill)
      const fcmSplitTopic = await getFcmCaptainTopic(order.restaurant_id);
      console.log(
        `📡 FCM: Sending split-bill notification to topic: ${fcmSplitTopic} for bill ${bill.bill_number}`,
      );
      // sendTopicNotification(
      //     fcmSplitTopic,
      //     'Split Bill Printed',
      //     `Split bill printed for ${bill.customer_name || split_person_name} (Order #${order.order_number})`,
      //     {
      //         event: 'print-bill',
      //         order_id: order.id,
      //         bill_number: bill.bill_number || '',
      //         restaurant_id: order.restaurant_id,
      //         table_id: order.table_id || '',
      //         order_type: order.order_type || '',
      //         total_amount: String(resolvedTotalAmount),
      //         split_person_name: bill.customer_name || split_person_name || '',
      //         customer_name: order.customer_name || 'Guest'
      //     }
      // ).catch(err => console.error('FCM error (print-bill split):', err));

      // Update bill status if it wasn't already printed/settled
      if (bill.bill_status === "ACTIVE") {
        await supabase
          .from("pos_bills")
          .update({
            bill_status: "PRINTED",
            updated_at: new Date().toISOString(),
          })
          .eq("id", bill.id);
      }
      // Also update the main order status to BILLING if it's not already
      if (order.status !== "BILLING" && order.status !== "COMPLETED") {
        await supabase
          .from("pos_orders")
          .update({ status: "BILLING", updated_at: new Date().toISOString() })
          .eq("id", orderId);
      }
      res.json({
        success: true,
        message: `Bill for ${bill.customer_name} sent to printer`,
        data: { bill: { ...bill, bill_status: "PRINTED" } },
      });
    } catch (error: any) {
      console.error("❌ Print Split Bill error:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  },

  // Confirm Payment - For POS to mark printed bill as PAID
  confirmPayment: async (req: Request, res: Response) => {
    const io: Server = req.app.get("io");
    const { billId } = req.params;
    const { paid_amount, payment_mode = "CASH", customer_paid } = req.body;

    try {
      console.log(`💳 Confirming payment for bill: ${billId}`);

      // Get bill
      const { data: bill, error: billError } = await supabase
        .from("pos_bills")
        .select("*")
        .eq("id", billId)
        .single();

      if (billError) throw billError;
      if (!bill) {
        return res
          .status(404)
          .json({ success: false, error: "Bill not found" });
      }

      if (bill.bill_status === "SETTLED") {
        return res
          .status(400)
          .json({ success: false, error: "Bill already settled" });
      }

      const paidAmount = paid_amount || bill.total_amount;
      const customerPaidAmount = customer_paid || paidAmount;
      const changeAmount = Math.max(0, customerPaidAmount - paidAmount);
      const dueAmount = Math.max(0, bill.total_amount - paidAmount);

      // Determine payment status
      let paymentStatus = "PENDING";
      if (dueAmount === 0) {
        paymentStatus = "PAID";
      } else if (paidAmount > 0) {
        paymentStatus = "PARTIAL";
      }

      // Update bill
      const { error: updateBillError } = await supabase
        .from("pos_bills")
        .update({
          paid_amount: paidAmount,
          due_amount: dueAmount,
          payment_status: paymentStatus,
          bill_status: "SETTLED",
          settled_at: new Date().toISOString(),
        })
        .eq("id", billId);

      if (updateBillError) throw updateBillError;

      // Create payment record
      const { data: payment, error: paymentError } = await supabase
        .from("pos_payments")
        .insert({
          bill_id: billId,
          restaurant_id: bill.restaurant_id,
          payment_method: payment_mode,
          amount: paidAmount,
          customer_paid: customerPaidAmount,
          return_to_customer: changeAmount,
          status: "SUCCESS",
        })
        .select()
        .single();

      if (paymentError) throw paymentError;

      // Get order to update
      const { data: order } = await supabase
        .from("pos_orders")
        .select("*")
        .eq("id", bill.order_id)
        .single();

      if (order) {
        let shouldCompleteOrder = true;
        let updatedSplitConfig = order.split_config;

        // SPECIAL HANDLING FOR SPLIT BILLS
        if (order.is_split_bill && Array.isArray(order.split_config)) {
          // 1. Mark this specific bill as settled in split_config for UI feedback
          updatedSplitConfig = order.split_config.map((split: any) => {
            if (split.bill_id === billId) {
              return {
                ...split,
                is_settled: true,
                settled_at: new Date().toISOString(),
                payment_status: paymentStatus,
              };
            }
            return split;
          });

          // 2. Check if there are ANY other bills for this order that are NOT yet settled
          const { data: otherUnsettledBills } = await supabase
            .from("pos_bills")
            .select("id, bill_status")
            .eq("order_id", bill.order_id)
            .neq("id", billId)
            .neq("bill_status", "SETTLED");

          if (otherUnsettledBills && otherUnsettledBills.length > 0) {
            shouldCompleteOrder = false;
            console.log(
              `⏳ Split bill settlement in progress: ${otherUnsettledBills.length} splits remaining for order ${bill.order_id}`,
            );
          }
        }

        if (shouldCompleteOrder) {
          console.log(
            `🏁 Final payment received. Completing order ${bill.order_id}`,
          );

          // Update order status to COMPLETED
          await supabase
            .from("pos_orders")
            .update({
              status: "COMPLETED",
              split_config: updatedSplitConfig,
              completed_at: new Date().toISOString(),
            })
            .eq("id", bill.order_id);

          // Update KOT status to SERVED
          await supabase
            .from("kot_tickets")
            .update({
              status: "SERVED",
              served_at: new Date().toISOString(),
            })
            .eq("order_id", bill.order_id)
            .in("status", [
              "PENDING",
              "PRINTED",
              "ACKNOWLEDGED",
              "PREPARING",
              "READY",
            ]);

          // Handle table occupancy explicitly (trigger is disabled).
          // Only apply table mutation when this order actually owns the table and payment is fully PAID.
          if (
            paymentStatus === "PAID" &&
            order.table_id &&
            order.order_type === "DINE_IN"
          ) {
            const canMutate = await canMutateTableForOrder(
              order.table_id,
              bill.order_id,
              "confirmPayment:table-update",
            );

            if (canMutate) {
              const { data: otherOrders } = await supabase
                .from("pos_orders")
                .select("id, status")
                .eq("table_id", order.table_id)
                .eq("restaurant_id", order.restaurant_id)
                .neq("id", bill.order_id)
                .in("status", ACTIVE_TABLE_ORDER_STATUSES)
                .order("created_at", { ascending: false })
                .limit(1);

              if (otherOrders && otherOrders.length > 0) {
                const newOrder = otherOrders[0];
                await setTableOccupiedToOrderIfCurrentOrder(io, {
                  tableId: order.table_id,
                  expectedCurrentOrderId: bill.order_id,
                  newCurrentOrderId: newOrder.id,
                  restaurantId: order.restaurant_id,
                  source: "confirmPayment:handover-active-order",
                });
              } else {
                await setTableAvailableIfCurrentOrder(io, {
                  tableId: order.table_id,
                  orderId: bill.order_id,
                  restaurantId: order.restaurant_id,
                  source: "confirmPayment:no-active-order",
                });
              }
            }
          }
        } else {
          // Update split_config but keep order open (status remains BILLING)
          await supabase
            .from("pos_orders")
            .update({
              split_config: updatedSplitConfig,
              updated_at: new Date().toISOString(),
            })
            .eq("id", bill.order_id);

          console.log(
            `💳 Partial split payment recorded for order ${bill.order_id}. Order remains open.`,
          );
        }
      }

      // Emit payment confirmed event
      io.to(`restaurant:${bill.restaurant_id}`).emit("payment-confirmed", {
        billId,
        orderId: bill.order_id,
        tableId: order?.table_id,
        paymentStatus,
        paidAmount,
      });

      // ALSO emit order-updated to ensure POS terminals refresh their state (especially for split bills)
      io.to(`restaurant:${bill.restaurant_id}`).emit("order-updated", {
        orderId: bill.order_id,
        is_split_bill: order?.is_split_bill,
        splits_count: order?.split_config?.length,
      });

      console.log(
        `✅ Payment confirmed: ${paidAmount}, Status: ${paymentStatus}`,
      );

      res.json({
        success: true,
        data: {
          bill: {
            ...bill,
            paid_amount: paidAmount,
            payment_status: paymentStatus,
            bill_status: "SETTLED",
          },
          payment,
          change_amount: changeAmount,
          due_amount: dueAmount,
        },
      });
    } catch (error: any) {
      console.error("❌ Confirm Payment error:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  },

  // Split Bill - Divide order into multiple bills
  splitBill: async (req: Request, res: Response) => {
    const io: Server = req.app.get("io");
    const { orderId } = req.params;
    const { splits, print_bills } = req.body;
    const userId = req.headers["x-user-id"] as string;

    try {
      console.log(`📑 Splitting order ${orderId} into ${splits.length} bills`);

      // 1. Validate splits
      if (!splits || !Array.isArray(splits) || splits.length === 0) {
        return res
          .status(400)
          .json({ success: false, error: "At least one split is required" });
      }

      const totalPercentage = splits.reduce(
        (sum: number, s: any) => sum + (parseFloat(s.percentage) || 0),
        0,
      );
      if (Math.abs(totalPercentage - 100) > 0.05) {
        return res
          .status(400)
          .json({ success: false, error: "Total percentage must equal 100%" });
      }

      // 2. Fetch original order with items
      const { data: order, error: orderError } = await supabase
        .from("pos_orders")
        .select(
          `
                    *,
                    pos_order_items(*)
                `,
        )
        .eq("id", orderId)
        .single();

      if (orderError) throw orderError;
      if (!order)
        return res
          .status(404)
          .json({ success: false, error: "Order not found" });

      const { data: restaurantForSplit, error: restaurantForSplitError } =
        await supabase
          .from("restaurants")
          .select("rounding_enabled, rounding_method, rounding_to")
          .eq("id", order.restaurant_id)
          .maybeSingle();

      if (restaurantForSplitError) throw restaurantForSplitError;

      // 3. Handle sequence reuse: Delete existing bill(s) and generate all split bills immediately
      // This ensures all split bills have sequential numbers and reuse the original number for the first split.
      const { data: existingBills } = await supabase
        .from("pos_bills")
        .select("*")
        .eq("order_id", orderId)
        .order("created_at", { ascending: true });

      let reservedBillNumber: string | null = null;
      if (existingBills && existingBills.length > 0) {
        reservedBillNumber =
          existingBills[0].bill_number?.replace(/^BILL-/, "") ||
          existingBills[0].bill_number;
        console.log(
          `🗑️ Deleting ${existingBills.length} existing bill(s) for order ${orderId} to begin split sequence from ${reservedBillNumber}`,
        );

        const { error: deleteError } = await supabase
          .from("pos_bills")
          .delete()
          .eq("order_id", orderId);

        if (deleteError) throw deleteError;
      }

      const updatedSplits = [];
      console.log(`🚀 Generating ${splits.length} split bills...`);

      const toNum = (value: any) => {
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : 0;
      };
      const round2 = (value: number) =>
        Math.round((value + Number.EPSILON) * 100) / 100;
      const baseTaxBreakdown = Array.isArray(order.tax_breakdown)
        ? order.tax_breakdown
        : [];
      const getSplitAmount = (
        total: number,
        ratio: number,
        currentAllocated: number,
        isLastSplit: boolean,
      ) => {
        if (isLastSplit) {
          return round2(total - currentAllocated);
        }
        return round2(total * ratio);
      };

      const orderSubtotal = toNum(order.subtotal);
      const orderTaxAmount = toNum(order.tax_amount);
      const orderDiscountAmount = toNum(order.discount_amount);
      const orderServiceCharge = toNum(order.service_charge);
      const orderDiscountPercentage = toNum(order.discount_percentage);
      const applyRoundingToAmount = (amountBeforeRounding: number) => {
        const normalizedAmount = round2(amountBeforeRounding);
        let totalAmount = normalizedAmount;
        let roundOff = 0;

        if (
          restaurantForSplit?.rounding_enabled &&
          restaurantForSplit.rounding_method !== "NONE"
        ) {
          const roundingTo = toNum(restaurantForSplit.rounding_to) || 1;
          const method = restaurantForSplit.rounding_method || "ROUND_NEAREST";

          if (method === "ROUND_UP") {
            totalAmount = Math.ceil(normalizedAmount / roundingTo) * roundingTo;
          } else if (method === "ROUND_DOWN") {
            totalAmount =
              Math.floor(normalizedAmount / roundingTo) * roundingTo;
          } else if (method === "ROUND_NEAREST") {
            totalAmount =
              Math.round(normalizedAmount / roundingTo) * roundingTo;
          }

          totalAmount = round2(totalAmount);
          roundOff = round2(totalAmount - normalizedAmount);
        }

        return { roundOff, totalAmount };
      };

      let allocatedSubtotal = 0;
      let allocatedTaxAmount = 0;
      let allocatedDiscountAmount = 0;
      let allocatedServiceCharge = 0;
      const allocatedTaxBreakdown = baseTaxBreakdown.map(() => 0);
      const splitDetailsSeed = {
        customer_phone: order.customer_phone || null,
        customer_email: order.customer_email || null,
        customer_address: order.customer_address || null,
        customer_gst: order.customer_gst || null,
        is_gst_bill: order.is_gst_bill ?? null,
        number_of_person: order.number_of_person ?? null,
        captain_id: order.captain_id || null,
        notes: order.notes || null,
      };

      for (let i = 0; i < splits.length; i++) {
        const split = splits[i];
        const ratio = (parseFloat(split.percentage) || 0) / 100;
        const isLastSplit = i === splits.length - 1;

        const splitSubtotal = getSplitAmount(
          orderSubtotal,
          ratio,
          allocatedSubtotal,
          isLastSplit,
        );
        const splitTaxAmount = getSplitAmount(
          orderTaxAmount,
          ratio,
          allocatedTaxAmount,
          isLastSplit,
        );
        const splitDiscountAmount = getSplitAmount(
          orderDiscountAmount,
          ratio,
          allocatedDiscountAmount,
          isLastSplit,
        );
        const splitServiceCharge = getSplitAmount(
          orderServiceCharge,
          ratio,
          allocatedServiceCharge,
          isLastSplit,
        );
        const splitTotalBeforeRounding = round2(
          splitSubtotal -
            splitDiscountAmount +
            splitTaxAmount +
            splitServiceCharge,
        );
        const { roundOff: splitRoundOff, totalAmount: splitTotalAmount } =
          applyRoundingToAmount(splitTotalBeforeRounding);

        allocatedSubtotal += splitSubtotal;
        allocatedTaxAmount += splitTaxAmount;
        allocatedDiscountAmount += splitDiscountAmount;
        allocatedServiceCharge += splitServiceCharge;

        const splitTaxBreakdown = baseTaxBreakdown.map(
          (tax: any, taxIndex: number) => {
            const totalTaxLineAmount = toNum(tax?.amount);
            const splitTaxLineAmount = getSplitAmount(
              totalTaxLineAmount,
              ratio,
              allocatedTaxBreakdown[taxIndex],
              isLastSplit,
            );
            allocatedTaxBreakdown[taxIndex] += splitTaxLineAmount;

            return {
              ...tax,
              amount: splitTaxLineAmount,
            };
          },
        );

        const splitCgstAmount =
          toNum(
            splitTaxBreakdown.find(
              (t: any) => t.title === "CGST" || t.title?.includes("Central"),
            )?.amount,
          ) || round2(splitTaxAmount / 2);
        const splitSgstAmount =
          toNum(
            splitTaxBreakdown.find(
              (t: any) => t.title === "SGST" || t.title?.includes("State"),
            )?.amount,
          ) || round2(splitTaxAmount / 2);

        console.log(
          `📄 Creating atomic split bill ${i + 1}/${splits.length} for ${split.customer_name}`,
        );

        // Create split bill atomically
        const { data: newBill, error: billError } = (await supabase.rpc(
          "create_bill_atomic",
          {
            p_restaurant_id: order.restaurant_id,
            p_order_id: order.id,
            p_customer_name: split.customer_name,
            p_customer_phone: order.customer_phone,
            p_customer_email: order.customer_email,
            p_customer_address: order.customer_address,
            p_customer_gstin: order.customer_gst,
            p_is_gst_bill: order.is_gst_bill || false,
            p_table_number:
              order.table_number || existingBills?.[0]?.table_number,
            p_order_type: order.order_type,
            p_subtotal: splitSubtotal,
            p_tax_amount: splitTaxAmount,
            p_discount_amount: splitDiscountAmount,
            p_discount_percentage: orderDiscountPercentage,
            p_discount_reason: order.discount_reason || null,
            p_discount_code: order.discount_code || null,
            p_tax_breakdown: splitTaxBreakdown,
            p_cgst_amount: splitCgstAmount,
            p_sgst_amount: splitSgstAmount,
            p_service_charge: splitServiceCharge,
            p_round_off: splitRoundOff,
            p_total_amount: splitTotalAmount,
            p_due_amount: splitTotalAmount,
            p_paid_amount: 0,
            p_payment_status: "PENDING",
            p_bill_status: "ACTIVE",
            p_billed_by: userId || existingBills?.[0]?.billed_by,
            p_custom_bill_number:
              i === 0 && reservedBillNumber ? reservedBillNumber : null,
          },
        )) as { data: any; error: any };

        if (billError) {
          console.error(`❌ Error creating split bill ${i + 1}:`, billError);
          const incomingDetails =
            split?.details && typeof split.details === "object"
              ? split.details
              : {};
          updatedSplits.push({
            ...split,
            details: {
              ...splitDetailsSeed,
              ...incomingDetails,
            },
          });
        } else if (newBill) {
          const incomingDetails =
            split?.details && typeof split.details === "object"
              ? split.details
              : {};
          updatedSplits.push({
            ...split,
            details: {
              ...splitDetailsSeed,
              ...incomingDetails,
            },
            bill_id: newBill.id,
            reserved_bill_number: newBill.bill_number,
          });
          console.log(`✅ Created split bill: ${newBill.bill_number}`);
        }
      }

      // 4. Update core order to mark as split and save the final configuration with bill links
      const { error: updateOrderError } = await supabase
        .from("pos_orders")
        .update({
          status: "BILLING",
          is_split_bill: true,
          split_config: updatedSplits,
          updated_at: new Date().toISOString(),
        })
        .eq("id", orderId);

      if (updateOrderError) throw updateOrderError;

      // ✅ Clear table reference if it's a Dine-In order (User requested fix)
      if (order.table_id && order.order_type === "DINE_IN") {
        console.log(
          `🧹 [SPLIT-FIX] Clearing table ${order.table_id} reference for split order ${orderId}`,
        );
        await setTableAvailableIfCurrentOrder(io, {
          tableId: order.table_id,
          orderId: order.id,
          restaurantId: order.restaurant_id,
          source: "splitBill:table-clear-on-split",
        });
      }

      // 5. Emit order-updated event
      io.to(`restaurant:${order.restaurant_id}`).emit("order-updated", {
        orderId: orderId,
        is_split_bill: true,
        splits_count: updatedSplits.length,
      });

      res.json({
        success: true,
        message: `Order split successfully into ${updatedSplits.length} consistent bills`,
        data: {
          splits: updatedSplits,
        },
      });
    } catch (error: any) {
      console.error("❌ Split Bill error:", error);
      res
        .status(500)
        .json({
          success: false,
          error: error.message || "Failed to split bill",
        });
    }
  },

  // Empty Table - Clear table after payment
  emptyTable: async (req: Request, res: Response) => {
    const io: Server = req.app.get("io");
    const { tableId } = req.params;

    try {
      console.log(`🧹 Emptying table: ${tableId}`);

      // Update table status to AVAILABLE
      const { data: table, error } = await supabase
        .from("restaurant_tables")
        .update({
          status: "AVAILABLE",
          current_order_id: null,
          occupied_at: null,
          current_covers: 0,
        })
        .eq("id", tableId)
        .select()
        .single();

      if (error) throw error;

      // Emit table update event
      io.to(`restaurant:${table.restaurant_id}`).emit("table-updated", {
        tableId,
        status: "AVAILABLE",
        orderId: null,
      });

      console.log(`✅ Table emptied: ${table.table_number}`);

      res.json({ success: true, data: table });
    } catch (error: any) {
      console.error("❌ Empty Table error:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  },

  // Move Table - Transfer order from one table to another
  moveTable: async (req: Request, res: Response) => {
    const io: Server = req.app.get("io");
    const { orderId } = req.params;
    const {
      newTableId,
      moveType = "complete", // 'complete' | 'kot' | 'items'
      kotIds = [], // For KOT move
      itemIds = [], // For item move
      itemQuantities = {}, // For item move quantities
    } = req.body;
    const userId = req.headers["x-user-id"] as string;

    try {
      console.log(`🔄 Moving order ${orderId} to table ${newTableId}`);

      // 1. Get the order with current table info
      const { data: order, error: orderError } = await supabase
        .from("pos_orders")
        .select(
          `
                    id,
                    table_id,
                    restaurant_id,
                    order_type,
                    covers,
                    status,
                    customer_name,
                    customer_phone,
                    customer_email,
                    customer_address,
                    customer_gst,
                    is_gst_bill,
                    number_of_person,
                    captain_id,
                    birthday,
                    anniversary,
                    locality
                `,
        )
        .eq("id", orderId)
        .single();

      if (orderError) throw orderError;
      if (!order) {
        return res
          .status(404)
          .json({ success: false, error: "Order not found" });
      }

      // Validate order type (only DINE_IN orders can be moved)
      if (order.order_type !== "DINE_IN") {
        return res.status(400).json({
          success: false,
          error: "Only dine-in orders can be moved to another table",
        });
      }

      // Validate order status (can't move completed/cancelled orders)
      if (
        order.status === "COMPLETED" ||
        order.status === "CANCELLED" ||
        order.status === "VOID"
      ) {
        return res.status(400).json({
          success: false,
          error: "Cannot move completed, cancelled, or voided orders",
        });
      }

      const oldTableId = order.table_id;

      // 2. Get old and new table info
      const { data: oldTable, error: oldTableError } = oldTableId
        ? await supabase
            .from("restaurant_tables")
            .select("id, table_number, restaurant_id, status, occupied_at")
            .eq("id", oldTableId)
            .single()
        : { data: null, error: null };

      if (oldTableError && oldTableId) throw oldTableError;

      const { data: newTable, error: newTableError } = await supabase
        .from("restaurant_tables")
        .select(
          "id, table_number, restaurant_id, status, current_order_id, occupied_at",
        )
        .eq("id", newTableId)
        .single();

      if (newTableError) throw newTableError;
      if (!newTable) {
        return res
          .status(404)
          .json({ success: false, error: "New table not found" });
      }

      // Validate restaurant match
      if (newTable.restaurant_id !== order.restaurant_id) {
        return res.status(400).json({
          success: false,
          error: "Cannot move order to table in different restaurant",
        });
      }

      // Validate new table is available or can be occupied
      if (newTable.status === "BLOCKED") {
        return res.status(400).json({
          success: false,
          error: "Cannot move order to a blocked table",
        });
      }

      // Allow moving to occupied tables (will merge orders)
      // Only block if it's the same order (no-op)
      if (newTable.current_order_id && newTable.current_order_id === orderId) {
        return res.status(400).json({
          success: false,
          error: "Order is already on this table",
        });
      }

      // 3. Handle different move types
      const targetOrderId = newTable.current_order_id;
      const sourceOccupiedAt = oldTable?.occupied_at || null;
      const isTargetAlreadyOccupied =
        Boolean(newTable.current_order_id) ||
        newTable.status === "OCCUPIED" ||
        newTable.status === "BILLING" ||
        newTable.status === "PRINTED";
      let finalOrderId = orderId;
      let mergedOrderId = null;

      if (moveType === "kot") {
        // KOT Move: Move specific KOTs and their items
        if (!kotIds || kotIds.length === 0) {
          return res.status(400).json({
            success: false,
            error: "No KOTs selected to move",
          });
        }

        console.log(
          `🔄 Moving KOTs ${kotIds.join(", ")} from Order ${orderId} to Table ${newTable.table_number}`,
        );

        // Get or create target order
        let targetOrderIdForKOT = targetOrderId;
        if (!targetOrderIdForKOT || targetOrderIdForKOT === orderId) {
          // Create new order on target table
          const orderNumber = await generateOrderNumber(order.restaurant_id);
          const { data: newTargetOrder, error: createOrderError } =
            await supabase
              .from("pos_orders")
              .insert({
                restaurant_id: order.restaurant_id,
                order_number: orderNumber,
                table_id: newTableId,
                order_type: order.order_type,
                covers: order.covers || 1,
                status: "PENDING",
                subtotal: 0,
                tax_amount: 0,
                discount_amount: 0,
                total_amount: 0,
              })
              .select()
              .single();

          if (createOrderError) throw createOrderError;
          targetOrderIdForKOT = newTargetOrder.id;
          console.log(
            `✅ Created new Order ${targetOrderIdForKOT} on Table ${newTable.table_number}`,
          );
        } else {
          // Target order already exists - update its table_id to ensure it points to the new table
          const { error: updateTargetOrderError } = await supabase
            .from("pos_orders")
            .update({
              table_id: newTableId,
              updated_at: new Date().toISOString(),
            })
            .eq("id", targetOrderIdForKOT);

          if (updateTargetOrderError) {
            console.warn(
              "⚠️ Error updating target order table_id:",
              updateTargetOrderError,
            );
          } else {
            console.log(
              `✅ Updated target Order ${targetOrderIdForKOT} table_id to ${newTableId}`,
            );
          }
        }

        // Get selected KOTs
        const { data: selectedKOTs, error: kotFetchError } = await supabase
          .from("kot_tickets")
          .select("id, kot_number, items")
          .eq("order_id", orderId)
          .in("id", kotIds);

        if (kotFetchError) throw kotFetchError;
        if (!selectedKOTs || selectedKOTs.length === 0) {
          return res.status(404).json({
            success: false,
            error: "Selected KOTs not found",
          });
        }

        // Extract item IDs from KOT items (items is JSONB array)
        const kotItemIds: string[] = [];
        selectedKOTs.forEach((kot: any) => {
          if (Array.isArray(kot.items)) {
            kot.items.forEach((item: any) => {
              // Items in KOT JSONB might have different structures
              // Try to find item_id or id field
              const itemId = item.item_id || item.id;
              if (itemId) {
                kotItemIds.push(itemId);
              }
            });
          }
        });

        // Get order items that belong to these KOTs
        // Use kot_number to find items, but also handle items that might not have kot_number set
        const kotNumbers = selectedKOTs
          .map((k: any) => k.kot_number)
          .filter(Boolean);
        console.log(`🔍 Looking for items with KOT numbers:`, kotNumbers);

        let kotOrderItems: any[] = [];
        if (kotNumbers.length > 0) {
          const { data: itemsByKOT, error: kotItemsError } = await supabase
            .from("pos_order_items")
            .select("*")
            .eq("order_id", orderId)
            .in("kot_number", kotNumbers);

          if (kotItemsError) {
            console.warn(
              "⚠️ Error fetching items by KOT number:",
              kotItemsError,
            );
          } else {
            kotOrderItems = itemsByKOT || [];
            console.log(`📦 Found ${kotOrderItems.length} items by KOT number`);
          }
        }

        // Also try to get items by matching item IDs from KOT JSONB (fallback)
        // This handles cases where kot_number might not be set correctly
        if (kotItemIds.length > 0 && kotOrderItems.length === 0) {
          console.log(
            `🔍 Fallback: Looking for items by item IDs from KOT JSONB:`,
            kotItemIds,
          );
          const { data: itemsByIds, error: itemsByIdsError } = await supabase
            .from("pos_order_items")
            .select("*")
            .eq("order_id", orderId)
            .in("item_id", kotItemIds)
            .eq("is_cancelled", false)
            .gt("quantity", 0);

          if (itemsByIdsError) {
            console.warn(
              "⚠️ Error fetching items by item IDs:",
              itemsByIdsError,
            );
          } else if (itemsByIds && itemsByIds.length > 0) {
            console.log(
              `📦 Found ${itemsByIds.length} items by item IDs (fallback)`,
            );
            kotOrderItems = itemsByIds;
          }
        }

        // Move items to target order
        if (kotOrderItems && kotOrderItems.length > 0) {
          const itemIdsToMove = kotOrderItems.map((item: any) => item.id);
          console.log(
            `🔄 Moving ${kotOrderItems.length} items to Order ${targetOrderIdForKOT}:`,
            itemIdsToMove,
          );

          const { error: moveItemsError } = await supabase
            .from("pos_order_items")
            .update({
              order_id: targetOrderIdForKOT,
              updated_at: new Date().toISOString(),
            })
            .in("id", itemIdsToMove);

          if (moveItemsError) {
            console.error("❌ Error moving items:", moveItemsError);
            throw moveItemsError;
          }
          console.log(
            `✅ Successfully moved ${kotOrderItems.length} items from KOTs to Order ${targetOrderIdForKOT}`,
          );
        } else {
          console.warn(`⚠️ No items found to move for selected KOTs`);
        }

        // Move KOTs to target order
        const { error: moveKOTsError } = await supabase
          .from("kot_tickets")
          .update({
            order_id: targetOrderIdForKOT,
            table_number: newTable.table_number,
            updated_at: new Date().toISOString(),
          })
          .in("id", kotIds);

        if (moveKOTsError) throw moveKOTsError;
        console.log(
          `✅ Moved ${selectedKOTs.length} KOT(s) to Order ${targetOrderIdForKOT}`,
        );

        // Recalculate both orders using helper function
        await recalculateOrderTotalsAndTax(orderId, io);
        await recalculateOrderTotalsAndTax(targetOrderIdForKOT, io);

        finalOrderId = targetOrderIdForKOT;
        mergedOrderId = null;

        // Check if source order is now empty (no KOTs and no items)
        const { data: remainingKOTs, error: remainingKOTsError } =
          await supabase
            .from("kot_tickets")
            .select("id")
            .eq("order_id", orderId);

        if (remainingKOTsError) {
          console.warn("⚠️ Error checking remaining KOTs:", remainingKOTsError);
        }

        const { data: remainingItems, error: remainingItemsError } =
          await supabase
            .from("pos_order_items")
            .select("id")
            .eq("order_id", orderId)
            .eq("is_cancelled", false)
            .gt("quantity", 0);

        if (remainingItemsError) {
          console.warn(
            "⚠️ Error checking remaining items:",
            remainingItemsError,
          );
        }

        const hasRemainingKOTs = remainingKOTs && remainingKOTs.length > 0;
        const hasRemainingItems = remainingItems && remainingItems.length > 0;

        // If source order is empty (no KOTs and no items), cancel it and make table AVAILABLE
        if (!hasRemainingKOTs && !hasRemainingItems && oldTableId && oldTable) {
          console.log(
            `📭 Source order ${orderId} is now empty. Cancelling order and making table ${oldTable.table_number} AVAILABLE`,
          );

          // Cancel the source order and clear its table_id
          const { error: cancelOrderError } = await supabase
            .from("pos_orders")
            .update({
              status: "CANCELLED",
              table_id: null, // Clear table_id since order is cancelled
              updated_at: new Date().toISOString(),
            })
            .eq("id", orderId);

          if (cancelOrderError) {
            console.warn("⚠️ Error cancelling empty order:", cancelOrderError);
          } else {
            console.log(
              `✅ Cancelled empty order ${orderId} and cleared table_id`,
            );
            await resetBillsForCancelledOrder(
              orderId,
              new Date().toISOString(),
            );
          }

          // Make old table AVAILABLE
          try {
            const released = await setTableAvailableIfCurrentOrder(io, {
              tableId: oldTableId,
              orderId,
              restaurantId: order.restaurant_id,
              source: "moveTable:source-order-empty:kot-flow",
            });

            if (released) {
              console.log(`✅ Made table ${oldTable.table_number} AVAILABLE`);
            }
          } catch (oldTableUpdateError) {
            console.warn(
              "⚠️ Error updating old table status:",
              oldTableUpdateError,
            );
          }
        }

        // Update target table to OCCUPIED (always update, even if order existed)
        // This ensures the table points to the correct order after KOT move
        const targetTableUpdateDataForKOT: any = {
          status: "OCCUPIED",
          current_order_id: targetOrderIdForKOT,
          current_covers: order.covers || 1,
          updated_at: new Date().toISOString(),
        };
        if (isTargetAlreadyOccupied) {
          console.log(
            `⏱️ [MOVE_TABLE][KOT] Preserving occupied_at on occupied target table ${newTable.table_number}: ${newTable.occupied_at || "null"}`,
          );
        } else {
          targetTableUpdateDataForKOT.occupied_at =
            sourceOccupiedAt || new Date().toISOString();
          console.log(
            `⏱️ [MOVE_TABLE][KOT] Setting occupied_at from source table ${oldTable?.table_number || oldTableId}: ${targetTableUpdateDataForKOT.occupied_at}`,
          );
        }

        const { error: newTableUpdateError } = await supabase
          .from("restaurant_tables")
          .update(targetTableUpdateDataForKOT)
          .eq("id", newTableId);

        if (newTableUpdateError) {
          console.warn(
            "⚠️ Error updating target table status:",
            newTableUpdateError,
          );
        } else {
          console.log(
            `✅ Updated target table ${newTable.table_number} to OCCUPIED with Order ${targetOrderIdForKOT}`,
          );
        }

        // Emit table-updated event for target table
        io.to(`restaurant:${order.restaurant_id}`).emit("table-updated", {
          tableId: newTableId,
          status: "OCCUPIED",
          orderId: targetOrderIdForKOT,
          current_order_id: targetOrderIdForKOT,
          tableNumber: newTable.table_number,
        });

        // Emit order-updated events
        io.to(`restaurant:${order.restaurant_id}`).emit("order-updated", {
          orderId: orderId,
          tableId: order.table_id,
        });
        io.to(`restaurant:${order.restaurant_id}`).emit("order-updated", {
          orderId: targetOrderIdForKOT,
          tableId: newTableId,
        });

        console.log(
          `✅ KOT move completed: Order ${orderId} → Order ${targetOrderIdForKOT} on table ${newTable.table_number}`,
        );

        // Generate and print MOVE KOT
        try {
          const movedKOTNumbers = selectedKOTs
            .map((k: any) => k.kot_number)
            .filter(Boolean);
          await generateMoveKOT(
            targetOrderIdForKOT,
            order.restaurant_id,
            oldTable?.table_number || null,
            newTable.table_number,
            "kot",
            io,
            movedKOTNumbers,
            [],
          );
        } catch (moveKOTError: any) {
          console.error(
            "❌ Error generating MOVE KOT for KOT move:",
            moveKOTError,
          );
          // Don't fail the move operation if KOT generation fails
        }

        // Emit move-table socket event to notify all app users
        io.to(`restaurant:${order.restaurant_id}`).emit("move-table", {});

        return res.json({
          success: true,
          data: {
            orderId: targetOrderIdForKOT,
            sourceOrderId: orderId,
            oldTableId: order.table_id,
            oldTableNumber: oldTable?.table_number || null,
            newTableId: newTableId,
            newTableNumber: newTable.table_number,
            moveType: "kot",
            kotIds: kotIds,
          },
        });
      } else if (moveType === "items") {
        // Item Move: Move specific items
        if (!itemIds || itemIds.length === 0) {
          return res.status(400).json({
            success: false,
            error: "No items selected to move",
          });
        }

        console.log(
          `🔄 Moving ${itemIds.length} items from Order ${orderId} to Table ${newTable.table_number}`,
        );

        // Get or create target order
        let targetOrderIdForItems = targetOrderId;
        if (!targetOrderIdForItems || targetOrderIdForItems === orderId) {
          // Create new order on target table
          const orderNumber = await generateOrderNumber(order.restaurant_id);
          const { data: newTargetOrder, error: createOrderError } =
            await supabase
              .from("pos_orders")
              .insert({
                restaurant_id: order.restaurant_id,
                order_number: orderNumber,
                table_id: newTableId,
                order_type: order.order_type,
                covers: order.covers || 1,
                status: "PENDING",
                subtotal: 0,
                tax_amount: 0,
                discount_amount: 0,
                total_amount: 0,
              })
              .select()
              .single();

          if (createOrderError) throw createOrderError;
          targetOrderIdForItems = newTargetOrder.id;
          console.log(
            `✅ Created new Order ${targetOrderIdForItems} on Table ${newTable.table_number}`,
          );
        }

        // Get items to move (capture old KOT numbers BEFORE moving)
        const { data: itemsToMove, error: itemsFetchError } = await supabase
          .from("pos_order_items")
          .select("*")
          .eq("order_id", orderId)
          .in("id", itemIds)
          .eq("is_cancelled", false);

        if (itemsFetchError) throw itemsFetchError;
        if (!itemsToMove || itemsToMove.length === 0) {
          return res.status(404).json({
            success: false,
            error: "Selected items not found or already cancelled",
          });
        }

        // Store original KOT numbers for MOVE KOT (before items are moved)
        const itemsWithOldKOT = itemsToMove.map((item: any) => ({
          ...item,
          old_kot_number: item.kot_number || null,
        }));

        // Check if items can be moved (not SERVED/READY)
        const cannotMoveItems = itemsToMove.filter((item: any) =>
          ["SERVED", "READY"].includes(item.status),
        );

        if (cannotMoveItems.length > 0) {
          return res.status(400).json({
            success: false,
            error: `Cannot move items that are SERVED or READY: ${cannotMoveItems.map((i: any) => i.item_name).join(", ")}`,
          });
        }

        // STEP 1: Group items by KOT number to determine which KOTs to move entirely
        const itemsByKOT: Record<string, any[]> = {};
        const itemsWithoutKOT: any[] = [];

        for (const item of itemsToMove) {
          const kotNumber = item.kot_number;
          if (kotNumber && kotNumber !== "NO_KOT" && kotNumber.trim() !== "") {
            if (!itemsByKOT[kotNumber]) {
              itemsByKOT[kotNumber] = [];
            }
            itemsByKOT[kotNumber].push(item);
          } else {
            itemsWithoutKOT.push(item);
          }
        }

        console.log(
          `📊 Items grouped by KOT: ${Object.keys(itemsByKOT).length} KOT(s), ${itemsWithoutKOT.length} items without KOT`,
        );

        // STEP 2: For each KOT, check if ALL items are being moved
        const kotsToMoveEntirely: string[] = []; // KOT numbers where ALL items are moved
        const kotsToKeepPartial: string[] = []; // KOT numbers where only SOME items are moved

        for (const [kotNumber, kotItems] of Object.entries(itemsByKOT)) {
          // Fetch all items in this KOT from the source order
          const { data: allKOTItems, error: kotItemsError } = await supabase
            .from("pos_order_items")
            .select("id")
            .eq("order_id", orderId)
            .eq("kot_number", kotNumber)
            .eq("is_cancelled", false)
            .gt("quantity", 0);

          if (kotItemsError) {
            console.warn(
              `⚠️ Error fetching items for KOT ${kotNumber}:`,
              kotItemsError,
            );
            continue;
          }

          const allKOTItemIds = (allKOTItems || []).map((i: any) => i.id);
          const movingKOTItemIds = kotItems.map((i: any) => i.id);

          // Check if ALL items from this KOT are being moved
          const allItemsMoving =
            movingKOTItemIds.length === allKOTItemIds.length &&
            movingKOTItemIds.every((id) => allKOTItemIds.includes(id));

          if (allItemsMoving) {
            kotsToMoveEntirely.push(kotNumber);
            console.log(
              `✅ KOT ${kotNumber}: ALL items moving → Will move entire KOT`,
            );
          } else {
            kotsToKeepPartial.push(kotNumber);
            console.log(
              `⚠️ KOT ${kotNumber}: Only SOME items moving → Will keep KOT, generate new for moved items`,
            );
          }
        }

        // STEP 3: Handle item quantities and KOT associations
        const itemsToUpdate: any[] = [];
        const kotsToMove: string[] = []; // Track KOTs that will be moved entirely

        for (const item of itemsToMove) {
          const requestedQty = itemQuantities?.[item.id] || item.quantity;
          const actualQty = Math.min(requestedQty, item.quantity);
          const kotNumber = item.kot_number;
          const isMovingEntireKOT =
            kotNumber && kotsToMoveEntirely.includes(kotNumber);

          if (actualQty < item.quantity) {
            // Partial move: Update original item quantity and create new item
            const remainingQty = item.quantity - actualQty;

            // Update original item with remaining quantity
            await supabase
              .from("pos_order_items")
              .update({
                quantity: remainingQty,
                line_total: item.unit_price * remainingQty,
                total_amount:
                  item.unit_price * remainingQty +
                  item.tax_amount * (remainingQty / item.quantity),
                tax_amount: item.tax_amount * (remainingQty / item.quantity),
                kot_number: isMovingEntireKOT ? null : kotNumber, // Remove KOT if entire KOT moving
                updated_at: new Date().toISOString(),
              })
              .eq("id", item.id);

            // Create new item with moved quantity
            itemsToUpdate.push({
              ...item,
              id: undefined, // New item
              order_id: targetOrderIdForItems,
              quantity: actualQty,
              line_total: item.unit_price * actualQty,
              total_amount:
                item.unit_price * actualQty +
                item.tax_amount * (actualQty / item.quantity),
              tax_amount: item.tax_amount * (actualQty / item.quantity),
              kot_number: isMovingEntireKOT ? kotNumber : null, // Keep KOT if entire KOT moving, else null
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            });
          } else {
            // Full move: Just update order_id
            itemsToUpdate.push({
              id: item.id,
              order_id: targetOrderIdForItems,
              kot_number: isMovingEntireKOT ? kotNumber : null, // Keep KOT if entire KOT moving, else null
              updated_at: new Date().toISOString(),
            });

            if (isMovingEntireKOT && !kotsToMove.includes(kotNumber)) {
              kotsToMove.push(kotNumber);
            }
          }
        }

        // Track moved item IDs for KOT generation
        const movedItemIds: string[] = [];
        const newItemData: any[] = [];
        // Track items that kept their old KOT (for MOVE KOT)
        const itemsWithKeptKOT: any[] = [];

        // Update or insert items
        for (const itemUpdate of itemsToUpdate) {
          if (itemUpdate.id) {
            // Update existing item
            movedItemIds.push(itemUpdate.id);

            // If KOT was kept (not null), track it for MOVE KOT
            if (itemUpdate.kot_number) {
              const originalItem = itemsWithOldKOT.find(
                (oi: any) => oi.id === itemUpdate.id,
              );
              if (originalItem) {
                itemsWithKeptKOT.push({
                  ...itemUpdate,
                  old_kot_number:
                    originalItem.old_kot_number ||
                    originalItem.kot_number ||
                    null,
                  new_kot_number: itemUpdate.kot_number, // Same as old (kept)
                });
              }
            }

            const { error: updateError } = await supabase
              .from("pos_order_items")
              .update({
                order_id: itemUpdate.order_id,
                kot_number: itemUpdate.kot_number,
                updated_at: itemUpdate.updated_at,
              })
              .eq("id", itemUpdate.id);

            if (updateError) throw updateError;
          } else {
            // Insert new item (for partial moves)
            const { id, ...newItem } = itemUpdate;
            newItemData.push(newItem);
          }
        }

        // Insert new items (for partial moves) and track their IDs
        if (newItemData.length > 0) {
          const { data: insertedItems, error: insertError } = await supabase
            .from("pos_order_items")
            .insert(newItemData)
            .select("id");

          if (insertError) throw insertError;
          if (insertedItems) {
            insertedItems.forEach((item: any) => movedItemIds.push(item.id));
          }
        }

        console.log(
          `✅ Moved ${itemsToMove.length} item(s) to Order ${targetOrderIdForItems}`,
        );

        // STEP 4: Move entire KOTs if all their items were moved
        if (kotsToMove.length > 0) {
          console.log(
            `🎫 Moving ${kotsToMove.length} entire KOT(s) to Order ${targetOrderIdForItems}`,
          );

          for (const kotNumber of kotsToMove) {
            // Find the KOT ticket
            const { data: kotTickets, error: kotFetchError } = await supabase
              .from("kot_tickets")
              .select("*")
              .eq("order_id", orderId)
              .eq("kot_number", kotNumber)
              .in("status", [
                "PENDING",
                "PRINTED",
                "ACKNOWLEDGED",
                "PREPARING",
              ]);

            if (kotFetchError) {
              console.warn(
                `⚠️ Error fetching KOT ${kotNumber}:`,
                kotFetchError,
              );
              continue;
            }

            if (kotTickets && kotTickets.length > 0) {
              // Move each KOT ticket to the target order
              for (const kot of kotTickets) {
                const { error: moveKOTError } = await supabase
                  .from("kot_tickets")
                  .update({
                    order_id: targetOrderIdForItems,
                    table_number: newTable.table_number,
                    updated_at: new Date().toISOString(),
                  })
                  .eq("id", kot.id);

                if (moveKOTError) {
                  console.warn(
                    `⚠️ Error moving KOT ${kotNumber}:`,
                    moveKOTError,
                  );
                } else {
                  console.log(
                    `✅ Moved KOT ${kotNumber} to Order ${targetOrderIdForItems}`,
                  );
                }
              }
            }
          }

          // If this "items move" resulted in moving entire KOT(s),
          // we should still print a MOVE notification. Treat it as a KOT move notification.
          try {
            const movedKOTNumbers = [...new Set(kotsToMove)].filter(Boolean);
            if (movedKOTNumbers.length > 0) {
              await generateMoveKOT(
                targetOrderIdForItems,
                order.restaurant_id,
                oldTable?.table_number || null,
                newTable.table_number,
                "kot",
                io,
                movedKOTNumbers,
                [],
              );
            }
          } catch (moveKOTError: any) {
            console.error(
              "❌ Error generating MOVE KOT for full-KOT item move:",
              moveKOTError,
            );
          }
        }

        // STEP 5: Generate new KOTs only for items that don't belong to moved KOTs
        const itemsNeedingNewKOT = movedItemIds.filter((itemId: string) => {
          const item = itemsToMove.find((i: any) => i.id === itemId);
          if (!item) return false;
          const kotNumber = item.kot_number;
          // Need new KOT if: no KOT, or KOT is being partially moved
          return (
            !kotNumber ||
            kotNumber === "NO_KOT" ||
            kotsToKeepPartial.includes(kotNumber)
          );
        });

        if (itemsNeedingNewKOT.length > 0) {
          console.log(
            `🎫 Generating new KOT for ${itemsNeedingNewKOT.length} item(s) in Order ${targetOrderIdForItems}`,
          );

          // Fetch the moved items that need new KOTs
          const { data: movedItemsNeedingKOT, error: fetchMovedItemsError } =
            await supabase
              .from("pos_order_items")
              .select("*")
              .eq("order_id", targetOrderIdForItems)
              .in("id", itemsNeedingNewKOT)
              .eq("is_cancelled", false)
              .gt("quantity", 0);

          if (fetchMovedItemsError) {
            console.warn(
              "⚠️ Error fetching moved items for KOT generation:",
              fetchMovedItemsError,
            );
          } else if (movedItemsNeedingKOT && movedItemsNeedingKOT.length > 0) {
            // Generate KOT for moved items (but don't print - only MOVE notification will be printed)
            try {
              const userId = req.headers["x-user-id"] as string | undefined;
              const kotTickets = await generateKOTForOrderV2(
                targetOrderIdForItems,
                order.restaurant_id,
                movedItemsNeedingKOT,
                io,
                false, // Don't print regular KOT - only MOVE notification will be printed
                undefined, // No custom date
                undefined,
                userId, // No custom date
              );

              if (kotTickets && kotTickets.length > 0) {
                console.log(
                  `✅ Generated ${kotTickets.length} new KOT(s) for moved items`,
                );

                // Track old and new KOT numbers for MOVE KOT
                const itemsWithKOTInfo: any[] = [];

                // Update moved items with new KOT numbers
                for (const kot of kotTickets) {
                  if (kot.items && Array.isArray(kot.items)) {
                    // Extract item IDs from KOT items
                    const kotItemIds = kot.items
                      .map((item: any) => item.order_item_id || item.id)
                      .filter(Boolean);

                    if (kotItemIds.length > 0) {
                      // Get original items to track old KOT numbers
                      const { data: originalItems } = await supabase
                        .from("pos_order_items")
                        .select("*")
                        .in("id", kotItemIds)
                        .eq("order_id", targetOrderIdForItems);

                      // Update items with KOT number
                      const { error: updateKOTError } = await supabase
                        .from("pos_order_items")
                        .update({
                          kot_number: kot.kot_number,
                          updated_at: new Date().toISOString(),
                        })
                        .in("id", kotItemIds)
                        .eq("order_id", targetOrderIdForItems);

                      if (updateKOTError) {
                        console.warn(
                          `⚠️ Error updating items with KOT number ${kot.kot_number}:`,
                          updateKOTError,
                        );
                      } else {
                        console.log(
                          `✅ Updated ${kotItemIds.length} items with KOT number ${kot.kot_number}`,
                        );

                        // Track items with KOT info for MOVE KOT
                        if (originalItems) {
                          originalItems.forEach((origItem: any) => {
                            // Find corresponding item in itemsWithOldKOT to get old KOT number
                            const originalItem = itemsWithOldKOT.find(
                              (oi: any) => oi.id === origItem.id,
                            );
                            if (originalItem) {
                              itemsWithKOTInfo.push({
                                ...origItem,
                                old_kot_number:
                                  originalItem.old_kot_number ||
                                  originalItem.kot_number ||
                                  null,
                                new_kot_number: kot.kot_number,
                              });
                            }
                          });
                        }
                      }
                    }
                  }
                }

                // Generate MOVE KOT for items move (include items with kept KOTs too)
                const allMovedItemsWithKOT = [
                  ...itemsWithKOTInfo,
                  ...itemsWithKeptKOT,
                ];
                if (allMovedItemsWithKOT.length > 0) {
                  try {
                    await generateMoveKOT(
                      targetOrderIdForItems,
                      order.restaurant_id,
                      oldTable?.table_number || null,
                      newTable.table_number,
                      "items",
                      io,
                      [],
                      allMovedItemsWithKOT,
                    );
                  } catch (moveKOTError: any) {
                    console.error(
                      "❌ Error generating MOVE KOT for items move:",
                      moveKOTError,
                    );
                    // Don't fail the move operation if KOT generation fails
                  }
                }
              } else {
                console.warn("⚠️ No KOTs were generated for moved items");
              }
            } catch (kotError: any) {
              console.error(
                "❌ Error generating KOT for moved items:",
                kotError,
              );
              // Don't throw - continue with order recalculation even if KOT generation fails
            }
          } else {
            console.warn(
              "⚠️ No moved items found in target order for KOT generation",
            );
          }
        }

        // STEP 6: Check and update/cancel KOTs from source order
        // Note: Only check kotsToKeepPartial because kotsToMoveEntirely were already moved in STEP 4
        // Also check all original KOT numbers from moved items to catch edge cases
        const originalKOTNumbers = [
          ...new Set(
            itemsToMove
              .map((item: any) => item.kot_number)
              .filter((k: string) => k && k !== "NO_KOT"),
          ),
        ];
        const kotsToCheck = [
          ...new Set([...kotsToKeepPartial, ...originalKOTNumbers]),
        ];

        console.log(
          `🔍 Checking ${kotsToCheck.length} KOT(s) for cleanup: ${kotsToCheck.join(", ")}`,
        );

        for (const kotNumber of kotsToCheck) {
          // Skip if this KOT was moved entirely (it's no longer on source order)
          if (kotsToMoveEntirely.includes(kotNumber)) {
            console.log(
              `⏭️ Skipping KOT ${kotNumber} - it was moved entirely to target order`,
            );
            continue;
          }

          // Check if KOT has any remaining items on source order
          const { data: remainingKOTItems, error: checkKOTError } =
            await supabase
              .from("pos_order_items")
              .select("*")
              .eq("order_id", orderId)
              .eq("kot_number", kotNumber)
              .eq("is_cancelled", false)
              .gt("quantity", 0);

          if (checkKOTError) {
            console.warn(
              `⚠️ Error checking remaining items for KOT ${kotNumber}:`,
              checkKOTError,
            );
            continue;
          }

          console.log(
            `📊 KOT ${kotNumber} has ${remainingKOTItems.length} remaining item(s) on source order`,
          );

          if (!remainingKOTItems || remainingKOTItems.length === 0) {
            // No remaining items - cancel the KOT
            console.log(
              `🗑️ KOT ${kotNumber} has no remaining items on source order. Cancelling KOT.`,
            );

            const { error: cancelKOTError } = await supabase
              .from("kot_tickets")
              .update({
                status: "CANCELLED",
                updated_at: new Date().toISOString(),
              })
              .eq("order_id", orderId)
              .eq("kot_number", kotNumber)
              .in("status", [
                "PENDING",
                "PRINTED",
                "ACKNOWLEDGED",
                "PREPARING",
              ]);

            if (cancelKOTError) {
              console.warn(
                `⚠️ Error cancelling KOT ${kotNumber}:`,
                cancelKOTError,
              );
            } else {
              console.log(`✅ Cancelled KOT ${kotNumber} from source order`);

              // Emit socket event for KOT cancellation
              io.to(`restaurant:${order.restaurant_id}`).emit("kot-cancelled", {
                orderId: orderId,
                kotNumber: kotNumber,
              });
            }
          } else {
            // Some items remain - update the KOT's items array to reflect current state
            console.log(
              `📝 Updating KOT ${kotNumber} items array to reflect ${remainingKOTItems.length} remaining items`,
            );

            // Build updated items array for KOT
            const updatedKOTItems = remainingKOTItems.map((item: any) => ({
              id: item.id,
              order_item_id: item.id,
              item_id: item.item_id,
              item_name: item.item_name,
              variant_name: item.variant_name || null,
              quantity: item.quantity,
              unit_price: item.unit_price,
              line_total: item.line_total,
              tax_amount: item.tax_amount,
              total_amount: item.total_amount,
              instructions: item.instructions || null,
              status: item.status,
            }));

            // Update the KOT ticket's items JSONB field
            const { error: updateKOTError } = await supabase
              .from("kot_tickets")
              .update({
                items: updatedKOTItems,
                total_items: remainingKOTItems.length,
                updated_at: new Date().toISOString(),
              })
              .eq("order_id", orderId)
              .eq("kot_number", kotNumber)
              .in("status", [
                "PENDING",
                "PRINTED",
                "ACKNOWLEDGED",
                "PREPARING",
              ]);

            if (updateKOTError) {
              console.warn(
                `⚠️ Error updating KOT ${kotNumber} items array:`,
                updateKOTError,
              );
            } else {
              console.log(
                `✅ Updated KOT ${kotNumber} items array - now shows ${remainingKOTItems.length} items`,
              );

              // Emit socket event for KOT update
              io.to(`restaurant:${order.restaurant_id}`).emit("kot-updated", {
                orderId: orderId,
                kotNumber: kotNumber,
                items: updatedKOTItems,
                totalItems: remainingKOTItems.length,
              });
            }
          }
        }

        // Recalculate both orders using helper function
        await recalculateOrderTotalsAndTax(orderId, io);
        await recalculateOrderTotalsAndTax(targetOrderIdForItems, io);

        finalOrderId = targetOrderIdForItems;
        mergedOrderId = null;

        // Check if source order is now empty (no KOTs and no items)
        const { data: remainingKOTs, error: remainingKOTsError } =
          await supabase
            .from("kot_tickets")
            .select("id")
            .eq("order_id", orderId);

        if (remainingKOTsError) {
          console.warn("⚠️ Error checking remaining KOTs:", remainingKOTsError);
        }

        const { data: remainingItems, error: remainingItemsError } =
          await supabase
            .from("pos_order_items")
            .select("id")
            .eq("order_id", orderId)
            .eq("is_cancelled", false)
            .gt("quantity", 0);

        if (remainingItemsError) {
          console.warn(
            "⚠️ Error checking remaining items:",
            remainingItemsError,
          );
        }

        const hasRemainingKOTs = remainingKOTs && remainingKOTs.length > 0;
        const hasRemainingItems = remainingItems && remainingItems.length > 0;

        // If source order is empty (no KOTs and no items), cancel it and make table AVAILABLE
        if (!hasRemainingKOTs && !hasRemainingItems && oldTableId && oldTable) {
          console.log(
            `📭 Source order ${orderId} is now empty. Cancelling order and making table ${oldTable.table_number} AVAILABLE`,
          );

          // Cancel the source order and clear its table_id
          const { error: cancelOrderError } = await supabase
            .from("pos_orders")
            .update({
              status: "CANCELLED",
              table_id: null, // Clear table_id since order is cancelled
              updated_at: new Date().toISOString(),
            })
            .eq("id", orderId);

          if (cancelOrderError) {
            console.warn("⚠️ Error cancelling empty order:", cancelOrderError);
          } else {
            console.log(
              `✅ Cancelled empty order ${orderId} and cleared table_id`,
            );
            await resetBillsForCancelledOrder(
              orderId,
              new Date().toISOString(),
            );
          }

          // Make old table AVAILABLE
          try {
            const released = await setTableAvailableIfCurrentOrder(io, {
              tableId: oldTableId,
              orderId,
              restaurantId: order.restaurant_id,
              source: "moveTable:source-order-empty:item-flow",
            });

            if (released) {
              console.log(`✅ Made table ${oldTable.table_number} AVAILABLE`);
            }
          } catch (oldTableUpdateError) {
            console.warn(
              "⚠️ Error updating old table status:",
              oldTableUpdateError,
            );
          }
        }

        // Update target table to OCCUPIED (always update, even if order existed)
        // This ensures the table points to the correct order after item move
        const targetTableUpdateDataForItems: any = {
          status: "OCCUPIED",
          current_order_id: targetOrderIdForItems,
          current_covers: order.covers || 1,
          updated_at: new Date().toISOString(),
        };
        if (isTargetAlreadyOccupied) {
          console.log(
            `⏱️ [MOVE_TABLE][ITEM] Preserving occupied_at on occupied target table ${newTable.table_number}: ${newTable.occupied_at || "null"}`,
          );
        } else {
          targetTableUpdateDataForItems.occupied_at =
            sourceOccupiedAt || new Date().toISOString();
          console.log(
            `⏱️ [MOVE_TABLE][ITEM] Setting occupied_at from source table ${oldTable?.table_number || oldTableId}: ${targetTableUpdateDataForItems.occupied_at}`,
          );
        }

        const { error: newTableUpdateError } = await supabase
          .from("restaurant_tables")
          .update(targetTableUpdateDataForItems)
          .eq("id", newTableId);

        if (newTableUpdateError) {
          console.warn(
            "⚠️ Error updating target table status:",
            newTableUpdateError,
          );
        } else {
          console.log(
            `✅ Updated target table ${newTable.table_number} to OCCUPIED with Order ${targetOrderIdForItems}`,
          );
        }

        // Emit table-updated event for target table
        io.to(`restaurant:${order.restaurant_id}`).emit("table-updated", {
          tableId: newTableId,
          status: "OCCUPIED",
          orderId: targetOrderIdForItems,
          current_order_id: targetOrderIdForItems,
          tableNumber: newTable.table_number,
        });

        // Emit order-updated events
        io.to(`restaurant:${order.restaurant_id}`).emit("order-updated", {
          orderId: orderId,
          tableId: order.table_id,
        });
        io.to(`restaurant:${order.restaurant_id}`).emit("order-updated", {
          orderId: targetOrderIdForItems,
          tableId: newTableId,
        });

        console.log(
          `✅ Item move completed: Order ${orderId} → Order ${targetOrderIdForItems} on table ${newTable.table_number}`,
        );

        // Note: MOVE KOT for items move is generated above after new KOTs are created

        // Emit move-table socket event to notify all app users
        io.to(`restaurant:${order.restaurant_id}`).emit("move-table", {});

        return res.json({
          success: true,
          data: {
            orderId: targetOrderIdForItems,
            sourceOrderId: orderId,
            oldTableId: order.table_id,
            oldTableNumber: oldTable?.table_number || null,
            newTableId: newTableId,
            newTableNumber: newTable.table_number,
            moveType: "items",
            itemIds: itemIds,
          },
        });
      } else if (moveType === "complete") {
        // Complete Move: Existing logic
        if (targetOrderId && targetOrderId !== orderId) {
          // MERGE: Move items from source order to target order
          console.log(
            `🔄 Merging Order ${orderId} into Order ${targetOrderId} on Table ${newTable.table_number}`,
          );

          // Get items from source order
          const { data: sourceItems, error: itemsError } = await supabase
            .from("pos_order_items")
            .select("*")
            .eq("order_id", orderId);

          if (itemsError) throw itemsError;

          // Get target order for totals calculation
          const { data: targetOrder, error: targetOrderError } = await supabase
            .from("pos_orders")
            .select("*")
            .eq("id", targetOrderId)
            .single();

          if (targetOrderError) throw targetOrderError;

          // Overwrite target order customer context with source order customer context.
          // This ensures "full move" keeps the moving table's customer data.
          const { error: overwriteCustomerError } = await supabase
            .from("pos_orders")
            .update({
              customer_name: order.customer_name ?? null,
              customer_phone: order.customer_phone ?? null,
              customer_email: order.customer_email ?? null,
              customer_address: order.customer_address ?? null,
              customer_gst: order.customer_gst ?? null,
              is_gst_bill: order.is_gst_bill ?? false,
              number_of_person: order.number_of_person ?? 1,
              captain_id: order.captain_id ?? null,
              birthday: order.birthday ?? null,
              anniversary: order.anniversary ?? null,
              locality: order.locality ?? null,
              covers: order.covers ?? targetOrder.covers ?? 1,
              updated_at: new Date().toISOString(),
            })
            .eq("id", targetOrderId);

          if (overwriteCustomerError) throw overwriteCustomerError;
          console.log(
            `✅ Overwrote customer data on target order ${targetOrderId} from source order ${orderId}`,
          );

          // Move all items to target order
          if (sourceItems && sourceItems.length > 0) {
            const { error: updateItemsError } = await supabase
              .from("pos_order_items")
              .update({
                order_id: targetOrderId,
                updated_at: new Date().toISOString(),
              })
              .eq("order_id", orderId);

            if (updateItemsError) throw updateItemsError;
            console.log(
              `✅ Moved ${sourceItems.length} items to Order ${targetOrderId}`,
            );
          }

          // Move KOTs to target order
          const { data: sourceKOTs, error: kotsError } = await supabase
            .from("kot_tickets")
            .select("id")
            .eq("order_id", orderId);

          if (kotsError) {
            console.warn("⚠️ Error fetching KOTs:", kotsError);
          } else if (sourceKOTs && sourceKOTs.length > 0) {
            const { error: updateKOTsError } = await supabase
              .from("kot_tickets")
              .update({
                order_id: targetOrderId,
                table_number: newTable.table_number,
                updated_at: new Date().toISOString(),
              })
              .eq("order_id", orderId);

            if (updateKOTsError) {
              console.warn("⚠️ Error updating KOTs:", updateKOTsError);
            } else {
              console.log(
                `✅ Moved ${sourceKOTs.length} KOT(s) to Order ${targetOrderId}`,
              );
            }
          }

          // Recalculate target order totals PROPERLY
          // Get all active items (not cancelled)
          const { data: allItems, error: allItemsError } = await supabase
            .from("pos_order_items")
            .select("line_total, tax_amount, discount_amount, is_cancelled")
            .eq("order_id", targetOrderId);

          if (!allItemsError && allItems) {
            // Filter active items only
            const activeItems = allItems.filter(
              (item: any) => !item.is_cancelled,
            );

            // Calculate subtotal from line_total (before tax)
            const subtotal = activeItems.reduce(
              (sum, item) => sum + (parseFloat(item.line_total) || 0),
              0,
            );

            // Get item-level discounts
            const itemDiscounts = activeItems.reduce(
              (sum, item) => sum + (parseFloat(item.discount_amount) || 0),
              0,
            );

            // Get target order to get order-level discount and restaurant config
            const { data: targetOrder, error: targetOrderError } =
              await supabase
                .from("pos_orders")
                .select(
                  "discount_amount, service_charge, restaurant_id, order_type",
                )
                .eq("id", targetOrderId)
                .single();

            if (targetOrderError) throw targetOrderError;

            // Get restaurant tax configuration
            const { data: restaurant, error: restaurantError } = await supabase
              .from("restaurants")
              .select("taxes, rounding_enabled, rounding_method, rounding_to")
              .eq("id", targetOrder.restaurant_id)
              .single();

            if (restaurantError) throw restaurantError;

            // Calculate order-level discount (from order, not items)
            const orderDiscount = parseFloat(targetOrder.discount_amount) || 0;
            const totalDiscount = orderDiscount + itemDiscounts;

            // Recalculate tax properly using restaurant tax config
            const orderTypeKey =
              targetOrder.order_type === "DINE_IN"
                ? "dine_in"
                : targetOrder.order_type === "DELIVERY"
                  ? "delivery"
                  : "pickup";

            const restaurantTaxes = restaurant.taxes || [];
            const applicableTaxes = restaurantTaxes.filter(
              (tax: any) =>
                tax.is_active !== false &&
                tax.order_types?.[orderTypeKey] === true,
            );

            // Calculate tax breakdown
            const discountedAmount = subtotal - totalDiscount;
            const taxBreakdown: any[] = [];
            let totalTaxAmount = 0;

            applicableTaxes.forEach((tax: any) => {
              let taxAmount = 0;
              if (tax.type === "PERCENTAGE") {
                if (tax.tax_type === "FORWARD") {
                  taxAmount = (discountedAmount * tax.amount) / 100;
                } else {
                  // BACKWARD tax
                  const baseAmount = discountedAmount / (1 + tax.amount / 100);
                  taxAmount = discountedAmount - baseAmount;
                }
              } else {
                taxAmount = tax.amount;
              }

              taxBreakdown.push({
                id: tax.id,
                title: tax.title,
                type: tax.type,
                tax_type: tax.tax_type,
                rate: tax.amount,
                amount: parseFloat(taxAmount.toFixed(2)),
              });
              totalTaxAmount += taxAmount;
            });

            // Calculate total: subtotal - discount + tax + service_charge
            const serviceCharge = parseFloat(targetOrder.service_charge) || 0;
            let totalAmount =
              subtotal - totalDiscount + totalTaxAmount + serviceCharge;

            // Apply rounding if enabled (use restaurant settings)
            let roundOff = 0;
            if (
              restaurant?.rounding_enabled &&
              restaurant.rounding_method !== "NONE"
            ) {
              const roundingTo = restaurant.rounding_to || 1;
              const method = restaurant.rounding_method || "ROUND_NEAREST";

              let roundedTotal: number;
              if (method === "ROUND_UP") {
                roundedTotal = Math.ceil(totalAmount / roundingTo) * roundingTo;
              } else if (method === "ROUND_DOWN") {
                roundedTotal =
                  Math.floor(totalAmount / roundingTo) * roundingTo;
              } else if (method === "ROUND_NEAREST") {
                roundedTotal =
                  Math.round(totalAmount / roundingTo) * roundingTo;
              } else {
                // NONE or unknown method - no rounding
                roundedTotal = totalAmount;
              }

              roundOff = parseFloat((roundedTotal - totalAmount).toFixed(2));
              totalAmount = roundedTotal;

              console.log(
                `💰 Rounding applied in merge: ${(totalAmount - roundOff).toFixed(2)} → ${totalAmount.toFixed(2)}, round_off: ${roundOff.toFixed(2)}`,
              );
            } else {
              // Rounding disabled or method is NONE - ensure round_off is 0
              roundOff = 0;
            }

            // Calculate CGST/SGST from tax breakdown
            const cgstAmount =
              taxBreakdown.find(
                (t: any) => t.title === "CGST" || t.title.includes("Central"),
              )?.amount || 0;
            const sgstAmount =
              taxBreakdown.find(
                (t: any) => t.title === "SGST" || t.title.includes("State"),
              )?.amount || 0;

            // Update order with proper totals
            const { error: updateTotalError } = await supabase
              .from("pos_orders")
              .update({
                subtotal: parseFloat(subtotal.toFixed(2)),
                tax_amount: parseFloat(totalTaxAmount.toFixed(2)),
                tax_breakdown: taxBreakdown,
                cgst_amount: parseFloat(cgstAmount.toFixed(2)),
                sgst_amount: parseFloat(sgstAmount.toFixed(2)),
                discount_amount: parseFloat(totalDiscount.toFixed(2)),
                service_charge: parseFloat(serviceCharge.toFixed(2)),
                round_off: roundOff,
                total_amount: parseFloat(totalAmount.toFixed(2)),
                updated_at: new Date().toISOString(),
              })
              .eq("id", targetOrderId);

            if (updateTotalError) {
              console.warn("⚠️ Error updating order totals:", updateTotalError);
              throw updateTotalError;
            }

            console.log(
              `✅ Recalculated order totals: subtotal=${subtotal.toFixed(2)}, tax=${totalTaxAmount.toFixed(2)}, discount=${totalDiscount.toFixed(2)}, total=${totalAmount.toFixed(2)}`,
            );
          }

          // Cancel/void the source order (items are now in target order)
          const { error: cancelSourceError } = await supabase
            .from("pos_orders")
            .update({
              status: "CANCELLED",
              updated_at: new Date().toISOString(),
            })
            .eq("id", orderId);

          if (cancelSourceError) {
            console.warn(
              "⚠️ Error cancelling source order:",
              cancelSourceError,
            );
          } else {
            await resetBillsForCancelledOrder(
              orderId,
              new Date().toISOString(),
            );
          }

          finalOrderId = targetOrderId;
          mergedOrderId = orderId;
        } else {
          // NO EXISTING ORDER: Simple move (change table_id)
          // Also recalculate tax_breakdown for the moved order
          console.log(
            `🔄 Simple move: Recalculating tax breakdown for Order ${orderId}`,
          );

          // Get all active items for the order
          const { data: allItems, error: allItemsError } = await supabase
            .from("pos_order_items")
            .select("line_total, tax_amount, discount_amount, is_cancelled")
            .eq("order_id", orderId);

          if (!allItemsError && allItems) {
            // Filter active items only
            const activeItems = allItems.filter(
              (item: any) => !item.is_cancelled,
            );

            // Calculate subtotal from line_total (before tax)
            const subtotal = activeItems.reduce(
              (sum, item) => sum + (parseFloat(item.line_total) || 0),
              0,
            );

            // Get item-level discounts
            const itemDiscounts = activeItems.reduce(
              (sum, item) => sum + (parseFloat(item.discount_amount) || 0),
              0,
            );

            // Get order to get order-level discount and restaurant config
            const { data: sourceOrder, error: sourceOrderError } =
              await supabase
                .from("pos_orders")
                .select(
                  "discount_amount, service_charge, restaurant_id, order_type",
                )
                .eq("id", orderId)
                .single();

            if (sourceOrderError) throw sourceOrderError;

            // Get restaurant tax configuration
            const { data: restaurant, error: restaurantError } = await supabase
              .from("restaurants")
              .select("taxes, rounding_enabled, rounding_method, rounding_to")
              .eq("id", sourceOrder.restaurant_id)
              .single();

            if (restaurantError) throw restaurantError;

            // Calculate order-level discount
            const orderDiscount = parseFloat(sourceOrder.discount_amount) || 0;
            const totalDiscount = orderDiscount + itemDiscounts;

            // Recalculate tax properly using restaurant tax config
            const orderTypeKey =
              sourceOrder.order_type === "DINE_IN"
                ? "dine_in"
                : sourceOrder.order_type === "DELIVERY"
                  ? "delivery"
                  : "pickup";

            const restaurantTaxes = restaurant.taxes || [];
            const applicableTaxes = restaurantTaxes.filter(
              (tax: any) =>
                tax.is_active !== false &&
                tax.order_types?.[orderTypeKey] === true,
            );

            // Calculate tax breakdown
            const discountedAmount = subtotal - totalDiscount;
            const taxBreakdown: any[] = [];
            let totalTaxAmount = 0;

            applicableTaxes.forEach((tax: any) => {
              let taxAmount = 0;
              if (tax.type === "PERCENTAGE") {
                if (tax.tax_type === "FORWARD") {
                  taxAmount = (discountedAmount * tax.amount) / 100;
                } else {
                  // BACKWARD tax
                  const baseAmount = discountedAmount / (1 + tax.amount / 100);
                  taxAmount = discountedAmount - baseAmount;
                }
              } else {
                taxAmount = tax.amount;
              }

              taxBreakdown.push({
                id: tax.id,
                title: tax.title,
                type: tax.type,
                tax_type: tax.tax_type,
                rate: tax.amount,
                amount: parseFloat(taxAmount.toFixed(2)),
              });
              totalTaxAmount += taxAmount;
            });

            // Calculate total: subtotal - discount + tax + service_charge
            const serviceCharge = parseFloat(sourceOrder.service_charge) || 0;
            let totalAmount =
              subtotal - totalDiscount + totalTaxAmount + serviceCharge;

            // Apply rounding if enabled
            let roundOff = 0;
            if (
              restaurant?.rounding_enabled &&
              restaurant.rounding_method !== "NONE"
            ) {
              const roundingTo = restaurant.rounding_to || 1;
              const method = restaurant.rounding_method || "ROUND_NEAREST";

              let roundedTotal: number;
              if (method === "ROUND_UP") {
                roundedTotal = Math.ceil(totalAmount / roundingTo) * roundingTo;
              } else if (method === "ROUND_DOWN") {
                roundedTotal =
                  Math.floor(totalAmount / roundingTo) * roundingTo;
              } else if (method === "ROUND_NEAREST") {
                roundedTotal =
                  Math.round(totalAmount / roundingTo) * roundingTo;
              } else {
                roundedTotal = totalAmount;
              }

              roundOff = parseFloat((roundedTotal - totalAmount).toFixed(2));
              totalAmount = roundedTotal;
            }

            // Calculate CGST/SGST from tax breakdown
            const cgstAmount =
              taxBreakdown.find(
                (t: any) => t.title === "CGST" || t.title.includes("Central"),
              )?.amount || 0;
            const sgstAmount =
              taxBreakdown.find(
                (t: any) => t.title === "SGST" || t.title.includes("State"),
              )?.amount || 0;

            // Update order with table_id and recalculated totals
            const { error: updateOrderError } = await supabase
              .from("pos_orders")
              .update({
                table_id: newTableId,
                subtotal: parseFloat(subtotal.toFixed(2)),
                tax_amount: parseFloat(totalTaxAmount.toFixed(2)),
                tax_breakdown: taxBreakdown,
                cgst_amount: parseFloat(cgstAmount.toFixed(2)),
                sgst_amount: parseFloat(sgstAmount.toFixed(2)),
                discount_amount: parseFloat(totalDiscount.toFixed(2)),
                service_charge: parseFloat(serviceCharge.toFixed(2)),
                round_off: roundOff,
                total_amount: parseFloat(totalAmount.toFixed(2)),
                updated_at: new Date().toISOString(),
              })
              .eq("id", orderId);

            if (updateOrderError) throw updateOrderError;

            console.log(
              `✅ Simple move: Updated tax_breakdown and totals for Order ${orderId}`,
            );
          } else {
            // If no items or error, just update table_id
            const { error: updateOrderError } = await supabase
              .from("pos_orders")
              .update({
                table_id: newTableId,
                updated_at: new Date().toISOString(),
              })
              .eq("id", orderId);

            if (updateOrderError) throw updateOrderError;
          }
        }

        // 4. Update old table to AVAILABLE (if exists)
        if (oldTableId && oldTable) {
          await setTableAvailableIfCurrentOrder(io, {
            tableId: oldTableId,
            orderId,
            restaurantId: order.restaurant_id,
            source: "moveTable:manual-old-table-release",
          });
        }

        // 5. Update new table to OCCUPIED (point to final order)
        const targetTableUpdateDataForComplete: any = {
          status: "OCCUPIED",
          current_order_id: finalOrderId,
          current_covers: order.covers || 1,
          updated_at: new Date().toISOString(),
        };
        if (isTargetAlreadyOccupied) {
          console.log(
            `⏱️ [MOVE_TABLE][COMPLETE] Preserving occupied_at on occupied target table ${newTable.table_number}: ${newTable.occupied_at || "null"}`,
          );
        } else {
          targetTableUpdateDataForComplete.occupied_at =
            sourceOccupiedAt || new Date().toISOString();
          console.log(
            `⏱️ [MOVE_TABLE][COMPLETE] Setting occupied_at from source table ${oldTable?.table_number || oldTableId}: ${targetTableUpdateDataForComplete.occupied_at}`,
          );
        }

        const { error: newTableUpdateError } = await supabase
          .from("restaurant_tables")
          .update(targetTableUpdateDataForComplete)
          .eq("id", newTableId);

        if (newTableUpdateError) throw newTableUpdateError;

        // Emit event for new table
        io.to(`restaurant:${order.restaurant_id}`).emit("table-updated", {
          tableId: newTableId,
          status: "OCCUPIED",
          orderId: finalOrderId,
          current_order_id: finalOrderId,
          tableNumber: newTable.table_number,
        });

        // 6. Update kot_tickets table_number for final order (if not already merged)
        if (!mergedOrderId) {
          const { data: kots, error: kotsError } = await supabase
            .from("kot_tickets")
            .select("id")
            .eq("order_id", finalOrderId);

          if (kotsError) {
            console.warn("⚠️ Error fetching KOTs for update:", kotsError);
          } else if (kots && kots.length > 0) {
            const { error: kotUpdateError } = await supabase
              .from("kot_tickets")
              .update({
                table_number: newTable.table_number,
                updated_at: new Date().toISOString(),
              })
              .eq("order_id", finalOrderId);

            if (kotUpdateError) {
              console.warn(
                "⚠️ Error updating KOT table numbers:",
                kotUpdateError,
              );
              // Don't throw - order transfer should still succeed
            } else {
              console.log(
                `✅ Updated ${kots.length} KOT(s) with new table number: ${newTable.table_number}`,
              );
            }
          }
        }

        // 7. Emit order-updated event
        io.to(`restaurant:${order.restaurant_id}`).emit("order-updated", {
          orderId: finalOrderId,
          tableId: newTableId,
          oldTableId: oldTableId,
          mergedOrderId: mergedOrderId,
        });

        if (mergedOrderId) {
          console.log(
            `✅ Order ${orderId} merged into Order ${finalOrderId} on table ${newTable.table_number}`,
          );
        } else {
          console.log(
            `✅ Order ${orderId} moved from table ${oldTable?.table_number || "N/A"} to table ${newTable.table_number}`,
          );
        }

        // Generate and print MOVE KOT for complete move
        try {
          await generateMoveKOT(
            finalOrderId,
            order.restaurant_id,
            oldTable?.table_number || null,
            newTable.table_number,
            "complete",
            io,
            [],
            [],
          );
        } catch (moveKOTError: any) {
          console.error(
            "❌ Error generating MOVE KOT for complete move:",
            moveKOTError,
          );
          // Don't fail the move operation if KOT generation fails
        }

        // Emit move-table socket event to notify all app users
        io.to(`restaurant:${order.restaurant_id}`).emit("move-table", {});

        res.json({
          success: true,
          data: {
            orderId: finalOrderId,
            mergedOrderId: mergedOrderId,
            oldTableId: oldTableId,
            oldTableNumber: oldTable?.table_number || null,
            newTableId: newTableId,
            newTableNumber: newTable.table_number,
            merged: !!mergedOrderId,
          },
        });
      }
    } catch (error: any) {
      console.error("❌ Move Table error:", error);
      res
        .status(500)
        .json({
          success: false,
          error: error.message || "Failed to move table",
        });
    }
  },
};

// Helper function to recalculate order totals and tax breakdown
async function recalculateOrderTotalsAndTax(
  orderId: string,
  io: Server,
): Promise<void> {
  try {
    // Get all active items (not cancelled)
    const { data: allItems, error: allItemsError } = await supabase
      .from("pos_order_items")
      .select("line_total, tax_amount, discount_amount, is_cancelled")
      .eq("order_id", orderId);

    if (allItemsError) throw allItemsError;

    if (!allItems || allItems.length === 0) {
      // No items - set order to zero
      await supabase
        .from("pos_orders")
        .update({
          subtotal: 0,
          tax_amount: 0,
          tax_breakdown: [],
          cgst_amount: 0,
          sgst_amount: 0,
          discount_amount: 0,
          total_amount: 0,
          round_off: 0,
          updated_at: new Date().toISOString(),
        })
        .eq("id", orderId);
      return;
    }

    // Filter active items only
    const activeItems = allItems.filter((item: any) => !item.is_cancelled);

    // Calculate subtotal from line_total (before tax)
    const subtotal = activeItems.reduce(
      (sum, item) => sum + (parseFloat(item.line_total) || 0),
      0,
    );

    // Get item-level discounts
    const itemDiscounts = activeItems.reduce(
      (sum, item) => sum + (parseFloat(item.discount_amount) || 0),
      0,
    );

    // Get order to get order-level discount and restaurant config
    const { data: order, error: orderError } = await supabase
      .from("pos_orders")
      .select("discount_amount, service_charge, restaurant_id, order_type")
      .eq("id", orderId)
      .single();

    if (orderError) throw orderError;

    // Get restaurant tax configuration
    const { data: restaurant, error: restaurantError } = await supabase
      .from("restaurants")
      .select("taxes, rounding_enabled, rounding_method, rounding_to")
      .eq("id", order.restaurant_id)
      .single();

    if (restaurantError) throw restaurantError;

    // Calculate order-level discount
    const orderDiscount = parseFloat(order.discount_amount) || 0;
    const totalDiscount = orderDiscount + itemDiscounts;

    // Recalculate tax properly using restaurant tax config
    const orderTypeKey =
      order.order_type === "DINE_IN"
        ? "dine_in"
        : order.order_type === "DELIVERY"
          ? "delivery"
          : "pickup";

    const restaurantTaxes = restaurant.taxes || [];
    const applicableTaxes = restaurantTaxes.filter(
      (tax: any) =>
        tax.is_active !== false && tax.order_types?.[orderTypeKey] === true,
    );

    // Calculate tax breakdown
    const discountedAmount = subtotal - totalDiscount;
    const taxBreakdown: any[] = [];
    let totalTaxAmount = 0;

    applicableTaxes.forEach((tax: any) => {
      let taxAmount = 0;
      if (tax.type === "PERCENTAGE") {
        if (tax.tax_type === "FORWARD") {
          taxAmount = (discountedAmount * tax.amount) / 100;
        } else {
          // BACKWARD tax
          const baseAmount = discountedAmount / (1 + tax.amount / 100);
          taxAmount = discountedAmount - baseAmount;
        }
      } else {
        taxAmount = tax.amount;
      }

      taxBreakdown.push({
        id: tax.id,
        title: tax.title,
        type: tax.type,
        tax_type: tax.tax_type,
        rate: tax.amount,
        amount: parseFloat(taxAmount.toFixed(2)),
      });
      totalTaxAmount += taxAmount;
    });

    // Calculate total: subtotal - discount + tax + service_charge
    const serviceCharge = parseFloat(order.service_charge) || 0;
    let totalAmount = subtotal - totalDiscount + totalTaxAmount + serviceCharge;

    // Apply rounding if enabled
    let roundOff = 0;
    if (restaurant?.rounding_enabled && restaurant.rounding_method !== "NONE") {
      const roundingTo = restaurant.rounding_to || 1;
      const method = restaurant.rounding_method || "ROUND_NEAREST";

      let roundedTotal: number;
      if (method === "ROUND_UP") {
        roundedTotal = Math.ceil(totalAmount / roundingTo) * roundingTo;
      } else if (method === "ROUND_DOWN") {
        roundedTotal = Math.floor(totalAmount / roundingTo) * roundingTo;
      } else if (method === "ROUND_NEAREST") {
        roundedTotal = Math.round(totalAmount / roundingTo) * roundingTo;
      } else {
        roundedTotal = totalAmount;
      }

      roundOff = parseFloat((roundedTotal - totalAmount).toFixed(2));
      totalAmount = roundedTotal;
    }

    // Calculate CGST/SGST from tax breakdown
    const cgstAmount =
      taxBreakdown.find(
        (t: any) => t.title === "CGST" || t.title.includes("Central"),
      )?.amount || 0;
    const sgstAmount =
      taxBreakdown.find(
        (t: any) => t.title === "SGST" || t.title.includes("State"),
      )?.amount || 0;

    // Update order with proper totals
    const { error: updateError } = await supabase
      .from("pos_orders")
      .update({
        subtotal: parseFloat(subtotal.toFixed(2)),
        tax_amount: parseFloat(totalTaxAmount.toFixed(2)),
        tax_breakdown: taxBreakdown,
        cgst_amount: parseFloat(cgstAmount.toFixed(2)),
        sgst_amount: parseFloat(sgstAmount.toFixed(2)),
        discount_amount: parseFloat(totalDiscount.toFixed(2)),
        service_charge: parseFloat(serviceCharge.toFixed(2)),
        round_off: roundOff,
        total_amount: parseFloat(totalAmount.toFixed(2)),
        updated_at: new Date().toISOString(),
      })
      .eq("id", orderId);

    if (updateError) throw updateError;

    console.log(
      `✅ Recalculated totals for Order ${orderId}: subtotal=${subtotal.toFixed(2)}, tax=${totalTaxAmount.toFixed(2)}, total=${totalAmount.toFixed(2)}`,
    );

    // Emit order-updated event
    io.to(`restaurant:${order.restaurant_id}`).emit("order-updated", {
      orderId: orderId,
    });
  } catch (error: any) {
    console.error(`❌ Error recalculating order totals for ${orderId}:`, error);
    throw error;
  }
}

// Helper: Generate order number with retry logic to prevent duplicates
/**
 * Generate a unique order number for a restaurant
 */
export async function generateOrderNumber(
  restaurantId: string,
  customDate?: Date,
): Promise<string> {
  const maxRetries = 5;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const date = customDate || new Date();
      const dateStr = date.toISOString().split("T")[0].replace(/-/g, "");
      // const dateStr = '20260222';

      // Get start and end of the day for proper date range
      const startOfDay = new Date(date);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(date);
      endOfDay.setHours(23, 59, 59, 999);

      const { data: allOrders } = await supabase
        .from("pos_orders")
        .select("order_number")
        .eq("restaurant_id", restaurantId)
        .gte("created_at", startOfDay.toISOString())
        .lte("created_at", endOfDay.toISOString());

      let sequence = 1;
      if (allOrders && allOrders.length > 0) {
        const maxSequence = Math.max(
          ...allOrders.map((order) => {
            const match = order.order_number.match(/-(\d{3})$/);
            return match ? parseInt(match[1], 10) : 0;
          }),
        );
        sequence = maxSequence + 1;
      }

      const orderNumber = `ORD-${dateStr}-${String(sequence).padStart(3, "0")}`;

      // Verify uniqueness before returning
      const { data: existing } = await supabase
        .from("pos_orders")
        .select("id")
        .eq("restaurant_id", restaurantId)
        .eq("order_number", orderNumber)
        .maybeSingle();

      if (!existing) {
        return orderNumber;
      }

      // If duplicate found, wait and retry
      console.log(
        `⚠️ Duplicate order number detected: ${orderNumber}, retrying...`,
      );
      await new Promise((resolve) =>
        setTimeout(resolve, 50 + Math.random() * 100),
      );
    } catch (error) {
      console.error(
        `❌ Error generating order number (attempt ${attempt + 1}):`,
        error,
      );
      if (attempt === maxRetries - 1) throw error;
      await new Promise((resolve) =>
        setTimeout(resolve, 100 + Math.random() * 200),
      );
    }
  }
  throw new Error(
    "Failed to generate unique order number after multiple attempts",
  );
}

// Helper: Generate Cancel KOT number
async function generateCancelKOTNumber(
  restaurantId: string,
  customDate?: Date,
): Promise<string> {
  const date = customDate || new Date();
  const dateStr = date.toISOString().split("T")[0].replace(/-/g, "");

  // Get start and end of the day for proper date range
  const startOfDay = new Date(date);
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date(date);
  endOfDay.setHours(23, 59, 59, 999);

  const { data: allKots } = await supabase
    .from("kot_tickets")
    .select("kot_number")
    .eq("restaurant_id", restaurantId)
    .eq("ticket_type", "CANCEL")
    .gte("created_at", startOfDay.toISOString())
    .lte("created_at", endOfDay.toISOString());

  let sequence = 1;
  if (allKots && allKots.length > 0) {
    const maxSequence = Math.max(
      ...allKots.map((kot) => {
        const match = kot.kot_number.match(/-(\d{3})$/);
        return match ? parseInt(match[1], 10) : 0;
      }),
    );
    sequence = maxSequence + 1;
  }

  return `CAN-${dateStr}-${String(sequence).padStart(3, "0")}`;
}

// Helper: Sync cart quantities with latest KOT
async function syncCartQuantitiesWithLatestKOT(
  orderId: string,
  restaurantId: string,
  newItems: any[],
  oldItems: any[],
  io: Server,
): Promise<void> {
  console.log(
    `\n🔄 ========== SYNCING CART QUANTITIES WITH LATEST KOT ==========`,
  );
  console.log(`📋 Order ID: ${orderId}`);
  console.log(`📦 New Items Count: ${newItems.length}`);

  try {
    // Get the latest KOT for this order
    const { data: latestKOT, error: kotError } = await supabase
      .from("kot_tickets")
      .select("*")
      .eq("order_id", orderId)
      .eq("ticket_type", "NORMAL")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (kotError) {
      console.error("❌ Error fetching latest KOT:", kotError);
      throw kotError;
    }

    if (!latestKOT) {
      console.log("ℹ️ No existing KOT found - skipping sync");
      return;
    }

    console.log(`📋 Latest KOT: ${latestKOT.kot_number} (ID: ${latestKOT.id})`);

    // Use oldItems (fetched before deletion) to get current order items with KOT linkage
    const currentOrderItems = oldItems.filter(
      (item) => item.kot_number === latestKOT.kot_number,
    );

    console.log(`📦 Current items in latest KOT: ${currentOrderItems.length}`);

    const currentItemsMap = new Map<string, any>();
    currentOrderItems?.forEach((item) => {
      // ✅ Use robust key for matching (prioritize ID)
      const key =
        item.order_item_id ||
        item.id ||
        (item.is_open_item
          ? `open_${item.item_id}_${item.custom_name || item.item_name}_${item.custom_price || item.unit_price}`
          : `${item.item_id}_${item.variant_id || "null"}`);
      currentItemsMap.set(key, item);
    });

    // Track items to update in KOT
    const kotItemsToUpdate: any[] = [];
    const itemsToUpdateInDB: any[] = [];

    for (const newItem of newItems) {
      // ✅ Use robust key for matching (prioritize ID)
      const key =
        newItem.order_item_id ||
        newItem.id ||
        (newItem.is_open_item
          ? `open_${newItem.item_id}_${newItem.custom_name || newItem.item_name}_${newItem.custom_price || newItem.unit_price}`
          : `${newItem.item_id}_${newItem.variant_id || "null"}`);
      const currentItem = currentItemsMap.get(key);

      if (currentItem) {
        // Item exists in latest KOT - check quantity difference
        const quantityDiff = newItem.quantity - currentItem.quantity;

        if (quantityDiff !== 0) {
          console.log(
            `   📊 ${newItem.item_name}: ${currentItem.quantity} → ${newItem.quantity} (${quantityDiff > 0 ? "+" : ""}${quantityDiff})`,
          );

          // Update the KOT item with new quantity
          kotItemsToUpdate.push({
            ...currentItem,
            quantity: newItem.quantity,
            line_total: newItem.unit_price * newItem.quantity,
            total_amount:
              newItem.unit_price * newItem.quantity + (newItem.tax_amount || 0),
          });

          // Track for database update
          itemsToUpdateInDB.push({
            id: currentItem.id,
            quantity: newItem.quantity,
            line_total: newItem.unit_price * newItem.quantity,
            total_amount:
              newItem.unit_price * newItem.quantity + (newItem.tax_amount || 0),
          });
        }
      } else {
        // New item not in latest KOT - add it
        console.log(
          `   ➕ Adding new item to latest KOT: ${newItem.item_name} (${newItem.quantity}x)`,
        );

        kotItemsToUpdate.push({
          item_id: newItem.item_id,
          variant_id: newItem.variant_id || null,
          item_name: newItem.item_name,
          variant_name: newItem.variant_name || null,
          quantity: newItem.quantity,
          unit_price: newItem.unit_price,
          line_total: newItem.unit_price * newItem.quantity,
          tax_amount: newItem.tax_amount || 0,
          total_amount:
            newItem.unit_price * newItem.quantity + (newItem.tax_amount || 0),
          addons: newItem.addons || [],
          instructions: newItem.notes || null,
          department_id: newItem.department_id || null,
        });
      }
    }

    if (kotItemsToUpdate.length === 0) {
      console.log("ℹ️ No quantity changes detected - skipping KOT update");
      return;
    }

    // Update order items in database
    for (const itemUpdate of itemsToUpdateInDB) {
      const { error: updateError } = await supabase
        .from("pos_order_items")
        .update({
          quantity: itemUpdate.quantity,
          line_total: itemUpdate.line_total,
          total_amount: itemUpdate.total_amount,
          updated_at: new Date().toISOString(),
        })
        .eq("id", itemUpdate.id);

      if (updateError) {
        console.error(
          `   ⚠️ Failed to update order item ${itemUpdate.id}:`,
          updateError,
        );
      }
    }

    // Link new items to the latest KOT
    const newItemsToLink = newItems.filter((newItem) => {
      const key = `${newItem.item_id}_${newItem.variant_id || "null"}`;
      return !currentItemsMap.has(key);
    });

    if (newItemsToLink.length > 0) {
      console.log(
        `   🔗 Linking ${newItemsToLink.length} new items to KOT ${latestKOT.kot_number}`,
      );

      for (const newItem of newItemsToLink) {
        const { error: linkError } = await supabase
          .from("pos_order_items")
          .update({
            kot_number: latestKOT.kot_number,
            status: "SENT_TO_KITCHEN",
            kot_printed_at: new Date().toISOString(),
          })
          .eq("id", newItem.id);

        if (linkError) {
          console.error(
            `   ⚠️ Failed to link item ${newItem.id} to KOT:`,
            linkError,
          );
        }
      }
    }

    // Rebuild the complete KOT items array
    const updatedKOTItems = latestKOT.items.map((kotItem: any) => {
      const key = `${kotItem.item_id}_${kotItem.variant_id || "null"}`;
      const updatedItem = kotItemsToUpdate.find(
        (item) => `${item.item_id}_${item.variant_id || "null"}` === key,
      );
      return updatedItem || kotItem;
    });

    // Add any new items that weren't in the original KOT
    const existingKeys = new Set(
      updatedKOTItems.map(
        (item: any) => `${item.item_id}_${item.variant_id || "null"}`,
      ),
    );

    kotItemsToUpdate.forEach((item) => {
      const key = `${item.item_id}_${item.variant_id || "null"}`;
      if (!existingKeys.has(key)) {
        updatedKOTItems.push(item);
      }
    });

    // Calculate new total items count
    const totalItems = updatedKOTItems.reduce(
      (sum: number, item: any) => sum + parseFloat(item.quantity || 0),
      0,
    );

    // Update the KOT ticket
    const { error: kotUpdateError } = await supabase
      .from("kot_tickets")
      .update({
        items: updatedKOTItems,
        total_items: totalItems,
        updated_at: new Date().toISOString(),
      })
      .eq("id", latestKOT.id);

    if (kotUpdateError) {
      console.error("❌ Error updating KOT:", kotUpdateError);
      throw kotUpdateError;
    }

    console.log(`✅ KOT ${latestKOT.kot_number} updated with new quantities`);
    console.log(`   📊 Total items: ${totalItems}`);

    // Emit socket event for real-time update
    io.to(`restaurant:${restaurantId}`).emit("kot-updated", {
      kotId: latestKOT.id,
      kotNumber: latestKOT.kot_number,
      orderId: orderId,
      items: updatedKOTItems,
      totalItems: totalItems,
    });

    console.log(`🎯 ========== CART QUANTITY SYNC COMPLETE ==========\n`);
  } catch (error: any) {
    console.error(`❌ Error syncing cart quantities with latest KOT:`, error);
    throw error;
  }
}

// Helper: Generate KOT for order - SERIAL PROCESSING
// Helper: Generate KOT for order - SERIAL PROCESSING
async function generateKOTForOrder(
  orderId: string,
  restaurantId: string,
  items: any[],
  io: Server,
  printKOT: boolean = true,
  customDate?: Date,
  kotComment?: string,
) {
  console.log(`\n🎯 ========== GENERATING KOT (SERIAL) ==========`);
  console.log(`📋 Order ID: ${orderId}`);
  console.log(`📋 Print KOT: ${printKOT}`);
  console.log(`📋 Order ID: ${orderId}`);
  console.log(`🏪 Restaurant ID: ${restaurantId}`);
  console.log(`📦 Total Items Received: ${items.length}`);

  // Fetch order details to get table number and order type
  const { data: orderDetails, error: orderError } = await supabase
    .from("pos_orders")
    .select("id, table_id, order_type")
    .eq("id", orderId)
    .single();

  if (orderError) {
    console.error("❌ Error fetching order details:", orderError);
  }

  let tableNumber = null;
  const orderType = orderDetails?.order_type || null;
  let sectionPrinter = null;

  // Fetch table number and resolve printer using new table-wise priority logic
  if (orderDetails?.table_id) {
    const { data: tableData, error: tableError } = await supabase
      .from("restaurant_tables")
      .select("table_number")
      .eq("id", orderDetails.table_id)
      .single();

    if (tableError) {
      console.error("❌ Error fetching table:", tableError);
    } else if (tableData) {
      tableNumber = tableData.table_number;
    }

    // ✅ NEW: Use table-wise priority resolution (table_printers > section > default)
    sectionPrinter = await resolvePrinterForTable(orderDetails.table_id, "KOT");

    if (sectionPrinter) {
      console.log(
        `📍 Resolved KOT printer: ${sectionPrinter.name} (${sectionPrinter.ip_address || "N/A"})`,
      );
    } else {
      console.log("ℹ️ No KOT printer resolved for this table");
    }
  }

  // Fetch restaurant details and template in parallel
  const [restaurantResult, templateResult] = await Promise.all([
    supabase.from("restaurants").select("*").eq("id", restaurantId).single(),
    supabase
      .from("print_templates")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .eq("template_type", "KOT")
      .eq("is_default", true)
      .maybeSingle(),
  ]);

  const restaurant = restaurantResult.data;
  const template = templateResult.data;

  console.log(`📋 Order Details:`, {
    order_id: orderId,
    table_id: orderDetails?.table_id || "N/A",
    table_number: tableNumber || "NOT FOUND",
    order_type: orderType || "N/A",
  });

  // STEP 1: Fetch category information and item departments
  const itemIds = items.map((item: any) => item.item_id).filter(Boolean);

  // Fetch menu items with their categories and departments
  let itemDepartmentsMap: Record<string, string[]> = {};
  let categoryDepartmentMap: Record<string, string | null> = {};

  if (itemIds.length > 0) {
    // Fetch menu items with category info
    const { data: menuItems, error: menuError } = await supabase
      .from("menu_items")
      .select(
        `
                id,
                category_id,
                department_id,
                menu_categories!inner(
                    id,
                    department_id
                ),
                menu_item_departments(
                    department_id
                )
            `,
      )
      .in("id", itemIds);

    if (menuError) {
      console.error("❌ Error fetching menu items:", menuError);
    } else if (menuItems) {
      // Build maps
      menuItems.forEach((menuItem: any) => {
        const category = Array.isArray(menuItem.menu_categories)
          ? menuItem.menu_categories[0]
          : menuItem.menu_categories;

        // Store category department
        categoryDepartmentMap[menuItem.id] = category?.department_id || null;

        // Build item departments map (from junction table or legacy department_id)
        const itemDeptIds: string[] = [];
        if (
          menuItem.menu_item_departments &&
          menuItem.menu_item_departments.length > 0
        ) {
          menuItem.menu_item_departments.forEach((md: any) => {
            if (md.department_id) itemDeptIds.push(md.department_id);
          });
        } else if (
          menuItem.department_id &&
          menuItem.department_id.trim() !== ""
        ) {
          itemDeptIds.push(menuItem.department_id);
        }

        itemDepartmentsMap[menuItem.id] = itemDeptIds;
      });
    }

    // Also fetch from menu_item_departments junction table (backup)
    const { data: itemDepts, error: deptError } = await supabase
      .from("menu_item_departments")
      .select("menu_item_id, department_id")
      .in("menu_item_id", itemIds);

    if (!deptError && itemDepts) {
      itemDepts.forEach((row: any) => {
        if (!itemDepartmentsMap[row.menu_item_id]) {
          itemDepartmentsMap[row.menu_item_id] = [];
        }
        if (row.department_id) {
          itemDepartmentsMap[row.menu_item_id].push(row.department_id);
        }
      });
    }
  }

  // STEP 2: Prepare items with category and department info
  const itemsWithDeptInfo = items.map((item: any) => {
    const categoryDeptId = categoryDepartmentMap[item.item_id] || null;
    const itemDeptIds =
      itemDepartmentsMap[item.item_id] ||
      (item.department_id && item.department_id.trim() !== ""
        ? [item.department_id]
        : []);

    // Determine final departments: Use item-level departments if available, else use category department
    const finalDeptIds =
      itemDeptIds.length > 0
        ? itemDeptIds
        : categoryDeptId
          ? [categoryDeptId]
          : [];

    return {
      ...item,
      order_item_id: item.id,
      category_department_id: categoryDeptId,
      department_ids: finalDeptIds, // Item's actual departments (for printing)
      unit_price: item.unit_price || item.base_price || 0,
      tax_amount: item.tax_amount || 0,
      line_total: item.line_total || 0,
      total_amount: item.total_amount || 0,
    };
  });

  // STEP 3: Group items by Category Department FIRST
  const groupsByCategoryDept: Record<string, any[]> = {};

  itemsWithDeptInfo.forEach((item: any) => {
    // Group key: category's department_id (or fallback to item's first department or 'NO_CATEGORY_DEPT')
    const categoryDeptId =
      item.category_department_id ||
      (item.department_ids && item.department_ids.length > 0
        ? item.department_ids[0]
        : null) ||
      "NO_CATEGORY_DEPT";

    if (!groupsByCategoryDept[categoryDeptId]) {
      groupsByCategoryDept[categoryDeptId] = [];
    }
    groupsByCategoryDept[categoryDeptId].push(item);
  });

  console.log(
    `🗂️ Items grouped by CATEGORY DEPARTMENT:`,
    Object.keys(groupsByCategoryDept).map((catDeptId) => ({
      category_department: catDeptId,
      itemCount: groupsByCategoryDept[catDeptId].length,
      items: groupsByCategoryDept[catDeptId]
        .map((i: any) => `${i.item_name} x${i.quantity}`)
        .join(", "),
    })),
  );

  // STEP 4: Create separate KOT for each Category Department Group
  const createdKots: any[] = [];
  const allPrintJobs: Array<{
    id: string;
    kotData: any;
    restaurantId: string;
    departmentId: string;
    priority: "NORMAL";
    sectionPrinter?: any;
  }> = [];
  const categoryDeptGroups = Object.entries(groupsByCategoryDept);

  console.log(
    `\n🎫 Generating ${categoryDeptGroups.length} unique KOT number(s) for ${categoryDeptGroups.length} category department(s)`,
  );

  for (let index = 0; index < categoryDeptGroups.length; index++) {
    const [categoryDeptId, groupItems] = categoryDeptGroups[index];
    try {
      console.log(
        `\n📦 Creating KOT ${index + 1}/${categoryDeptGroups.length} for Category Department: ${categoryDeptId} (${groupItems.length} items)`,
      );

      // Generate UNIQUE KOT number for each category department KOT
      // USING ATOMIC RPC: Generates number AND inserts in single transaction
      console.log(
        `   🎫 Creating KOT atomically for category department: ${categoryDeptId}`,
      );

      // Get all unique item departments for this group (for printing)
      const itemDeptIdsForGroup = new Set<string>();
      groupItems.forEach((item: any) => {
        item.department_ids.forEach((deptId: string) => {
          if (deptId && deptId !== "NO_DEPARTMENT") {
            itemDeptIdsForGroup.add(deptId);
          }
        });
      });

      // Get captain/user info from order
      const { data: orderWithUser } = await supabase
        .from("pos_orders")
        .select(
          "created_by, pos_users!created_by(id, user_id, users(first_name, last_name))",
        )
        .eq("id", orderId)
        .single();

      const createdBy = orderWithUser?.created_by || null;
      let captainName = "Waiter";
      if (orderWithUser?.pos_users) {
        const posUser = orderWithUser.pos_users as any;
        if (posUser.users) {
          captainName =
            `${posUser.users.first_name || ""} ${posUser.users.last_name || ""}`.trim() ||
            "Waiter";
        }
      }

      // Create KOT atomically (generates number AND inserts in single transaction)
      const { data: kot, error: kotError } = (await supabase.rpc(
        "create_kot_atomic",
        {
          p_restaurant_id: restaurantId,
          p_order_id: orderId,
          p_department_id:
            categoryDeptId !== "NO_CATEGORY_DEPT" ? categoryDeptId : null,
          p_printer_id: null,
          p_items: groupItems,
          p_status: "PENDING",
          p_custom_date: customDate
            ? customDate.toISOString().split("T")[0]
            : null,
          p_created_by: createdBy,
          p_notes: kotComment,
        },
      )) as { data: any; error: any };

      if (kotError) {
        console.error(
          `❌ Error creating KOT for category department ${categoryDeptId}:`,
          kotError,
        );
        continue;
      }

      // ✅ LINKING: Update order items with KOT number in database
      const orderItemIds = groupItems
        .map((i) => i.order_item_id || i.id)
        .filter(Boolean);
      if (orderItemIds.length > 0) {
        const { error: updateItemsError } = await supabase
          .from("pos_order_items")
          .update({
            kot_number: kot.kot_number,
            status: "SENT_TO_KITCHEN",
            kot_printed_at: new Date().toISOString(),
          })
          .in("id", orderItemIds);

        if (updateItemsError) {
          console.error(
            `   ⚠️ Failed to update order items with KOT number:`,
            updateItemsError,
          );
        } else {
          console.log(
            `   📝 Linked ${orderItemIds.length} items to KOT Number: ${kot.kot_number}`,
          );
        }
      }

      console.log(
        `✅ KOT created: ${kot.id} (KOT Number: ${kot.kot_number}) for category department ${categoryDeptId}`,
      );

      // Attach template, restaurant info, and captain name
      const finalKot = {
        ...kot,
        template: template,
        restaurant: restaurant,
        captain_name: captainName, // Add captain name for printing
        notes: kotComment,
      };

      if (!finalKot.table_number && tableNumber) {
        finalKot.table_number = tableNumber;
      }
      if (!finalKot.order_type && orderType) {
        finalKot.order_type = orderType;
      }

      // Verify kot_number is present (should always be present from atomic RPC)
      if (!finalKot.kot_number) {
        console.error(
          `   ⚠️ WARNING: KOT ${kot.id} missing kot_number from atomic RPC!`,
        );
      }

      createdKots.push(finalKot);

      // ✅ NEW: Add ONE master print job for the section printer if available
      // This ensures only one printout at the section printer for the entire KOT
      if (sectionPrinter) {
        console.log(
          `📍 Adding master print job for section printer: ${sectionPrinter.name} (KOT: ${finalKot.kot_number})`,
        );
        allPrintJobs.push({
          id: kot.id,
          kotData: {
            ...finalKot,
            printers: sectionPrinter, // Use section printer for this job
          },
          restaurantId: restaurantId,
          departmentId: "section", // Special department for section printer
          priority: "NORMAL" as const,
        });
      }

      // STEP 5: Create print jobs for each item department (filter items by department)
      for (const itemDeptId of Array.from(itemDeptIdsForGroup)) {
        // Filter items that belong to this department
        const deptItems = groupItems.filter(
          (item: any) =>
            item.department_ids && item.department_ids.includes(itemDeptId),
        );

        if (deptItems.length === 0) continue;

        console.log(
          `   📋 Creating print job for department ${itemDeptId}: ${deptItems.length} items`,
        );

        // Get printers for this department
        const { data: deptPrinters, error: printersError } = await supabase
          .from("department_printers")
          .select("printer_id, is_primary, print_order, printers(*)")
          .eq("department_id", itemDeptId);

        if (printersError) {
          console.error(
            `   ❌ Error fetching printers for department ${itemDeptId}:`,
            printersError,
          );
        }

        const printersArray = Array.isArray(deptPrinters) ? deptPrinters : [];

        if (printersArray.length > 0) {
          // Create print job for each printer in this department
          printersArray.forEach((dp: any) => {
            const filteredKot = {
              ...finalKot,
              items: deptItems, // Filtered items for this department
              department_id: itemDeptId, // Set department for printing
              printers: dp.printers, // Set printer for this job
            };

            // Ensure kot_number is preserved
            if (!filteredKot.kot_number) {
              filteredKot.kot_number = finalKot.kot_number || kot.kot_number;
            }

            console.log(
              `   📤 Print job: KOT ${filteredKot.kot_number} -> Dept ${itemDeptId} -> Printer ${dp.printers?.name || "NO PRINTER"}`,
            );

            allPrintJobs.push({
              id: kot.id,
              kotData: filteredKot,
              restaurantId: restaurantId,
              departmentId: itemDeptId,
              priority: "NORMAL" as const,
              // REMOVED: sectionPrinter: sectionPrinter (handled explicitly above)
            });
          });
        } else {
          // No printer - still create job but without printer
          console.warn(`   ⚠️ No printers found for department ${itemDeptId}`);
          const filteredKot = {
            ...finalKot,
            items: deptItems,
            department_id: itemDeptId,
          };

          // Ensure kot_number is preserved
          if (!filteredKot.kot_number) {
            filteredKot.kot_number = finalKot.kot_number || kot.kot_number;
          }

          console.log(
            `   📤 Print job (no printer): KOT ${filteredKot.kot_number} -> Dept ${itemDeptId}`,
          );

          allPrintJobs.push({
            id: kot.id,
            kotData: filteredKot,
            restaurantId: restaurantId,
            departmentId: itemDeptId,
            priority: "NORMAL" as const,
            // REMOVED: sectionPrinter: sectionPrinter
          });
        }
      }
    } catch (err) {
      console.error(
        `❌ Unexpected error creating KOT for category department ${categoryDeptId}:`,
        err,
      );
    }
  }

  // STEP 6: Add all print jobs to queue
  if (printKOT && allPrintJobs.length > 0) {
    console.log(`\n📤 USING PRINTER QUEUE FOR EMISSION`);
    console.log(`📊 Print Jobs Summary:`);
    allPrintJobs.forEach((job, idx) => {
      console.log(
        `   ${idx + 1}. KOT ${job.kotData.kot_number} -> Dept ${job.departmentId} -> Printer ${job.kotData.printers?.name || job.kotData.printers?.ip_address || "NO PRINTER"}`,
      );
    });
    await printerQueue.addBatchPrintJobs(allPrintJobs, io);
    console.log(
      `✅ ${allPrintJobs.length} print jobs queued for ${createdKots.length} KOT(s)`,
    );
  } else if (printKOT) {
    console.warn(`⚠️ No print jobs created - no departments or items found`);
  } else {
    console.log(`📋 KOTs generated but NOT printed (print_kot=false)`);
  }

  console.log(
    `\n🎯 ========== KOT GENERATION COMPLETE (${createdKots.length} KOTs BY CATEGORY DEPARTMENT) ==========\n`,
  );
  return createdKots;
}

/**
 * Generate MOVE KOT for table moves
 * Creates notification KOTs that show table transfer information
 */
async function generateMoveKOT(
  targetOrderId: string,
  restaurantId: string,
  oldTableNumber: string | null,
  newTableNumber: string,
  moveType: "complete" | "kot" | "items",
  io: Server,
  movedKOTNumbers?: string[],
  movedItems?: any[],
): Promise<any[]> {
  console.log(`\n🔄 ========== GENERATING MOVE KOT ==========`);
  console.log(`📋 Move Type: ${moveType}`);
  console.log(
    `📋 From Table: ${oldTableNumber || "N/A"} → To Table: ${newTableNumber}`,
  );

  const createdKots: any[] = [];
  const allPrintJobs: Array<{
    id: string;
    kotData: any;
    restaurantId: string;
    departmentId: string;
    priority: "NORMAL";
    sectionPrinter?: any;
  }> = [];

  try {
    /**
     * Resolve the department(s) an item should print to, using the same logic as `generateKOTForOrder`:
     * - Prefer item-level departments via `menu_item_departments` (or legacy `menu_items.department_id`)
     * - Fallback to category department via `menu_categories.department_id`
     * This returns the UNION of all resolved department IDs for the provided items.
     */
    const resolveDepartmentsForItems = async (
      items: any[],
    ): Promise<Set<string>> => {
      const deptSet = new Set<string>();
      const safeItems = Array.isArray(items) ? items : [];
      const itemIds = safeItems.map((it: any) => it.item_id).filter(Boolean);

      if (itemIds.length === 0) return deptSet;

      let itemDepartmentsMap: Record<string, string[]> = {};
      let categoryDepartmentMap: Record<string, string | null> = {};

      // Fetch menu items with category + departments (preferred)
      const { data: menuItems, error: menuError } = await supabase
        .from("menu_items")
        .select(
          `
                    id,
                    category_id,
                    department_id,
                    menu_categories!inner(
                        id,
                        department_id
                    ),
                    menu_item_departments(
                        department_id
                    )
                `,
        )
        .in("id", itemIds);

      if (menuError) {
        console.error(
          "❌ Error fetching menu items for MOVE department resolution:",
          menuError,
        );
      } else if (menuItems) {
        menuItems.forEach((menuItem: any) => {
          const category = Array.isArray(menuItem.menu_categories)
            ? menuItem.menu_categories[0]
            : menuItem.menu_categories;

          categoryDepartmentMap[menuItem.id] = category?.department_id || null;

          const itemDeptIds: string[] = [];
          if (
            menuItem.menu_item_departments &&
            menuItem.menu_item_departments.length > 0
          ) {
            menuItem.menu_item_departments.forEach((md: any) => {
              if (md.department_id) itemDeptIds.push(md.department_id);
            });
          } else if (
            menuItem.department_id &&
            menuItem.department_id.trim() !== ""
          ) {
            itemDeptIds.push(menuItem.department_id);
          }
          itemDepartmentsMap[menuItem.id] = itemDeptIds;
        });
      }

      // Backup fetch from junction table (some setups rely on this)
      const { data: itemDepts, error: deptError } = await supabase
        .from("menu_item_departments")
        .select("menu_item_id, department_id")
        .in("menu_item_id", itemIds);

      if (!deptError && itemDepts) {
        itemDepts.forEach((row: any) => {
          if (!itemDepartmentsMap[row.menu_item_id])
            itemDepartmentsMap[row.menu_item_id] = [];
          if (row.department_id)
            itemDepartmentsMap[row.menu_item_id].push(row.department_id);
        });
      }

      // Compute final dept IDs per item (prefer item-level, else category)
      safeItems.forEach((item: any) => {
        const categoryDeptId = categoryDepartmentMap[item.item_id] || null;
        const itemDeptIds =
          itemDepartmentsMap[item.item_id] ||
          (item.department_id && String(item.department_id).trim() !== ""
            ? [item.department_id]
            : []);

        const finalDeptIds: string[] =
          itemDeptIds.length > 0
            ? itemDeptIds
            : categoryDeptId
              ? [categoryDeptId]
              : [];

        finalDeptIds.forEach((deptId: string) => {
          if (
            deptId &&
            deptId !== "NO_DEPARTMENT" &&
            deptId !== "NO_CATEGORY_DEPT"
          ) {
            deptSet.add(deptId);
          }
        });
      });

      return deptSet;
    };

    // Get target order details
    const { data: orderDetails, error: orderError } = await supabase
      .from("pos_orders")
      .select("id, table_id, order_type, created_by")
      .eq("id", targetOrderId)
      .single();

    if (orderError) {
      console.error("❌ Error fetching order details:", orderError);
      return [];
    }

    const orderType = orderDetails?.order_type || null;
    let sectionPrinter = null;

    // ✅ NEW: Use table-wise priority resolution for Move KOT
    if (orderDetails?.table_id) {
      sectionPrinter = await resolvePrinterForTable(
        orderDetails.table_id,
        "KOT",
      );

      if (sectionPrinter) {
        console.log(`📍 Resolved KOT printer for Move: ${sectionPrinter.name}`);
      }
    }

    // Get captain/user info
    const createdBy = orderDetails?.created_by || null;
    let captainName = "Waiter";
    if (createdBy) {
      const { data: orderWithUser } = await supabase
        .from("pos_orders")
        .select(
          "created_by, pos_users!created_by(id, user_id, users(first_name, last_name))",
        )
        .eq("id", targetOrderId)
        .single();

      if (orderWithUser?.pos_users) {
        const posUser = orderWithUser.pos_users as any;
        if (posUser.users) {
          captainName =
            `${posUser.users.first_name || ""} ${posUser.users.last_name || ""}`.trim() ||
            "Waiter";
        }
      }
    }

    // Determine which items are involved in the MOVE action (so we can print only to relevant departments)
    let involvedItems: any[] = [];
    if (moveType === "items") {
      involvedItems = Array.isArray(movedItems) ? movedItems : [];
      console.log(
        `📦 Items move: ${involvedItems.length} items provided for department resolution`,
      );
      // Ensure items have item_id for department resolution
      involvedItems = involvedItems
        .map((item) => ({
          ...item,
          item_id: item.item_id || item.menu_item_id || null,
        }))
        .filter((item) => item.item_id); // Filter out items without item_id
      console.log(
        `📦 Items move: ${involvedItems.length} items with valid item_id for department resolution`,
      );
    } else if (moveType === "complete") {
      // All active items on the order
      const { data: orderItems, error: orderItemsError } = await supabase
        .from("pos_order_items")
        .select(
          "id, item_id, item_name, quantity, cancelled_quantity, department_id",
        )
        .eq("order_id", targetOrderId);

      if (orderItemsError) {
        console.error(
          "❌ Error fetching order items for MOVE printing:",
          orderItemsError,
        );
        return [];
      }

      involvedItems = (orderItems || [])
        .map((it: any) => ({
          ...it,
          // Normalize effective quantity (avoid printing cancelled-only items)
          quantity:
            typeof it.cancelled_quantity === "number"
              ? Math.max((it.quantity || 0) - it.cancelled_quantity, 0)
              : it.quantity || 0,
        }))
        .filter((it: any) => (it.quantity || 0) > 0);
    } else if (moveType === "kot") {
      // Items belonging to moved KOT(s)
      const kotNums = Array.isArray(movedKOTNumbers)
        ? movedKOTNumbers.filter(Boolean)
        : [];
      if (kotNums.length === 0) {
        console.warn(
          "⚠️ KOT move requested but no moved KOT numbers provided; skipping MOVE print",
        );
        return [];
      }

      const { data: movedKotTickets, error: movedKotError } = await supabase
        .from("kot_tickets")
        .select("kot_number, items")
        .eq("restaurant_id", restaurantId)
        .eq("order_id", targetOrderId)
        .in("kot_number", kotNums);

      if (movedKotError) {
        console.error(
          "❌ Error fetching moved KOT tickets for MOVE printing:",
          movedKotError,
        );
        return [];
      }

      const extracted: any[] = [];
      (movedKotTickets || []).forEach((kt: any) => {
        const ktItems = Array.isArray(kt.items) ? kt.items : [];
        ktItems.forEach((it: any) => {
          extracted.push({
            item_id: it.item_id || it.id,
            item_name: it.item_name || it.name,
            quantity: it.quantity || 0,
            department_id: it.department_id || null,
          });
        });
      });

      involvedItems = extracted.filter(
        (it: any) => (it.quantity || 0) > 0 && it.item_id,
      );
    }

    // Resolve department IDs (same routing as normal KOT printing)
    const involvedDeptIds = await resolveDepartmentsForItems(involvedItems);
    if (involvedDeptIds.size === 0) {
      console.warn(
        "⚠️ No departments resolved for MOVE printing; skipping MOVE print",
      );
      return [];
    }

    // Fetch only the involved active departments (not all departments)
    const { data: allDepartments } = await supabase
      .from("kitchen_departments")
      .select("id, name")
      .eq("restaurant_id", restaurantId)
      .eq("is_active", true)
      .in("id", Array.from(involvedDeptIds));

    if (!allDepartments || allDepartments.length === 0) {
      console.warn(
        "⚠️ No active involved departments found for MOVE printing; skipping MOVE print",
      );
      return [];
    }

    // Build notes based on move type
    let notes = "";
    let items: any[] = [];

    if (moveType === "complete") {
      notes = `TABLE MOVE: Table ${oldTableNumber || "N/A"} → Table ${newTableNumber}`;
      items = []; // Empty - no items shown
    } else if (moveType === "kot") {
      const kotNumbersStr =
        movedKOTNumbers && movedKOTNumbers.length > 0
          ? movedKOTNumbers.join(", ")
          : "N/A";
      notes = `KOT MOVE: ${kotNumbersStr} moved from Table ${oldTableNumber || "N/A"} to Table ${newTableNumber}`;
      items = []; // Empty - only KOT numbers shown in notes
    } else if (moveType === "items") {
      notes = `ITEMS MOVE: Table ${oldTableNumber || "N/A"} → Table ${newTableNumber}`;
      // Items with KOT information
      items = (movedItems || []).map((item) => ({
        ...item,
        order_item_id: item.id || item.order_item_id,
        old_kot_number: item.old_kot_number || item.kot_number || null,
        new_kot_number: item.new_kot_number || item.kot_number || null,
      }));
    }

    // Create temporary MOVE KOT objects for printing (NO database storage)
    for (const dept of allDepartments) {
      // Get printers for this department
      const { data: deptPrinters } = await supabase
        .from("department_printers")
        .select("printer_id, is_primary, print_order, printers(*)")
        .eq("department_id", dept.id);

      const printersArray = Array.isArray(deptPrinters) ? deptPrinters : [];

      // Create temporary KOT object for printing only (not stored in DB)
      // For complete move: kot_number is null (no KOT number)
      // For KOT/Items move: kot_number can be null or empty (not needed for print-only)
      const tempKotId = randomUUID(); // Temporary ID for print job
      const tempKot: any = {
        id: tempKotId,
        restaurant_id: restaurantId,
        order_id: targetOrderId,
        department_id: dept.id,
        printer_id:
          printersArray.length > 0 ? printersArray[0].printer_id : null,
        kot_number: null, // No KOT number for print-only MOVE KOTs
        ticket_type: "MOVE",
        table_number: newTableNumber,
        order_type: orderType,
        items: items,
        total_items: items.length,
        status: "PENDING",
        notes: notes,
        created_by: createdBy,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        restaurant: { id: restaurantId },
        captain_name: captainName,
        printers: printersArray.length > 0 ? printersArray[0].printers : null,
      };

      console.log(
        `✅ Created temporary MOVE KOT for printing (department: ${dept.name}, no DB storage)`,
      );

      // ✅ NEW: Add ONE master print job for the section printer if available
      // Note: In MOVE KOT, we do it differently because we have multiple departments but one MOVE action.
      // We'll add the section printer job only ONCE for the whole move action below.

      // Create print jobs for each printer in this department
      if (printersArray.length > 0) {
        printersArray.forEach((dp: any) => {
          const kotWithPrinter = {
            ...tempKot,
            printers: dp.printers,
          };

          allPrintJobs.push({
            id: tempKotId,
            kotData: kotWithPrinter,
            restaurantId: restaurantId,
            departmentId: dept.id,
            priority: "NORMAL" as const,
          });
        });
      } else {
        // No printer - still create job but without printer
        allPrintJobs.push({
          id: tempKotId,
          kotData: tempKot,
          restaurantId: restaurantId,
          departmentId: dept.id,
          priority: "NORMAL" as const,
        });
      }
    }

    // ✅ NEW: Add section printer job for MOVE KOT (once per move action)
    if (involvedDeptIds.size > 0 && sectionPrinter) {
      console.log(
        `📍 Adding master MOVE print job for section printer: ${sectionPrinter.name}`,
      );
      // Use the first involved department as a template for the master section print
      // or just use any representative KOT data.
      const representativeDeptId = Array.from(involvedDeptIds)[0];
      const masterMoveKot = {
        restaurant_id: restaurantId,
        order_id: targetOrderId,
        department_id: "section",
        printers: sectionPrinter,
        ticket_type: "MOVE",
        table_number: newTableNumber,
        order_type: orderType,
        items: items,
        total_items: items.length,
        status: "PENDING",
        notes: notes,
        created_by: createdBy,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        restaurant: { id: restaurantId },
        captain_name: captainName,
      };

      allPrintJobs.push({
        id: randomUUID(),
        kotData: masterMoveKot,
        restaurantId: restaurantId,
        departmentId: "section",
        priority: "NORMAL" as const,
      });
    }

    // Print all MOVE KOTs (print-only, no database storage)
    if (allPrintJobs.length > 0) {
      console.log(
        `\n📤 Printing ${allPrintJobs.length} MOVE KOT(s) to ${allDepartments.length} department(s) (print-only, no DB storage)`,
      );
      await printerQueue.addBatchPrintJobs(allPrintJobs, io);
      console.log(`✅ MOVE KOTs queued for printing`);
    }

    console.log(
      `\n🔄 ========== MOVE KOT GENERATION COMPLETE (PRINT-ONLY) ==========\n`,
    );
    // Return empty array since we don't store MOVE KOTs in database
    return [];
  } catch (error: any) {
    console.error("❌ Error generating MOVE KOT:", error);
    return [];
  }
}

// ============================================
// KOT V2 SYSTEM - ONE KOT PER ORDER
// ============================================

/**
 * Generate KOT for order - V2 (ONE KOT PER ORDER)
 *
 * This function creates a SINGLE KOT record for the entire order,
 * regardless of how many categories/departments the items belong to.
 *
 * Items are then grouped by PRINTER for distribution, not by category.
 *
 * @param orderId - The order ID
 * @param restaurantId - The restaurant ID
 * @param items - Array of order items
 * @param io - Socket.IO server instance
 * @param printKOT - Whether to print the KOT
 * @param customDate - Optional custom date for backdated orders
 * @param kotComment - Optional KOT-level comment
 */
async function generateKOTForOrderV2(
  orderId: string,
  restaurantId: string,
  items: any[],
  io: Server,
  printKOT: boolean = true,
  customDate?: Date,
  kotComment?: string,
  userId?: string,
): Promise<any[]> {
  console.log(
    `\n🎯 ========== GENERATING KOT V2 (ONE KOT PER ORDER) ==========`,
  );
  console.log(`📋 Order ID: ${orderId}`);
  console.log(`📋 Print KOT: ${printKOT}`);
  console.log(`🏪 Restaurant ID: ${restaurantId}`);
  console.log(`📦 Total Items: ${items.length}`);

  if (items.length === 0) {
    console.log("⚠️ No items to process - returning empty array");
    return [];
  }

  // Fetch order details to get table number and order type
  const { data: orderDetails, error: orderError } = await supabase
    .from("pos_orders")
    .select("id, table_id, order_type, created_by")
    .eq("id", orderId)
    .single();

  if (orderError) {
    console.error("❌ Error fetching order details:", orderError);
  }

  let tableNumber: string | null = null;
  const orderType = orderDetails?.order_type || null;
  let tablePrinter: any = null;

  // ✅ Step 1: Check table printer for DINE_IN orders
  // If table has KOT printer → use it (tablePrinter set)
  // If table has NO printer → skip table printer but continue with department printers
  if (orderDetails?.table_id) {
    console.log(
      `🔍 CHECKING TABLE KOT PRINTER for table: ${orderDetails.table_id}`,
    );
    tablePrinter = await resolvePrinterForTable(orderDetails.table_id, "KOT");
    if (tablePrinter) {
      console.log(`✅ TABLE HAS PRINTER: ${tablePrinter.name}`);
    } else {
      console.log(
        `ℹ️ TABLE HAS NO ASSIGNED KOT PRINTER: Will print to department printers only`,
      );
    }
  } else {
    console.log(
      `ℹ️ Order is not DINE_IN (no table_id) - will use department-based printing`,
    );
  }

  // Fetch table number
  if (orderDetails?.table_id) {
    const { data: tableData, error: tableError } = await supabase
      .from("restaurant_tables")
      .select("table_number")
      .eq("id", orderDetails.table_id)
      .single();

    if (!tableError && tableData) {
      tableNumber = tableData.table_number;
    }
  }

  // Fetch restaurant details and template
  const [restaurantResult, templateResult] = await Promise.all([
    supabase.from("restaurants").select("*").eq("id", restaurantId).single(),
    supabase
      .from("print_templates")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .eq("template_type", "KOT")
      .eq("is_default", true)
      .maybeSingle(),
  ]);

  const restaurant = restaurantResult.data;
  const template = templateResult.data;

  // Fetch item departments from menu_item_departments junction table
  const itemIds = items.map((item: any) => item.item_id).filter(Boolean);
  let itemDepartmentsMap: Record<string, string[]> = {};

  if (itemIds.length > 0) {
    // Fetch from menu_item_departments junction table
    const { data: itemDepts, error: deptError } = await supabase
      .from("menu_item_departments")
      .select("menu_item_id, department_id")
      .in("menu_item_id", itemIds);

    if (!deptError && itemDepts) {
      itemDepts.forEach((row: any) => {
        if (!itemDepartmentsMap[row.menu_item_id]) {
          itemDepartmentsMap[row.menu_item_id] = [];
        }
        if (row.department_id) {
          itemDepartmentsMap[row.menu_item_id].push(row.department_id);
        }
      });
    }

    // Also check legacy department_id on menu_items
    const { data: menuItems } = await supabase
      .from("menu_items")
      .select("id, department_id")
      .in("id", itemIds);

    if (menuItems) {
      menuItems.forEach((menuItem: any) => {
        if (menuItem.department_id && menuItem.department_id.trim() !== "") {
          if (!itemDepartmentsMap[menuItem.id]) {
            itemDepartmentsMap[menuItem.id] = [];
          }
          if (
            !itemDepartmentsMap[menuItem.id].includes(menuItem.department_id)
          ) {
            itemDepartmentsMap[menuItem.id].push(menuItem.department_id);
          }
        }
      });
    }
  }

  // Prepare items with department info
  const itemsWithDeptInfo = items.map((item: any) => {
    const itemDeptIds =
      itemDepartmentsMap[item.item_id] ||
      (item.department_id && item.department_id.trim() !== ""
        ? [item.department_id]
        : []);

    return {
      ...item,
      order_item_id: item.id,
      department_ids: itemDeptIds,
      unit_price: item.unit_price || item.base_price || 0,
      tax_amount: item.tax_amount || 0,
      line_total: item.line_total || 0,
      total_amount: item.total_amount || 0,
    };
  });

  // Get captain/user info
  let captainName = "Waiter";
  const effectiveUserId = userId || orderDetails?.created_by || null;

  console.log(
    `👤 [ORDER_LOG] User IDs - arg_userId: ${userId}, order.created_by: ${orderDetails?.created_by}, effective: ${effectiveUserId}`,
  );

  if (effectiveUserId) {
    // 1. Try pos_users by user_id
    const { data: posUserByAuth } = await supabase
      .from("pos_users")
      .select("users(first_name, last_name)")
      .eq("user_id", effectiveUserId)
      .maybeSingle();

    if (posUserByAuth?.users) {
      const user = posUserByAuth.users as any;
      captainName =
        `${user.first_name || ""} ${user.last_name || ""}`.trim() || "Waiter";
      console.log(
        `👤 [ORDER_LOG] Resolved from pos_users (user_id): ${captainName}`,
      );
    } else {
      // 2. Try pos_users by its own id (PK)
      const { data: posUserByPK } = await supabase
        .from("pos_users")
        .select("users(first_name, last_name)")
        .eq("id", effectiveUserId)
        .maybeSingle();
      if (posUserByPK?.users) {
        const user = posUserByPK.users as any;
        captainName =
          `${user.first_name || ""} ${user.last_name || ""}`.trim() || "Waiter";
        console.log(
          `👤 [ORDER_LOG] Resolved from pos_users (id): ${captainName}`,
        );
      } else {
        // 3. Try direct users table
        const { data: directUser } = await supabase
          .from("users")
          .select("first_name, last_name")
          .eq("id", effectiveUserId)
          .maybeSingle();

        if (directUser) {
          captainName =
            `${directUser.first_name || ""} ${directUser.last_name || ""}`.trim() ||
            "Waiter";
          console.log(
            `👤 [ORDER_LOG] Resolved from users table: ${captainName}`,
          );
        } else {
          console.log(
            `👤 [ORDER_LOG] Failed to resolve user name for: ${effectiveUserId}`,
          );
        }
      }
    }
  }

  // Generate SINGLE KOT atomically (generates number AND inserts in single transaction)
  const { data: kot, error: kotError } = (await supabase.rpc(
    "create_kot_atomic",
    {
      p_restaurant_id: restaurantId,
      p_order_id: orderId,
      p_department_id: null, // No single department - contains all items
      p_printer_id: null,
      p_items: itemsWithDeptInfo,
      p_status: "PENDING",
      p_custom_date: customDate ? customDate.toISOString().split("T")[0] : null,
      p_created_by: effectiveUserId,
      p_notes: kotComment,
    },
  )) as { data: any; error: any };

  console.log(
    `🎫 Generated SINGLE KOT Number for order: ${kot?.kot_number || "ERROR"}`,
  );

  if (kotError) {
    console.error("❌ Error creating KOT V2:", kotError);
    return [];
  }

  console.log(`✅ KOT V2 created: ${kot.id} (KOT Number: ${kot.kot_number})`);

  // Link ALL order items to this single KOT number
  const orderItemIds = itemsWithDeptInfo
    .map((i) => i.order_item_id || i.id)
    .filter(Boolean);
  if (orderItemIds.length > 0) {
    const { error: updateItemsError } = await supabase
      .from("pos_order_items")
      .update({
        kot_number: kot.kot_number,
        status: "SENT_TO_KITCHEN",
        kot_printed_at: new Date().toISOString(),
      })
      .in("id", orderItemIds);

    if (updateItemsError) {
      console.error(
        `⚠️ Failed to update order items with KOT number:`,
        updateItemsError,
      );
    } else {
      console.log(
        `📝 Linked ${orderItemIds.length} items to KOT Number: ${kot.kot_number}`,
      );
    }
  }

  // Attach template, restaurant info, and captain name
  const finalKot = {
    ...kot,
    template: template,
    restaurant: restaurant,
    captain_name: captainName,
    table_number: tableNumber || kot.table_number,
    order_type: orderType || kot.order_type,
    notes: kotComment || kot.notes,
  };

  // Create print jobs grouped by printer
  if (printKOT) {
    const printJobs = await createPrintJobsForKOTV2(
      finalKot,
      restaurantId,
      itemsWithDeptInfo,
      tablePrinter,
    );

    if (printJobs.length > 0) {
      console.log(
        `\n📤 Queueing ${printJobs.length} print job(s) for KOT ${kot.kot_number}`,
      );
      await printerQueue.addBatchPrintJobs(printJobs, io);
      console.log(`✅ Print jobs queued`);
    }
  } else {
    console.log(`📋 KOT V2 generated but NOT printed (print_kot=false)`);
  }

  console.log(
    `\n🎯 ========== KOT V2 GENERATION COMPLETE (1 KOT) ==========\n`,
  );
  return [finalKot];
}

/**
 * Create print jobs for KOT V2 - Groups items by PRINTER
 *
 * Logic:
 * 1. Group items by kitchen department
 * 2. Handle multi-department items (item appears in multiple groups)
 * 3. Map departments to printers
 * 4. Merge groups that share the same printer
 * 5. Create print job for each unique printer
 * 6. Add section printer job with ALL items
 */
async function createPrintJobsForKOTV2(
  kot: any,
  restaurantId: string,
  items: any[],
  tablePrinter?: any,
): Promise<
  Array<{
    id: string;
    kotData: any;
    restaurantId: string;
    departmentId: string;
    priority: "NORMAL" | "HIGH";
  }>
> {
  console.log(`\n📤 Creating print jobs for KOT V2: ${kot.kot_number}`);

  const printJobs: Array<{
    id: string;
    kotData: any;
    restaurantId: string;
    departmentId: string;
    priority: "NORMAL" | "HIGH";
  }> = [];

  // Collect all unique departments from items
  const allDeptIds = new Set<string>();
  items.forEach((item: any) => {
    const deptIds = item.department_ids || [];
    deptIds.forEach((deptId: string) => {
      if (deptId && deptId !== "NO_DEPARTMENT" && deptId !== "unknown") {
        allDeptIds.add(deptId);
      }
    });
  });

  console.log(
    `📋 Found ${allDeptIds.size} unique department(s): ${Array.from(allDeptIds).join(", ") || "none"}`,
  );

  if (allDeptIds.size === 0) {
    // No departments found - create single print job with no specific printer
    console.log(`⚠️ No departments found, creating single print job`);
    printJobs.push({
      id: kot.id,
      kotData: kot,
      restaurantId: restaurantId,
      departmentId: "combined",
      priority: "NORMAL",
    });
  } else {
    // Fetch printers for all departments
    const { data: deptPrinters } = await supabase
      .from("department_printers")
      .select("department_id, printer_id, printers(*)")
      .in("department_id", Array.from(allDeptIds));

    // Build department to printer mapping
    const deptToPrinterMap: Record<
      string,
      { printerId: string; printer: any }
    > = {};
    if (deptPrinters) {
      deptPrinters.forEach((dp: any) => {
        if (dp.printer_id) {
          deptToPrinterMap[dp.department_id] = {
            printerId: dp.printer_id,
            printer: dp.printers,
          };
        }
      });
    }

    // Group items by PRINTER (not department)
    // Multiple departments can share a printer
    const printerGroups: Record<
      string,
      { printer: any; items: any[]; deptIds: Set<string> }
    > = {};

    items.forEach((item: any) => {
      const deptIds = item.department_ids || [];

      if (deptIds.length === 0) {
        // Item has no department - add to 'no_printer' group
        if (!printerGroups["no_printer"]) {
          printerGroups["no_printer"] = {
            printer: null,
            items: [],
            deptIds: new Set(),
          };
        }
        printerGroups["no_printer"].items.push(item);
        return;
      }

      // For each department, add item to the corresponding printer group
      deptIds.forEach((deptId: string) => {
        const printerInfo = deptToPrinterMap[deptId];
        const printerKey = printerInfo
          ? printerInfo.printerId
          : `dept_${deptId}`;

        if (!printerGroups[printerKey]) {
          printerGroups[printerKey] = {
            printer: printerInfo?.printer || null,
            items: [],
            deptIds: new Set(),
          };
        }

        // Only add item if not already in this printer group
        // Use unique order_item_id to ensure every distinct order line is printed
        const itemKey =
          item.order_item_id ||
          item.id ||
          `${item.item_id}_${item.variant_id || "null"}_${Math.random()}`;
        const existingItemIds = printerGroups[printerKey].items.map(
          (i: any) => i.order_item_id || i.id,
        );

        if (!existingItemIds.includes(itemKey)) {
          printerGroups[printerKey].items.push(item);
        }

        printerGroups[printerKey].deptIds.add(deptId);
      });
    });

    console.log(
      `📋 Grouped into ${Object.keys(printerGroups).length} printer group(s)`,
    );

    // Create print job for each printer group
    for (const [printerKey, group] of Object.entries(printerGroups)) {
      if (group.items.length === 0) continue;

      console.log(
        `   📤 Printer ${group.printer?.name || printerKey}: ${group.items.length} items, Departments: ${Array.from(group.deptIds).join(", ")}`,
      );

      const filteredKot = {
        ...kot,
        items: group.items,
        printers: group.printer,
      };

      printJobs.push({
        id: kot.id,
        kotData: filteredKot,
        restaurantId: restaurantId,
        departmentId: Array.from(group.deptIds)[0] || "combined",
        priority: "NORMAL",
      });
    }
  }

  // Add table printer job with ALL items (master copy)
  if (tablePrinter) {
    console.log(
      `📍 Adding table printer job: ${tablePrinter.name} (ALL items)`,
    );
    printJobs.push({
      id: kot.id,
      kotData: {
        ...kot,
        items: items, // ALL items
        printers: tablePrinter,
      },
      restaurantId: restaurantId,
      departmentId: "table",
      priority: "NORMAL",
    });
  }

  console.log(
    `✅ Created ${printJobs.length} print job(s) for KOT ${kot.kot_number}`,
  );
  return printJobs;
}

/**
 * Sync cart quantities with KOT - V2 (Single KOT per order)
 *
 * This function updates the single KOT for an order when quantities change.
 * Since there's only ONE KOT per order, we simply update that KOT's items array.
 */
async function syncCartQuantitiesWithLatestKOTV2(
  orderId: string,
  restaurantId: string,
  newItems: any[],
  oldItems: any[],
  io: Server,
): Promise<void> {
  console.log(`\n🔄 ========== SYNCING CART QUANTITIES WITH KOT V2 ==========`);
  console.log(`📋 Order ID: ${orderId}`);
  console.log(`📦 New Items Count: ${newItems.length}`);

  try {
    const getPriceChangeSignature = (item: any): string => {
      const reason = String(item?.price_change_reason || "")
        .trim()
        .toLowerCase();
      const hasExplicitPriceChangeReason = reason.length > 0;
      const unitPrice = Number(item?.unit_price ?? item?.custom_price ?? 0);
      const originalUnitPrice = Number(
        item?.original_unit_price ?? item?.unit_price ?? 0,
      );
      const hasPriceDifference =
        item?.original_unit_price != null &&
        Math.abs(originalUnitPrice - unitPrice) > 0.0001;
      const hasPriceChange = hasExplicitPriceChangeReason || hasPriceDifference;
      if (!hasPriceChange) return "base";
      return `pc_${unitPrice.toFixed(2)}_${originalUnitPrice.toFixed(2)}_${reason}`;
    };

    // Get the KOT for this order (there should be only ONE)
    const { data: orderKOT, error: kotError } = await supabase
      .from("kot_tickets")
      .select("*")
      .eq("order_id", orderId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (kotError) {
      console.error("❌ Error fetching KOT:", kotError);
      throw kotError;
    }

    if (!orderKOT) {
      console.log("ℹ️ No existing KOT found - skipping sync");
      return;
    }

    console.log(`📋 Found KOT: ${orderKOT.kot_number} (ID: ${orderKOT.id})`);

    // Create a map of old items for comparison using order_item_id or id
    // Note: In createOrder, old rows are deleted and new ones inserted,
    // but we want to match logically if possible or treat as new if different.
    const oldItemsMap = new Map<string, any>();
    oldItems.forEach((item) => {
      // Use item_id + variant_id + addons as a composite key for logical matching
      // since database IDs change on every createOrder save
      const addonsHash = item.addons
        ? JSON.stringify(
            [...item.addons].sort((a: any, b: any) => {
              const valA = String(a.id || a);
              const valB = String(b.id || b);
              return valA.localeCompare(valB);
            }),
          )
        : "[]";
      const instructions = item.instructions || item.notes || "";
      const priceSignature = getPriceChangeSignature(item);
      const key = `${item.item_id}_${item.variant_id || "null"}_${addonsHash}_${instructions}_${priceSignature}`;
      oldItemsMap.set(key, item);
    });

    const oldKotItemsMap = new Map<string, any>();
    const existingKotItems = orderKOT.items || [];
    existingKotItems.forEach((item: any) => {
      // ✅ Use robust key for KOT items
      const key =
        item.order_item_id ||
        item.id ||
        (item.is_open_item
          ? `open_${item.item_id}_${item.custom_name || item.item_name}_${item.custom_price || item.unit_price}`
          : `${item.item_id}_${item.variant_id || "null"}_${getPriceChangeSignature(item)}`);
      oldKotItemsMap.set(key, item);
    });

    // Track items to update
    const updatedKOTItems: any[] = [];
    const itemsToUpdateInDB: any[] = [];

    for (const newItem of newItems) {
      const addonsHash = newItem.addons
        ? JSON.stringify(
            [...newItem.addons].sort((a: any, b: any) => {
              const valA = String(a.id || a);
              const valB = String(b.id || b);
              return valA.localeCompare(valB);
            }),
          )
        : "[]";
      const instructions = newItem.instructions || newItem.notes || "";
      const priceSignature = getPriceChangeSignature(newItem);
      const key = `${newItem.item_id}_${newItem.variant_id || "null"}_${addonsHash}_${instructions}_${priceSignature}`;
      const oldItem = oldItemsMap.get(key);

      if (oldItem) {
        // Item exists - check for quantity changes
        const quantityDiff = newItem.quantity - oldItem.quantity;
        const oldQty = parseFloat(oldItem.quantity || 0);

        if (quantityDiff !== 0) {
          console.log(
            `   📊 ${newItem.item_name}: ${oldItem.quantity} → ${newItem.quantity}`,
          );
        }

        // Update item with new quantity and include original_quantity for printing
        updatedKOTItems.push({
          ...oldItem,
          quantity: newItem.quantity,
          line_total: newItem.unit_price * newItem.quantity,
          total_amount:
            newItem.unit_price * newItem.quantity + (newItem.tax_amount || 0),
          original_quantity: oldQty,
        });

        if (quantityDiff !== 0) {
          itemsToUpdateInDB.push({
            id: oldItem.id,
            quantity: newItem.quantity,
            line_total: newItem.unit_price * newItem.quantity,
            total_amount:
              newItem.unit_price * newItem.quantity + (newItem.tax_amount || 0),
          });
        }
      } else {
        // New item - already inserted by caller, just add to KOT JSON
        console.log(
          `   ➕ Adding new item to KOT JSON: ${newItem.item_name} (${newItem.quantity}x)`,
        );

        updatedKOTItems.push({
          id: newItem.id, // ID from the newly inserted DB record
          order_item_id: newItem.id,
          item_id: newItem.item_id,
          variant_id: newItem.variant_id || null,
          item_name: newItem.item_name,
          variant_name: newItem.variant_name || null,
          quantity: newItem.quantity,
          unit_price: newItem.unit_price,
          line_total:
            newItem.line_total || newItem.unit_price * newItem.quantity,
          tax_amount: newItem.tax_amount || 0,
          total_amount:
            newItem.total_amount ||
            newItem.unit_price * newItem.quantity + (newItem.tax_amount || 0),
          addons: newItem.addons || [],
          instructions: newItem.notes || newItem.instructions || null,
          department_ids: newItem.department_ids || [],
          original_quantity: 0, // New item
        });
      }
    }

    if (updatedKOTItems.length === 0) {
      console.log("ℹ️ No changes detected - skipping KOT update");
      return;
    }

    // Calculate new total items count
    const totalItems = updatedKOTItems.reduce(
      (sum: number, item: any) => sum + parseFloat(item.quantity || 0),
      0,
    );

    // Update the KOT ticket
    const { error: kotUpdateError } = await supabase
      .from("kot_tickets")
      .update({
        items: updatedKOTItems,
        total_items: totalItems,
        updated_at: new Date().toISOString(),
      })
      .eq("id", orderKOT.id);

    if (kotUpdateError) {
      console.error("❌ Error updating KOT:", kotUpdateError);
      throw kotUpdateError;
    }

    console.log(`✅ KOT V2 ${orderKOT.kot_number} updated`);
    console.log(`   📊 Total items: ${totalItems}`);

    // Emit socket event for real-time update
    io.to(`restaurant:${restaurantId}`).emit("kot-updated", {
      kotId: orderKOT.id,
      kotNumber: orderKOT.kot_number,
      orderId: orderId,
      items: updatedKOTItems,
      totalItems: totalItems,
    });

    console.log(`🎯 ========== KOT V2 SYNC COMPLETE ==========\n`);
  } catch (error: any) {
    console.error(`❌ Error syncing with KOT V2:`, error);
    throw error;
  }
}

async function syncCartQuantitiesWithLatestKOTV3(
  orderId: string,
  restaurantId: string,
  newItems: any[],
  oldItems: any[],
  io: Server,
): Promise<void> {
  console.log(`\nSyncing edited order items with KOTs (V2): ${orderId}`);

  try {
    const { data: orderKOTs, error: kotError } = await supabase
      .from("kot_tickets")
      .select("*")
      .eq("order_id", orderId)
      .order("created_at", { ascending: true });

    if (kotError) {
      console.error("Error fetching KOTs for sync:", kotError);
      throw kotError;
    }

    if (!orderKOTs || orderKOTs.length === 0) {
      console.log("No KOT found for this order; skipping KOT sync.");
      return;
    }

    const latestKOT = orderKOTs[orderKOTs.length - 1];
    const oldItemIds = new Set(
      (oldItems || []).map((item: any) => item?.id).filter(Boolean),
    );
    const newItemsById = new Map<string, any>(
      (newItems || [])
        .filter((item: any) => item?.id)
        .map((item: any) => [item.id, item]),
    );
    const newItemIds = new Set(Array.from(newItemsById.keys()));
    const addedItemIds = Array.from(newItemIds).filter(
      (id) => !oldItemIds.has(id),
    );
    const removedItemIds = new Set(
      Array.from(oldItemIds).filter((id) => !newItemIds.has(id)),
    );

    const toKotItem = (orderItem: any, existingKotItem?: any) => {
      const quantity = parseFloat(orderItem.quantity || 0);
      const unitPrice = parseFloat(
        orderItem.unit_price || orderItem.base_price || 0,
      );
      const lineTotal =
        orderItem.line_total != null
          ? parseFloat(orderItem.line_total)
          : unitPrice * quantity;
      const taxAmount =
        orderItem.tax_amount != null ? parseFloat(orderItem.tax_amount) : 0;

      return {
        ...(existingKotItem || {}),
        id: orderItem.id,
        order_item_id: orderItem.id,
        item_id: orderItem.item_id,
        variant_id: orderItem.variant_id || null,
        item_name: orderItem.item_name,
        variant_name: orderItem.variant_name || null,
        quantity,
        unit_price: unitPrice,
        line_total: lineTotal,
        tax_amount: taxAmount,
        total_amount:
          orderItem.total_amount != null
            ? parseFloat(orderItem.total_amount)
            : lineTotal + taxAmount,
        addons: orderItem.addons || [],
        instructions: orderItem.instructions || orderItem.notes || null,
        is_open_item: orderItem.is_open_item || false,
        custom_name: orderItem.custom_name || null,
        custom_price: orderItem.custom_price ?? null,
        price_change_reason: orderItem.price_change_reason || null,
        original_unit_price: orderItem.original_unit_price ?? null,
        department_ids:
          existingKotItem?.department_ids ||
          (orderItem.department_id ? [orderItem.department_id] : []),
      };
    };

    let updatedKOTCount = 0;

    for (const kot of orderKOTs) {
      const existingKotItems: any[] = Array.isArray(kot.items) ? kot.items : [];
      const existingOrderItemIds = new Set<string>();
      const rewrittenKotItems: any[] = [];

      for (const kotItem of existingKotItems) {
        const orderItemId = kotItem?.order_item_id || kotItem?.id;
        if (!orderItemId) {
          rewrittenKotItems.push(kotItem);
          continue;
        }

        existingOrderItemIds.add(orderItemId);

        if (removedItemIds.has(orderItemId)) {
          continue;
        }

        const latestOrderItem = newItemsById.get(orderItemId);
        if (!latestOrderItem) {
          continue;
        }

        rewrittenKotItems.push(toKotItem(latestOrderItem, kotItem));
      }

      if (kot.id === latestKOT.id && addedItemIds.length > 0) {
        for (const addedItemId of addedItemIds) {
          if (existingOrderItemIds.has(addedItemId)) {
            continue;
          }
          const addedOrderItem = newItemsById.get(addedItemId);
          if (!addedOrderItem) {
            continue;
          }
          rewrittenKotItems.push({
            ...toKotItem(addedOrderItem),
            original_quantity: 0,
          });
        }
      }

      const totalItems = rewrittenKotItems.reduce(
        (sum: number, item: any) => sum + parseFloat(item.quantity || 0),
        0,
      );

      const { error: updateKOTError } = await supabase
        .from("kot_tickets")
        .update({
          items: rewrittenKotItems,
          total_items: totalItems,
          updated_at: new Date().toISOString(),
        })
        .eq("id", kot.id);

      if (updateKOTError) {
        console.error(`Error updating KOT ${kot.kot_number}:`, updateKOTError);
        throw updateKOTError;
      }

      updatedKOTCount += 1;
      io.to(`restaurant:${restaurantId}`).emit("kot-updated", {
        kotId: kot.id,
        kotNumber: kot.kot_number,
        orderId,
        items: rewrittenKotItems,
        totalItems,
      });
    }

    console.log(
      `KOT sync complete for order ${orderId}. Updated ${updatedKOTCount} KOT(s).`,
    );
  } catch (error: any) {
    console.error("Error syncing edited order with KOTs:", error);
    throw error;
  }
}

// Export new V2 functions for use in routes
export {
  generateKOTForOrderV2,
  createPrintJobsForKOTV2,
  syncCartQuantitiesWithLatestKOTV2,
};
