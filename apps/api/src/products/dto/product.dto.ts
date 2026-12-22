import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsMongoId,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { TaxPricingMode } from '@barber-pos/shared';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class ItemTaxConfigDto {
  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  taxable?: boolean = false;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  ratePercent?: number = 0;

  @ApiPropertyOptional({ enum: TaxPricingMode })
  @IsOptional()
  @IsEnum(TaxPricingMode)
  pricingMode?: TaxPricingMode;
}

export class CreateProductDto {
  @ApiProperty({ example: 'Matte Hair Wax 100g' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  imageUrl?: string;

  @ApiProperty({ example: 'WAX-100G' })
  @IsString()
  @IsNotEmpty()
  sku: string;

  @ApiPropertyOptional({ example: '8901234567890' })
  @IsOptional()
  @IsString()
  barcode?: string;

  @ApiProperty()
  @IsMongoId()
  categoryId: string;

  @ApiProperty({ description: 'Purchase price in integer paise', example: 15000 })
  @IsInt()
  @Min(0)
  purchasePricePaise: number;

  @ApiProperty({ description: 'Selling price in integer paise', example: 29900 })
  @IsInt()
  @Min(0)
  sellingPricePaise: number;

  @ApiPropertyOptional({ default: 0, description: 'Initial opening stock quantity' })
  @IsOptional()
  @IsInt()
  @Min(0)
  initialStock?: number = 0;

  @ApiPropertyOptional({ default: 5 })
  @IsOptional()
  @IsInt()
  @Min(0)
  lowStockThreshold?: number;

  @ApiPropertyOptional({ default: 'pcs' })
  @IsOptional()
  @IsString()
  unit?: string = 'pcs';

  @ApiPropertyOptional({ type: ItemTaxConfigDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ItemTaxConfigDto)
  taxConfig?: ItemTaxConfigDto;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean = true;
}

/**
 * NOTE: currentStock is intentionally NOT editable via UpdateProductDto.
 * All stock mutations MUST go through Inventory adjustments, Purchases, or Billing
 * so every stock change creates an immutable StockMovement record.
 */
export class UpdateProductDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  imageUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sku?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  barcode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  purchasePricePaise?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  sellingPricePaise?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  lowStockThreshold?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  unit?: string;

  @ApiPropertyOptional({ type: ItemTaxConfigDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ItemTaxConfigDto)
  taxConfig?: ItemTaxConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ListProductsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lowStock?: string;

  @ApiPropertyOptional({ enum: ['active', 'inactive', 'archived', 'all'] })
  @IsOptional()
  @IsString()
  status?: string;
}
