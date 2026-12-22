import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, FilterQuery, Model, Types } from 'mongoose';
import { CategoryType, SaleItemType, SaleStatus } from '@barber-pos/shared';
import { Service, ServiceDocument } from './schemas/service.schema';
import { ServiceCategory, ServiceCategoryDocument } from '../categories/schemas/category.schema';
import { CategoriesService } from '../categories/categories.service';
import { AuditService } from '../audit/audit.service';
import { RequestUser } from '../common/decorators/current-user.decorator';
import { escapeRegex, normalizeOptionalString, toId } from '../common/utils/helpers';
import { paginatedResponse } from '../common/interceptors/transform.interceptor';
import { CreateServiceDto, ListServicesQueryDto, UpdateServiceDto } from './dto/service.dto';

@Injectable()
export class ServicesService {
  constructor(
    @InjectModel(Service.name) private readonly serviceModel: Model<ServiceDocument>,
    @InjectModel(ServiceCategory.name)
    private readonly categoryModel: Model<ServiceCategoryDocument>,
    @InjectConnection() private readonly connection: Connection,
    private readonly categoriesService: CategoriesService,
    private readonly auditService: AuditService,
  ) {}

  async findAll(query: ListServicesQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const filter: FilterQuery<ServiceDocument> = {};

    if (query.status === 'archived') {
      filter.isArchived = true;
    } else if (query.status === 'inactive') {
      filter.isArchived = { $ne: true };
      filter.isActive = false;
    } else if (query.status === 'all') {
      // all
    } else {
      filter.isArchived = { $ne: true };
    }

    if (query.categoryId && Types.ObjectId.isValid(query.categoryId)) {
      filter.categoryId = new Types.ObjectId(query.categoryId);
    }

    if (query.search) {
      filter.name = { $regex: escapeRegex(query.search.trim()), $options: 'i' };
    }

    const allowedSorts: Record<string, string> = {
      name: 'name',
      price: 'pricePaise',
      pricePaise: 'pricePaise',
      durationMinutes: 'durationMinutes',
      createdAt: 'createdAt',
    };
    const sortField = allowedSorts[query.sortBy ?? ''] ?? 'name';
    const sortDir = query.sortOrder === 'desc' ? -1 : 1;

    const [docs, total, categories] = await Promise.all([
      this.serviceModel
        .find(filter)
        .sort({ [sortField]: sortDir })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.serviceModel.countDocuments(filter),
      this.categoryModel.find({}, { name: 1 }).lean(),
    ]);

    const catMap = new Map(categories.map((c) => [toId(c), c.name]));

    return paginatedResponse(
      docs.map((s) => this.toResponse(s, catMap.get(toId(s.categoryId)))),
      total,
      page,
      limit,
    );
  }

  async create(dto: CreateServiceDto, actor: RequestUser, ipAddress?: string) {
    const category = await this.categoriesService.ensureExists(dto.categoryId, CategoryType.SERVICE);

    const created = await this.serviceModel.create({
      name: dto.name.trim(),
      description: normalizeOptionalString(dto.description),
      categoryId: new Types.ObjectId(dto.categoryId),
      pricePaise: dto.pricePaise,
      durationMinutes: dto.durationMinutes ?? 30,
      taxConfig: {
        taxable: dto.taxConfig?.taxable ?? false,
        ratePercent: dto.taxConfig?.ratePercent ?? 0,
        pricingMode: dto.taxConfig?.pricingMode,
      },
      isActive: dto.isActive ?? true,
      isArchived: false,
    });

    await this.auditService.log({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'SERVICE_CREATED',
      entityType: 'Service',
      entityId: created._id.toString(),
      metadata: { name: created.name, pricePaise: created.pricePaise },
      ipAddress,
    });

    return this.toResponse(created, category.name);
  }

  async findOne(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid service ID');
    }
    const service = await this.serviceModel.findById(id).lean();
    if (!service) {
      throw new NotFoundException('Service not found');
    }

    const [category, salesStats] = await Promise.all([
      this.categoryModel.findById(service.categoryId).lean(),
      this.connection
        .collection('sales')
        .aggregate([
          { $match: { status: SaleStatus.COMPLETED } },
          { $unwind: '$items' },
          {
            $match: {
              'items.itemType': SaleItemType.SERVICE,
              'items.itemId': new Types.ObjectId(id),
            },
          },
          {
            $group: {
              _id: null,
              timesSold: { $sum: '$items.quantity' },
              totalRevenuePaise: { $sum: '$items.lineTotalPaise' },
            },
          },
        ])
        .toArray(),
    ]);

    const stats = salesStats[0] as { timesSold: number; totalRevenuePaise: number } | undefined;

    return {
      service: this.toResponse(service, category?.name),
      salesHistory: {
        timesSold: stats?.timesSold ?? 0,
        totalRevenuePaise: stats?.totalRevenuePaise ?? 0,
      },
    };
  }

  async update(id: string, dto: UpdateServiceDto, actor: RequestUser, ipAddress?: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid service ID');
    }
    const service = await this.serviceModel.findById(id).exec();
    if (!service) {
      throw new NotFoundException('Service not found');
    }

    const previousPricePaise = service.pricePaise;

    if (dto.categoryId !== undefined) {
      await this.categoriesService.ensureExists(dto.categoryId, CategoryType.SERVICE);
      service.categoryId = new Types.ObjectId(dto.categoryId);
    }
    if (dto.name !== undefined) service.name = dto.name.trim();
    if (dto.description !== undefined) service.description = normalizeOptionalString(dto.description);
    if (dto.pricePaise !== undefined) service.pricePaise = dto.pricePaise;
    if (dto.durationMinutes !== undefined) service.durationMinutes = dto.durationMinutes;
    if (dto.isActive !== undefined) service.isActive = dto.isActive;
    if (dto.taxConfig !== undefined) {
      service.taxConfig = {
        taxable: dto.taxConfig.taxable ?? service.taxConfig?.taxable ?? false,
        ratePercent: dto.taxConfig.ratePercent ?? service.taxConfig?.ratePercent ?? 0,
        pricingMode: dto.taxConfig.pricingMode ?? service.taxConfig?.pricingMode,
      };
    }

    await service.save();

    await this.auditService.log({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'SERVICE_UPDATED',
      entityType: 'Service',
      entityId: service._id.toString(),
      metadata: {
        updatedFields: Object.keys(dto),
        ...(dto.pricePaise !== undefined && dto.pricePaise !== previousPricePaise
          ? { previousPricePaise, newPricePaise: dto.pricePaise }
          : {}),
      },
      ipAddress,
    });

    const category = await this.categoryModel.findById(service.categoryId).lean();
    return this.toResponse(service, category?.name);
  }

  async archive(id: string, actor: RequestUser, ipAddress?: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid service ID');
    }
    const service = await this.serviceModel.findById(id).exec();
    if (!service) {
      throw new NotFoundException('Service not found');
    }

    service.isArchived = true;
    service.isActive = false;
    await service.save();

    await this.auditService.log({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'SERVICE_ARCHIVED',
      entityType: 'Service',
      entityId: id,
      metadata: { name: service.name },
      ipAddress,
    });

    return { archived: true, id };
  }

  toResponse(s: ServiceDocument | (Service & { _id?: unknown }), categoryName?: string) {
    return {
      id: toId(s),
      name: s.name,
      description: s.description,
      categoryId: toId(s.categoryId),
      categoryName,
      pricePaise: s.pricePaise,
      durationMinutes: s.durationMinutes,
      taxConfig: {
        taxable: s.taxConfig?.taxable ?? false,
        ratePercent: s.taxConfig?.ratePercent ?? 0,
        pricingMode: s.taxConfig?.pricingMode,
      },
      isActive: s.isActive,
      isArchived: s.isArchived,
      createdAt: s.createdAt?.toISOString?.() ?? new Date().toISOString(),
      updatedAt: s.updatedAt?.toISOString?.() ?? new Date().toISOString(),
    };
  }
}
