import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { PurchasePaymentStatus, PurchaseStatus } from '@barber-pos/shared';

export type PurchaseDocument = HydratedDocument<Purchase>;

@Schema({ _id: false })
export class PurchaseItemSubdoc {
  @Prop({ type: Types.ObjectId, ref: 'Product', required: true })
  productId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  productNameSnapshot: string;

  @Prop({ trim: true })
  skuSnapshot?: string;

  @Prop({ required: true, min: 1 })
  quantity: number;

  @Prop({ required: true, min: 0 })
  unitCostPaise: number;

  @Prop({ required: true, min: 0 })
  totalCostPaise: number;
}

@Schema({ collection: 'purchases', timestamps: true })
export class Purchase {
  @Prop({ type: Types.ObjectId, ref: 'Supplier', required: true, index: true })
  supplierId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  supplierNameSnapshot: string;

  @Prop({ type: Date, required: true, index: true })
  purchaseDate: Date;

  @Prop({ trim: true })
  invoiceReference?: string;

  @Prop({
    type: String,
    enum: Object.values(PurchaseStatus),
    default: PurchaseStatus.DRAFT,
    index: true,
  })
  status: PurchaseStatus;

  @Prop({
    type: String,
    enum: Object.values(PurchasePaymentStatus),
    default: PurchasePaymentStatus.UNPAID,
  })
  paymentStatus: PurchasePaymentStatus;

  @Prop({ type: [PurchaseItemSubdoc], required: true })
  items: PurchaseItemSubdoc[];

  @Prop({ required: true, min: 0 })
  totalCostPaise: number;

  @Prop({ type: Date })
  receivedAt?: Date;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  receivedBy?: Types.ObjectId;

  @Prop({ trim: true })
  notes?: string;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  createdBy: Types.ObjectId;

  createdAt: Date;
  updatedAt: Date;
}

export const PurchaseSchema = SchemaFactory.createForClass(Purchase);
PurchaseSchema.index({ purchaseDate: -1 });
