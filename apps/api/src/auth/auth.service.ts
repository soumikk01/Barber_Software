import { Injectable, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { Model, Types } from 'mongoose';
import { AuthUser, UserStatus } from '@barber-pos/shared';
import { UsersService } from '../users/users.service';
import { UserDocument } from '../users/schemas/user.schema';
import { AuditService } from '../audit/audit.service';
import { ShopService } from '../shop/shop.service';
import { RefreshSession, RefreshSessionDocument } from './schemas/refresh-session.schema';
import { parseDurationToMs } from '../common/utils/helpers';
import { ChangePasswordDto, LoginDto, RegisterOwnerDto } from './dto/auth.dto';

export interface RequestMeta {
  userAgent?: string;
  ipAddress?: string;
}

export interface AuthSessionResult {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
  user: AuthUser;
}

@Injectable()
export class AuthService {
  private readonly accessSecret: string;
  private readonly refreshSecret: string;
  private readonly accessExpiry: string;
  private readonly refreshExpiry: string;
  private readonly refreshExpiryMs: number;

  constructor(
    private readonly configService: ConfigService,
    private readonly jwtService: JwtService,
    private readonly usersService: UsersService,
    private readonly auditService: AuditService,
    private readonly shopService: ShopService,
    @InjectModel(RefreshSession.name)
    private readonly refreshSessionModel: Model<RefreshSessionDocument>,
  ) {
    this.accessSecret = this.configService.getOrThrow<string>('JWT_ACCESS_SECRET');
    this.refreshSecret = this.configService.getOrThrow<string>('JWT_REFRESH_SECRET');
    this.accessExpiry = this.configService.get<string>('ACCESS_TOKEN_EXPIRY') ?? '15m';
    this.refreshExpiry = this.configService.get<string>('REFRESH_TOKEN_EXPIRY') ?? '7d';
    this.refreshExpiryMs = parseDurationToMs(this.refreshExpiry, 7 * 24 * 60 * 60 * 1000);
  }

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  private signAccessToken(user: UserDocument): string {
    return this.jwtService.sign(
      { sub: user._id.toString(), role: user.role, tv: user.tokenVersion ?? 0 },
      { secret: this.accessSecret, expiresIn: this.accessExpiry as unknown as number },
    );
  }

  private signRefreshToken(user: UserDocument, familyId: string): string {
    return this.jwtService.sign(
      {
        sub: user._id.toString(),
        fid: familyId,
        jti: crypto.randomUUID(),
        tv: user.tokenVersion ?? 0,
      },
      { secret: this.refreshSecret, expiresIn: this.refreshExpiry as unknown as number },
    );
  }

  async login(dto: LoginDto, meta: RequestMeta): Promise<AuthSessionResult> {
    const user = await this.usersService.findByIdentifierWithPassword(dto.identifier);
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Your account has been deactivated');
    }

    const passwordMatches = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const familyId = crypto.randomUUID();
    const accessToken = this.signAccessToken(user);
    const refreshToken = this.signRefreshToken(user, familyId);
    const refreshExpiresAt = new Date(Date.now() + this.refreshExpiryMs);

    await this.refreshSessionModel.create({
      userId: user._id,
      tokenHash: this.hashToken(refreshToken),
      familyId,
      expiresAt: refreshExpiresAt,
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
    });

    await this.usersService.updateLastLogin(user._id.toString());

    await this.auditService.log({
      actorId: user._id.toString(),
      actorName: user.fullName,
      actorRole: user.role,
      action: 'AUTH_LOGIN',
      entityType: 'User',
      entityId: user._id.toString(),
      ipAddress: meta.ipAddress,
    });

    return {
      accessToken,
      refreshToken,
      refreshExpiresAt,
      user: this.usersService.toPublicUser(user),
    };
  }

  async register(dto: RegisterOwnerDto, meta: RequestMeta): Promise<AuthSessionResult> {
    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.usersService.createOwner({
      fullName: dto.ownerName,
      email: dto.email,
      phone: dto.phone,
      passwordHash,
    });

    const settings = await this.shopService.getOrCreateDocument();
    settings.shopName = dto.shopName.trim();
    settings.phone = user.phone;
    settings.email = user.email;
    await settings.save();

    const familyId = crypto.randomUUID();
    const accessToken = this.signAccessToken(user);
    const refreshToken = this.signRefreshToken(user, familyId);
    const refreshExpiresAt = new Date(Date.now() + this.refreshExpiryMs);

    await this.refreshSessionModel.create({
      userId: user._id,
      tokenHash: this.hashToken(refreshToken),
      familyId,
      expiresAt: refreshExpiresAt,
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
    });

    await this.usersService.updateLastLogin(user._id.toString());

    await this.auditService.log({
      actorId: user._id.toString(),
      actorName: user.fullName,
      actorRole: user.role,
      action: 'AUTH_OWNER_REGISTERED',
      entityType: 'User',
      entityId: user._id.toString(),
      metadata: { shopName: settings.shopName },
      ipAddress: meta.ipAddress,
    });

    return {
      accessToken,
      refreshToken,
      refreshExpiresAt,
      user: this.usersService.toPublicUser(user),
    };
  }

  async refresh(rawToken: string | undefined, meta: RequestMeta): Promise<AuthSessionResult> {
    if (!rawToken) {
      throw new UnauthorizedException('Refresh token is missing');
    }

    let payload: { sub: string; fid: string; tv: number };
    try {
      payload = this.jwtService.verify(rawToken, { secret: this.refreshSecret });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const tokenHash = this.hashToken(rawToken);
    const existing = await this.refreshSessionModel.findOne({ tokenHash }).exec();

    if (!existing) {
      throw new UnauthorizedException('Refresh session not found');
    }

    // Reuse detection: if a rotated/revoked token is replayed, revoke the entire token family.
    if (existing.revokedAt) {
      await this.refreshSessionModel
        .updateMany(
          { familyId: existing.familyId, revokedAt: { $exists: false } },
          { $set: { revokedAt: new Date() } },
        )
        .exec();
      throw new UnauthorizedException('Refresh token reuse detected. Please sign in again.');
    }

    if (existing.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedException('Refresh session has expired');
    }

    const user = await this.usersService.findById(existing.userId.toString());
    if (!user || user.status !== UserStatus.ACTIVE) {
      await this.revokeAllUserSessions(existing.userId.toString());
      throw new UnauthorizedException('Account is inactive or no longer exists');
    }

    if ((user.tokenVersion ?? 0) !== payload.tv) {
      await this.revokeAllUserSessions(user._id.toString());
      throw new UnauthorizedException('Session invalidated. Please sign in again.');
    }

    const newRefreshToken = this.signRefreshToken(user, existing.familyId);
    const newAccessToken = this.signAccessToken(user);
    const refreshExpiresAt = new Date(Date.now() + this.refreshExpiryMs);

    const newSession = await this.refreshSessionModel.create({
      userId: user._id,
      tokenHash: this.hashToken(newRefreshToken),
      familyId: existing.familyId,
      expiresAt: refreshExpiresAt,
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
    });

    await this.refreshSessionModel
      .updateOne(
        { _id: existing._id },
        { $set: { revokedAt: new Date(), replacedBySessionId: newSession._id } },
      )
      .exec();

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      refreshExpiresAt,
      user: this.usersService.toPublicUser(user),
    };
  }

  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    const tokenHash = this.hashToken(rawToken);
    const session = await this.refreshSessionModel.findOne({ tokenHash }).exec();
    if (session && !session.revokedAt) {
      await this.refreshSessionModel
        .updateOne({ _id: session._id }, { $set: { revokedAt: new Date() } })
        .exec();
    }
  }

  async revokeAllUserSessions(userId: string): Promise<void> {
    if (!Types.ObjectId.isValid(userId)) return;
    await this.refreshSessionModel
      .updateMany(
        { userId: new Types.ObjectId(userId), revokedAt: { $exists: false } },
        { $set: { revokedAt: new Date() } },
      )
      .exec();
  }

  async getMe(userId: string): Promise<AuthUser> {
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    return this.usersService.toPublicUser(user);
  }

  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
    meta: RequestMeta,
  ): Promise<{ message: string }> {
    const user = await this.usersService.findByIdWithPassword(userId);
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const matches = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!matches) {
      throw new BadRequestException('Current password is incorrect');
    }

    const sameAsOld = await bcrypt.compare(dto.newPassword, user.passwordHash);
    if (sameAsOld) {
      throw new BadRequestException('New password must be different from your current password');
    }

    user.passwordHash = await bcrypt.hash(dto.newPassword, 12);
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    await user.save();

    await this.revokeAllUserSessions(user._id.toString());

    await this.auditService.log({
      actorId: user._id.toString(),
      actorName: user.fullName,
      actorRole: user.role,
      action: 'AUTH_PASSWORD_CHANGED',
      entityType: 'User',
      entityId: user._id.toString(),
      ipAddress: meta.ipAddress,
    });

    return { message: 'Password updated successfully. Please sign in again.' };
  }
}
