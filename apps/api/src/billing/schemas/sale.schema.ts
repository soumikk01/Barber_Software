import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import {
  PaymentMethod,
  SaleItemType,
  SalePaymentMethod,
  SalePaymentStatus,
  SaleStatus,
  SaleType,
  TaxPricingMode,
} from '@barber-pos/shared';

export type SaleDocument = HydratedDocument<Sale>;

@Schema({ _id: false })
export class SaleItemSnapshotSubdoc {
  @Prop({ type: String, enum: Object.values(SaleItemType), required: true })
  itemType: SaleItemType;

  @Prop({ type: Types.ObjectId, required: true })
  itemId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ trim: true })
  sku?: string;

  @Prop({ trim: true })
  barcode?: string;

  @Prop({ required: true, min: 1 })
  quantity: number;

  @Prop({ required: true, min: 0 })
  unitPricePaise: number;

  @Prop({ required: true, default: 0, min: 0 })
  costPricePaise: number;

  @Prop({ required: true, default: 0, min: 0 })
  discountPaise: number;

  @Prop({ required: true, default: 0, min: 0 })
  taxRatePercent: number;

  @Prop({ type: String, enum: Object.values(TaxPricingMode), default: TaxPricingMode.INCLUSIVE })
  taxMode: TaxPricingMode;

  @Prop({ required: true, default: 0, min: 0 })
  taxPaise: number;

  @Prop({ required: true, min: 0 })
  lineSubtotalPaise: number;

  @Prop({ required: true, min: 0 })
  lineTotalPaise: number;
}

@Schema({ _id: false })
export class SalePaymentSummarySubdoc {
  @Prop({ type: String, enum: Object.values(PaymentMethod), required: true })
  method: PaymentMethod;

  @Prop({ required: true, min: 1 })
  amountPaise: number;

  @Prop({ trim: true })
  reference?: string;
}

@Schema({ _id: false })
export class SaleCustomerSnapshotSubdoc {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ trim: true })
  phone?: string;
}

@Schema({ _id: false })
export class SaleEmployeeSnapshotSubdoc {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ trim: true })
  employeeCode?: string;
}

@Schema({ _id: false })
export class SaleCancellationSubdoc {
  @Prop({ required: true, trim: true })
  reason: string;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  cancelledBy: Types.ObjectId;

  @Prop({ required: true, trim: true })
  cancelledByName: string;

  @Prop({ type: Date, required: true })
  cancelledAt: Date;
}

@Schema({ collection: 'sales', timestamps: true })
export class Sale {
  @Prop({ required: true, unique: true, trim: true })
  invoiceNumber: string;

  @Prop({ unique: true, sparse: true, trim: true })
  idempotencyKey?: string;

  @Prop({ type: String, enum: Object.values(SaleType), required: true, index: true })
  saleType: SaleType;

  @Prop({ type: Types.ObjectId, ref: 'Customer', index: true })
  customerId?: Types.ObjectId;

  @Prop({ type: SaleCustomerSnapshotSubdoc })
  customerSnapshot?: SaleCustomerSnapshotSubdoc;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  employeeId: Types.ObjectId;

  @Prop({ type: SaleEmployeeSnapshotSubdoc, required: true })
  employeeSnapshot: SaleEmployeeSnapshotSubdoc;

  @Prop({ type: [SaleItemSnapshotSubdoc], required: true })
  items: SaleItemSnapshotSubdoc[];

  @Prop({ required: true, min: 0 })
  subtotalPaise: number;

  @Prop({ required: true, default: 0, min: 0 })
  discountPaise: number;

  @Prop({ required: true, default: 0, min: 0 })
  taxPaise: number;

  @Prop({ required: true, min: 0 })
  grandTotalPaise: number;

  @Prop({ required: true, default: 0, min: 0 })
  paidPaise: number;

  @Prop({ type: [SalePaymentSummarySubdoc], default: [] })
  paymentSummary: SalePaymentSummarySubdoc[];

  @Prop({ type: String, enum: Object.values(SalePaymentMethod), required: true, index: true })
  primaryPaymentMethod: SalePaymentMethod;

  @Prop({ type: String, enum: Object.values(SalePaymentStatus), required: true, index: true })
  paymentStatus: SalePaymentStatus;

  @Prop({
    type: String,
    enum: Object.values(SaleStatus),
    default: SaleStatus.COMPLETED,
    index: true,
  })
  status: SaleStatus;

  @Prop({ trim: true })
  notes?: string;

  @Prop({ type: SaleCancellationSubdoc })
  cancellation?: SaleCancellationSubdoc;

  createdAt: Date;
  updatedAt: Date;
}

export const SaleSchema = SchemaFactory.createForClass(Sale);
SaleSchema.index({ createdAt: -1 });
SaleSchema.index({ status: 1, createdAt: -1 });
SaleSchema.index({ employeeId: 1, status: 1, createdAt: -1 });

SaleSchema.pre('validate', function (next) {
  if (this.idempotencyKey === '') this.idempotencyKey = undefined;
  next();
});
