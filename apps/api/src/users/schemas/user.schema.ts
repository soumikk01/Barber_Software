import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { Permission, Role, UserStatus } from '@barber-pos/shared';

export type UserDocument = HydratedDocument<User>;

@Schema({ collection: 'users', timestamps: true })
export class User {
  @Prop({ required: true, trim: true })
  fullName: string;

  @Prop({ trim: true, lowercase: true, sparse: true, unique: true })
  email?: string;

  @Prop({ required: true, trim: true, unique: true })
  phone: string;

  @Prop({ required: true, select: false })
  passwordHash: string;

  @Prop({ type: String, enum: Object.values(Role), required: true, index: true })
  role: Role;

  @Prop({ type: [String], enum: Object.values(Permission), default: [] })
  permissions: Permission[];

  @Prop({ trim: true, uppercase: true, sparse: true, unique: true })
  employeeCode?: string;

  @Prop({ trim: true })
  jobRole?: string;

  @Prop({ type: Date })
  joiningDate?: Date;

  @Prop({ type: String, enum: Object.values(UserStatus), default: UserStatus.ACTIVE, index: true })
  status: UserStatus;

  @Prop({ trim: true })
  profileImage?: string;

  @Prop({ type: Date })
  lastLoginAt?: Date;

  @Prop({ default: 0 })
  tokenVersion: number;

  createdAt: Date;
  updatedAt: Date;
}

export const UserSchema = SchemaFactory.createForClass(User);

UserSchema.pre('validate', function (next) {
  if (this.email === '') this.email = undefined;
  if (this.employeeCode === '') this.employeeCode = undefined;
  next();
});
