import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import {
  DEFAULT_EMPLOYEE_PERMISSIONS,
  Permission,
  TaxPricingMode,
  getIndianFinancialYear,
} from '@barber-pos/shared';

export type ShopSettingsDocument = HydratedDocument<ShopSettings>;

@Schema({ _id: false })
export class InvoiceConfigSubdoc {
  @Prop({ default: 'INV', trim: true, uppercase: true })
  prefix: string;

  @Prop({ default: () => getIndianFinancialYear(), trim: true })
  financialYear: string;

  @Prop({ default: 1, min: 1 })
  startingNumber: number;

  @Prop({ default: 'Thank you for visiting! See you again.', trim: true })
  footerMessage: string;

  @Prop({ default: true })
  showGstin: boolean;
}

@Schema({ _id: false })
export class TaxConfigSubdoc {
  @Prop({ default: false })
  enabled: boolean;

  @Prop({ default: 0, min: 0, max: 100 })
  defaultRatePercent: number;

  @Prop({ type: String, enum: Object.values(TaxPricingMode), default: TaxPricingMode.INCLUSIVE })
  pricingMode: TaxPricingMode;

  @Prop({ default: 'GST', trim: true })
  label: string;
}

@Schema({ _id: false })
export class DiscountConfigSubdoc {
  @Prop({ default: true })
  enabled: boolean;

  @Prop({ default: 10, min: 0, max: 100 })
  maxEmployeeDiscountPercent: number;
}

@Schema({ _id: false })
export class BusinessConfigSubdoc {
  @Prop({ default: true })
  enableServices: boolean;

  @Prop({ default: true })
  enableProducts: boolean;

  @Prop({ default: 5, min: 0 })
  defaultLowStockThreshold: number;

  @Prop({ default: false })
  allowNegativeStock: boolean;
}

@Schema({ collection: 'shop_settings', timestamps: true })
export class ShopSettings {
  @Prop({ default: 'DEFAULT', unique: true, immutable: true })
  key: string;

  @Prop({ required: true, default: 'My Barber Shop', trim: true })
  shopName: string;

  @Prop({ trim: true })
  logoUrl?: string;

  @Prop({ trim: true })
  phone?: string;

  @Prop({ trim: true, lowercase: true })
  email?: string;

  @Prop({ trim: true })
  address?: string;

  @Prop({ trim: true, uppercase: true })
  gstin?: string;

  @Prop({ default: 'INR', immutable: true })
  currency: 'INR';

  @Prop({ default: 'Asia/Kolkata', immutable: true })
  timezone: 'Asia/Kolkata';

  @Prop({ type: InvoiceConfigSubdoc, default: () => ({}) })
  invoice: InvoiceConfigSubdoc;

  @Prop({ type: TaxConfigSubdoc, default: () => ({}) })
  tax: TaxConfigSubdoc;

  @Prop({ type: DiscountConfigSubdoc, default: () => ({}) })
  discounts: DiscountConfigSubdoc;

  @Prop({ type: BusinessConfigSubdoc, default: () => ({}) })
  business: BusinessConfigSubdoc;

  @Prop({
    type: [String],
    enum: Object.values(Permission),
    default: () => [...DEFAULT_EMPLOYEE_PERMISSIONS],
  })
  defaultEmployeePermissions: Permission[];

  updatedAt: Date;
}

export const ShopSettingsSchema = SchemaFactory.createForClass(ShopSettings);
