import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AuthUser, Role, normalizePhone } from '@barber-pos/shared';
import { User, UserDocument } from './schemas/user.schema';
import { toId } from '../common/utils/helpers';

@Injectable()
export class UsersService {
  constructor(@InjectModel(User.name) private readonly userModel: Model<UserDocument>) {}

  async findById(id: string): Promise<UserDocument | null> {
    return this.userModel.findById(id).exec();
  }

  async findByIdWithPassword(id: string): Promise<UserDocument | null> {
    return this.userModel.findById(id).select('+passwordHash').exec();
  }

  async findByIdentifierWithPassword(identifier: string): Promise<UserDocument | null> {
    const trimmed = identifier.trim();
    const isEmail = trimmed.includes('@');
    if (isEmail) {
      return this.userModel
        .findOne({ email: trimmed.toLowerCase() })
        .select('+passwordHash')
        .exec();
    }

    const normalized = normalizePhone(trimmed);
    return this.userModel
      .findOne({ $or: [{ phone: normalized }, { employeeCode: trimmed.toUpperCase() }] })
      .select('+passwordHash')
      .exec();
  }

  async countByRole(role: Role): Promise<number> {
    return this.userModel.countDocuments({ role }).exec();
  }

  async updateLastLogin(id: string): Promise<void> {
    await this.userModel.updateOne({ _id: id }, { $set: { lastLoginAt: new Date() } }).exec();
  }

  toPublicUser(user: UserDocument | (User & { _id?: unknown })): AuthUser {
    return {
      id: toId(user),
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      permissions: user.permissions ?? [],
      employeeCode: user.employeeCode,
      jobRole: user.jobRole,
      status: user.status,
      profileImage: user.profileImage,
      joiningDate: user.joiningDate ? new Date(user.joiningDate).toISOString() : undefined,
      lastLoginAt: user.lastLoginAt ? new Date(user.lastLoginAt).toISOString() : undefined,
      createdAt: user.createdAt ? new Date(user.createdAt).toISOString() : undefined,
    };
  }
}
