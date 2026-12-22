import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsMongoId, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { StockMovementType } from '@barber-pos/shared';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class AdjustStockDto {
  @ApiProperty()
  @IsMongoId()
  productId: string;

  @ApiProperty({
    enum: [
      StockMovementType.STOCK_IN,
      StockMovementType.STOCK_RETURNED,
      StockMovementType.STOCK_ADJUSTED,
      StockMovementType.STOCK_DAMAGED,
    ],
  })
  @IsEnum(StockMovementType)
  type: StockMovementType;

  @ApiProperty({
    description:
      'Quantity to adjust. Positive for STOCK_IN/STOCK_RETURNED/STOCK_DAMAGED; signed (+/-) delta for STOCK_ADJUSTED.',
    example: 10,
  })
  @IsInt()
  quantity: number;

  @ApiProperty({ example: 'Opening count reconciliation' })
  @IsString()
  @IsNotEmpty()
  reason: string;
}

export class ListMovementsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  productId?: string;

  @ApiPropertyOptional({ enum: StockMovementType })
  @IsOptional()
  @IsEnum(StockMovementType)
  type?: StockMovementType;
}
