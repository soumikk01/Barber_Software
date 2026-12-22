import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Permission } from '@barber-pos/shared';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { CurrentUser, RequestUser } from '../common/decorators/current-user.decorator';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { InventoryService } from './inventory.service';
import { AdjustStockDto, ListMovementsQueryDto } from './dto/inventory.dto';

@ApiTags('Inventory')
@ApiBearerAuth()
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get()
  @RequirePermissions(Permission.VIEW_PRODUCTS)
  @ApiOperation({ summary: 'Inventory overview with summary valuation and stock list' })
  @ApiQuery({ name: 'filter', enum: ['all', 'low', 'out'], required: false })
  getOverview(@Query() query: PaginationQueryDto & { filter?: string }) {
    return this.inventoryService.getOverview(query);
  }

  @Get('low-stock')
  @RequirePermissions(Permission.VIEW_PRODUCTS)
  @ApiOperation({ summary: 'List low-stock and out-of-stock products' })
  getLowStock() {
    return this.inventoryService.getLowStock();
  }

  @Get('movements')
  @RequirePermissions(Permission.VIEW_PRODUCTS)
  @ApiOperation({ summary: 'List immutable stock movement history' })
  listMovements(@Query() query: ListMovementsQueryDto) {
    return this.inventoryService.listMovements(query);
  }

  @Post('adjustments')
  @RequirePermissions(Permission.UPDATE_INVENTORY)
  @ApiOperation({ summary: 'Record a stock adjustment with mandatory reason' })
  adjustStock(
    @Body() dto: AdjustStockDto,
    @CurrentUser() actor: RequestUser,
    @Req() req: Request,
  ) {
    return this.inventoryService.adjustStock(dto, actor, req.ip);
  }
}
