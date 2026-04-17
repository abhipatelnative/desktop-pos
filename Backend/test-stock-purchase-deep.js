/* eslint-disable no-console */
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL =
  process.env.SUPABASE_URL || 'https://whotybnlcucquzalbwtn.supabase.co';
const SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Indob3R5Ym5sY3VjcXV6YWxid3RuIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1ODcwNTgxMSwiZXhwIjoyMDc0MjgxODExfQ.hfNqTiK2b4--NQIhrFihoaWzjE5dYQ_DUtqxamF4zR4';
const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Indob3R5Ym5sY3VjcXV6YWxid3RuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTg3MDU4MTEsImV4cCI6MjA3NDI4MTgxMX0.7NEmelmonwzjet5viRx7jFs2Z2dsEQjl7f-qHLBpBmA';

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3002/api';
const TEST_RESTAURANT_NAME = process.env.TEST_RESTAURANT_NAME || 'Demo';
const TODAY = new Date().toISOString().split('T')[0];
const RUN_ID = `${Date.now()}`;

const serviceClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function approxEqual(a, b, tolerance = 0.01) {
  return Math.abs(Number(a) - Number(b)) <= tolerance;
}

function toNum(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function aggregateByRawMaterial(items) {
  const out = new Map();
  for (const item of items) {
    const key = item.raw_material_id;
    out.set(key, (out.get(key) || 0) + toNum(item.quantity));
  }
  return out;
}

function mergeMaps(baseMap, deltaMap, op) {
  const out = new Map(baseMap);
  for (const [k, v] of deltaMap.entries()) {
    const cur = out.get(k) || 0;
    out.set(k, op(cur, v));
  }
  return out;
}

function round4(value) {
  return Math.round((Number(value) + Number.EPSILON) * 10000) / 10000;
}

function safePct(value) {
  return value == null ? null : toNum(value);
}

function computeCalculationMatrix(source, materialNames = {}) {
  const discountType = source.discount_type || null;
  const discountValue = toNum(source.discount_value);
  const discountBeforeTax = source.discount_before_tax !== false;

  const items = (source.items || []).map((it, index) => ({
    line_no: index + 1,
    raw_material_id: it.raw_material_id,
    raw_material_name:
      it.raw_material_name ||
      it.inventory_raw_materials?.name ||
      materialNames[it.raw_material_id] ||
      null,
    quantity: toNum(it.quantity),
    rate: toNum(it.rate),
    amount:
      it.amount != null
        ? round2(it.amount)
        : round2(toNum(it.quantity) * toNum(it.rate)),
    cgst_pct: safePct(it.cgst_pct),
    sgst_pct: safePct(it.sgst_pct),
    igst_pct: safePct(it.igst_pct),
  }));

  const subtotal = items.reduce((sum, it) => sum + it.amount, 0);

  let discountAmount = 0;
  if (discountType && discountValue > 0) {
    if (discountType === 'AMOUNT') {
      discountAmount = discountValue;
    } else if (discountType === 'PERCENTAGE') {
      if (discountBeforeTax) {
        discountAmount = (subtotal * discountValue) / 100;
      } else {
        const taxOnFull = items.reduce((sum, it) => {
          if ((it.igst_pct || 0) > 0) return sum + (it.amount * (it.igst_pct || 0)) / 100;
          return sum + (it.amount * ((it.cgst_pct || 0) + (it.sgst_pct || 0))) / 100;
        }, 0);
        discountAmount = ((subtotal + taxOnFull) * discountValue) / 100;
      }
    }
  }

  const lineItems = items.map((it) => {
    const lineDiscountShare =
      discountBeforeTax && discountAmount > 0 && subtotal > 0
        ? (discountAmount * it.amount) / subtotal
        : 0;
    const taxableAmount = discountBeforeTax ? it.amount - lineDiscountShare : it.amount;
    const cgstAmount = (taxableAmount * (it.cgst_pct || 0)) / 100;
    const sgstAmount = (taxableAmount * (it.sgst_pct || 0)) / 100;
    const igstAmount = (taxableAmount * (it.igst_pct || 0)) / 100;
    const totalTaxAmount = cgstAmount + sgstAmount + igstAmount;
    return {
      ...it,
      line_discount_share: round4(lineDiscountShare),
      taxable_amount: round4(taxableAmount),
      cgst_amount: round4(cgstAmount),
      sgst_amount: round4(sgstAmount),
      igst_amount: round4(igstAmount),
      total_tax_amount: round4(totalTaxAmount),
      line_total: round4(taxableAmount + totalTaxAmount),
    };
  });

  const totals = lineItems.reduce(
    (acc, it) => {
      acc.cgst += it.cgst_amount;
      acc.sgst += it.sgst_amount;
      acc.igst += it.igst_amount;
      acc.tax += it.total_tax_amount;
      return acc;
    },
    { cgst: 0, sgst: 0, igst: 0, tax: 0 }
  );

  const otherChargesAmount = toNum(source.other_charges_amount);
  const otherChargesCgstPct = safePct(source.other_charges_cgst_pct);
  const otherChargesSgstPct = safePct(source.other_charges_sgst_pct);
  const otherChargesIgstPct = safePct(source.other_charges_igst_pct);
  const otherChargesCgstAmount =
    otherChargesIgstPct > 0 ? 0 : (otherChargesAmount * (otherChargesCgstPct || 0)) / 100;
  const otherChargesSgstAmount =
    otherChargesIgstPct > 0 ? 0 : (otherChargesAmount * (otherChargesSgstPct || 0)) / 100;
  const otherChargesIgstAmount =
    otherChargesIgstPct > 0 ? (otherChargesAmount * otherChargesIgstPct) / 100 : 0;
  const otherChargesGstAmount =
    otherChargesCgstAmount + otherChargesSgstAmount + otherChargesIgstAmount;
  const otherChargesTotal = otherChargesAmount + otherChargesGstAmount;

  const amountBeforeTcsTds =
    subtotal - discountAmount + totals.tax + otherChargesTotal;
  const tcsPct = toNum(source.tcs_pct);
  const tdsPct = toNum(source.tds_pct);
  const tcsAmount = (amountBeforeTcsTds * tcsPct) / 100;
  const tdsAmount = (amountBeforeTcsTds * tdsPct) / 100;
  const grandTotal = round2(amountBeforeTcsTds + tcsAmount - tdsAmount);

  return {
    line_items: lineItems,
    totals: {
      subtotal: round4(subtotal),
      discount_type: discountType,
      discount_value: round4(discountValue),
      discount_before_tax: discountBeforeTax,
      discount_amount: round4(discountAmount),
      taxable_subtotal_after_discount: round4(subtotal - (discountBeforeTax ? discountAmount : 0)),
      total_cgst: round4(totals.cgst),
      total_sgst: round4(totals.sgst),
      total_igst: round4(totals.igst),
      total_line_tax: round4(totals.tax),
      subtotal_plus_tax_before_after_tax_discount: round4(subtotal + totals.tax),
      other_charges_amount: round4(otherChargesAmount),
      other_charges_cgst_pct: otherChargesCgstPct,
      other_charges_sgst_pct: otherChargesSgstPct,
      other_charges_igst_pct: otherChargesIgstPct,
      other_charges_cgst_amount: round4(otherChargesCgstAmount),
      other_charges_sgst_amount: round4(otherChargesSgstAmount),
      other_charges_igst_amount: round4(otherChargesIgstAmount),
      other_charges_gst_amount: round4(otherChargesGstAmount),
      other_charges_total: round4(otherChargesTotal),
      amount_before_tcs_tds: round4(amountBeforeTcsTds),
      tcs_pct: round4(tcsPct),
      tcs_amount: round4(tcsAmount),
      tds_pct: round4(tdsPct),
      tds_amount: round4(tdsAmount),
      grand_total: grandTotal,
    },
  };
}

function compareMatrices(expected, actual, checks, contextLabel) {
  const keys = [
    'subtotal',
    'discount_value',
    'discount_amount',
    'total_cgst',
    'total_sgst',
    'total_igst',
    'total_line_tax',
    'other_charges_amount',
    'other_charges_cgst_amount',
    'other_charges_sgst_amount',
    'other_charges_igst_amount',
    'other_charges_gst_amount',
    'other_charges_total',
    'amount_before_tcs_tds',
    'tcs_pct',
    'tcs_amount',
    'tds_pct',
    'tds_amount',
    'grand_total',
  ];

  const differences = {};
  for (const key of keys) {
    const expectedValue = toNum(expected.totals[key]);
    const actualValue = toNum(actual.totals[key]);
    const diff = round4(actualValue - expectedValue);
    differences[key] = diff;
    if (!approxEqual(expectedValue, actualValue, key === 'grand_total' ? 0.01 : 0.0001)) {
      checks.push(
        `${contextLabel} ${key} mismatch. expected=${expectedValue}, actual=${actualValue}`
      );
    }
  }

  if (expected.line_items.length !== actual.line_items.length) {
    checks.push(
      `${contextLabel} line count mismatch. expected=${expected.line_items.length}, actual=${actual.line_items.length}`
    );
  }

  const lineComparisons = expected.line_items.map((expectedLine, index) => {
    const actualLine = actual.line_items[index] || {};
    const lineDiff = {};
    const lineKeys = [
      'quantity',
      'rate',
      'amount',
      'line_discount_share',
      'taxable_amount',
      'cgst_amount',
      'sgst_amount',
      'igst_amount',
      'total_tax_amount',
      'line_total',
    ];

    for (const key of lineKeys) {
      const expectedValue = toNum(expectedLine[key]);
      const actualValue = toNum(actualLine[key]);
      const diff = round4(actualValue - expectedValue);
      lineDiff[key] = diff;
      if (!approxEqual(expectedValue, actualValue, 0.0001)) {
        checks.push(
          `${contextLabel} line ${index + 1} ${key} mismatch. expected=${expectedValue}, actual=${actualValue}`
        );
      }
    }

    return {
      raw_material_id: expectedLine.raw_material_id,
      raw_material_name: expectedLine.raw_material_name,
      expected: expectedLine,
      actual: actualLine,
      difference: lineDiff,
    };
  });

  return {
    totals_difference: differences,
    line_comparisons: lineComparisons,
  };
}

async function apiRequest(method, pathName, token, body) {
  const response = await fetch(`${BACKEND_URL}${pathName}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  let json = null;
  try {
    json = await response.json();
  } catch (_e) {
    json = { success: false, error: 'Non-JSON response' };
  }

  return { status: response.status, json };
}

async function getRestaurantIdByName() {
  const { data, error } = await serviceClient
    .from('restaurants')
    .select('id,name')
    .eq('name', TEST_RESTAURANT_NAME)
    .eq('is_deleted', false)
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  if (data?.id) return data.id;

  const { data: fallback, error: fallbackErr } = await serviceClient
    .from('restaurants')
    .select('id,name')
    .eq('is_deleted', false)
    .limit(1)
    .maybeSingle();
  if (fallbackErr) throw fallbackErr;
  if (!fallback?.id) throw new Error('No restaurant found');
  return fallback.id;
}

async function createTestUserAndToken() {
  const email = `inventory.autotest.${RUN_ID}@example.com`;
  const password = `InvAuto!${RUN_ID}`;

  const { error: createError } = await serviceClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { source: 'inventory_deep_test' },
  });
  if (createError) throw createError;

  const { data, error } = await anonClient.auth.signInWithPassword({
    email,
    password,
  });
  if (error || !data.session?.access_token) {
    throw error || new Error('Failed to get access token');
  }

  return { email, token: data.session.access_token };
}

async function seedTestData(restaurantId) {
  const unitCode = `ATU-${RUN_ID.slice(-6)}`;
  const supplierCode = `ATS-${RUN_ID.slice(-6)}`;

  const { data: unit, error: unitError } = await serviceClient
    .from('inventory_units')
    .insert([
      {
        restaurant_id: restaurantId,
        name: `AutoTest Unit ${RUN_ID}`,
        code: unitCode,
        description: 'Auto generated for stock purchase deep test',
        is_active: true,
      },
    ])
    .select('id,name,code')
    .single();
  if (unitError) throw unitError;

  const { data: supplier, error: supplierError } = await serviceClient
    .from('inventory_suppliers')
    .insert([
      {
        restaurant_id: restaurantId,
        name: `AutoTest Supplier ${RUN_ID}`,
        code: supplierCode,
        is_active: true,
        is_deleted: false,
      },
    ])
    .select('id,name,code')
    .single();
  if (supplierError) throw supplierError;

  const materialRows = ['Rice', 'Oil', 'Spice', 'Flour', 'Sugar'].map(
    (label, idx) => ({
      restaurant_id: restaurantId,
      unit_id: unit.id,
      name: `AT ${label} ${RUN_ID}`,
      code: `ATRM-${RUN_ID.slice(-6)}-${idx + 1}`,
      min_stock: 0,
      reorder_level: 0,
      opening_stock: 0,
      current_stock: 0,
      is_active: true,
      is_deleted: false,
    })
  );

  const { data: materials, error: materialsError } = await serviceClient
    .from('inventory_raw_materials')
    .insert(materialRows)
    .select('id,name,code,current_stock');
  if (materialsError) throw materialsError;

  if (!materials || materials.length < 5) {
    throw new Error('Failed to create enough raw materials for testing');
  }

  return { unit, supplier, materials };
}

async function getStocksByMaterialIds(materialIds) {
  const { data, error } = await serviceClient
    .from('inventory_raw_materials')
    .select('id,current_stock')
    .in('id', materialIds);
  if (error) throw error;
  const map = new Map();
  for (const row of data || []) map.set(row.id, toNum(row.current_stock));
  return map;
}

async function getPurchaseHeader(purchaseId) {
  const { data, error } = await serviceClient
    .from('inventory_purchases')
    .select('id,purchase_number,total_amount,restaurant_id,supplier_id')
    .eq('id', purchaseId)
    .single();
  if (error) throw error;
  return data;
}

async function getPurchaseItems(purchaseId) {
  const { data, error } = await serviceClient
    .from('inventory_purchase_items')
    .select('id,purchase_id,raw_material_id,quantity,rate,amount')
    .eq('purchase_id', purchaseId);
  if (error) throw error;
  return data || [];
}

async function getLedgerRowsForPurchaseItems(purchaseItemIds) {
  if (!purchaseItemIds.length) return [];
  const { data, error } = await serviceClient
    .from('inventory_stock')
    .select('purchase_item_id,raw_material_id,quantity,source')
    .eq('source', 'PURCHASE')
    .in('purchase_item_id', purchaseItemIds);
  if (error) throw error;
  return data || [];
}

function mapToObject(map) {
  const out = {};
  for (const [k, v] of map.entries()) out[k] = v;
  return out;
}

async function runCreateCase({
  name,
  payload,
  restaurantId,
  token,
  materialIds,
  materialNames,
  results,
}) {
  const startedAt = new Date().toISOString();
  const beforeStocks = await getStocksByMaterialIds(materialIds);

  const api = await apiRequest(
    'POST',
    `/inventory/restaurants/${restaurantId}/purchases`,
    token,
    payload
  );

  const expectedMatrix = computeCalculationMatrix(payload, materialNames);
  const checks = [];

  if (api.status !== 201 || !api.json?.success || !api.json?.data?.id) {
    checks.push(`API create failed (status=${api.status}, error=${api.json?.error || 'unknown'})`);
    results.push({
      type: 'create',
      name,
      status: 'FAIL',
      startedAt,
      finishedAt: new Date().toISOString(),
      checks,
      expected_matrix: expectedMatrix,
    });
    return null;
  }

  const purchaseId = api.json.data.id;
  const actualApiMatrix = computeCalculationMatrix(api.json.data, materialNames);
  const matrixComparison = compareMatrices(
    expectedMatrix,
    actualApiMatrix,
    checks,
    'API'
  );
  const responseTotal = toNum(api.json.data.total_amount);
  const expectedGrandTotal = expectedMatrix.totals.grand_total;
  const recalculatedApiGrandTotal = actualApiMatrix.totals.grand_total;
  if (!approxEqual(responseTotal, expectedGrandTotal)) {
    checks.push(
      `Response total mismatch. expected=${expectedGrandTotal}, actual=${responseTotal}`
    );
  }
  if (!approxEqual(responseTotal, recalculatedApiGrandTotal)) {
    checks.push(
      `API header total vs recalculated API total mismatch. header=${responseTotal}, recalculated=${recalculatedApiGrandTotal}`
    );
  }

  const dbHeader = await getPurchaseHeader(purchaseId);
  if (!approxEqual(toNum(dbHeader.total_amount), expectedGrandTotal)) {
    checks.push(
      `DB header total mismatch. expected=${expectedGrandTotal}, actual=${dbHeader.total_amount}`
    );
  }

  const dbItems = await getPurchaseItems(purchaseId);
  if (dbItems.length !== payload.items.length) {
    checks.push(
      `Purchase item row count mismatch. expected=${payload.items.length}, actual=${dbItems.length}`
    );
  }

  for (const dbItem of dbItems) {
    const expectedAmount = toNum(dbItem.quantity) * toNum(dbItem.rate);
    if (!approxEqual(toNum(dbItem.amount), expectedAmount)) {
      checks.push(
        `Line amount mismatch for purchase_item_id=${dbItem.id}. expected=${expectedAmount}, actual=${dbItem.amount}`
      );
    }
  }

  const afterStocks = await getStocksByMaterialIds(materialIds);
  const expectedDelta = aggregateByRawMaterial(payload.items);
  for (const materialId of materialIds) {
    const before = beforeStocks.get(materialId) || 0;
    const delta = expectedDelta.get(materialId) || 0;
    const expectedStock = before + delta;
    const actualStock = afterStocks.get(materialId) || 0;
    if (!approxEqual(actualStock, expectedStock, 0.0001)) {
      checks.push(
        `Stock mismatch material=${materialId}. expected=${expectedStock}, actual=${actualStock}`
      );
    }
  }

  const ledgerRows = await getLedgerRowsForPurchaseItems(dbItems.map((i) => i.id));
  if (ledgerRows.length !== payload.items.length) {
    checks.push(
      `Ledger row count mismatch. expected=${payload.items.length}, actual=${ledgerRows.length}`
    );
  }

  const ledgerDelta = new Map();
  for (const row of ledgerRows) {
    ledgerDelta.set(
      row.raw_material_id,
      (ledgerDelta.get(row.raw_material_id) || 0) + toNum(row.quantity)
    );
  }
  for (const [materialId, qty] of expectedDelta.entries()) {
    const ledgerQty = ledgerDelta.get(materialId) || 0;
    if (!approxEqual(ledgerQty, qty, 0.0001)) {
      checks.push(
        `Ledger quantity mismatch material=${materialId}. expected=${qty}, actual=${ledgerQty}`
      );
    }
  }

  results.push({
    type: 'create',
    name,
    status: checks.length ? 'FAIL' : 'PASS',
    startedAt,
    finishedAt: new Date().toISOString(),
    checks: checks.length ? checks : ['All create checks passed'],
    purchaseId,
    expectedGrandTotal,
    responseGrandTotal: responseTotal,
    recalculatedApiGrandTotal,
    expected_matrix: expectedMatrix,
    actual_api_matrix: actualApiMatrix,
    comparison: matrixComparison,
    api_total_difference: round4(responseTotal - expectedGrandTotal),
    api_recalculated_total_difference: round4(recalculatedApiGrandTotal - expectedGrandTotal),
    api_header_vs_recalculated_difference: round4(recalculatedApiGrandTotal - responseTotal),
    stockBefore: mapToObject(beforeStocks),
    stockAfter: mapToObject(afterStocks),
  });

  return {
    purchaseId,
    payload,
    expectedMatrix,
    beforeStocks,
    afterStocks,
  };
}

async function runUpdateCase({
  name,
  restaurantId,
  token,
  materialIds,
  supplierId,
  materials,
  materialNames,
  results,
}) {
  const startedAt = new Date().toISOString();
  const initialPayload = {
    supplier_id: supplierId,
    purchase_date: TODAY,
    items: [
      {
        raw_material_id: materials[0].id,
        quantity: 4,
        rate: 100,
        cgst_pct: 5,
        sgst_pct: 5,
      },
      {
        raw_material_id: materials[1].id,
        quantity: 2,
        rate: 80,
        igst_pct: 12,
      },
    ],
    discount_type: 'AMOUNT',
    discount_value: 10,
    discount_before_tax: true,
  };

  const createResult = await runCreateCase({
    name: `${name} :: seed create`,
    payload: initialPayload,
    restaurantId,
    token,
    materialIds,
    materialNames,
    results,
  });

  if (!createResult?.purchaseId) {
    results.push({
      type: 'update',
      name,
      status: 'FAIL',
      startedAt,
      finishedAt: new Date().toISOString(),
      checks: ['Update test skipped because seed create failed'],
    });
    return;
  }

  const purchaseId = createResult.purchaseId;
  const beforeUpdateStocks = await getStocksByMaterialIds(materialIds);
  const updatedPayload = {
    supplier_id: supplierId,
    purchase_date: TODAY,
    items: [
      {
        raw_material_id: materials[0].id,
        quantity: 1.25,
        rate: 120,
        cgst_pct: 6,
        sgst_pct: 6,
      },
      {
        raw_material_id: materials[2].id,
        quantity: 3.5,
        rate: 90,
        igst_pct: 5,
      },
    ],
    discount_type: 'PERCENTAGE',
    discount_value: 5,
    discount_before_tax: false,
    other_charges_amount: 20,
    other_charges_cgst_pct: 9,
    other_charges_sgst_pct: 9,
    tcs_pct: 1,
    tds_pct: 0.5,
  };

  const api = await apiRequest(
    'PUT',
    `/inventory/restaurants/${restaurantId}/purchases/${purchaseId}`,
    token,
    updatedPayload
  );

  const checks = [];
  if (api.status !== 200 || !api.json?.success || !api.json?.data?.id) {
    checks.push(`API update failed (status=${api.status}, error=${api.json?.error || 'unknown'})`);
    results.push({
      type: 'update',
      name,
      status: 'FAIL',
      startedAt,
      finishedAt: new Date().toISOString(),
      checks,
      purchaseId,
    });
    return;
  }

  const expectedMatrix = computeCalculationMatrix(updatedPayload, materialNames);
  const actualApiMatrix = computeCalculationMatrix(api.json.data, materialNames);
  const matrixComparison = compareMatrices(
    expectedMatrix,
    actualApiMatrix,
    checks,
    'API update'
  );
  const responseTotal = toNum(api.json.data.total_amount);
  const recalculatedApiGrandTotal = actualApiMatrix.totals.grand_total;
  if (!approxEqual(responseTotal, expectedMatrix.totals.grand_total)) {
    checks.push(
      `Updated response total mismatch. expected=${expectedMatrix.totals.grand_total}, actual=${responseTotal}`
    );
  }
  if (!approxEqual(responseTotal, recalculatedApiGrandTotal)) {
    checks.push(
      `Updated API header total vs recalculated API total mismatch. header=${responseTotal}, recalculated=${recalculatedApiGrandTotal}`
    );
  }

  const dbHeader = await getPurchaseHeader(purchaseId);
  if (!approxEqual(toNum(dbHeader.total_amount), expectedMatrix.totals.grand_total)) {
    checks.push(
      `Updated DB header total mismatch. expected=${expectedMatrix.totals.grand_total}, actual=${dbHeader.total_amount}`
    );
  }

  const dbItems = await getPurchaseItems(purchaseId);
  if (dbItems.length !== updatedPayload.items.length) {
    checks.push(
      `Updated purchase item row count mismatch. expected=${updatedPayload.items.length}, actual=${dbItems.length}`
    );
  }

  const afterUpdateStocks = await getStocksByMaterialIds(materialIds);
  const initialDelta = aggregateByRawMaterial(initialPayload.items);
  const updatedDelta = aggregateByRawMaterial(updatedPayload.items);
  const expectedStockMap = mergeMaps(
    mergeMaps(beforeUpdateStocks, initialDelta, (a, b) => a - b),
    updatedDelta,
    (a, b) => a + b
  );

  for (const materialId of materialIds) {
    const expectedStock = expectedStockMap.get(materialId) || 0;
    const actualStock = afterUpdateStocks.get(materialId) || 0;
    if (!approxEqual(expectedStock, actualStock, 0.0001)) {
      checks.push(
        `Updated stock mismatch material=${materialId}. expected=${expectedStock}, actual=${actualStock}`
      );
    }
  }

  const ledgerRows = await getLedgerRowsForPurchaseItems(dbItems.map((i) => i.id));
  if (ledgerRows.length !== updatedPayload.items.length) {
    checks.push(
      `Updated ledger row count mismatch. expected=${updatedPayload.items.length}, actual=${ledgerRows.length}`
    );
  }

  results.push({
    type: 'update',
    name,
    status: checks.length ? 'FAIL' : 'PASS',
    startedAt,
    finishedAt: new Date().toISOString(),
    checks: checks.length ? checks : ['All update checks passed'],
    purchaseId,
    expectedGrandTotal: expectedMatrix.totals.grand_total,
    responseGrandTotal: responseTotal,
    recalculatedApiGrandTotal,
    expected_matrix: expectedMatrix,
    actual_api_matrix: actualApiMatrix,
    comparison: matrixComparison,
    api_total_difference: round4(responseTotal - expectedMatrix.totals.grand_total),
    api_recalculated_total_difference: round4(recalculatedApiGrandTotal - expectedMatrix.totals.grand_total),
    api_header_vs_recalculated_difference: round4(recalculatedApiGrandTotal - responseTotal),
  });
}

async function runValidationCase({
  name,
  payload,
  expectedStatus,
  restaurantId,
  token,
  results,
}) {
  const startedAt = new Date().toISOString();
  const api = await apiRequest(
    'POST',
    `/inventory/restaurants/${restaurantId}/purchases`,
    token,
    payload
  );
  const checks = [];
  if (api.status !== expectedStatus) {
    checks.push(
      `Unexpected status. expected=${expectedStatus}, actual=${api.status}, success=${api.json?.success}`
    );
  }
  if (api.json?.success === true) {
    checks.push('Request unexpectedly succeeded');
  }

  results.push({
    type: 'validation',
    name,
    status: checks.length ? 'FAIL' : 'PASS',
    startedAt,
    finishedAt: new Date().toISOString(),
    checks: checks.length ? checks : ['Validation behavior matched expectation'],
    responseStatus: api.status,
    responseError: api.json?.error || null,
  });
}

function buildCreateCases(supplierId, materials) {
  return [
    {
      name: 'Basic no-tax no-discount',
      payload: {
        supplier_id: supplierId,
        purchase_date: TODAY,
        items: [
          { raw_material_id: materials[0].id, quantity: 2, rate: 100 },
          { raw_material_id: materials[1].id, quantity: 1, rate: 50 },
        ],
      },
    },
    {
      name: 'CGST+SGST lines',
      payload: {
        supplier_id: supplierId,
        purchase_date: TODAY,
        items: [
          {
            raw_material_id: materials[0].id,
            quantity: 3,
            rate: 120,
            cgst_pct: 9,
            sgst_pct: 9,
          },
          {
            raw_material_id: materials[2].id,
            quantity: 5,
            rate: 30,
            cgst_pct: 2.5,
            sgst_pct: 2.5,
          },
        ],
      },
    },
    {
      name: 'Mixed IGST + CGST/SGST',
      payload: {
        supplier_id: supplierId,
        purchase_date: TODAY,
        items: [
          {
            raw_material_id: materials[1].id,
            quantity: 4,
            rate: 80,
            igst_pct: 12,
          },
          {
            raw_material_id: materials[3].id,
            quantity: 2,
            rate: 150,
            cgst_pct: 6,
            sgst_pct: 6,
          },
        ],
      },
    },
    {
      name: 'Amount discount before tax',
      payload: {
        supplier_id: supplierId,
        purchase_date: TODAY,
        items: [
          { raw_material_id: materials[0].id, quantity: 10, rate: 20, cgst_pct: 2.5, sgst_pct: 2.5 },
          { raw_material_id: materials[4].id, quantity: 5, rate: 40, igst_pct: 5 },
        ],
        discount_type: 'AMOUNT',
        discount_value: 50,
        discount_before_tax: true,
      },
    },
    {
      name: 'Amount discount after tax',
      payload: {
        supplier_id: supplierId,
        purchase_date: TODAY,
        items: [
          { raw_material_id: materials[2].id, quantity: 7, rate: 25, cgst_pct: 9, sgst_pct: 9 },
          { raw_material_id: materials[3].id, quantity: 3, rate: 60, igst_pct: 18 },
        ],
        discount_type: 'AMOUNT',
        discount_value: 40,
        discount_before_tax: false,
      },
    },
    {
      name: 'Percentage discount before tax',
      payload: {
        supplier_id: supplierId,
        purchase_date: TODAY,
        items: [
          { raw_material_id: materials[1].id, quantity: 8, rate: 22, cgst_pct: 9, sgst_pct: 9 },
          { raw_material_id: materials[4].id, quantity: 2.5, rate: 75, igst_pct: 12 },
        ],
        discount_type: 'PERCENTAGE',
        discount_value: 7.5,
        discount_before_tax: true,
      },
    },
    {
      name: 'Percentage discount after tax + charges + TCS/TDS',
      payload: {
        supplier_id: supplierId,
        purchase_date: TODAY,
        items: [
          { raw_material_id: materials[0].id, quantity: 1.25, rate: 200, cgst_pct: 14, sgst_pct: 14 },
          { raw_material_id: materials[3].id, quantity: 2.5, rate: 80, igst_pct: 18 },
        ],
        discount_type: 'PERCENTAGE',
        discount_value: 10,
        discount_before_tax: false,
        other_charges_amount: 35,
        other_charges_cgst_pct: 9,
        other_charges_sgst_pct: 9,
        tcs_pct: 1,
        tds_pct: 0.25,
      },
    },
    {
      name: 'Decimal quantities/rates rounding',
      payload: {
        supplier_id: supplierId,
        purchase_date: TODAY,
        items: [
          { raw_material_id: materials[2].id, quantity: 0.3333, rate: 123.4567, cgst_pct: 2.5, sgst_pct: 2.5 },
          { raw_material_id: materials[4].id, quantity: 1.7777, rate: 54.321, igst_pct: 5 },
        ],
        other_charges_amount: 12.34,
        other_charges_igst_pct: 18,
      },
    },
  ];
}

async function writeReport(report) {
  const reportsDir = path.join(__dirname, 'reports');
  if (!fs.existsSync(reportsDir)) {
    fs.mkdirSync(reportsDir, { recursive: true });
  }

  const reportPath = path.join(
    reportsDir,
    `stock-purchase-deep-test-${RUN_ID}.json`
  );
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');

  const markdownPath = path.join(
    reportsDir,
    `stock-purchase-deep-test-${RUN_ID}.md`
  );
  const createAndUpdateRows = report.results.filter(
    (row) => row.type === 'create' || row.type === 'update'
  );
  const detailedSections = createAndUpdateRows.flatMap((row) => {
    const expected = row.expected_matrix?.totals || {};
    const actual = row.actual_api_matrix?.totals || {};
    const differences = row.comparison?.totals_difference || {};
    const lineComparisons = row.comparison?.line_comparisons || [];

    return [
      `### ${row.name}`,
      '',
      `- Status: \`${row.status}\``,
      `- Purchase ID: \`${row.purchaseId || '-'}\``,
      '',
      '| Metric | Expected | Actual API | Difference |',
      '| --- | ---: | ---: | ---: |',
      `| Subtotal | ${expected.subtotal ?? '-'} | ${actual.subtotal ?? '-'} | ${differences.subtotal ?? '-'} |`,
      `| Discount Amount | ${expected.discount_amount ?? '-'} | ${actual.discount_amount ?? '-'} | ${differences.discount_amount ?? '-'} |`,
      `| Total CGST | ${expected.total_cgst ?? '-'} | ${actual.total_cgst ?? '-'} | ${differences.total_cgst ?? '-'} |`,
      `| Total SGST | ${expected.total_sgst ?? '-'} | ${actual.total_sgst ?? '-'} | ${differences.total_sgst ?? '-'} |`,
      `| Total IGST | ${expected.total_igst ?? '-'} | ${actual.total_igst ?? '-'} | ${differences.total_igst ?? '-'} |`,
      `| Total Line Tax | ${expected.total_line_tax ?? '-'} | ${actual.total_line_tax ?? '-'} | ${differences.total_line_tax ?? '-'} |`,
      `| Other Charges GST | ${expected.other_charges_gst_amount ?? '-'} | ${actual.other_charges_gst_amount ?? '-'} | ${differences.other_charges_gst_amount ?? '-'} |`,
      `| Other Charges Total | ${expected.other_charges_total ?? '-'} | ${actual.other_charges_total ?? '-'} | ${differences.other_charges_total ?? '-'} |`,
      `| Amount Before TCS/TDS | ${expected.amount_before_tcs_tds ?? '-'} | ${actual.amount_before_tcs_tds ?? '-'} | ${differences.amount_before_tcs_tds ?? '-'} |`,
      `| TCS Amount | ${expected.tcs_amount ?? '-'} | ${actual.tcs_amount ?? '-'} | ${differences.tcs_amount ?? '-'} |`,
      `| TDS Amount | ${expected.tds_amount ?? '-'} | ${actual.tds_amount ?? '-'} | ${differences.tds_amount ?? '-'} |`,
      `| API Header Total | ${expected.grand_total ?? '-'} | ${row.responseGrandTotal ?? '-'} | ${row.api_total_difference ?? '-'} |`,
      `| API Recalculated Grand Total | ${expected.grand_total ?? '-'} | ${actual.grand_total ?? '-'} | ${row.api_recalculated_total_difference ?? '-'} |`,
      `| Header vs Recalculated | - | - | ${row.api_header_vs_recalculated_difference ?? '-'} |`,
      '',
      '| Line | Item | Qty | Rate | Expected Amount | Actual Amount | Expected Tax | Actual Tax | Expected Line Total | Actual Line Total |',
      '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
      ...lineComparisons.map((line) => `| ${line.expected.line_no ?? '-'} | ${line.expected.raw_material_name || line.raw_material_id} | ${line.expected.quantity ?? '-'} | ${line.expected.rate ?? '-'} | ${line.expected.amount ?? '-'} | ${line.actual.amount ?? '-'} | ${line.expected.total_tax_amount ?? '-'} | ${line.actual.total_tax_amount ?? '-'} | ${line.expected.line_total ?? '-'} | ${line.actual.line_total ?? '-'} |`),
      '',
    ];
  });
  const markdown = [
    '# Stock Purchase Calculation Matrix Report',
    '',
    `- Run ID: \`${report.runId}\``,
    `- Date: \`${TODAY}\``,
    `- Backend URL: \`${report.backendUrl}\``,
    `- Summary: passed \`${report.summary.passed}\` / total \`${report.summary.total}\``,
    '',
    '## Totals Matrix',
    '',
    '| Case | Status | Expected Grand Total | API Header Total | API Recalc Total | Header Diff | Recalc Diff | Header vs Recalc | Discount | Line Tax | Other Charges | TCS | TDS |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...createAndUpdateRows.map((row) => {
      const expected = row.expected_matrix?.totals || {};
      const actual = row.actual_api_matrix?.totals || {};
      return `| ${row.name} | ${row.status} | ${expected.grand_total ?? '-'} | ${row.responseGrandTotal ?? '-'} | ${actual.grand_total ?? '-'} | ${row.api_total_difference ?? '-'} | ${row.api_recalculated_total_difference ?? '-'} | ${row.api_header_vs_recalculated_difference ?? '-'} | ${expected.discount_amount ?? '-'} | ${expected.total_line_tax ?? '-'} | ${expected.other_charges_total ?? '-'} | ${expected.tcs_amount ?? '-'} | ${expected.tds_amount ?? '-'} |`;
    }),
    '',
    '## Notes',
    '',
    '- Full per-line expected vs actual matrices are stored in the JSON report.',
    '- Validation cases are also included in the JSON report with HTTP status and error message.',
    '- If a decimal scenario shows a mismatch, it reflects the actual API payload returned after persistence.',
    '',
    '## Detailed Cases',
    '',
    ...detailedSections,
    '',
    `Raw JSON: \`Backend/reports/${path.basename(reportPath)}\``,
  ].join('\n');
  fs.writeFileSync(markdownPath, markdown, 'utf8');

  return { jsonPath: reportPath, markdownPath };
}

async function main() {
  const startTime = new Date().toISOString();
  const results = [];
  const failures = [];

  try {
    const health = await fetch(`${BACKEND_URL}/health`);
    if (!health.ok) {
      throw new Error(`Backend health failed with status ${health.status}`);
    }

    const restaurantId = await getRestaurantIdByName();
    const { token, email } = await createTestUserAndToken();
    const { supplier, materials } = await seedTestData(restaurantId);
    const materialIds = materials.map((m) => m.id);
    const materialNames = Object.fromEntries(
      materials.map((material) => [material.id, material.name])
    );

    const createCases = buildCreateCases(supplier.id, materials);
    for (const c of createCases) {
      // eslint-disable-next-line no-await-in-loop
      const result = await runCreateCase({
        name: c.name,
        payload: c.payload,
        restaurantId,
        token,
        materialIds,
        materialNames,
        results,
      });
      if (!result) {
        failures.push(`${c.name}: create request failed`);
      }
    }

    await runUpdateCase({
      name: 'Update purchase replaces prior lines and keeps stock correct',
      restaurantId,
      token,
      materialIds,
      supplierId: supplier.id,
      materials,
      materialNames,
      results,
    });

    await runValidationCase({
      name: 'Validation: missing supplier',
      payload: {
        purchase_date: TODAY,
        items: [{ raw_material_id: materials[0].id, quantity: 1, rate: 10 }],
      },
      expectedStatus: 400,
      restaurantId,
      token,
      results,
    });

    await runValidationCase({
      name: 'Validation: empty items',
      payload: {
        supplier_id: supplier.id,
        purchase_date: TODAY,
        items: [],
      },
      expectedStatus: 400,
      restaurantId,
      token,
      results,
    });

    await runValidationCase({
      name: 'Validation: negative quantity should be rejected',
      payload: {
        supplier_id: supplier.id,
        purchase_date: TODAY,
        items: [{ raw_material_id: materials[1].id, quantity: -2, rate: 50 }],
      },
      expectedStatus: 400,
      restaurantId,
      token,
      results,
    });

    const total = results.length;
    const passed = results.filter((r) => r.status === 'PASS').length;
    const failed = total - passed;

    const report = {
      runId: RUN_ID,
      startedAt: startTime,
      finishedAt: new Date().toISOString(),
      backendUrl: BACKEND_URL,
      restaurantId,
      testUserEmail: email,
      reportType: 'stock_purchase_calculation_matrix',
      summary: { total, passed, failed },
      results,
    };

    const reportPaths = await writeReport(report);

    console.log('\n=== Stock Purchase Deep Test Summary ===');
    console.log(`Run ID: ${RUN_ID}`);
    console.log(`Total: ${total}, Passed: ${passed}, Failed: ${failed}`);
    console.log(`JSON Report: ${reportPaths.jsonPath}`);
    console.log(`Markdown Report: ${reportPaths.markdownPath}`);
    console.log('\nDetailed Results:');
    for (const row of results) {
      console.log(`- [${row.status}] ${row.type.toUpperCase()} :: ${row.name}`);
      for (const c of row.checks) console.log(`    * ${c}`);
    }

    if (failed > 0 || failures.length > 0) {
      process.exitCode = 1;
    }
  } catch (error) {
    console.error('Deep test run failed:', error);
    process.exitCode = 1;
  }
}

main();
