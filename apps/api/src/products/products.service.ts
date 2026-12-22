import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, FilterQuery, Model, Types } from 'mongoose';
import {
  CategoryType,
  StockMovementType,
  StockReferenceType,
} from '@barber-pos/shared';
import { Product, ProductDocument } from './schemas/product.schema';
import {
  ProductCategory,
  ProductCategoryDocument,
} from '../categories/schemas/category.schema';
import { CategoriesService } from '../categories/categories.service';
import { InventoryService } from '../inventory/inventory.service';
import { AuditService } from '../audit/audit.service';
import { ShopService } from '../shop/shop.service';
import { RequestUser } from '../common/decorators/current-user.decorator';
import { escapeRegex, normalizeOptionalString, toId } from '../common/utils/helpers';
import { paginatedResponse } from '../common/interceptors/transform.interceptor';
import {
  CreateProductDto,
  ListProductsQueryDto,
  UpdateProductDto,
} from './dto/product.dto';

@Injectable()
export class ProductsService {
  constructor(
    @InjectModel(Product.name) private readonly productModel: Model<ProductDocument>,
    @InjectModel(ProductCategory.name)
    private readonly categoryModel: Model<ProductCategoryDocument>,
    @InjectConnection() private readonly connection: Connection,
    private readonly categoriesService: CategoriesService,
    private readonly inventoryService: InventoryService,
    private readonly shopService: ShopService,
    private readonly auditService: AuditService,
  ) {}

  async findAll(query: ListProductsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const filter: FilterQuery<ProductDocument> = {};

    if (query.status === 'archived') {
      filter.isArchived = true;
    } else if (query.status === 'inactive') {
      filter.isArchived = { $ne: true };
      filter.isActive = false;
    } else if (query.status === 'all') {
      // show all
    } else {
      filter.isArchived = { $ne: true };
    }

    if (query.categoryId && Types.ObjectId.isValid(query.categoryId)) {
      filter.categoryId = new Types.ObjectId(query.categoryId);
    }

    if (query.lowStock === 'true') {
      filter.$expr = { $lte: ['$currentStock', '$lowStockThreshold'] };
    }

    if (query.search) {
      const rx = { $regex: escapeRegex(query.search.trim()), $options: 'i' };
      filter.$or = [{ name: rx }, { sku: rx }, { barcode: rx }];
    }

    const allowedSorts: Record<string, string> = {
      name: 'name',
      price: 'sellingPricePaise',
      sellingPricePaise: 'sellingPricePaise',
      stock: 'currentStock',
      currentStock: 'currentStock',
      createdAt: 'createdAt',
    };
    const sortField = allowedSorts[query.sortBy ?? ''] ?? 'createdAt';
    const sortDir = query.sortOrder === 'asc' ? 1 : -1;

    const [docs, total, categories] = await Promise.all([
      this.productModel
        .find(filter)
        .sort({ [sortField]: sortDir })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.productModel.countDocuments(filter),
      this.categoryModel.find({}, { name: 1 }).lean(),
    ]);

    const catMap = new Map(categories.map((c) => [toId(c), c.name]));

    return paginatedResponse(
      docs.map((p) => this.toResponse(p, catMap.get(toId(p.categoryId)))),
      total,
      page,
      limit,
    );
  }

  async create(dto: CreateProductDto, actor: RequestUser, ipAddress?: string) {
    const category = await this.categoriesService.ensureExists(dto.categoryId, CategoryType.PRODUCT);
    const settings = await this.shopService.getSettings();
    const initialStock = dto.initialStock ?? 0;

    const session = await this.connection.startSession();
    try {
      let createdProduct: ProductDocument | null = null;

      await session.withTransaction(async () => {
        const docs = await this.productModel.create(
          [
            {
              name: dto.name.trim(),
              description: normalizeOptionalString(dto.description),
              imageUrl: normalizeOptionalString(dto.imageUrl),
              sku: dto.sku.trim().toUpperCase(),
              barcode: normalizeOptionalString(dto.barcode),
              categoryId: new Types.ObjectId(dto.categoryId),
              purchasePricePaise: dto.purchasePricePaise,
              sellingPricePaise: dto.sellingPricePaise,
              currentStock: initialStock,
              lowStockThreshold:
                dto.lowStockThreshold ?? settings.business.defaultLowStockThreshold,
              unit: dto.unit?.trim() || 'pcs',
              taxConfig: {
                taxable: dto.taxConfig?.taxable ?? false,
                ratePercent: dto.taxConfig?.ratePercent ?? 0,
                pricingMode: dto.taxConfig?.pricingMode,
              },
              isActive: dto.isActive ?? true,
              isArchived: false,
            },
          ],
          { session },
        );

        createdProduct = docs[0];

        if (initialStock > 0) {
          await this.inventoryService.recordMovement(
            {
              productId: createdProduct._id.toString(),
              productNameSnapshot: createdProduct.name,
              skuSnapshot: createdProduct.sku,
              type: StockMovementType.STOCK_IN,
              previousStock: 0,
              quantityChanged: initialStock,
              newStock: initialStock,
              reason: 'Initial opening stock',
              referenceType: StockReferenceType.INITIAL,
              actor,
            },
            session,
          );
        }

        await this.auditService.log(
          {
            actorId: actor.id,
            actorName: actor.fullName,
            actorRole: actor.role,
            action: 'PRODUCT_CREATED',
            entityType: 'Product',
            entityId: createdProduct._id.toString(),
            metadata: {
              name: createdProduct.name,
              sku: createdProduct.sku,
              barcode: createdProduct.barcode,
              initialStock,
            },
            ipAddress,
          },
          session,
        );
      });

      if (!createdProduct) {
        throw new Error('Failed to create product');
      }

      return this.toResponse(createdProduct, category.name);
    } finally {
      await session.endSession();
    }
  }

  async findOne(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid product ID');
    }

    const product = await this.productModel.findById(id).lean();
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const [category, movements] = await Promise.all([
      this.categoryModel.findById(product.categoryId).lean(),
      this.inventoryService.listMovements({ productId: id, page: 1, limit: 25 }),
    ]);

    return {
      product: this.toResponse(product, category?.name),
      movements: movements.data,
    };
  }

  async findByBarcode(code: string) {
    const trimmed = code.trim();
    if (!trimmed) {
      throw new BadRequestException('Barcode is required');
    }

    const product = await this.productModel
      .findOne({ barcode: trimmed, isArchived: { $ne: true } })
      .lean();

    if (!product) {
      throw new NotFoundException({
        code: 'PRODUCT_NOT_FOUND',
        message: `No product found with barcode "${trimmed}"`,
        details: { barcode: trimmed },
      });
    }

    const category = await this.categoryModel.findById(product.categoryId).lean();
    return this.toResponse(product, category?.name);
  }

  async findBySku(sku: string) {
    const normalized = sku.trim().toUpperCase();
    const product = await this.productModel
      .findOne({ sku: normalized, isArchived: { $ne: true } })
      .lean();

    if (!product) {
      throw new NotFoundException({
        code: 'PRODUCT_NOT_FOUND',
        message: `No product found with SKU "${normalized}"`,
        details: { sku: normalized },
      });
    }

    const category = await this.categoryModel.findById(product.categoryId).lean();
    return this.toResponse(product, category?.name);
  }

  async update(id: string, dto: UpdateProductDto, actor: RequestUser, ipAddress?: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid product ID');
    }

    const product = await this.productModel.findById(id).exec();
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    if (dto.categoryId !== undefined) {
      await this.categoriesService.ensureExists(dto.categoryId, CategoryType.PRODUCT);
      product.categoryId = new Types.ObjectId(dto.categoryId);
    }

    if (dto.name !== undefined) product.name = dto.name.trim();
    if (dto.description !== undefined) product.description = normalizeOptionalString(dto.description);
    if (dto.imageUrl !== undefined) product.imageUrl = normalizeOptionalString(dto.imageUrl);
    if (dto.sku !== undefined) product.sku = dto.sku.trim().toUpperCase();
    if (dto.barcode !== undefined) product.barcode = normalizeOptionalString(dto.barcode);
    if (dto.purchasePricePaise !== undefined) product.purchasePricePaise = dto.purchasePricePaise;
    if (dto.sellingPricePaise !== undefined) product.sellingPricePaise = dto.sellingPricePaise;
    if (dto.lowStockThreshold !== undefined) product.lowStockThreshold = dto.lowStockThreshold;
    if (dto.unit !== undefined) product.unit = dto.unit.trim() || product.unit;
    if (dto.isActive !== undefined) product.isActive = dto.isActive;
    if (dto.taxConfig !== undefined) {
      product.taxConfig = {
        taxable: dto.taxConfig.taxable ?? product.taxConfig?.taxable ?? false,
        ratePercent: dto.taxConfig.ratePercent ?? product.taxConfig?.ratePercent ?? 0,
        pricingMode: dto.taxConfig.pricingMode ?? product.taxConfig?.pricingMode,
      };
    }

    await product.save();

    await this.auditService.log({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'PRODUCT_UPDATED',
      entityType: 'Product',
      entityId: product._id.toString(),
      metadata: { updatedFields: Object.keys(dto) },
      ipAddress,
    });

    const category = await this.categoryModel.findById(product.categoryId).lean();
    return this.toResponse(product, category?.name);
  }

  async archive(id: string, actor: RequestUser, ipAddress?: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid product ID');
    }

    const product = await this.productModel.findById(id).exec();
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    product.isArchived = true;
    product.isActive = false;
    await product.save();

    await this.auditService.log({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'PRODUCT_ARCHIVED',
      entityType: 'Product',
      entityId: id,
      metadata: { name: product.name, sku: product.sku },
      ipAddress,
    });

    return { archived: true, id };
  }

  toResponse(p: ProductDocument | (Product & { _id?: unknown }), categoryName?: string) {
    return {
      id: toId(p),
      name: p.name,
      description: p.description,
      imageUrl: p.imageUrl,
      sku: p.sku,
      barcode: p.barcode,
      categoryId: toId(p.categoryId),
      categoryName,
      purchasePricePaise: p.purchasePricePaise,
      sellingPricePaise: p.sellingPricePaise,
      currentStock: p.currentStock,
      lowStockThreshold: p.lowStockThreshold,
      unit: p.unit,
      taxConfig: {
        taxable: p.taxConfig?.taxable ?? false,
        ratePercent: p.taxConfig?.ratePercent ?? 0,
        pricingMode: p.taxConfig?.pricingMode,
      },
      isActive: p.isActive,
      isArchived: p.isArchived,
      createdAt: p.createdAt?.toISOString?.() ?? new Date().toISOString(),
      updatedAt: p.updatedAt?.toISOString?.() ?? new Date().toISOString(),
    };
  }
}
