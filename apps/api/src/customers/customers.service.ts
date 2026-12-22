import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { ClientSession, Connection, FilterQuery, Model, Types } from 'mongoose';
import {
  SaleItemType,
  SaleStatus,
  isValidNormalizedPhone,
  normalizePhone,
} from '@barber-pos/shared';
import { Customer, CustomerDocument } from './schemas/customer.schema';
import { AuditService } from '../audit/audit.service';
import { RequestUser } from '../common/decorators/current-user.decorator';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { escapeRegex, normalizeOptionalString, toId } from '../common/utils/helpers';
import { paginatedResponse } from '../common/interceptors/transform.interceptor';
import { CreateCustomerDto, UpdateCustomerDto } from './dto/customer.dto';

@Injectable()
export class CustomersService {
  constructor(
    @InjectModel(Customer.name) private readonly customerModel: Model<CustomerDocument>,
    @InjectConnection() private readonly connection: Connection,
    private readonly auditService: AuditService,
  ) {}

  async findAll(query: PaginationQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const filter: FilterQuery<CustomerDocument> = {};

    if (query.search) {
      const term = query.search.trim();
      const rx = { $regex: escapeRegex(term), $options: 'i' };
      const normalized = normalizePhone(term);
      const orClauses: FilterQuery<CustomerDocument>[] = [{ name: rx }, { phone: rx }, { email: rx }];
      if (normalized) {
        orClauses.push({ phone: { $regex: escapeRegex(normalized), $options: 'i' } });
      }
      filter.$or = orClauses;
    }

    const allowedSorts: Record<string, string> = {
      name: 'name',
      totalSpentPaise: 'totalSpentPaise',
      totalVisits: 'totalVisits',
      lastVisitAt: 'lastVisitAt',
      createdAt: 'createdAt',
    };
    const sortField = allowedSorts[query.sortBy ?? ''] ?? 'createdAt';
    const sortDir = query.sortOrder === 'asc' ? 1 : -1;

    const [docs, total] = await Promise.all([
      this.customerModel
        .find(filter)
        .sort({ [sortField]: sortDir })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.customerModel.countDocuments(filter),
    ]);

    return paginatedResponse(
      docs.map((c) => this.toResponse(c)),
      total,
      page,
      limit,
    );
  }

  async create(dto: CreateCustomerDto, actor: RequestUser, ipAddress?: string) {
    const rawPhone = normalizeOptionalString(dto.phone);
    let phone: string | undefined;
    if (rawPhone) {
      phone = normalizePhone(rawPhone);
      if (!isValidNormalizedPhone(phone)) {
        throw new BadRequestException('Please provide a valid phone number');
      }
    }

    const created = await this.customerModel.create({
      name: dto.name.trim(),
      phone,
      email: normalizeOptionalString(dto.email)?.toLowerCase(),
      address: normalizeOptionalString(dto.address),
      notes: normalizeOptionalString(dto.notes),
      isWalkIn: dto.isWalkIn ?? !phone,
      totalVisits: 0,
      totalSpentPaise: 0,
    });

    await this.auditService.log({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'CUSTOMER_CREATED',
      entityType: 'Customer',
      entityId: created._id.toString(),
      metadata: { name: created.name, phone: created.phone },
      ipAddress,
    });

    return this.toResponse(created);
  }

  async findOne(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid customer ID');
    }
    const customer = await this.customerModel.findById(id).lean();
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }
    return this.toResponse(customer);
  }

  async update(id: string, dto: UpdateCustomerDto, actor: RequestUser, ipAddress?: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid customer ID');
    }
    const customer = await this.customerModel.findById(id).exec();
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }

    if (dto.name !== undefined) customer.name = dto.name.trim();
    if (dto.phone !== undefined) {
      const rawPhone = normalizeOptionalString(dto.phone);
      if (rawPhone) {
        const normalized = normalizePhone(rawPhone);
        if (!isValidNormalizedPhone(normalized)) {
          throw new BadRequestException('Please provide a valid phone number');
        }
        customer.phone = normalized;
        customer.isWalkIn = false;
      } else {
        customer.phone = undefined;
      }
    }
    if (dto.email !== undefined) customer.email = normalizeOptionalString(dto.email)?.toLowerCase();
    if (dto.address !== undefined) customer.address = normalizeOptionalString(dto.address);
    if (dto.notes !== undefined) customer.notes = normalizeOptionalString(dto.notes);

    await customer.save();

    await this.auditService.log({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'CUSTOMER_UPDATED',
      entityType: 'Customer',
      entityId: customer._id.toString(),
      metadata: { updatedFields: Object.keys(dto) },
      ipAddress,
    });

    return this.toResponse(customer);
  }

  async getHistory(id: string, query: PaginationQueryDto) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid customer ID');
    }
    const customer = await this.customerModel.findById(id).lean();
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const customerObjId = new Types.ObjectId(id);
    const salesCol = this.connection.collection('sales');

    const [bills, totalBills, serviceAgg, productAgg] = await Promise.all([
      salesCol
        .find({ customerId: customerObjId })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray(),
      salesCol.countDocuments({ customerId: customerObjId }),
      salesCol
        .aggregate([
          { $match: { customerId: customerObjId, status: SaleStatus.COMPLETED } },
          { $unwind: '$items' },
          { $match: { 'items.itemType': SaleItemType.SERVICE } },
          {
            $group: {
              _id: '$items.itemId',
              name: { $first: '$items.name' },
              count: { $sum: '$items.quantity' },
              totalSpentPaise: { $sum: '$items.lineTotalPaise' },
              lastDate: { $max: '$createdAt' },
            },
          },
          { $sort: { count: -1 } },
        ])
        .toArray(),
      salesCol
        .aggregate([
          { $match: { customerId: customerObjId, status: SaleStatus.COMPLETED } },
          { $unwind: '$items' },
          { $match: { 'items.itemType': SaleItemType.PRODUCT } },
          {
            $group: {
              _id: '$items.itemId',
              name: { $first: '$items.name' },
              quantity: { $sum: '$items.quantity' },
              totalSpentPaise: { $sum: '$items.lineTotalPaise' },
              lastDate: { $max: '$createdAt' },
            },
          },
          { $sort: { quantity: -1 } },
        ])
        .toArray(),
    ]);

    return {
      customer: this.toResponse(customer),
      bills: bills.map((b) => ({
        id: toId(b),
        invoiceNumber: b.invoiceNumber,
        saleType: b.saleType,
        grandTotalPaise: b.grandTotalPaise,
        primaryPaymentMethod: b.primaryPaymentMethod,
        status: b.status,
        itemCount: Array.isArray(b.items) ? b.items.length : 0,
        employeeName: (b.employeeSnapshot as { name?: string } | undefined)?.name ?? '',
        createdAt: b.createdAt,
      })),
      meta: {
        page,
        limit,
        total: totalBills,
        totalPages: Math.max(1, Math.ceil(totalBills / Math.max(1, limit))),
      },
      previousServices: serviceAgg.map((s) => ({
        serviceId: toId(s._id),
        name: s.name as string,
        count: s.count as number,
        totalSpentPaise: s.totalSpentPaise as number,
        lastDate: s.lastDate,
      })),
      previousProducts: productAgg.map((p) => ({
        productId: toId(p._id),
        name: p.name as string,
        quantity: p.quantity as number,
        totalSpentPaise: p.totalSpentPaise as number,
        lastDate: p.lastDate,
      })),
    };
  }

  async recordVisit(
    customerId: string,
    amountPaise: number,
    visitDate: Date,
    session: ClientSession,
  ): Promise<void> {
    await this.customerModel
      .updateOne(
        { _id: new Types.ObjectId(customerId) },
        {
          $inc: { totalVisits: 1, totalSpentPaise: amountPaise },
          $set: { lastVisitAt: visitDate },
        },
        { session },
      )
      .exec();
  }

  async reverseVisit(
    customerId: string,
    amountPaise: number,
    session: ClientSession,
  ): Promise<void> {
    const doc = await this.customerModel.findById(customerId).session(session).exec();
    if (!doc) return;
    doc.totalVisits = Math.max(0, doc.totalVisits - 1);
    doc.totalSpentPaise = Math.max(0, doc.totalSpentPaise - amountPaise);
    await doc.save({ session });
  }

  toResponse(c: CustomerDocument | (Customer & { _id?: unknown })) {
    return {
      id: toId(c),
      name: c.name,
      phone: c.phone,
      email: c.email,
      address: c.address,
      notes: c.notes,
      isWalkIn: c.isWalkIn,
      totalVisits: c.totalVisits ?? 0,
      totalSpentPaise: c.totalSpentPaise ?? 0,
      lastVisitAt: c.lastVisitAt ? new Date(c.lastVisitAt).toISOString() : undefined,
      createdAt: c.createdAt?.toISOString?.() ?? new Date().toISOString(),
      updatedAt: c.updatedAt?.toISOString?.() ?? new Date().toISOString(),
    };
  }
}
