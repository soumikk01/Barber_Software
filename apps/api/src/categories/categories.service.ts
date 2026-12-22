import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, FilterQuery, Model, Types } from 'mongoose';
import { CategoryType } from '@barber-pos/shared';
import {
  ProductCategory,
  ProductCategoryDocument,
  ServiceCategory,
  ServiceCategoryDocument,
} from './schemas/category.schema';
import { AuditService } from '../audit/audit.service';
import { RequestUser } from '../common/decorators/current-user.decorator';
import { escapeRegex, slugify, toId } from '../common/utils/helpers';
import {
  CreateCategoryDto,
  ListCategoriesQueryDto,
  UpdateCategoryDto,
} from './dto/category.dto';

@Injectable()
export class CategoriesService {
  constructor(
    @InjectModel(ProductCategory.name)
    private readonly productCategoryModel: Model<ProductCategoryDocument>,
    @InjectModel(ServiceCategory.name)
    private readonly serviceCategoryModel: Model<ServiceCategoryDocument>,
    @InjectConnection() private readonly connection: Connection,
    private readonly auditService: AuditService,
  ) {}

  private getModel(type: CategoryType = CategoryType.PRODUCT): Model<ProductCategoryDocument | ServiceCategoryDocument> {
    return (type === CategoryType.SERVICE
      ? this.serviceCategoryModel
      : this.productCategoryModel) as unknown as Model<ProductCategoryDocument | ServiceCategoryDocument>;
  }

  async findAll(query: ListCategoriesQueryDto) {
    const type = query.type ?? CategoryType.PRODUCT;
    const model = this.getModel(type);
    const filter: FilterQuery<ProductCategoryDocument> = {};

    if (query.includeInactive !== 'true') {
      filter.isActive = true;
    }
    if (query.search) {
      filter.name = { $regex: escapeRegex(query.search.trim()), $options: 'i' };
    }

    const categories = await model.find(filter).sort({ name: 1 }).lean();

    const refCollectionName = type === CategoryType.SERVICE ? 'services' : 'products';
    const counts = await this.connection
      .collection(refCollectionName)
      .aggregate([
        { $match: { isArchived: { $ne: true } } },
        { $group: { _id: '$categoryId', count: { $sum: 1 } } },
      ])
      .toArray();

    const countMap = new Map<string, number>();
    for (const entry of counts) {
      if (entry._id) {
        countMap.set(entry._id.toString(), entry.count as number);
      }
    }

    return categories.map((cat) => ({
      id: toId(cat),
      name: cat.name,
      slug: cat.slug,
      description: cat.description,
      isActive: cat.isActive,
      itemCount: countMap.get(toId(cat)) ?? 0,
      createdAt: cat.createdAt?.toISOString?.() ?? new Date().toISOString(),
      updatedAt: cat.updatedAt?.toISOString?.() ?? new Date().toISOString(),
    }));
  }

  async create(dto: CreateCategoryDto, actor: RequestUser, ipAddress?: string) {
    const type = dto.type ?? CategoryType.PRODUCT;
    const model = this.getModel(type);
    const slug = slugify(dto.name);
    if (!slug) {
      throw new BadRequestException('Category name must contain alphanumeric characters');
    }

    const created = await model.create({
      name: dto.name.trim(),
      slug,
      description: dto.description?.trim() || undefined,
      isActive: dto.isActive ?? true,
    });

    await this.auditService.log({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'CATEGORY_CREATED',
      entityType: type === CategoryType.SERVICE ? 'ServiceCategory' : 'ProductCategory',
      entityId: created._id.toString(),
      metadata: { name: created.name, type },
      ipAddress,
    });

    return {
      id: toId(created),
      name: created.name,
      slug: created.slug,
      description: created.description,
      isActive: created.isActive,
      itemCount: 0,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  async update(id: string, dto: UpdateCategoryDto, actor: RequestUser, ipAddress?: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid category ID');
    }
    const type = dto.type ?? CategoryType.PRODUCT;
    const model = this.getModel(type);

    const cat = await model.findById(id).exec();
    if (!cat) {
      throw new NotFoundException('Category not found');
    }

    if (dto.name !== undefined) {
      const slug = slugify(dto.name);
      if (!slug) {
        throw new BadRequestException('Category name must contain alphanumeric characters');
      }
      cat.name = dto.name.trim();
      cat.slug = slug;
    }
    if (dto.description !== undefined) {
      cat.description = dto.description.trim() || undefined;
    }
    if (dto.isActive !== undefined) {
      cat.isActive = dto.isActive;
    }

    await cat.save();

    await this.auditService.log({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'CATEGORY_UPDATED',
      entityType: type === CategoryType.SERVICE ? 'ServiceCategory' : 'ProductCategory',
      entityId: cat._id.toString(),
      metadata: { updatedFields: Object.keys(dto), type },
      ipAddress,
    });

    const refCollectionName = type === CategoryType.SERVICE ? 'services' : 'products';
    const itemCount = await this.connection
      .collection(refCollectionName)
      .countDocuments({ categoryId: cat._id, isArchived: { $ne: true } });

    return {
      id: toId(cat),
      name: cat.name,
      slug: cat.slug,
      description: cat.description,
      isActive: cat.isActive,
      itemCount,
      createdAt: cat.createdAt.toISOString(),
      updatedAt: cat.updatedAt.toISOString(),
    };
  }

  async remove(id: string, type: CategoryType, actor: RequestUser, ipAddress?: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid category ID');
    }
    const model = this.getModel(type);
    const cat = await model.findById(id).exec();
    if (!cat) {
      throw new NotFoundException('Category not found');
    }

    const refCollectionName = type === CategoryType.SERVICE ? 'services' : 'products';
    const activeCount = await this.connection
      .collection(refCollectionName)
      .countDocuments({ categoryId: cat._id, isArchived: { $ne: true } });

    if (activeCount > 0) {
      throw new ConflictException({
        code: 'CATEGORY_IN_USE',
        message: `Cannot delete "${cat.name}" because it is used by ${activeCount} active ${
          type === CategoryType.SERVICE ? 'service(s)' : 'product(s)'
        }. Reassign or archive them first.`,
        details: { activeCount },
      });
    }

    await model.deleteOne({ _id: cat._id }).exec();

    await this.auditService.log({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'CATEGORY_DELETED',
      entityType: type === CategoryType.SERVICE ? 'ServiceCategory' : 'ProductCategory',
      entityId: id,
      metadata: { name: cat.name, type },
      ipAddress,
    });

    return { deleted: true, id };
  }

  async ensureExists(id: string, type: CategoryType): Promise<ProductCategoryDocument | ServiceCategoryDocument> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid category ID');
    }
    const cat = await this.getModel(type).findById(id).exec();
    if (!cat) {
      throw new NotFoundException(
        `${type === CategoryType.SERVICE ? 'Service' : 'Product'} category not found`,
      );
    }
    return cat;
  }
}
