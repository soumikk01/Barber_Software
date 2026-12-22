import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, FilterQuery, Model, Types } from 'mongoose';
import { PurchasePaymentStatus, PurchaseStatus } from '@barber-pos/shared';
import { Purchase, PurchaseDocument } from './schemas/purchase.schema';
import { Supplier, SupplierDocument } from '../suppliers/schemas/supplier.schema';
import { Product, ProductDocument } from '../products/schemas/product.schema';
import { InventoryService } from '../inventory/inventory.service';
import { AuditService } from '../audit/audit.service';
import { RequestUser } from '../common/decorators/current-user.decorator';
import { escapeRegex, normalizeOptionalString, toId } from '../common/utils/helpers';
import { paginatedResponse } from '../common/interceptors/transform.interceptor';
import {
  CreatePurchaseDto,
  ListPurchasesQueryDto,
  UpdatePurchaseDto,
} from './dto/purchase.dto';

@Injectable()
export class PurchasesService {
  constructor(
    @InjectModel(Purchase.name) private readonly purchaseModel: Model<PurchaseDocument>,
    @InjectModel(Supplier.name) private readonly supplierModel: Model<SupplierDocument>,
    @InjectModel(Product.name) private readonly productModel: Model<ProductDocument>,
    @InjectConnection() private readonly connection: Connection,
    private readonly inventoryService: InventoryService,
    private readonly auditService: AuditService,
  ) {}

  async findAll(query: ListPurchasesQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const filter: FilterQuery<PurchaseDocument> = {};

    if (query.status) filter.status = query.status;
    if (query.supplierId) filter.supplierId = new Types.ObjectId(query.supplierId);
    if (query.search) {
      const rx = { $regex: escapeRegex(query.search.trim()), $options: 'i' };
      filter.$or = [{ supplierNameSnapshot: rx }, { invoiceReference: rx }];
    }

    const [docs, total] = await Promise.all([
      this.purchaseModel
        .find(filter)
        .sort({ purchaseDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.purchaseModel.countDocuments(filter),
    ]);

    return paginatedResponse(
      docs.map((p) => this.toResponse(p)),
      total,
      page,
      limit,
    );
  }

  /**
   * Creates a purchase in DRAFT state.
   * IMPORTANT: Draft purchases do NOT modify product stock!
   * Stock only increases when POST /purchases/:id/receive is executed.
   */
  async create(dto: CreatePurchaseDto, actor: RequestUser, ipAddress?: string) {
    const supplier = await this.supplierModel.findById(dto.supplierId).lean();
    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }

    const productIds = dto.items.map((i) => new Types.ObjectId(i.productId));
    const products = await this.productModel.find({ _id: { $in: productIds } }).lean();
    const productMap = new Map(products.map((p) => [toId(p), p]));

    const items = dto.items.map((item) => {
      const product = productMap.get(item.productId);
      if (!product) {
        throw new NotFoundException(`Product ${item.productId} not found`);
      }
      const totalCostPaise = item.quantity * item.unitCostPaise;
      return {
        productId: product._id,
        productNameSnapshot: product.name,
        skuSnapshot: product.sku,
        quantity: item.quantity,
        unitCostPaise: item.unitCostPaise,
        totalCostPaise,
      };
    });

    const totalCostPaise = items.reduce((sum, item) => sum + item.totalCostPaise, 0);

    const created = await this.purchaseModel.create({
      supplierId: supplier._id,
      supplierNameSnapshot: supplier.name,
      purchaseDate: dto.purchaseDate ? new Date(dto.purchaseDate) : new Date(),
      invoiceReference: normalizeOptionalString(dto.invoiceReference),
      status: PurchaseStatus.DRAFT,
      paymentStatus: dto.paymentStatus ?? PurchasePaymentStatus.UNPAID,
      items,
      totalCostPaise,
      notes: normalizeOptionalString(dto.notes),
      createdBy: new Types.ObjectId(actor.id),
    });

    await this.auditService.log({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'PURCHASE_DRAFT_CREATED',
      entityType: 'Purchase',
      entityId: created._id.toString(),
      metadata: { supplier: supplier.name, totalCostPaise, itemCount: items.length },
      ipAddress,
    });

    return this.toResponse(created);
  }

  async findOne(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid purchase ID');
    }
    const doc = await this.purchaseModel.findById(id).lean();
    if (!doc) {
      throw new NotFoundException('Purchase not found');
    }
    return this.toResponse(doc);
  }

  async update(id: string, dto: UpdatePurchaseDto, actor: RequestUser, ipAddress?: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid purchase ID');
    }
    const doc = await this.purchaseModel.findById(id).exec();
    if (!doc) {
      throw new NotFoundException('Purchase not found');
    }

    if (dto.paymentStatus !== undefined) doc.paymentStatus = dto.paymentStatus;
    if (dto.invoiceReference !== undefined) {
      doc.invoiceReference = normalizeOptionalString(dto.invoiceReference);
    }
    if (dto.notes !== undefined) doc.notes = normalizeOptionalString(dto.notes);
    await doc.save();

    await this.auditService.log({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'PURCHASE_UPDATED',
      entityType: 'Purchase',
      entityId: id,
      metadata: { updatedFields: Object.keys(dto) },
      ipAddress,
    });

    return this.toResponse(doc);
  }

  /**
   * Atomically marks a DRAFT purchase as RECEIVED, increments product inventory,
   * and writes immutable STOCK_IN movements inside a MongoDB transaction.
   */
  async receive(id: string, actor: RequestUser, ipAddress?: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid purchase ID');
    }

    const session = await this.connection.startSession();
    try {
      let received: PurchaseDocument | null = null;

      await session.withTransaction(async () => {
        const updated = await this.purchaseModel
          .findOneAndUpdate(
            { _id: new Types.ObjectId(id), status: PurchaseStatus.DRAFT },
            {
              $set: {
                status: PurchaseStatus.RECEIVED,
                receivedAt: new Date(),
                receivedBy: new Types.ObjectId(actor.id),
              },
            },
            { new: true, session },
          )
          .exec();

        if (!updated) {
          const existing = await this.purchaseModel.findById(id).session(session).lean();
          if (!existing) {
            throw new NotFoundException('Purchase not found');
          }
          throw new ConflictException({
            code: 'PURCHASE_ALREADY_PROCESSED',
            message: `Purchase cannot be received because its status is ${existing.status}`,
          });
        }

        await this.inventoryService.addStockForPurchase(
          updated.items.map((item) => ({
            productId: item.productId.toString(),
            quantity: item.quantity,
            unitCostPaise: item.unitCostPaise,
          })),
          updated._id.toString(),
          updated.invoiceReference,
          actor,
          session,
        );

        await this.auditService.log(
          {
            actorId: actor.id,
            actorName: actor.fullName,
            actorRole: actor.role,
            action: 'PURCHASE_RECEIVED',
            entityType: 'Purchase',
            entityId: updated._id.toString(),
            metadata: {
              supplier: updated.supplierNameSnapshot,
              totalCostPaise: updated.totalCostPaise,
              invoiceReference: updated.invoiceReference,
            },
            ipAddress,
          },
          session,
        );

        received = updated;
      });

      if (!received) {
        throw new Error('Failed to receive purchase');
      }

      return this.toResponse(received);
    } finally {
      await session.endSession();
    }
  }

  toResponse(p: PurchaseDocument | (Purchase & { _id?: unknown })) {
    return {
      id: toId(p),
      supplierId: toId(p.supplierId),
      supplierNameSnapshot: p.supplierNameSnapshot,
      purchaseDate: new Date(p.purchaseDate).toISOString(),
      invoiceReference: p.invoiceReference,
      status: p.status,
      paymentStatus: p.paymentStatus,
      items: (p.items ?? []).map((item) => ({
        productId: toId(item.productId),
        productNameSnapshot: item.productNameSnapshot,
        skuSnapshot: item.skuSnapshot,
        quantity: item.quantity,
        unitCostPaise: item.unitCostPaise,
        totalCostPaise: item.totalCostPaise,
      })),
      totalCostPaise: p.totalCostPaise,
      receivedAt: p.receivedAt ? new Date(p.receivedAt).toISOString() : undefined,
      receivedBy: p.receivedBy ? toId(p.receivedBy) : undefined,
      notes: p.notes,
      createdBy: toId(p.createdBy),
      createdAt: p.createdAt?.toISOString?.() ?? new Date().toISOString(),
      updatedAt: p.updatedAt?.toISOString?.() ?? new Date().toISOString(),
    };
  }
}
