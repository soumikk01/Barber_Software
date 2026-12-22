import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { StockMovementType, StockReferenceType } from '@barber-pos/shared';

export type StockMovementDocument = HydratedDocument<StockMovement>;

@Schema({ collection: 'stock_movements', timestamps: { createdAt: true, updatedAt: false } })
export class StockMovement {
  @Prop({ type: Types.ObjectId, ref: 'Product', required: true, index: true })
  productId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  productNameSnapshot: string;

  @Prop({ required: true, trim: true })
  skuSnapshot: string;

  @Prop({ type: String, enum: Object.values(StockMovementType), required: true, index: true })
  type: StockMovementType;

  @Prop({ required: true })
  previousStock: number;

  @Prop({ required: true })
  quantityChanged: number;

  @Prop({ required: true })
  newStock: number;

  @Prop({ required: true, trim: true })
  reason: string;

  @Prop({ type: String, enum: Object.values(StockReferenceType), required: true })
  referenceType: StockReferenceType;

  @Prop({ trim: true })
  referenceId?: string;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  performedBy: Types.ObjectId;

  @Prop({ required: true, trim: true })
  performedByName: string;

  createdAt: Date;
}

export const StockMovementSchema = SchemaFactory.createForClass(StockMovement);
StockMovementSchema.index({ productId: 1, createdAt: -1 });
StockMovementSchema.index({ createdAt: -1 });
