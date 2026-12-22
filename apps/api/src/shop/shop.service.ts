import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model } from 'mongoose';
import {
  DEFAULT_EMPLOYEE_PERMISSIONS,
  ShopSettings as ShopSettingsDto,
  TaxPricingMode,
  getIndianFinancialYear,
} from '@barber-pos/shared';
import { ShopSettings, ShopSettingsDocument } from './schemas/shop-settings.schema';
import { UpdateShopSettingsDto } from './dto/shop-settings.dto';
import { AuditService } from '../audit/audit.service';
import { RequestUser } from '../common/decorators/current-user.decorator';
import { toId } from '../common/utils/helpers';

@Injectable()
export class ShopService {
  constructor(
    @InjectModel(ShopSettings.name)
    private readonly settingsModel: Model<ShopSettingsDocument>,
    private readonly auditService: AuditService,
  ) {}

  async getOrCreateDocument(session?: ClientSession): Promise<ShopSettingsDocument> {
    let doc = await this.settingsModel
      .findOne({ key: 'DEFAULT' })
      .session(session ?? null)
      .exec();

    if (!doc) {
      const defaults = {
        key: 'DEFAULT',
        shopName: 'My Barber Shop',
        currency: 'INR' as const,
        timezone: 'Asia/Kolkata' as const,
        invoice: {
          prefix: 'INV',
          financialYear: getIndianFinancialYear(),
          startingNumber: 1,
          footerMessage: 'Thank you for visiting! See you again.',
          showGstin: true,
        },
        tax: {
          enabled: false,
          defaultRatePercent: 0,
          pricingMode: TaxPricingMode.INCLUSIVE,
          label: 'GST',
        },
        discounts: {
          enabled: true,
          maxEmployeeDiscountPercent: 10,
        },
        business: {
          enableServices: true,
          enableProducts: true,
          defaultLowStockThreshold: 5,
          allowNegativeStock: false,
        },
        defaultEmployeePermissions: [...DEFAULT_EMPLOYEE_PERMISSIONS],
      };

      try {
        const created = await this.settingsModel.create([defaults], session ? { session } : undefined);
        doc = created[0];
      } catch {
        doc = await this.settingsModel
          .findOne({ key: 'DEFAULT' })
          .session(session ?? null)
          .exec();
        if (!doc) {
          throw new Error('Unable to initialize shop settings');
        }
      }
    }

    return doc;
  }

  async getSettings(): Promise<ShopSettingsDto> {
    const doc = await this.getOrCreateDocument();
    return this.toResponse(doc);
  }

  async updateSettings(dto: UpdateShopSettingsDto, actor: RequestUser, ipAddress?: string): Promise<ShopSettingsDto> {
    const doc = await this.getOrCreateDocument();

    if (dto.shopName !== undefined) doc.shopName = dto.shopName.trim();
    if (dto.logoUrl !== undefined) doc.logoUrl = dto.logoUrl.trim() || undefined;
    if (dto.phone !== undefined) doc.phone = dto.phone.trim() || undefined;
    if (dto.email !== undefined) doc.email = dto.email.trim().toLowerCase() || undefined;
    if (dto.address !== undefined) doc.address = dto.address.trim() || undefined;
    if (dto.gstin !== undefined) doc.gstin = dto.gstin.trim().toUpperCase() || undefined;

    if (dto.invoice) {
      doc.invoice = {
        prefix: dto.invoice.prefix?.trim().toUpperCase() || doc.invoice.prefix,
        financialYear: dto.invoice.financialYear?.trim() || doc.invoice.financialYear,
        startingNumber: dto.invoice.startingNumber ?? doc.invoice.startingNumber,
        footerMessage: dto.invoice.footerMessage ?? doc.invoice.footerMessage,
        showGstin: dto.invoice.showGstin ?? doc.invoice.showGstin,
      };
    }

    if (dto.tax) {
      doc.tax = {
        enabled: dto.tax.enabled ?? doc.tax.enabled,
        defaultRatePercent: dto.tax.defaultRatePercent ?? doc.tax.defaultRatePercent,
        pricingMode: dto.tax.pricingMode ?? doc.tax.pricingMode,
        label: dto.tax.label?.trim() || doc.tax.label,
      };
    }

    if (dto.discounts) {
      doc.discounts = {
        enabled: dto.discounts.enabled ?? doc.discounts.enabled,
        maxEmployeeDiscountPercent:
          dto.discounts.maxEmployeeDiscountPercent ?? doc.discounts.maxEmployeeDiscountPercent,
      };
    }

    if (dto.business) {
      doc.business = {
        enableServices: dto.business.enableServices ?? doc.business.enableServices,
        enableProducts: dto.business.enableProducts ?? doc.business.enableProducts,
        defaultLowStockThreshold:
          dto.business.defaultLowStockThreshold ?? doc.business.defaultLowStockThreshold,
        allowNegativeStock: dto.business.allowNegativeStock ?? doc.business.allowNegativeStock,
      };
    }

    if (dto.defaultEmployeePermissions) {
      doc.defaultEmployeePermissions = dto.defaultEmployeePermissions;
    }

    await doc.save();

    await this.auditService.log({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'SETTINGS_UPDATED',
      entityType: 'ShopSettings',
      entityId: doc._id.toString(),
      metadata: { updatedFields: Object.keys(dto) },
      ipAddress,
    });

    return this.toResponse(doc);
  }

  private toResponse(doc: ShopSettingsDocument): ShopSettingsDto {
    return {
      id: toId(doc),
      shopName: doc.shopName,
      logoUrl: doc.logoUrl,
      phone: doc.phone,
      email: doc.email,
      address: doc.address,
      gstin: doc.gstin,
      currency: 'INR',
      timezone: 'Asia/Kolkata',
      invoice: {
        prefix: doc.invoice?.prefix ?? 'INV',
        financialYear: doc.invoice?.financialYear ?? getIndianFinancialYear(),
        startingNumber: doc.invoice?.startingNumber ?? 1,
        footerMessage: doc.invoice?.footerMessage ?? '',
        showGstin: doc.invoice?.showGstin ?? true,
      },
      tax: {
        enabled: doc.tax?.enabled ?? false,
        defaultRatePercent: doc.tax?.defaultRatePercent ?? 0,
        pricingMode: doc.tax?.pricingMode ?? TaxPricingMode.INCLUSIVE,
        label: doc.tax?.label ?? 'GST',
      },
      discounts: {
        enabled: doc.discounts?.enabled ?? true,
        maxEmployeeDiscountPercent: doc.discounts?.maxEmployeeDiscountPercent ?? 10,
      },
      business: {
        enableServices: doc.business?.enableServices ?? true,
        enableProducts: doc.business?.enableProducts ?? true,
        defaultLowStockThreshold: doc.business?.defaultLowStockThreshold ?? 5,
        allowNegativeStock: doc.business?.allowNegativeStock ?? false,
      },
      defaultEmployeePermissions: doc.defaultEmployeePermissions ?? [...DEFAULT_EMPLOYEE_PERMISSIONS],
      updatedAt: doc.updatedAt?.toISOString?.(),
    };
  }
}
