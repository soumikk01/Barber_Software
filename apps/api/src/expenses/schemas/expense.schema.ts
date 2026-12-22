import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { ExpenseCategory, PaymentMethod } from '@barber-pos/shared';

export type ExpenseDocument = HydratedDocument<Expense>;

@Schema({ collection: 'expenses', timestamps: true })
export class Expense {
  @Prop({ required: true, trim: true })
  title: string;

  @Prop({ type: String, enum: Object.values(ExpenseCategory), required: true, index: true })
  category: ExpenseCategory;

  @Prop({ required: true, min: 1 })
  amountPaise: number;

  @Prop({ type: String, enum: Object.values(PaymentMethod), required: true })
  paymentMethod: PaymentMethod;

  @Prop({ trim: true })
  description?: string;

  @Prop({ type: Date, required: true, index: true })
  expenseDate: Date;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  recordedBy: Types.ObjectId;

  @Prop({ required: true, trim: true })
  recordedByName: string;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  updatedBy?: Types.ObjectId;

  createdAt: Date;
  updatedAt: Date;
}

export const ExpenseSchema = SchemaFactory.createForClass(Expense);
ExpenseSchema.index({ expenseDate: -1, category: 1 });
