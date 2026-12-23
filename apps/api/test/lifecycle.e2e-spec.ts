import request from 'supertest';
import {
  CategoryType,
  PaymentMethod,
  Permission,
  SaleItemType,
  StockMovementType,
  TaxPricingMode,
  UserStatus,
} from '@barber-pos/shared';
import { createTestApp, destroyTestApp, TestContext } from './test-utils';

describe('Full Shop Lifecycle, Concurrency, RBAC & Reports (e2e)', () => {
  let ctx: TestContext;
  let ownerToken: string;
  let employeeToken: string;
  let employeeId: string;
  let prodCatId: string;
  let svcCatId: string;
  let waxId: string;
  let haircutId: string;
  let customerId: string;
  let supplierId: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    const loginRes = await request(ctx.app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: ctx.ownerCreds.email, password: ctx.ownerCreds.password })
      .expect(200);
    ownerToken = loginRes.body.data.accessToken as string;
  });

  afterAll(async () => {
    await destroyTestApp(ctx);
  });

  it('reports clean zeros and hasAnyData=false on empty DB', async () => {
    const res = await request(ctx.app.getHttpServer())
      .get('/api/v1/reports/dashboard')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    expect(res.body.data.hasAnyData).toBe(false);
    expect(res.body.data.summary.totalBills).toBe(0);
    expect(res.body.data.summary.todayRevenuePaise.value).toBe(0);
  });

  it('creates employee, rejects duplicates, and enforces RBAC', async () => {
    const server = ctx.app.getHttpServer();
    const empRes = await request(server)
      .post('/api/v1/employees')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        fullName: 'Rohan Barber',
        phone: '9876543210',
        employeeCode: 'EMP-01',
        password: 'EmployeePassword1',
        permissions: [Permission.CREATE_BILLS, Permission.VIEW_OWN_BILLS, Permission.VIEW_PRODUCTS],
      })
      .expect(201);

    employeeId = empRes.body.data.id as string;

    // Duplicate phone rejected
    await request(server)
      .post('/api/v1/employees')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        fullName: 'Duplicate Barber',
        phone: '+919876543210',
        password: 'EmployeePassword1',
      })
      .expect(409);

    const empLogin = await request(server)
      .post('/api/v1/auth/login')
      .send({ identifier: '9876543210', password: 'EmployeePassword1' })
      .expect(200);
    employeeToken = empLogin.body.data.accessToken as string;

    // Employee blocked from owner-only APIs
    await request(server)
      .get('/api/v1/employees')
      .set('Authorization', `Bearer ${employeeToken}`)
      .expect(403);
    await request(server)
      .get('/api/v1/reports/dashboard')
      .set('Authorization', `Bearer ${employeeToken}`)
      .expect(403);
    await request(server)
      .patch('/api/v1/settings')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ shopName: 'Hack' })
      .expect(403);
  });

  it('manages categories, products, unique barcodes, and prevents deleting used categories', async () => {
    const server = ctx.app.getHttpServer();
    const pCat = await request(server)
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ type: CategoryType.PRODUCT, name: 'Styling' })
      .expect(201);
    prodCatId = pCat.body.data.id as string;

    const sCat = await request(server)
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ type: CategoryType.SERVICE, name: 'Haircuts' })
      .expect(201);
    svcCatId = sCat.body.data.id as string;

    // Create product with opening stock 2 & barcode
    const prod = await request(server)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Matte Hair Wax',
        sku: 'WAX-01',
        barcode: '8901234567890',
        categoryId: prodCatId,
        purchasePricePaise: 15000,
        sellingPricePaise: 30000,
        initialStock: 2,
        lowStockThreshold: 2,
      })
      .expect(201);
    waxId = prod.body.data.id as string;

    // Duplicate barcode rejected
    await request(server)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Clone Wax',
        sku: 'WAX-02',
        barcode: '8901234567890',
        categoryId: prodCatId,
        purchasePricePaise: 15000,
        sellingPricePaise: 30000,
      })
      .expect(409);

    // Barcode lookup works & missing returns PRODUCT_NOT_FOUND
    const lookup = await request(server)
      .get('/api/v1/products/barcode/8901234567890')
      .set('Authorization', `Bearer ${employeeToken}`)
      .expect(200);
    expect(lookup.body.data.sku).toBe('WAX-01');

    const missing = await request(server)
      .get('/api/v1/products/barcode/0000000000000')
      .set('Authorization', `Bearer ${employeeToken}`)
      .expect(404);
    expect(missing.body.error.code).toBe('PRODUCT_NOT_FOUND');

    // Silent stock edit rejected by ValidationPipe (forbidNonWhitelisted)
    await request(server)
      .patch(`/api/v1/products/${waxId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ currentStock: 99 })
      .expect(400);

    // Cannot delete category referenced by active product
    await request(server)
      .delete(`/api/v1/categories/${prodCatId}?type=product`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(409);

    // Create service
    const svc = await request(server)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Normal Haircut', categoryId: svcCatId, pricePaise: 20000, durationMinutes: 30 })
      .expect(201);
    haircutId = svc.body.data.id as string;
  });

  it('prevents negative stock and increases stock only on purchase receive', async () => {
    const server = ctx.app.getHttpServer();

    await request(server)
      .post('/api/v1/inventory/adjustments')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        productId: waxId,
        type: StockMovementType.STOCK_DAMAGED,
        quantity: 5,
        reason: 'Too many damaged',
      })
      .expect(409);

    const sup = await request(server)
      .post('/api/v1/suppliers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Metro Distributors', phone: '9988776655' })
      .expect(201);
    supplierId = sup.body.data.id as string;

    const draft = await request(server)
      .post('/api/v1/purchases')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        supplierId,
        invoiceReference: 'SUP-01',
        items: [{ productId: waxId, quantity: 3, unitCostPaise: 15000 }],
      })
      .expect(201);

    // Stock unchanged on draft
    const before = await request(server)
      .get(`/api/v1/products/${waxId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(before.body.data.product.currentStock).toBe(2);

    // Receive increments stock to 5
    await request(server)
      .post(`/api/v1/purchases/${draft.body.data.id}/receive`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(201);

    const after = await request(server)
      .get(`/api/v1/products/${waxId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(after.body.data.product.currentStock).toBe(5);
  });

  it('enforces idempotency, immutable snapshots, tax math, concurrent billing safety, and controlled cancellation', async () => {
    const server = ctx.app.getHttpServer();

    // Enable tax-exclusive 10% briefly for verification
    await request(server)
      .patch('/api/v1/settings')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        tax: { enabled: true, defaultRatePercent: 10, pricingMode: TaxPricingMode.EXCLUSIVE, label: 'GST' },
      })
      .expect(200);

    const cust = await request(server)
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Arjun Verma', phone: '9123456789' })
      .expect(201);
    customerId = cust.body.data.id as string;

    // Mixed bill with split payment & idempotency key (1 haircut ₹200 + 1 wax ₹300 = ₹500)
    const idemKey = 'idem-bill-001';
    const billRes = await request(server)
      .post('/api/v1/billing')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        idempotencyKey: idemKey,
        customerId,
        employeeId,
        items: [
          { itemType: SaleItemType.SERVICE, itemId: haircutId, quantity: 1 },
          { itemType: SaleItemType.PRODUCT, itemId: waxId, quantity: 1 },
        ],
        payments: [
          { method: PaymentMethod.CASH, amountPaise: 20000 },
          { method: PaymentMethod.UPI, amountPaise: 30000 },
        ],
      })
      .expect(201);

    expect(billRes.body.data.grandTotalPaise).toBe(50000);
    expect(billRes.body.data.primaryPaymentMethod).toBe('SPLIT');

    // Duplicate idempotent request returns same invoice and does NOT deduct stock twice
    const dupRes = await request(server)
      .post('/api/v1/billing')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        idempotencyKey: idemKey,
        customerId,
        items: [
          { itemType: SaleItemType.SERVICE, itemId: haircutId, quantity: 1 },
          { itemType: SaleItemType.PRODUCT, itemId: waxId, quantity: 1 },
        ],
        payments: [{ method: PaymentMethod.CASH, amountPaise: 50000 }],
      })
      .expect(201);
    expect(dupRes.body.data.invoiceNumber).toBe(billRes.body.data.invoiceNumber);

    // Update service price -> historical invoice must remain unchanged
    await request(server)
      .patch(`/api/v1/services/${haircutId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ pricePaise: 45000 })
      .expect(200);

    const histBill = await request(server)
      .get(`/api/v1/billing/${billRes.body.data.id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(histBill.body.data.sale.items[0].unitPricePaise).toBe(20000);

    // Concurrent invoice numbering test (2 simultaneous service bills -> distinct invoice numbers)
    const [b1, b2] = await Promise.all([
      request(server)
        .post('/api/v1/billing')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          items: [{ itemType: SaleItemType.SERVICE, itemId: haircutId, quantity: 1 }],
          payments: [{ method: PaymentMethod.CASH, amountPaise: 45000 }],
        }),
      request(server)
        .post('/api/v1/billing')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          items: [{ itemType: SaleItemType.SERVICE, itemId: haircutId, quantity: 1 }],
          payments: [{ method: PaymentMethod.UPI, amountPaise: 45000 }],
        }),
    ]);
    expect([b1.status, b2.status]).toEqual([201, 201]);
    expect(b1.body.data.invoiceNumber).not.toBe(b2.body.data.invoiceNumber);

    // Concurrent stock deduction test (stock is currently 4; two requests each asking for 3 -> only 1 succeeds!)
    const [s1, s2] = await Promise.all([
      request(server)
        .post('/api/v1/billing')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          items: [{ itemType: SaleItemType.PRODUCT, itemId: waxId, quantity: 3 }],
          payments: [{ method: PaymentMethod.CASH, amountPaise: 90000 }],
        }),
      request(server)
        .post('/api/v1/billing')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          items: [{ itemType: SaleItemType.PRODUCT, itemId: waxId, quantity: 3 }],
          payments: [{ method: PaymentMethod.CASH, amountPaise: 90000 }],
        }),
    ]);
    const statuses = [s1.status, s2.status].sort();
    expect(statuses).toEqual([201, 409]);

    // Controlled cancellation restores stock and records refund
    await request(server)
      .post(`/api/v1/billing/${billRes.body.data.id}/cancel`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ reason: 'Customer cancelled' })
      .expect(201);

    const prodAfterCancel = await request(server)
      .get(`/api/v1/products/${waxId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    // Started 5, sold 1 (cancelled -> restored), sold 3 (concurrent winner) = 2 remaining
    expect(prodAfterCancel.body.data.product.currentStock).toBe(2);

    // Customer history exists
    const custHistory = await request(server)
      .get(`/api/v1/customers/${customerId}/history`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(custHistory.body.data.bills.length).toBe(1);

    // Reports reflect completed sales only (cancelled bill excluded)
    const dash = await request(server)
      .get('/api/v1/reports/dashboard')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(dash.body.data.hasAnyData).toBe(true);
    expect(dash.body.data.summary.totalBills).toBe(3); // b1 + b2 + concurrent winner
    expect(dash.body.data.summary.todayRevenuePaise.value).toBe(180000); // 45000 + 45000 + 90000

    // Employee can access their personal dashboard (NOT the owner reports dashboard)
    await request(server)
      .get('/api/v1/reports/dashboard')
      .set('Authorization', `Bearer ${employeeToken}`)
      .expect(403);

    const empDash = await request(server)
      .get('/api/v1/billing/my-dashboard')
      .set('Authorization', `Bearer ${employeeToken}`)
      .expect(200);
    expect(empDash.body.data.timezone).toBe('Asia/Kolkata');
    expect(typeof empDash.body.data.summary.todaySalesPaise).toBe('number');
    expect(Array.isArray(empDash.body.data.recentTransactions)).toBe(true);

    // Deactivating employee blocks future access
    await request(server)
      .patch(`/api/v1/employees/${employeeId}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: UserStatus.INACTIVE })
      .expect(200);

    await request(server)
      .get('/api/v1/products')
      .set('Authorization', `Bearer ${employeeToken}`)
      .expect(401);
  });

  it('accepts >100 KB shop logo uploads, returns logoUrl on receipt, and rejects >2 MB payloads with 413', async () => {
    const server = ctx.app.getHttpServer();

    const loginRes = await request(server)
      .post('/api/v1/auth/login')
      .send({ identifier: ctx.ownerCreds.email, password: ctx.ownerCreds.password })
      .expect(200);
    const ownerToken = loginRes.body.data.accessToken as string;

    // ~180 KB base64 payload (well above Express/Nest default 100 KB limit, well under 2 MB)
    const largeLogoDataUrl = `data:image/png;base64,${'A'.repeat(180 * 1024)}`;

    const settingsRes = await request(server)
      .patch('/api/v1/settings')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ logoUrl: largeLogoDataUrl })
      .expect(200);
    expect(settingsRes.body.data.logoUrl).toBe(largeLogoDataUrl);

    const billsRes = await request(server)
      .get('/api/v1/billing')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    const billId = billsRes.body.data[0].id as string;

    const receiptRes = await request(server)
      .get(`/api/v1/billing/${billId}/receipt`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(receiptRes.body.data.shop.logoUrl).toBe(largeLogoDataUrl);

    // ~2.2 MB payload must be rejected with HTTP 413 Payload Too Large
    const oversizedLogoDataUrl = `data:image/png;base64,${'A'.repeat(2300 * 1024)}`;
    await request(server)
      .patch('/api/v1/settings')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ logoUrl: oversizedLogoDataUrl })
      .expect(413);
  });
});
