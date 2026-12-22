import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsMongoId,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { PurchasePaymentStatus, PurchaseStatus } from '@barber-pos/shared';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class PurchaseItemDto {
  @ApiProperty()
  @IsMongoId()
  productId: string;

  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  quantity: number;

  @ApiProperty({ description: 'Unit purchase cost in integer paise', minimum: 0 })
  @IsInt()
  @Min(0)
  unitCostPaise: number;
}

export class CreatePurchaseDto {
  @ApiProperty()
  @IsMongoId()
  supplierId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  purchaseDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  invoiceReference?: string;

  @ApiPropertyOptional({ enum: PurchasePaymentStatus, default: PurchasePaymentStatus.UNPAID })
  @IsOptional()
  @IsEnum(PurchasePaymentStatus)
  paymentStatus?: PurchasePaymentStatus = PurchasePaymentStatus.UNPAID;

  @ApiProperty({ type: [PurchaseItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PurchaseItemDto)
  items: PurchaseItemDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdatePurchaseDto {
  @ApiPropertyOptional({ enum: PurchasePaymentStatus })
  @IsOptional()
  @IsEnum(PurchasePaymentStatus)
  paymentStatus?: PurchasePaymentStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  invoiceReference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class ListPurchasesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: PurchaseStatus })
  @IsOptional()
  @IsEnum(PurchaseStatus)
  status?: PurchaseStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  supplierId?: string;
}
