import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Permission, Role } from '@barber-pos/shared';
import { Roles } from '../common/decorators/roles.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { CurrentUser, RequestUser } from '../common/decorators/current-user.decorator';
import { ProductsService } from './products.service';
import {
  CreateProductDto,
  ListProductsQueryDto,
  UpdateProductDto,
} from './dto/product.dto';

@ApiTags('Products')
@ApiBearerAuth()
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  @RequirePermissions(Permission.VIEW_PRODUCTS)
  @ApiOperation({ summary: 'List products with search, category, low-stock filters, and sorting' })
  findAll(@Query() query: ListProductsQueryDto) {
    return this.productsService.findAll(query);
  }

  @Get('barcode/:code')
  @RequirePermissions(Permission.VIEW_PRODUCTS)
  @ApiOperation({ summary: 'Lookup product by barcode (for future Employee POS scanning)' })
  findByBarcode(@Param('code') code: string) {
    return this.productsService.findByBarcode(code);
  }

  @Get('sku/:sku')
  @RequirePermissions(Permission.VIEW_PRODUCTS)
  @ApiOperation({ summary: 'Lookup product by SKU' })
  findBySku(@Param('sku') sku: string) {
    return this.productsService.findBySku(sku);
  }

  @Post()
  @RequirePermissions(Permission.ADD_PRODUCTS)
  @ApiOperation({ summary: 'Create a new product (records opening STOCK_IN if initialStock > 0)' })
  create(@Body() dto: CreateProductDto, @CurrentUser() actor: RequestUser, @Req() req: Request) {
    return this.productsService.create(dto, actor, req.ip);
  }

  @Get(':id')
  @RequirePermissions(Permission.VIEW_PRODUCTS)
  @ApiOperation({ summary: 'Get product details and recent stock movement history' })
  findOne(@Param('id') id: string) {
    return this.productsService.findOne(id);
  }

  @Patch(':id')
  @Roles(Role.OWNER)
  @ApiOperation({ summary: 'Update product metadata (stock must be changed via inventory)' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateProductDto,
    @CurrentUser() actor: RequestUser,
    @Req() req: Request,
  ) {
    return this.productsService.update(id, dto, actor, req.ip);
  }

  @Delete(':id')
  @Roles(Role.OWNER)
  @ApiOperation({ summary: 'Archive a product (soft delete, Owner only)' })
  archive(@Param('id') id: string, @CurrentUser() actor: RequestUser, @Req() req: Request) {
    return this.productsService.archive(id, actor, req.ip);
  }
}
