import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { ItemTaxConfigSubdoc } from '../../products/schemas/product.schema';

export type ServiceDocument = HydratedDocument<Service>;

@Schema({ collection: 'services', timestamps: true })
export class Service {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ trim: true })
  description?: string;

  @Prop({ type: Types.ObjectId, ref: 'ServiceCategory', required: true, index: true })
  categoryId: Types.ObjectId;

  @Prop({ required: true, min: 0 })
  pricePaise: number;

  @Prop({ required: true, default: 30, min: 1 })
  durationMinutes: number;

  @Prop({ type: ItemTaxConfigSubdoc, default: () => ({ taxable: false, ratePercent: 0 }) })
  taxConfig: ItemTaxConfigSubdoc;

  @Prop({ default: true, index: true })
  isActive: boolean;

  @Prop({ default: false, index: true })
  isArchived: boolean;

  createdAt: Date;
  updatedAt: Date;
}

export const ServiceSchema = SchemaFactory.createForClass(Service);
ServiceSchema.index({ name: 1 });
ServiceSchema.index({ isArchived: 1, isActive: 1, categoryId: 1 });
