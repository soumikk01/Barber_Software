import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcryptjs';
import { FilterQuery, Model, Types } from 'mongoose';
import {
  Role,
  SaleStatus,
  UserStatus,
  isValidNormalizedPhone,
  normalizePhone,
} from '@barber-pos/shared';
import { User, UserDocument } from '../users/schemas/user.schema';
import { UsersService } from '../users/users.service';
import { AuthService } from '../auth/auth.service';
import { AuditService } from '../audit/audit.service';
import { ShopService } from '../shop/shop.service';
import { AuditLog, AuditLogDocument } from '../audit/schemas/audit-log.schema';
import { RequestUser } from '../common/decorators/current-user.decorator';
import { escapeRegex, normalizeOptionalString, toId } from '../common/utils/helpers';
import { paginatedResponse } from '../common/interceptors/transform.interceptor';
import {
  CreateEmployeeDto,
  ListEmployeesQueryDto,
  ResetEmployeePasswordDto,
  UpdateEmployeeDto,
  UpdateEmployeeStatusDto,
} from './dto/employee.dto';

@Injectable()
export class EmployeesService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(AuditLog.name) private readonly auditModel: Model<AuditLogDocument>,
    private readonly usersService: UsersService,
    private readonly authService: AuthService,
    private readonly auditService: AuditService,
    private readonly shopService: ShopService,
  ) {}

  async findAll(query: ListEmployeesQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const filter: FilterQuery<UserDocument> = { role: Role.EMPLOYEE };

    if (query.status) {
      filter.status = query.status;
    }

    if (query.search) {
      const rx = { $regex: escapeRegex(query.search.trim()), $options: 'i' };
      filter.$or = [{ fullName: rx }, { phone: rx }, { email: rx }, { employeeCode: rx }, { jobRole: rx }];
    }

    const sortDir = query.sortOrder === 'asc' ? 1 : -1;
    const sortField = ['fullName', 'joiningDate', 'createdAt', 'employeeCode'].includes(
      query.sortBy ?? '',
    )
      ? (query.sortBy as string)
      : 'createdAt';

    const [docs, total] = await Promise.all([
      this.userModel
        .find(filter)
        .sort({ [sortField]: sortDir })
        .skip((page - 1) * limit)
        .limit(limit)
        .exec(),
      this.userModel.countDocuments(filter),
    ]);

    return paginatedResponse(
      docs.map((doc) => this.usersService.toPublicUser(doc)),
      total,
      page,
      limit,
    );
  }

  async create(dto: CreateEmployeeDto, actor: RequestUser, ipAddress?: string) {
    const phone = normalizePhone(dto.phone);
    if (!isValidNormalizedPhone(phone)) {
      throw new BadRequestException('Please provide a valid phone number');
    }

    const settings = await this.shopService.getSettings();
    const passwordHash = await bcrypt.hash(dto.password, 12);

    const employee = await this.userModel.create({
      fullName: dto.fullName.trim(),
      phone,
      email: normalizeOptionalString(dto.email)?.toLowerCase(),
      employeeCode: normalizeOptionalString(dto.employeeCode)?.toUpperCase(),
      jobRole: normalizeOptionalString(dto.jobRole) ?? 'Barber',
      joiningDate: dto.joiningDate ? new Date(dto.joiningDate) : new Date(),
      profileImage: normalizeOptionalString(dto.profileImage),
      passwordHash,
      role: Role.EMPLOYEE,
      permissions: dto.permissions ?? settings.defaultEmployeePermissions,
      status: UserStatus.ACTIVE,
    });

    await this.auditService.log({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'EMPLOYEE_CREATED',
      entityType: 'Employee',
      entityId: employee._id.toString(),
      metadata: {
        fullName: employee.fullName,
        phone: employee.phone,
        employeeCode: employee.employeeCode,
      },
      ipAddress,
    });

    return this.usersService.toPublicUser(employee);
  }

  async findOne(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid employee ID');
    }

    const employee = await this.userModel.findOne({ _id: id, role: Role.EMPLOYEE }).exec();
    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    const objectId = new Types.ObjectId(id);
    const salesCollection = this.userModel.db.collection('sales');

    const [statsAgg, recentSales, recentActivity] = await Promise.all([
      salesCollection
        .aggregate([
          { $match: { employeeId: objectId, status: SaleStatus.COMPLETED } },
          {
            $group: {
              _id: null,
              totalBills: { $sum: 1 },
              totalRevenuePaise: { $sum: '$grandTotalPaise' },
              avgBillPaise: { $avg: '$grandTotalPaise' },
            },
          },
        ])
        .toArray(),
      salesCollection
        .find({ employeeId: objectId })
        .sort({ createdAt: -1 })
        .limit(10)
        .toArray(),
      this.auditModel
        .find({ $or: [{ actorId: objectId }, { entityType: 'Employee', entityId: id }] })
        .sort({ createdAt: -1 })
        .limit(15)
        .lean(),
    ]);

    const rawStats = statsAgg[0] as
      | { totalBills: number; totalRevenuePaise: number; avgBillPaise: number }
      | undefined;

    return {
      employee: this.usersService.toPublicUser(employee),
      stats: {
        totalBills: rawStats?.totalBills ?? 0,
        totalRevenuePaise: rawStats?.totalRevenuePaise ?? 0,
        averageBillPaise: Math.round(rawStats?.avgBillPaise ?? 0),
      },
      recentBills: recentSales.map((s) => ({
        id: toId(s),
        invoiceNumber: s.invoiceNumber,
        grandTotalPaise: s.grandTotalPaise,
        primaryPaymentMethod: s.primaryPaymentMethod,
        status: s.status,
        customerName: (s.customerSnapshot as { name?: string } | undefined)?.name ?? 'Walk-in',
        createdAt: s.createdAt,
      })),
      recentActivity: recentActivity.map((a) => ({
        id: toId(a),
        action: a.action,
        actorName: a.actorName,
        entityType: a.entityType,
        createdAt: a.createdAt,
      })),
    };
  }

  async update(id: string, dto: UpdateEmployeeDto, actor: RequestUser, ipAddress?: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid employee ID');
    }

    const employee = await this.userModel.findOne({ _id: id, role: Role.EMPLOYEE }).exec();
    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    if (dto.fullName !== undefined) employee.fullName = dto.fullName.trim();
    if (dto.phone !== undefined) {
      const normalized = normalizePhone(dto.phone);
      if (!isValidNormalizedPhone(normalized)) {
        throw new BadRequestException('Please provide a valid phone number');
      }
      employee.phone = normalized;
    }
    if (dto.email !== undefined) employee.email = normalizeOptionalString(dto.email)?.toLowerCase();
    if (dto.employeeCode !== undefined) {
      employee.employeeCode = normalizeOptionalString(dto.employeeCode)?.toUpperCase();
    }
    if (dto.jobRole !== undefined) employee.jobRole = normalizeOptionalString(dto.jobRole);
    if (dto.joiningDate !== undefined) employee.joiningDate = new Date(dto.joiningDate);
    if (dto.profileImage !== undefined) {
      employee.profileImage = normalizeOptionalString(dto.profileImage);
    }
    if (dto.permissions !== undefined) {
      employee.permissions = dto.permissions;
    }

    await employee.save();

    await this.auditService.log({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'EMPLOYEE_UPDATED',
      entityType: 'Employee',
      entityId: employee._id.toString(),
      metadata: { updatedFields: Object.keys(dto) },
      ipAddress,
    });

    return this.usersService.toPublicUser(employee);
  }

  async updateStatus(
    id: string,
    dto: UpdateEmployeeStatusDto,
    actor: RequestUser,
    ipAddress?: string,
  ) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid employee ID');
    }

    const employee = await this.userModel.findOne({ _id: id, role: Role.EMPLOYEE }).exec();
    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    employee.status = dto.status;
    if (dto.status === UserStatus.INACTIVE) {
      employee.tokenVersion = (employee.tokenVersion ?? 0) + 1;
      await this.authService.revokeAllUserSessions(id);
    }
    await employee.save();

    await this.auditService.log({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action:
        dto.status === UserStatus.ACTIVE ? 'EMPLOYEE_ACTIVATED' : 'EMPLOYEE_DEACTIVATED',
      entityType: 'Employee',
      entityId: id,
      metadata: { status: dto.status },
      ipAddress,
    });

    return this.usersService.toPublicUser(employee);
  }

  async resetPassword(
    id: string,
    dto: ResetEmployeePasswordDto,
    actor: RequestUser,
    ipAddress?: string,
  ) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid employee ID');
    }

    const employee = await this.userModel
      .findOne({ _id: id, role: Role.EMPLOYEE })
      .select('+passwordHash')
      .exec();
    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    employee.passwordHash = await bcrypt.hash(dto.newPassword, 12);
    employee.tokenVersion = (employee.tokenVersion ?? 0) + 1;
    await employee.save();
    await this.authService.revokeAllUserSessions(id);

    await this.auditService.log({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'EMPLOYEE_PASSWORD_RESET',
      entityType: 'Employee',
      entityId: id,
      ipAddress,
    });

    return { message: 'Employee password reset successfully' };
  }
}
