import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type CustomerDocument = HydratedDocument<Customer>;

@Schema({ collection: 'customers', timestamps: true })
export class Customer {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ unique: true, sparse: true, trim: true })
  phone?: string;

  @Prop({ trim: true, lowercase: true })
  email?: string;

  @Prop({ trim: true })
  address?: string;

  @Prop({ trim: true })
  notes?: string;

  @Prop({ default: false })
  isWalkIn: boolean;

  @Prop({ default: 0, min: 0 })
  totalVisits: number;

  @Prop({ default: 0, min: 0 })
  totalSpentPaise: number;

  @Prop({ type: Date })
  lastVisitAt?: Date;

  createdAt: Date;
  updatedAt: Date;
}

export const CustomerSchema = SchemaFactory.createForClass(Customer);
CustomerSchema.index({ name: 1 });
CustomerSchema.index({ lastVisitAt: -1 });

CustomerSchema.pre('validate', function (next) {
  if (this.phone === '') this.phone = undefined;
  next();
});
