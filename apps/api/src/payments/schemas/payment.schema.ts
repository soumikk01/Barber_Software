import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { PaymentMethod, PaymentType, RecordPaymentStatus } from '@barber-pos/shared';

export type PaymentDocument = HydratedDocument<Payment>;

@Schema({ collection: 'payments', timestamps: { createdAt: true, updatedAt: false } })
export class Payment {
  @Prop({ type: Types.ObjectId, ref: 'Sale', required: true, index: true })
  saleId: Types.ObjectId;

  @Prop({ required: true, trim: true, index: true })
  invoiceNumber: string;

  @Prop({
    type: String,
    enum: Object.values(PaymentType),
    default: PaymentType.PAYMENT,
    index: true,
  })
  type: PaymentType;

  @Prop({ type: String, enum: Object.values(PaymentMethod), required: true, index: true })
  method: PaymentMethod;

  @Prop({ required: true, min: 1 })
  amountPaise: number;

  @Prop({ trim: true })
  reference?: string;

  @Prop({
    type: String,
    enum: Object.values(RecordPaymentStatus),
    default: RecordPaymentStatus.COMPLETED,
  })
  status: RecordPaymentStatus;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  receivedBy: Types.ObjectId;

  @Prop({ required: true, trim: true })
  receivedByName: string;

  @Prop({ trim: true })
  notes?: string;

  @Prop({ type: Types.ObjectId, ref: 'Payment' })
  refundedPaymentId?: Types.ObjectId;

  createdAt: Date;
}

export const PaymentSchema = SchemaFactory.createForClass(Payment);
PaymentSchema.index({ createdAt: -1 });
PaymentSchema.index({ type: 1, method: 1, createdAt: -1 });
