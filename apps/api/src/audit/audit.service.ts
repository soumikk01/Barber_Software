import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, FilterQuery, Model, Types } from 'mongoose';
import { Role } from '@barber-pos/shared';
import { AuditLog, AuditLogDocument } from './schemas/audit-log.schema';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { escapeRegex, toId } from '../common/utils/helpers';
import { paginatedResponse } from '../common/interceptors/transform.interceptor';

export interface CreateAuditInput {
  actorId: string;
  actorName: string;
  actorRole: Role;
  action: string;
  entityType: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @InjectModel(AuditLog.name) private readonly auditModel: Model<AuditLogDocument>,
  ) {}

  async log(input: CreateAuditInput, session?: ClientSession): Promise<void> {
    try {
      const payload = {
        actorId: new Types.ObjectId(input.actorId),
        actorName: input.actorName,
        actorRole: input.actorRole,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        metadata: input.metadata,
        ipAddress: input.ipAddress,
      };

      if (session) {
        await this.auditModel.create([payload], { session });
      } else {
        await this.auditModel.create(payload);
      }
    } catch (err) {
      // If inside a transaction, let caller abort consistently.
      if (session) {
        throw err;
      }
      this.logger.warn(`Failed to persist audit log (${input.action}): ${(err as Error).message}`);
    }
  }

  async findAll(
    query: PaginationQueryDto & {
      entityType?: string;
      action?: string;
      actorId?: string;
      from?: string;
      to?: string;
    },
  ) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const filter: FilterQuery<AuditLogDocument> = {};

    if (query.entityType) {
      filter.entityType = query.entityType;
    }
    if (query.action) {
      filter.action = { $regex: escapeRegex(query.action), $options: 'i' };
    }
    if (query.actorId && Types.ObjectId.isValid(query.actorId)) {
      filter.actorId = new Types.ObjectId(query.actorId);
    }
    if (query.search) {
      const rx = { $regex: escapeRegex(query.search), $options: 'i' };
      filter.$or = [{ action: rx }, { actorName: rx }, { entityType: rx }, { entityId: rx }];
    }
    if (query.from || query.to) {
      const range: Record<string, Date> = {};
      if (query.from) range.$gte = new Date(query.from);
      if (query.to) range.$lte = new Date(query.to);
      filter.createdAt = range;
    }

    const [items, total] = await Promise.all([
      this.auditModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.auditModel.countDocuments(filter),
    ]);

    const mapped = items.map((doc) => ({
      id: toId(doc),
      actorId: toId(doc.actorId),
      actorName: doc.actorName,
      actorRole: doc.actorRole,
      action: doc.action,
      entityType: doc.entityType,
      entityId: doc.entityId,
      metadata: doc.metadata,
      ipAddress: doc.ipAddress,
      createdAt: doc.createdAt?.toISOString?.() ?? new Date().toISOString(),
    }));

    return paginatedResponse(mapped, total, page, limit);
  }
}
