import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type ProductCategoryDocument = HydratedDocument<ProductCategory>;
export type ServiceCategoryDocument = HydratedDocument<ServiceCategory>;

@Schema({ collection: 'product_categories', timestamps: true })
export class ProductCategory {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  slug: string;

  @Prop({ trim: true })
  description?: string;

  @Prop({ default: true, index: true })
  isActive: boolean;

  createdAt: Date;
  updatedAt: Date;
}

export const ProductCategorySchema = SchemaFactory.createForClass(ProductCategory);

@Schema({ collection: 'service_categories', timestamps: true })
export class ServiceCategory {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  slug: string;

  @Prop({ trim: true })
  description?: string;

  @Prop({ default: true, index: true })
  isActive: boolean;

  createdAt: Date;
  updatedAt: Date;
}

export const ServiceCategorySchema = SchemaFactory.createForClass(ServiceCategory);
