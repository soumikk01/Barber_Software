import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type InvoiceCounterDocument = HydratedDocument<InvoiceCounter>;

@Schema({ collection: 'invoice_counters', timestamps: true })
export class InvoiceCounter {
  @Prop({ required: true, unique: true, trim: true })
  key: string; // e.g. "INV-2026-27"

  @Prop({ required: true, trim: true })
  prefix: string;

  @Prop({ required: true, trim: true })
  financialYear: string;

  @Prop({ required: true, default: 0 })
  seq: number;
}

export const InvoiceCounterSchema = SchemaFactory.createForClass(InvoiceCounter);
