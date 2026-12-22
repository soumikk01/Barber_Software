import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Permission, TaxPricingMode } from '@barber-pos/shared';

class UpdateInvoiceSettingsDto {
  @IsOptional()
  @IsString()
  prefix?: string;

  @IsOptional()
  @IsString()
  financialYear?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  startingNumber?: number;

  @IsOptional()
  @IsString()
  footerMessage?: string;

  @IsOptional()
  @IsBoolean()
  showGstin?: boolean;
}

class UpdateTaxSettingsDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  defaultRatePercent?: number;

  @IsOptional()
  @IsEnum(TaxPricingMode)
  pricingMode?: TaxPricingMode;

  @IsOptional()
  @IsString()
  label?: string;
}

class UpdateDiscountSettingsDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  maxEmployeeDiscountPercent?: number;
}

class UpdateBusinessSettingsDto {
  @IsOptional()
  @IsBoolean()
  enableServices?: boolean;

  @IsOptional()
  @IsBoolean()
  enableProducts?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  defaultLowStockThreshold?: number;

  @IsOptional()
  @IsBoolean()
  allowNegativeStock?: boolean;
}

export class UpdateShopSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  shopName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  logoUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  gstin?: string;

  @ApiPropertyOptional({ type: UpdateInvoiceSettingsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => UpdateInvoiceSettingsDto)
  invoice?: UpdateInvoiceSettingsDto;

  @ApiPropertyOptional({ type: UpdateTaxSettingsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => UpdateTaxSettingsDto)
  tax?: UpdateTaxSettingsDto;

  @ApiPropertyOptional({ type: UpdateDiscountSettingsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => UpdateDiscountSettingsDto)
  discounts?: UpdateDiscountSettingsDto;

  @ApiPropertyOptional({ type: UpdateBusinessSettingsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => UpdateBusinessSettingsDto)
  business?: UpdateBusinessSettingsDto;

  @ApiPropertyOptional({ enum: Permission, isArray: true })
  @IsOptional()
  @IsArray()
  @IsEnum(Permission, { each: true })
  defaultEmployeePermissions?: Permission[];
}
