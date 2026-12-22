import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
import { Supplier, SupplierDocument } from './schemas/supplier.schema';
import { AuditService } from '../audit/audit.service';
import { RequestUser } from '../common/decorators/current-user.decorator';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { escapeRegex, normalizeOptionalString, toId } from '../common/utils/helpers';
import { paginatedResponse } from '../common/interceptors/transform.interceptor';
import { CreateSupplierDto, UpdateSupplierDto } from './dto/supplier.dto';

@Injectable()
export class SuppliersService {
  constructor(
    @InjectModel(Supplier.name) private readonly supplierModel: Model<SupplierDocument>,
    private readonly auditService: AuditService,
  ) {}

  async findAll(query: PaginationQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const filter: FilterQuery<SupplierDocument> = {};

    if (query.search) {
      const rx = { $regex: escapeRegex(query.search.trim()), $options: 'i' };
      filter.$or = [{ name: rx }, { phone: rx }, { email: rx }, { gstin: rx }];
    }

    const [docs, total] = await Promise.all([
      this.supplierModel
        .find(filter)
        .sort({ name: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.supplierModel.countDocuments(filter),
    ]);

    return paginatedResponse(
      docs.map((s) => this.toResponse(s)),
      total,
      page,
      limit,
    );
  }

  async create(dto: CreateSupplierDto, actor: RequestUser, ipAddress?: string) {
    const created = await this.supplierModel.create({
      name: dto.name.trim(),
      phone: normalizeOptionalString(dto.phone),
      email: normalizeOptionalString(dto.email)?.toLowerCase(),
      address: normalizeOptionalString(dto.address),
      gstin: normalizeOptionalString(dto.gstin)?.toUpperCase(),
      notes: normalizeOptionalString(dto.notes),
      isActive: true,
    });

    await this.auditService.log({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'SUPPLIER_CREATED',
      entityType: 'Supplier',
      entityId: created._id.toString(),
      metadata: { name: created.name },
      ipAddress,
    });

    return this.toResponse(created);
  }

  async findOne(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid supplier ID');
    }
    const doc = await this.supplierModel.findById(id).lean();
    if (!doc) {
      throw new NotFoundException('Supplier not found');
    }
    return this.toResponse(doc);
  }

  async update(id: string, dto: UpdateSupplierDto, actor: RequestUser, ipAddress?: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid supplier ID');
    }
    const doc = await this.supplierModel.findById(id).exec();
    if (!doc) {
      throw new NotFoundException('Supplier not found');
    }

    if (dto.name !== undefined) doc.name = dto.name.trim();
    if (dto.phone !== undefined) doc.phone = normalizeOptionalString(dto.phone);
    if (dto.email !== undefined) doc.email = normalizeOptionalString(dto.email)?.toLowerCase();
    if (dto.address !== undefined) doc.address = normalizeOptionalString(dto.address);
    if (dto.gstin !== undefined) doc.gstin = normalizeOptionalString(dto.gstin)?.toUpperCase();
    if (dto.notes !== undefined) doc.notes = normalizeOptionalString(dto.notes);
    if (dto.isActive !== undefined) doc.isActive = dto.isActive;

    await doc.save();

    await this.auditService.log({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'SUPPLIER_UPDATED',
      entityType: 'Supplier',
      entityId: id,
      metadata: { updatedFields: Object.keys(dto) },
      ipAddress,
    });

    return this.toResponse(doc);
  }

  toResponse(s: SupplierDocument | (Supplier & { _id?: unknown })) {
    return {
      id: toId(s),
      name: s.name,
      phone: s.phone,
      email: s.email,
      address: s.address,
      gstin: s.gstin,
      notes: s.notes,
      isActive: s.isActive,
      createdAt: s.createdAt?.toISOString?.() ?? new Date().toISOString(),
      updatedAt: s.updatedAt?.toISOString?.() ?? new Date().toISOString(),
    };
  }
}
