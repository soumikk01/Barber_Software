import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { CategoryType } from '@barber-pos/shared';

export class ListCategoriesQueryDto {
  @ApiPropertyOptional({ enum: CategoryType, default: CategoryType.PRODUCT })
  @IsOptional()
  @IsEnum(CategoryType)
  type?: CategoryType = CategoryType.PRODUCT;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  includeInactive?: string;
}

export class CategoryTypeQueryDto {
  @ApiPropertyOptional({ enum: CategoryType, default: CategoryType.PRODUCT })
  @IsOptional()
  @IsEnum(CategoryType)
  type?: CategoryType = CategoryType.PRODUCT;
}

export class CreateCategoryDto {
  @ApiProperty({ enum: CategoryType, default: CategoryType.PRODUCT })
  @IsOptional()
  @IsEnum(CategoryType)
  type?: CategoryType = CategoryType.PRODUCT;

  @ApiProperty({ example: 'Hair Care' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateCategoryDto {
  @ApiPropertyOptional({ enum: CategoryType, default: CategoryType.PRODUCT })
  @IsOptional()
  @IsEnum(CategoryType)
  type?: CategoryType = CategoryType.PRODUCT;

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
  @IsBoolean()
  isActive?: boolean;
}
