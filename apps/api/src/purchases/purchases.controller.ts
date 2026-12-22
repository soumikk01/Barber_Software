import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Role } from '@barber-pos/shared';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser, RequestUser } from '../common/decorators/current-user.decorator';
import { PurchasesService } from './purchases.service';
import {
  CreatePurchaseDto,
  ListPurchasesQueryDto,
  UpdatePurchaseDto,
} from './dto/purchase.dto';

@ApiTags('Purchases')
@ApiBearerAuth()
@Roles(Role.OWNER)
@Controller('purchases')
export class PurchasesController {
  constructor(private readonly purchasesService: PurchasesService) {}

  @Get()
  @ApiOperation({ summary: 'List purchases (Owner only)' })
  findAll(@Query() query: ListPurchasesQueryDto) {
    return this.purchasesService.findAll(query);
  }

  @Post()
  @ApiOperation({ summary: 'Create a draft purchase order (does NOT update stock)' })
  create(@Body() dto: CreatePurchaseDto, @CurrentUser() actor: RequestUser, @Req() req: Request) {
    return this.purchasesService.create(dto, actor, req.ip);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get purchase details (Owner only)' })
  findOne(@Param('id') id: string) {
    return this.purchasesService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update purchase payment status or metadata (Owner only)' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdatePurchaseDto,
    @CurrentUser() actor: RequestUser,
    @Req() req: Request,
  ) {
    return this.purchasesService.update(id, dto, actor, req.ip);
  }

  @Post(':id/receive')
  @ApiOperation({ summary: 'Receive a draft purchase and record STOCK_IN movements atomically' })
  receive(@Param('id') id: string, @CurrentUser() actor: RequestUser, @Req() req: Request) {
    return this.purchasesService.receive(id, actor, req.ip);
  }
}
