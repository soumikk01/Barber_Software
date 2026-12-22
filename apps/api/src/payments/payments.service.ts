import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
import {
  PaymentMethod,
  PaymentType,
  RecordPaymentStatus,
  SalePaymentStatus,
  parseIstDateString,
} from '@barber-pos/shared';
import { Payment, PaymentDocument } from './schemas/payment.schema';
import { Sale, SaleDocument } from '../billing/schemas/sale.schema';
import { AuditService } from '../audit/audit.service';
import { RequestUser } from '../common/decorators/current-user.decorator';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { escapeRegex, normalizeOptionalString, toId } from '../common/utils/helpers';
import { paginatedResponse } from '../common/interceptors/transform.interceptor';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsMongoId, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class CreatePaymentDto {
  @ApiProperty()
  @IsMongoId()
  saleId: string;

  @ApiProperty({ enum: PaymentMethod })
  @IsEnum(PaymentMethod)
  method: PaymentMethod;

  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  amountPaise: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class RefundPaymentDto {
  @ApiProperty({ example: 'Customer refund approved' })
  @IsString()
  @IsNotEmpty()
  reason: string;
}

export class ListPaymentsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: PaymentMethod })
  @IsOptional()
  @IsEnum(PaymentMethod)
  method?: PaymentMethod;

  @ApiPropertyOptional({ enum: PaymentType })
  @IsOptional()
  @IsEnum(PaymentType)
  type?: PaymentType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  to?: string;
}

@Injectable()
export class PaymentsService {
  constructor(
    @InjectModel(Payment.name) private readonly paymentModel: Model<PaymentDocument>,
    @InjectModel(Sale.name) private readonly saleModel: Model<SaleDocument>,
    private readonly auditService: AuditService,
  ) {}

  async findAll(query: ListPaymentsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const filter: FilterQuery<PaymentDocument> = {};

    if (query.method) filter.method = query.method;
    if (query.type) filter.type = query.type;
    if (query.search) {
      const rx = { $regex: escapeRegex(query.search.trim()), $options: 'i' };
      filter.$or = [{ invoiceNumber: rx }, { reference: rx }, { receivedByName: rx }];
    }
    if (query.from || query.to) {
      const range: Record<string, Date> = {};
      if (query.from) range.$gte = parseIstDateString(query.from, false);
      if (query.to) range.$lte = parseIstDateString(query.to, true);
      filter.createdAt = range;
    }

    const [docs, total] = await Promise.all([
      this.paymentModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.paymentModel.countDocuments(filter),
    ]);

    return paginatedResponse(
      docs.map((p) => this.toResponse(p)),
      total,
      page,
      limit,
    );
  }

  async createPayment(dto: CreatePaymentDto, actor: RequestUser, ipAddress?: string) {
    const sale = await this.saleModel.findById(dto.saleId).exec();
    if (!sale) {
      throw new NotFoundException('Invoice not found');
    }

    const payment = await this.paymentModel.create({
      saleId: sale._id,
      invoiceNumber: sale.invoiceNumber,
      type: PaymentType.PAYMENT,
      method: dto.method,
      amountPaise: dto.amountPaise,
      reference: normalizeOptionalString(dto.reference),
      status: RecordPaymentStatus.COMPLETED,
      receivedBy: new Types.ObjectId(actor.id),
      receivedByName: actor.fullName,
      notes: normalizeOptionalString(dto.notes),
    });

    sale.paidPaise += dto.amountPaise;
    if (sale.paidPaise >= sale.grandTotalPaise) {
      sale.paymentStatus = SalePaymentStatus.PAID;
    }
    await sale.save();

    await this.auditService.log({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'PAYMENT_RECORDED',
      entityType: 'Payment',
      entityId: payment._id.toString(),
      metadata: {
        invoiceNumber: sale.invoiceNumber,
        method: dto.method,
        amountPaise: dto.amountPaise,
      },
      ipAddress,
    });

    return this.toResponse(payment);
  }

  async refundPayment(id: string, dto: RefundPaymentDto, actor: RequestUser, ipAddress?: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid payment ID');
    }
    const original = await this.paymentModel.findById(id).lean();
    if (!original) {
      throw new NotFoundException('Payment not found');
    }
    if (original.type === PaymentType.REFUND) {
      throw new BadRequestException('Cannot refund a refund record');
    }

    const alreadyRefunded = await this.paymentModel
      .exists({ refundedPaymentId: original._id })
      .exec();
    if (alreadyRefunded) {
      throw new ConflictException('This payment has already been refunded');
    }

    const refund = await this.paymentModel.create({
      saleId: original.saleId,
      invoiceNumber: original.invoiceNumber,
      type: PaymentType.REFUND,
      method: original.method,
      amountPaise: original.amountPaise,
      reference: `REF-${original.invoiceNumber}`,
      status: RecordPaymentStatus.COMPLETED,
      receivedBy: new Types.ObjectId(actor.id),
      receivedByName: actor.fullName,
      notes: dto.reason.trim(),
      refundedPaymentId: original._id,
    });

    await this.auditService.log({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'PAYMENT_REFUNDED',
      entityType: 'Payment',
      entityId: refund._id.toString(),
      metadata: {
        originalPaymentId: id,
        invoiceNumber: original.invoiceNumber,
        amountPaise: original.amountPaise,
        reason: dto.reason.trim(),
      },
      ipAddress,
    });

    return this.toResponse(refund);
  }

  toResponse(p: PaymentDocument | (Payment & { _id?: unknown })) {
    return {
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
      refundedPaymentId: p.refundedPaymentId ? toId(p.refundedPaymentId) : undefined,
      createdAt: p.createdAt?.toISOString?.() ?? new Date().toISOString(),
    };
  }
}
