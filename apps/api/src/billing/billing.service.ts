import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { ClientSession, Connection, FilterQuery, Model, Types } from 'mongoose';
import {
  EmployeeDashboardResponse,
  PaymentMethod,
  PaymentType,
  Permission,
  RecordPaymentStatus,
  Role,
  SaleItemType,
  SalePaymentMethod,
  SalePaymentStatus,
  SaleStatus,
  SaleType,
  TaxPricingMode,
  calculateLineTotals,
  formatINR,
  getIndianFinancialYear,
  getIstDateParts,
  istEndOfDay,
  istStartOfDay,
  parseIstDateString,
} from '@barber-pos/shared';
import { Sale, SaleDocument, SaleItemSnapshotSubdoc } from './schemas/sale.schema';
import { InvoiceCounter, InvoiceCounterDocument } from './schemas/invoice-counter.schema';
import { Payment, PaymentDocument } from '../payments/schemas/payment.schema';
import { Product, ProductDocument } from '../products/schemas/product.schema';
import { Service, ServiceDocument } from '../services/schemas/service.schema';
import { Customer, CustomerDocument } from '../customers/schemas/customer.schema';
import { User, UserDocument } from '../users/schemas/user.schema';
import { InventoryService } from '../inventory/inventory.service';
import { CustomersService } from '../customers/customers.service';
import { ShopService } from '../shop/shop.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RequestUser } from '../common/decorators/current-user.decorator';
import { escapeRegex, normalizeOptionalString, toId } from '../common/utils/helpers';
import { paginatedResponse } from '../common/interceptors/transform.interceptor';
import { CancelSaleDto, CreateSaleDto, ListSalesQueryDto } from './dto/billing.dto';

@Injectable()
export class BillingService {
  constructor(
    @InjectModel(Sale.name) private readonly saleModel: Model<SaleDocument>,
    @InjectModel(InvoiceCounter.name)
    private readonly counterModel: Model<InvoiceCounterDocument>,
    @InjectModel(Payment.name) private readonly paymentModel: Model<PaymentDocument>,
    @InjectModel(Product.name) private readonly productModel: Model<ProductDocument>,
    @InjectModel(Service.name) private readonly serviceModel: Model<ServiceDocument>,
    @InjectModel(Customer.name) private readonly customerModel: Model<CustomerDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectConnection() private readonly connection: Connection,
    private readonly inventoryService: InventoryService,
    private readonly customersService: CustomersService,
    private readonly shopService: ShopService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  /**
   * Atomically generates the next unique invoice number for the configured
   * prefix & Indian financial year (April–March).
   */
  private async nextInvoiceNumber(
    prefix: string,
    financialYear: string,
    startingNumber: number,
    session: ClientSession,
  ): Promise<string> {
    const cleanPrefix = prefix.trim().toUpperCase() || 'INV';
    const cleanFy = financialYear.trim() || getIndianFinancialYear();
    const key = `${cleanPrefix}-${cleanFy}`;

    // Ensure counter document exists with baseline startingNumber - 1 atomically
    await this.counterModel
      .updateOne(
        { key },
        {
          $setOnInsert: {
            key,
            prefix: cleanPrefix,
            financialYear: cleanFy,
            seq: Math.max(0, startingNumber - 1),
          },
        },
        { upsert: true, session },
      )
      .exec();

    const counter = await this.counterModel
      .findOneAndUpdate({ key }, { $inc: { seq: 1 } }, { new: true, session })
      .exec();

    if (!counter) {
      throw new Error('Failed to generate invoice sequence number');
    }

    const padded = String(counter.seq).padStart(5, '0');
    return `${cleanPrefix}-${cleanFy}-${padded}`;
  }

  async findAll(query: ListSalesQueryDto, actor: RequestUser) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const filter: FilterQuery<SaleDocument> = {};

    // Employees may only view their own bills
    if (actor.role !== Role.OWNER) {
      filter.employeeId = new Types.ObjectId(actor.id);
    } else if (query.employeeId && Types.ObjectId.isValid(query.employeeId)) {
      filter.employeeId = new Types.ObjectId(query.employeeId);
    }

    if (query.status) filter.status = query.status;
    if (query.paymentMethod) filter.primaryPaymentMethod = query.paymentMethod;
    if (query.customerId && Types.ObjectId.isValid(query.customerId)) {
      filter.customerId = new Types.ObjectId(query.customerId);
    }

    if (query.from || query.to) {
      const range: Record<string, Date> = {};
      if (query.from) range.$gte = parseIstDateString(query.from, false);
      if (query.to) range.$lte = parseIstDateString(query.to, true);
      filter.createdAt = range;
    }

    if (query.search) {
      const rx = { $regex: escapeRegex(query.search.trim()), $options: 'i' };
      filter.$or = [
        { invoiceNumber: rx },
        { 'customerSnapshot.name': rx },
        { 'customerSnapshot.phone': rx },
        { 'employeeSnapshot.name': rx },
      ];
    }

    const [docs, total] = await Promise.all([
      this.saleModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.saleModel.countDocuments(filter),
    ]);

    return paginatedResponse(
      docs.map((s) => this.toResponse(s)),
      total,
      page,
      limit,
    );
  }

  async getMyDashboard(actor: RequestUser): Promise<EmployeeDashboardResponse> {
    const now = new Date();
    const today = getIstDateParts(now);
    const todayFrom = istStartOfDay(today.year, today.month, today.day);
    const todayTo = istEndOfDay(today.year, today.month, today.day);
    const employeeObjectId = new Types.ObjectId(actor.id);

    const [statsAgg, itemAgg, recentDocs] = await Promise.all([
      this.saleModel
        .aggregate([
          {
            $match: {
              employeeId: employeeObjectId,
              status: SaleStatus.COMPLETED,
              createdAt: { $gte: todayFrom, $lte: todayTo },
            },
          },
          {
            $group: {
              _id: null,
              todaySalesPaise: { $sum: '$grandTotalPaise' },
              todayCompletedBills: { $sum: 1 },
              customerKeys: {
                $addToSet: {
                  $cond: [
                    { $ifNull: ['$customerId', false] },
                    { $toString: '$customerId' },
                    { $concat: ['walkin:', { $toString: '$_id' }] },
                  ],
                },
              },
            },
          },
        ])
        .exec(),
      this.saleModel
        .aggregate([
          {
            $match: {
              employeeId: employeeObjectId,
              status: SaleStatus.COMPLETED,
              createdAt: { $gte: todayFrom, $lte: todayTo },
            },
          },
          { $unwind: '$items' },
          {
            $group: {
              _id: '$items.itemType',
              quantity: { $sum: '$items.quantity' },
            },
          },
        ])
        .exec(),
      this.saleModel
        .find({ employeeId: employeeObjectId })
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),
    ]);

    const statRow = statsAgg[0] as
      | {
          todaySalesPaise?: number;
          todayCompletedBills?: number;
          customerKeys?: string[];
        }
      | undefined;

    let servicesSoldToday = 0;
    let productsSoldToday = 0;
    for (const row of itemAgg as Array<{ _id: SaleItemType; quantity: number }>) {
      if (row._id === SaleItemType.SERVICE) servicesSoldToday = row.quantity ?? 0;
      if (row._id === SaleItemType.PRODUCT) productsSoldToday = row.quantity ?? 0;
    }

    return {
      generatedAt: now.toISOString(),
      timezone: 'Asia/Kolkata',
      summary: {
        todaySalesPaise: statRow?.todaySalesPaise ?? 0,
        todayCompletedBills: statRow?.todayCompletedBills ?? 0,
        customersServedToday: statRow?.customerKeys?.length ?? 0,
        servicesSoldToday,
        productsSoldToday,
      },
      recentTransactions: recentDocs.map((doc) => this.toResponse(doc)),
    };
  }

  async createSale(dto: CreateSaleDto, actor: RequestUser, ipAddress?: string) {
    const idempotencyKey = normalizeOptionalString(dto.idempotencyKey);

    if (idempotencyKey) {
      const existing = await this.saleModel.findOne({ idempotencyKey }).lean();
      if (existing) {
        return this.toResponse(existing);
      }
    }

    const settings = await this.shopService.getSettings();
    const hasDiscount = dto.items.some((i) => (i.discountPaise ?? 0) > 0);
    if (hasDiscount && !settings.discounts.enabled) {
      throw new BadRequestException('Discounts are currently disabled in shop settings');
    }
    if (
      hasDiscount &&
      actor.role !== Role.OWNER &&
      !actor.permissions.includes(Permission.APPLY_DISCOUNTS)
    ) {
      throw new ForbiddenException('You do not have permission to apply discounts');
    }

    const session = await this.connection.startSession();
    try {
      let createdSale: SaleDocument | null = null;

      await session.withTransaction(async () => {
        // Resolve employee attribution
        let targetEmployeeId = actor.id;
        let targetEmployeeName = actor.fullName;
        let targetEmployeeCode = actor.employeeCode;

        if (dto.employeeId && actor.role === Role.OWNER && dto.employeeId !== actor.id) {
          const emp = await this.userModel.findById(dto.employeeId).session(session).lean();
          if (!emp) {
            throw new NotFoundException('Attributed employee not found');
          }
          targetEmployeeId = emp._id.toString();
          targetEmployeeName = emp.fullName;
          targetEmployeeCode = emp.employeeCode;
        }

        // Resolve optional customer
        let customerDoc: CustomerDocument | null = null;
        if (dto.customerId) {
          customerDoc = await this.customerModel.findById(dto.customerId).session(session).exec();
          if (!customerDoc) {
            throw new NotFoundException('Customer not found');
          }
        }

        // Fetch authoritative catalog records from MongoDB (never trust frontend prices)
        const productIds = dto.items
          .filter((i) => i.itemType === SaleItemType.PRODUCT)
          .map((i) => new Types.ObjectId(i.itemId));
        const serviceIds = dto.items
          .filter((i) => i.itemType === SaleItemType.SERVICE)
          .map((i) => new Types.ObjectId(i.itemId));

        const [products, services] = await Promise.all([
          productIds.length
            ? this.productModel
                .find({ _id: { $in: productIds }, isArchived: { $ne: true } })
                .session(session)
                .lean()
            : Promise.resolve([]),
          serviceIds.length
            ? this.serviceModel
                .find({ _id: { $in: serviceIds }, isArchived: { $ne: true } })
                .session(session)
                .lean()
            : Promise.resolve([]),
        ]);

        const productMap = new Map(products.map((p) => [toId(p), p]));
        const serviceMap = new Map(services.map((s) => [toId(s), s]));

        const snapshots: SaleItemSnapshotSubdoc[] = [];
        const stockDeductions: Map<string, { productId: string; quantity: number; name: string }> =
          new Map();

        let subtotalPaise = 0;
        let discountPaise = 0;
        let taxPaise = 0;
        let grandTotalPaise = 0;
        let hasProduct = false;
        let hasService = false;

        for (const item of dto.items) {
          const itemDiscount = Math.round(item.discountPaise ?? 0);

          if (item.itemType === SaleItemType.PRODUCT) {
            if (!settings.business.enableProducts) {
              throw new BadRequestException('Product sales are currently disabled');
            }
            const product = productMap.get(item.itemId);
            if (!product || !product.isActive) {
              throw new NotFoundException(`Product ${item.itemId} is unavailable`);
            }
            hasProduct = true;

            const grossPaise = product.sellingPricePaise * item.quantity;
            if (itemDiscount > grossPaise) {
              throw new BadRequestException(
                `Discount for "${product.name}" exceeds item amount`,
              );
            }
            if (
              actor.role !== Role.OWNER &&
              itemDiscount > 0 &&
              (itemDiscount / grossPaise) * 100 > settings.discounts.maxEmployeeDiscountPercent
            ) {
              throw new ForbiddenException(
                `Discount exceeds maximum employee limit of ${settings.discounts.maxEmployeeDiscountPercent}%`,
              );
            }

            const taxEnabled = settings.tax.enabled && (product.taxConfig?.taxable ?? false);
            const taxRate = taxEnabled
              ? product.taxConfig?.ratePercent || settings.tax.defaultRatePercent
              : 0;
            const taxMode = product.taxConfig?.pricingMode ?? settings.tax.pricingMode;

            const calc = calculateLineTotals({
              unitPricePaise: product.sellingPricePaise,
              quantity: item.quantity,
              discountPaise: itemDiscount,
              taxable: taxEnabled,
              taxRatePercent: taxRate,
              taxMode,
            });

            snapshots.push({
              itemType: SaleItemType.PRODUCT,
              itemId: product._id,
              name: product.name,
              sku: product.sku,
              barcode: product.barcode,
              quantity: item.quantity,
              unitPricePaise: product.sellingPricePaise,
              costPricePaise: product.purchasePricePaise,
              discountPaise: calc.discountPaise,
              taxRatePercent: taxRate,
              taxMode,
              taxPaise: calc.taxPaise,
              lineSubtotalPaise: calc.lineSubtotalPaise,
              lineTotalPaise: calc.lineTotalPaise,
            });

            subtotalPaise += calc.lineSubtotalPaise;
            discountPaise += calc.discountPaise;
            taxPaise += calc.taxPaise;
            grandTotalPaise += calc.lineTotalPaise;

            const prevDed = stockDeductions.get(toId(product));
            if (prevDed) {
              prevDed.quantity += item.quantity;
            } else {
              stockDeductions.set(toId(product), {
                productId: toId(product),
                quantity: item.quantity,
                name: product.name,
              });
            }
          } else {
            if (!settings.business.enableServices) {
              throw new BadRequestException('Service billing is currently disabled');
            }
            const service = serviceMap.get(item.itemId);
            if (!service || !service.isActive) {
              throw new NotFoundException(`Service ${item.itemId} is unavailable`);
            }
            hasService = true;

            const grossPaise = service.pricePaise * item.quantity;
            if (itemDiscount > grossPaise) {
              throw new BadRequestException(
                `Discount for "${service.name}" exceeds item amount`,
              );
            }
            if (
              actor.role !== Role.OWNER &&
              itemDiscount > 0 &&
              (itemDiscount / grossPaise) * 100 > settings.discounts.maxEmployeeDiscountPercent
            ) {
              throw new ForbiddenException(
                `Discount exceeds maximum employee limit of ${settings.discounts.maxEmployeeDiscountPercent}%`,
              );
            }

            const taxEnabled = settings.tax.enabled && (service.taxConfig?.taxable ?? false);
            const taxRate = taxEnabled
              ? service.taxConfig?.ratePercent || settings.tax.defaultRatePercent
              : 0;
            const taxMode = service.taxConfig?.pricingMode ?? settings.tax.pricingMode;

            const calc = calculateLineTotals({
              unitPricePaise: service.pricePaise,
              quantity: item.quantity,
              discountPaise: itemDiscount,
              taxable: taxEnabled,
              taxRatePercent: taxRate,
              taxMode,
            });

            snapshots.push({
              itemType: SaleItemType.SERVICE,
              itemId: service._id,
              name: service.name,
              quantity: item.quantity,
              unitPricePaise: service.pricePaise,
              costPricePaise: 0,
              discountPaise: calc.discountPaise,
              taxRatePercent: taxRate,
              taxMode,
              taxPaise: calc.taxPaise,
              lineSubtotalPaise: calc.lineSubtotalPaise,
              lineTotalPaise: calc.lineTotalPaise,
            });

            subtotalPaise += calc.lineSubtotalPaise;
            discountPaise += calc.discountPaise;
            taxPaise += calc.taxPaise;
            grandTotalPaise += calc.lineTotalPaise;
          }
        }

        const totalPaidPaise = dto.payments.reduce((sum, p) => sum + p.amountPaise, 0);
        if (totalPaidPaise < grandTotalPaise) {
          throw new BadRequestException(
            `Payment total (${formatINR(totalPaidPaise)}) is less than grand total (${formatINR(grandTotalPaise)})`,
          );
        }

        const saleType =
          hasProduct && hasService
            ? SaleType.MIXED
            : hasProduct
              ? SaleType.PRODUCT
              : SaleType.SERVICE;

        const uniqueMethods = new Set(dto.payments.map((p) => p.method));
        const primaryPaymentMethod =
          uniqueMethods.size > 1
            ? SalePaymentMethod.SPLIT
            : (dto.payments[0].method as unknown as SalePaymentMethod);

        const invoiceNumber = await this.nextInvoiceNumber(
          settings.invoice.prefix,
          settings.invoice.financialYear,
          settings.invoice.startingNumber,
          session,
        );

        const saleId = new Types.ObjectId();

        // Deduct product inventory atomically BEFORE finalizing sale
        if (stockDeductions.size > 0) {
          await this.inventoryService.deductStockForSale(
            Array.from(stockDeductions.values()),
            saleId.toString(),
            invoiceNumber,
            actor,
            settings.business.allowNegativeStock,
            session,
          );
        }

        const saleDocs = await this.saleModel.create(
          [
            {
              _id: saleId,
              invoiceNumber,
              idempotencyKey,
              saleType,
              customerId: customerDoc?._id,
              customerSnapshot: customerDoc
                ? { name: customerDoc.name, phone: customerDoc.phone }
                : dto.walkInCustomerName?.trim()
                  ? { name: dto.walkInCustomerName.trim() }
                  : { name: 'Walk-in Customer' },
              employeeId: new Types.ObjectId(targetEmployeeId),
              employeeSnapshot: {
                name: targetEmployeeName,
                employeeCode: targetEmployeeCode,
              },
              items: snapshots,
              subtotalPaise,
              discountPaise,
              taxPaise,
              grandTotalPaise,
              paidPaise: grandTotalPaise,
              paymentSummary: dto.payments.map((p) => ({
                method: p.method,
                amountPaise: p.amountPaise,
                reference: normalizeOptionalString(p.reference),
              })),
              primaryPaymentMethod,
              paymentStatus: SalePaymentStatus.PAID,
              status: SaleStatus.COMPLETED,
              notes: normalizeOptionalString(dto.notes),
            },
          ],
          { session },
        );

        createdSale = saleDocs[0];

        // Record immutable payment ledger rows (cap stored payment at invoice total if cash tendered > total)
        let remaining = grandTotalPaise;
        const paymentPayloads = dto.payments
          .map((p) => {
            const allocated = Math.min(p.amountPaise, remaining);
            remaining -= allocated;
            return {
              saleId,
              invoiceNumber,
              type: PaymentType.PAYMENT,
              method: p.method,
              amountPaise: allocated,
              reference: normalizeOptionalString(p.reference),
              status: RecordPaymentStatus.COMPLETED,
              receivedBy: new Types.ObjectId(actor.id),
              receivedByName: actor.fullName,
            };
          })
          .filter((p) => p.amountPaise > 0);

        if (paymentPayloads.length > 0) {
          await this.paymentModel.create(paymentPayloads, { session, ordered: true });
        }

        if (customerDoc) {
          await this.customersService.recordVisit(
            customerDoc._id.toString(),
            grandTotalPaise,
            createdSale.createdAt ?? new Date(),
            session,
          );
        }

        await this.auditService.log(
          {
            actorId: actor.id,
            actorName: actor.fullName,
            actorRole: actor.role,
            action: 'SALE_CREATED',
            entityType: 'Sale',
            entityId: saleId.toString(),
            metadata: {
              invoiceNumber,
              saleType,
              grandTotalPaise,
              primaryPaymentMethod,
              itemCount: snapshots.length,
            },
            ipAddress,
          },
          session,
        );
      });

      if (!createdSale) {
        throw new Error('Failed to create sale');
      }

      return this.toResponse(createdSale);
    } catch (err) {
      // Handle race on duplicate idempotencyKey gracefully
      if (
        idempotencyKey &&
        typeof err === 'object' &&
        err !== null &&
        (err as { code?: number }).code === 11000
      ) {
        const existing = await this.saleModel.findOne({ idempotencyKey }).lean();
        if (existing) {
          return this.toResponse(existing);
        }
      }
      throw err;
    } finally {
      await session.endSession();
    }
  }

  async findOne(id: string, actor: RequestUser) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid bill ID');
    }
    const sale = await this.saleModel.findById(id).lean();
    if (!sale) {
      throw new NotFoundException('Invoice not found');
    }
    if (actor.role !== Role.OWNER && toId(sale.employeeId) !== actor.id) {
      throw new ForbiddenException('You can only view your own bills');
    }

    const payments = await this.paymentModel
      .find({ saleId: sale._id })
      .sort({ createdAt: 1 })
      .lean();

    return {
      sale: this.toResponse(sale),
      payments: payments.map((p) => ({
        id: toId(p),
        saleId: toId(p.saleId),
        invoiceNumber: p.invoiceNumber,
        type: p.type,
        method: p.method,
        amountPaise: p.amountPaise,
        reference: p.reference,
        status: p.status,
        receivedBy: toId(p.receivedBy),
        receivedByName: p.receivedByName,
        notes: p.notes,
        createdAt: p.createdAt?.toISOString?.() ?? new Date().toISOString(),
      })),
    };
  }

  /**
   * Controlled cancellation/reversal (Owner only).
   * Never deletes the invoice — marks CANCELLED, restores product stock via
   * STOCK_RETURNED, records REFUND payment entries, reverses customer stats,
   * and writes an immutable audit log entry.
   */
  async cancelSale(id: string, dto: CancelSaleDto, actor: RequestUser, ipAddress?: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid bill ID');
    }

    const session = await this.connection.startSession();
    try {
      let cancelledSale: SaleDocument | null = null;

      await session.withTransaction(async () => {
        const updated = await this.saleModel
          .findOneAndUpdate(
            { _id: new Types.ObjectId(id), status: SaleStatus.COMPLETED },
            {
              $set: {
                status: SaleStatus.CANCELLED,
                paymentStatus: SalePaymentStatus.REFUNDED,
                cancellation: {
                  reason: dto.reason.trim(),
                  cancelledBy: new Types.ObjectId(actor.id),
                  cancelledByName: actor.fullName,
                  cancelledAt: new Date(),
                },
              },
            },
            { new: true, session },
          )
          .exec();

        if (!updated) {
          const existing = await this.saleModel.findById(id).session(session).lean();
          if (!existing) {
            throw new NotFoundException('Invoice not found');
          }
          throw new ConflictException({
            code: 'SALE_ALREADY_CANCELLED',
            message: 'This invoice has already been cancelled',
          });
        }

        const productItems = updated.items
          .filter((i) => i.itemType === SaleItemType.PRODUCT)
          .map((i) => ({
            productId: i.itemId.toString(),
            quantity: i.quantity,
            name: i.name,
          }));

        if (productItems.length > 0) {
          await this.inventoryService.restoreStockForCancellation(
            productItems,
            updated._id.toString(),
            updated.invoiceNumber,
            dto.reason.trim(),
            actor,
            session,
          );
        }

        // Create refund records mirroring original payments
        const originalPayments = await this.paymentModel
          .find({ saleId: updated._id, type: PaymentType.PAYMENT })
          .session(session)
          .lean();

        if (originalPayments.length > 0) {
          await this.paymentModel.create(
            originalPayments.map((p) => ({
              saleId: updated._id,
              invoiceNumber: updated.invoiceNumber,
              type: PaymentType.REFUND,
              method: p.method,
              amountPaise: p.amountPaise,
              reference: `REV-${updated.invoiceNumber}`,
              status: RecordPaymentStatus.COMPLETED,
              receivedBy: new Types.ObjectId(actor.id),
              receivedByName: actor.fullName,
              notes: `Reversal: ${dto.reason.trim()}`,
              refundedPaymentId: p._id,
            })),
            { session, ordered: true },
          );
        }

        if (updated.customerId) {
          await this.customersService.reverseVisit(
            updated.customerId.toString(),
            updated.grandTotalPaise,
            session,
          );
        }

        await this.auditService.log(
          {
            actorId: actor.id,
            actorName: actor.fullName,
            actorRole: actor.role,
            action: 'SALE_CANCELLED',
            entityType: 'Sale',
            entityId: updated._id.toString(),
            metadata: {
              invoiceNumber: updated.invoiceNumber,
              reason: dto.reason.trim(),
              grandTotalPaise: updated.grandTotalPaise,
              restoredItems: productItems.length,
            },
            ipAddress,
          },
          session,
        );

        cancelledSale = updated;
      });

      if (!cancelledSale) {
        throw new Error('Failed to cancel sale');
      }

      return this.toResponse(cancelledSale);
    } finally {
      await session.endSession();
    }
  }

  async getReceipt(id: string, actor: RequestUser) {
    const [{ sale, payments }, settings] = await Promise.all([
      this.findOne(id, actor),
      this.shopService.getSettings(),
    ]);

    const dateLabel = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(sale.createdAt));

    const whatsappShare = this.notificationsService.buildReceiptShare({
      shopName: settings.shopName,
      invoiceNumber: sale.invoiceNumber,
      customerName: sale.customerSnapshot?.name,
      customerPhone: sale.customerSnapshot?.phone,
      grandTotalPaise: sale.grandTotalPaise,
      dateLabel,
      itemsSummary: sale.items.map(
        (item) => `• ${item.name} x${item.quantity} — ${formatINR(item.lineTotalPaise)}`,
      ),
      footerMessage: settings.invoice.footerMessage,
    });

    return {
      shop: {
        shopName: settings.shopName,
        logoUrl: settings.logoUrl,
        address: settings.address,
        phone: settings.phone,
        email: settings.email,
        gstin: settings.invoice.showGstin ? settings.gstin : undefined,
        taxLabel: settings.tax.label,
        footerMessage: settings.invoice.footerMessage,
      },
      sale,
      payments,
      dateLabel,
      whatsappShare,
    };
  }

  toResponse(s: SaleDocument | (Sale & { _id?: unknown })) {
    return {
      id: toId(s),
      invoiceNumber: s.invoiceNumber,
      saleType: s.saleType,
      customerId: s.customerId ? toId(s.customerId) : undefined,
      customerSnapshot: s.customerSnapshot,
      employeeId: toId(s.employeeId),
      employeeSnapshot: s.employeeSnapshot,
      items: (s.items ?? []).map((item) => ({
        itemType: item.itemType,
        itemId: toId(item.itemId),
        name: item.name,
        sku: item.sku,
        barcode: item.barcode,
        quantity: item.quantity,
        unitPricePaise: item.unitPricePaise,
        costPricePaise: item.costPricePaise,
        discountPaise: item.discountPaise,
        taxRatePercent: item.taxRatePercent,
        taxMode: item.taxMode,
        taxPaise: item.taxPaise,
        lineSubtotalPaise: item.lineSubtotalPaise,
        lineTotalPaise: item.lineTotalPaise,
      })),
      subtotalPaise: s.subtotalPaise,
      discountPaise: s.discountPaise,
      taxPaise: s.taxPaise,
      grandTotalPaise: s.grandTotalPaise,
      paidPaise: s.paidPaise,
      paymentSummary: (s.paymentSummary ?? []).map((p) => ({
        method: p.method,
        amountPaise: p.amountPaise,
        reference: p.reference,
      })),
      primaryPaymentMethod: s.primaryPaymentMethod,
      paymentStatus: s.paymentStatus,
      status: s.status,
      notes: s.notes,
      cancellation: s.cancellation
        ? {
            reason: s.cancellation.reason,
            cancelledBy: toId(s.cancellation.cancelledBy),
            cancelledByName: s.cancellation.cancelledByName,
            cancelledAt: new Date(s.cancellation.cancelledAt).toISOString(),
          }
        : undefined,
      createdAt: s.createdAt?.toISOString?.() ?? new Date().toISOString(),
      updatedAt: s.updatedAt?.toISOString?.() ?? new Date().toISOString(),
    };
  }
}
