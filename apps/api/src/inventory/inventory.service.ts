import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { ClientSession, Connection, FilterQuery, Model, Types } from 'mongoose';
import {
  StockMovementType,
  StockReferenceType,
} from '@barber-pos/shared';
import { StockMovement, StockMovementDocument } from './schemas/stock-movement.schema';
import { Product, ProductDocument } from '../products/schemas/product.schema';
import { ShopService } from '../shop/shop.service';
import { AuditService } from '../audit/audit.service';
import { RequestUser } from '../common/decorators/current-user.decorator';
import { escapeRegex, toId } from '../common/utils/helpers';
import { paginatedResponse } from '../common/interceptors/transform.interceptor';
import { AdjustStockDto, ListMovementsQueryDto } from './dto/inventory.dto';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';

export interface StockLineItem {
  productId: string;
  quantity: number;
  name?: string;
}

@Injectable()
export class InventoryService {
  constructor(
    @InjectModel(StockMovement.name)
    private readonly movementModel: Model<StockMovementDocument>,
    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument>,
    @InjectConnection() private readonly connection: Connection,
    private readonly shopService: ShopService,
    private readonly auditService: AuditService,
  ) {}

  async getOverview(query: PaginationQueryDto & { filter?: string }) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const filter: FilterQuery<ProductDocument> = { isArchived: { $ne: true } };

    if (query.search) {
      const rx = { $regex: escapeRegex(query.search.trim()), $options: 'i' };
      filter.$or = [{ name: rx }, { sku: rx }, { barcode: rx }];
    }
    if (query.filter === 'low') {
      filter.$expr = {
        $and: [{ $gt: ['$currentStock', 0] }, { $lte: ['$currentStock', '$lowStockThreshold'] }],
      };
    } else if (query.filter === 'out') {
      filter.currentStock = { $lte: 0 };
    }

    const [products, total, summaryAgg] = await Promise.all([
      this.productModel
        .find(filter)
        .sort({ currentStock: 1, name: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.productModel.countDocuments(filter),
      this.productModel.aggregate([
        { $match: { isArchived: { $ne: true } } },
        {
          $group: {
            _id: null,
            totalSkus: { $sum: 1 },
            totalUnits: { $sum: '$currentStock' },
            costValuePaise: {
              $sum: { $multiply: [{ $max: ['$currentStock', 0] }, '$purchasePricePaise'] },
            },
            retailValuePaise: {
              $sum: { $multiply: [{ $max: ['$currentStock', 0] }, '$sellingPricePaise'] },
            },
            lowStockCount: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $gt: ['$currentStock', 0] },
                      { $lte: ['$currentStock', '$lowStockThreshold'] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            outOfStockCount: {
              $sum: { $cond: [{ $lte: ['$currentStock', 0] }, 1, 0] },
            },
          },
        },
      ]),
    ]);

    const summary = summaryAgg[0] ?? {
      totalSkus: 0,
      totalUnits: 0,
      costValuePaise: 0,
      retailValuePaise: 0,
      lowStockCount: 0,
      outOfStockCount: 0,
    };

    return {
      summary: {
        totalSkus: summary.totalSkus,
        totalUnits: summary.totalUnits,
        costValuePaise: summary.costValuePaise,
        retailValuePaise: summary.retailValuePaise,
        lowStockCount: summary.lowStockCount,
        outOfStockCount: summary.outOfStockCount,
      },
      items: products.map((p) => ({
        id: toId(p),
        name: p.name,
        sku: p.sku,
        barcode: p.barcode,
        currentStock: p.currentStock,
        lowStockThreshold: p.lowStockThreshold,
        unit: p.unit,
        purchasePricePaise: p.purchasePricePaise,
        sellingPricePaise: p.sellingPricePaise,
        isActive: p.isActive,
      })),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / Math.max(1, limit))),
      },
    };
  }

  async getLowStock() {
    const products = await this.productModel
      .find({
        isArchived: { $ne: true },
        isActive: true,
        $expr: { $lte: ['$currentStock', '$lowStockThreshold'] },
      })
      .sort({ currentStock: 1, name: 1 })
      .limit(100)
      .lean();

    return products.map((p) => ({
      id: toId(p),
      name: p.name,
      sku: p.sku,
      barcode: p.barcode,
      currentStock: p.currentStock,
      lowStockThreshold: p.lowStockThreshold,
      unit: p.unit,
      outOfStock: p.currentStock <= 0,
    }));
  }

  async listMovements(query: ListMovementsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const filter: FilterQuery<StockMovementDocument> = {};

    if (query.productId) {
      filter.productId = new Types.ObjectId(query.productId);
    }
    if (query.type) {
      filter.type = query.type;
    }
    if (query.search) {
      const rx = { $regex: escapeRegex(query.search.trim()), $options: 'i' };
      filter.$or = [{ productNameSnapshot: rx }, { skuSnapshot: rx }, { reason: rx }];
    }

    const [docs, total] = await Promise.all([
      this.movementModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.movementModel.countDocuments(filter),
    ]);

    return paginatedResponse(
      docs.map((m) => this.toMovementResponse(m)),
      total,
      page,
      limit,
    );
  }

  async recordMovement(
    params: {
      productId: string;
      productNameSnapshot: string;
      skuSnapshot: string;
      type: StockMovementType;
      previousStock: number;
      quantityChanged: number;
      newStock: number;
      reason: string;
      referenceType: StockReferenceType;
      referenceId?: string;
      actor: RequestUser;
    },
    session?: ClientSession,
  ): Promise<StockMovementDocument> {
    const payload = {
      productId: new Types.ObjectId(params.productId),
      productNameSnapshot: params.productNameSnapshot,
      skuSnapshot: params.skuSnapshot,
      type: params.type,
      previousStock: params.previousStock,
      quantityChanged: params.quantityChanged,
      newStock: params.newStock,
      reason: params.reason,
      referenceType: params.referenceType,
      referenceId: params.referenceId,
      performedBy: new Types.ObjectId(params.actor.id),
      performedByName: params.actor.fullName,
    };

    const created = await this.movementModel.create([payload], session ? { session } : undefined);
    return created[0];
  }

  async adjustStock(dto: AdjustStockDto, actor: RequestUser, ipAddress?: string) {
    if (dto.type === StockMovementType.STOCK_SOLD) {
      throw new BadRequestException('STOCK_SOLD movements can only be recorded via billing');
    }
    if (dto.quantity === 0) {
      throw new BadRequestException('Adjustment quantity must be non-zero');
    }

    let delta = dto.quantity;
    if (dto.type === StockMovementType.STOCK_IN || dto.type === StockMovementType.STOCK_RETURNED) {
      if (dto.quantity <= 0) {
        throw new BadRequestException(`${dto.type} quantity must be a positive integer`);
      }
      delta = dto.quantity;
    } else if (dto.type === StockMovementType.STOCK_DAMAGED) {
      delta = -Math.abs(dto.quantity);
    }

    const settings = await this.shopService.getSettings();
    const allowNegativeStock = settings.business.allowNegativeStock;

    const session = await this.connection.startSession();
    try {
      let result: {
        product: { id: string; name: string; sku: string; currentStock: number };
        movement: ReturnType<InventoryService['toMovementResponse']>;
      } | null = null;

      await session.withTransaction(async () => {
        const exists = await this.productModel
          .findOne({ _id: dto.productId, isArchived: { $ne: true } })
          .session(session)
          .exec();
        if (!exists) {
          throw new NotFoundException('Product not found');
        }

        const updateFilter: FilterQuery<ProductDocument> = { _id: exists._id };
        if (delta < 0 && !allowNegativeStock) {
          updateFilter.currentStock = { $gte: Math.abs(delta) };
        }

        const updated = await this.productModel
          .findOneAndUpdate(updateFilter, { $inc: { currentStock: delta } }, { new: true, session })
          .exec();

        if (!updated) {
          throw new ConflictException({
            code: 'INSUFFICIENT_STOCK',
            message: `Insufficient stock for "${exists.name}". Available: ${exists.currentStock}, requested deduction: ${Math.abs(delta)}.`,
          });
        }

        const previousStock = updated.currentStock - delta;
        const movement = await this.recordMovement(
          {
            productId: updated._id.toString(),
            productNameSnapshot: updated.name,
            skuSnapshot: updated.sku,
            type: dto.type,
            previousStock,
            quantityChanged: delta,
            newStock: updated.currentStock,
            reason: dto.reason.trim(),
            referenceType: StockReferenceType.MANUAL,
            actor,
          },
          session,
        );

        await this.auditService.log(
          {
            actorId: actor.id,
            actorName: actor.fullName,
            actorRole: actor.role,
            action: 'INVENTORY_ADJUSTED',
            entityType: 'Product',
            entityId: updated._id.toString(),
            metadata: {
              type: dto.type,
              previousStock,
              quantityChanged: delta,
              newStock: updated.currentStock,
              reason: dto.reason.trim(),
            },
            ipAddress,
          },
          session,
        );

        result = {
          product: {
            id: updated._id.toString(),
            name: updated.name,
            sku: updated.sku,
            currentStock: updated.currentStock,
          },
          movement: this.toMovementResponse(movement),
        };
      });

      return result;
    } finally {
      await session.endSession();
    }
  }

  /**
   * Atomically deducts stock for every product line item inside an active transaction.
   * Uses conditional $gte check to prevent concurrent overselling.
   */
  async deductStockForSale(
    items: StockLineItem[],
    saleId: string,
    invoiceNumber: string,
    actor: RequestUser,
    allowNegativeStock: boolean,
    session: ClientSession,
  ): Promise<void> {
    for (const item of items) {
      const filter: FilterQuery<ProductDocument> = {
        _id: new Types.ObjectId(item.productId),
      };
      if (!allowNegativeStock) {
        filter.currentStock = { $gte: item.quantity };
      }

      const updated = await this.productModel
        .findOneAndUpdate(filter, { $inc: { currentStock: -item.quantity } }, { new: true, session })
        .exec();

      if (!updated) {
        const current = await this.productModel.findById(item.productId).session(session).lean();
        throw new ConflictException({
          code: 'INSUFFICIENT_STOCK',
          message: `Insufficient stock for "${item.name ?? current?.name ?? 'product'}". Available: ${current?.currentStock ?? 0}, required: ${item.quantity}.`,
        });
      }

      const previousStock = updated.currentStock + item.quantity;
      await this.recordMovement(
        {
          productId: updated._id.toString(),
          productNameSnapshot: updated.name,
          skuSnapshot: updated.sku,
          type: StockMovementType.STOCK_SOLD,
          previousStock,
          quantityChanged: -item.quantity,
          newStock: updated.currentStock,
          reason: `Sold on invoice ${invoiceNumber}`,
          referenceType: StockReferenceType.SALE,
          referenceId: saleId,
          actor,
        },
        session,
      );
    }
  }

  /**
   * Atomically restores stock for every product item on controlled sale cancellation.
   */
  async restoreStockForCancellation(
    items: StockLineItem[],
    saleId: string,
    invoiceNumber: string,
    reason: string,
    actor: RequestUser,
    session: ClientSession,
  ): Promise<void> {
    for (const item of items) {
      const updated = await this.productModel
        .findOneAndUpdate(
          { _id: new Types.ObjectId(item.productId) },
          { $inc: { currentStock: item.quantity } },
          { new: true, session },
        )
        .exec();

      if (!updated) {
        continue;
      }

      const previousStock = updated.currentStock - item.quantity;
      await this.recordMovement(
        {
          productId: updated._id.toString(),
          productNameSnapshot: updated.name,
          skuSnapshot: updated.sku,
          type: StockMovementType.STOCK_RETURNED,
          previousStock,
          quantityChanged: item.quantity,
          newStock: updated.currentStock,
          reason: `Cancelled invoice ${invoiceNumber}: ${reason}`,
          referenceType: StockReferenceType.SALE_CANCELLATION,
          referenceId: saleId,
          actor,
        },
        session,
      );
    }
  }

  /**
   * Atomically increments stock when a purchase order is received inside a transaction.
   */
  async addStockForPurchase(
    items: Array<{ productId: string; quantity: number; unitCostPaise: number }>,
    purchaseId: string,
    invoiceRef: string | undefined,
    actor: RequestUser,
    session: ClientSession,
  ): Promise<void> {
    for (const item of items) {
      const updated = await this.productModel
        .findOneAndUpdate(
          { _id: new Types.ObjectId(item.productId) },
          {
            $inc: { currentStock: item.quantity },
            $set: { purchasePricePaise: item.unitCostPaise },
          },
          { new: true, session },
        )
        .exec();

      if (!updated) {
        throw new NotFoundException(`Product ${item.productId} not found`);
      }

      const previousStock = updated.currentStock - item.quantity;
      await this.recordMovement(
        {
          productId: updated._id.toString(),
          productNameSnapshot: updated.name,
          skuSnapshot: updated.sku,
          type: StockMovementType.STOCK_IN,
          previousStock,
          quantityChanged: item.quantity,
          newStock: updated.currentStock,
          reason: invoiceRef ? `Purchase received (${invoiceRef})` : 'Purchase received',
          referenceType: StockReferenceType.PURCHASE,
          referenceId: purchaseId,
          actor,
        },
        session,
      );
    }
  }

  toMovementResponse(m: StockMovementDocument | (StockMovement & { _id?: unknown })) {
    return {
      id: toId(m),
      productId: toId(m.productId),
      productNameSnapshot: m.productNameSnapshot,
      skuSnapshot: m.skuSnapshot,
      type: m.type,
      previousStock: m.previousStock,
      quantityChanged: m.quantityChanged,
      newStock: m.newStock,
      reason: m.reason,
      referenceType: m.referenceType,
      referenceId: m.referenceId,
      performedBy: toId(m.performedBy),
      performedByName: m.performedByName,
      createdAt: m.createdAt?.toISOString?.() ?? new Date().toISOString(),
    };
  }
}
