import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { TaxPricingMode } from '@barber-pos/shared';

export type ProductDocument = HydratedDocument<Product>;

@Schema({ _id: false })
export class ItemTaxConfigSubdoc {
  @Prop({ default: false })
  taxable: boolean;

  @Prop({ default: 0, min: 0, max: 100 })
  ratePercent: number;

  @Prop({ type: String, enum: Object.values(TaxPricingMode) })
  pricingMode?: TaxPricingMode;
}

@Schema({ collection: 'products', timestamps: true })
export class Product {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ trim: true })
  description?: string;

  @Prop({ trim: true })
  imageUrl?: string;

  @Prop({ required: true, unique: true, uppercase: true, trim: true })
  sku: string;

  @Prop({ unique: true, sparse: true, trim: true })
  barcode?: string;

  @Prop({ type: Types.ObjectId, ref: 'ProductCategory', required: true, index: true })
  categoryId: Types.ObjectId;

  @Prop({ required: true, min: 0 })
  purchasePricePaise: number;

  @Prop({ required: true, min: 0 })
  sellingPricePaise: number;

  @Prop({ required: true, default: 0 })
  currentStock: number;

  @Prop({ required: true, default: 5, min: 0 })
  lowStockThreshold: number;

  @Prop({ required: true, default: 'pcs', trim: true })
  unit: string;

  @Prop({ type: ItemTaxConfigSubdoc, default: () => ({ taxable: false, ratePercent: 0 }) })
  taxConfig: ItemTaxConfigSubdoc;

  @Prop({ default: true, index: true })
  isActive: boolean;

  @Prop({ default: false, index: true })
  isArchived: boolean;

  createdAt: Date;
  updatedAt: Date;
}

export const ProductSchema = SchemaFactory.createForClass(Product);
ProductSchema.index({ name: 1 });
ProductSchema.index({ currentStock: 1, lowStockThreshold: 1 });
ProductSchema.index({ isArchived: 1, isActive: 1, categoryId: 1 });

ProductSchema.pre('validate', function (next) {
  if (this.barcode === '') this.barcode = undefined;
  next();
});
