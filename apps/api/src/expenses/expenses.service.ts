import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
import { paiseToRupees, parseIstDateString } from '@barber-pos/shared';
import { Expense, ExpenseDocument } from './schemas/expense.schema';
import { AuditService } from '../audit/audit.service';
import { RequestUser } from '../common/decorators/current-user.decorator';
import { buildCsv, escapeRegex, normalizeOptionalString, toId } from '../common/utils/helpers';
import { paginatedResponse } from '../common/interceptors/transform.interceptor';
import {
  CreateExpenseDto,
  ListExpensesQueryDto,
  UpdateExpenseDto,
} from './dto/expense.dto';

@Injectable()
export class ExpensesService {
  constructor(
    @InjectModel(Expense.name) private readonly expenseModel: Model<ExpenseDocument>,
    private readonly auditService: AuditService,
  ) {}

  private buildFilter(query: ListExpensesQueryDto): FilterQuery<ExpenseDocument> {
    const filter: FilterQuery<ExpenseDocument> = {};
    if (query.category) filter.category = query.category;
    if (query.search) {
      const rx = { $regex: escapeRegex(query.search.trim()), $options: 'i' };
      filter.$or = [{ title: rx }, { description: rx }];
    }
    if (query.from || query.to) {
      const range: Record<string, Date> = {};
      if (query.from) range.$gte = parseIstDateString(query.from, false);
      if (query.to) range.$lte = parseIstDateString(query.to, true);
      filter.expenseDate = range;
    }
    return filter;
  }

  async findAll(query: ListExpensesQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const filter = this.buildFilter(query);

    const [docs, total, sumAgg] = await Promise.all([
      this.expenseModel
        .find(filter)
        .sort({ expenseDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.expenseModel.countDocuments(filter),
      this.expenseModel.aggregate([
        { $match: filter },
        { $group: { _id: null, totalAmountPaise: { $sum: '$amountPaise' } } },
      ]),
    ]);

    const mapped = docs.map((e) => this.toResponse(e));
    const result = paginatedResponse(mapped, total, page, limit);
    return {
      ...result,
      meta: {
        ...result.meta,
        totalAmountPaise: (sumAgg[0]?.totalAmountPaise as number) ?? 0,
      },
    };
  }

  async exportCsv(query: ListExpensesQueryDto): Promise<string> {
    const filter = this.buildFilter(query);
    const docs = await this.expenseModel.find(filter).sort({ expenseDate: -1 }).lean();
    return buildCsv(
      ['Date', 'Title', 'Category', 'Amount (INR)', 'Payment Method', 'Recorded By', 'Description'],
      docs.map((e) => [
        new Date(e.expenseDate).toISOString().slice(0, 10),
        e.title,
        e.category,
        paiseToRupees(e.amountPaise).toFixed(2),
        e.paymentMethod,
        e.recordedByName,
        e.description ?? '',
      ]),
    );
  }

  async create(dto: CreateExpenseDto, actor: RequestUser, ipAddress?: string) {
    const created = await this.expenseModel.create({
      title: dto.title.trim(),
      category: dto.category,
      amountPaise: dto.amountPaise,
      paymentMethod: dto.paymentMethod,
      description: normalizeOptionalString(dto.description),
      expenseDate: dto.expenseDate ? new Date(dto.expenseDate) : new Date(),
      recordedBy: new Types.ObjectId(actor.id),
      recordedByName: actor.fullName,
    });

    await this.auditService.log({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'EXPENSE_CREATED',
      entityType: 'Expense',
      entityId: created._id.toString(),
      metadata: {
        title: created.title,
        category: created.category,
        amountPaise: created.amountPaise,
      },
      ipAddress,
    });

    return this.toResponse(created);
  }

  async update(id: string, dto: UpdateExpenseDto, actor: RequestUser, ipAddress?: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid expense ID');
    }
    const doc = await this.expenseModel.findById(id).exec();
    if (!doc) {
      throw new NotFoundException('Expense not found');
    }

    const previousAmountPaise = doc.amountPaise;

    if (dto.title !== undefined) doc.title = dto.title.trim();
    if (dto.category !== undefined) doc.category = dto.category;
    if (dto.amountPaise !== undefined) doc.amountPaise = dto.amountPaise;
    if (dto.paymentMethod !== undefined) doc.paymentMethod = dto.paymentMethod;
    if (dto.description !== undefined) doc.description = normalizeOptionalString(dto.description);
    if (dto.expenseDate !== undefined) doc.expenseDate = new Date(dto.expenseDate);
    doc.updatedBy = new Types.ObjectId(actor.id);

    await doc.save();

    await this.auditService.log({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'EXPENSE_UPDATED',
      entityType: 'Expense',
      entityId: id,
      metadata: {
        updatedFields: Object.keys(dto),
        previousAmountPaise,
        newAmountPaise: doc.amountPaise,
      },
      ipAddress,
    });

    return this.toResponse(doc);
  }

  async remove(id: string, actor: RequestUser, ipAddress?: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid expense ID');
    }
    const doc = await this.expenseModel.findById(id).exec();
    if (!doc) {
      throw new NotFoundException('Expense not found');
    }

    await this.expenseModel.deleteOne({ _id: doc._id }).exec();

    await this.auditService.log({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'EXPENSE_DELETED',
      entityType: 'Expense',
      entityId: id,
      metadata: { title: doc.title, amountPaise: doc.amountPaise, category: doc.category },
      ipAddress,
    });

    return { deleted: true, id };
  }

  toResponse(e: ExpenseDocument | (Expense & { _id?: unknown })) {
    return {
      id: toId(e),
      title: e.title,
      category: e.category,
      amountPaise: e.amountPaise,
      paymentMethod: e.paymentMethod,
      description: e.description,
      expenseDate: new Date(e.expenseDate).toISOString(),
      recordedBy: toId(e.recordedBy),
      recordedByName: e.recordedByName,
      createdAt: e.createdAt?.toISOString?.() ?? new Date().toISOString(),
      updatedAt: e.updatedAt?.toISOString?.() ?? new Date().toISOString(),
    };
  }
}
