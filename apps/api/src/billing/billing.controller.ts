import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Permission, Role } from '@barber-pos/shared';
import { Roles } from '../common/decorators/roles.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { CurrentUser, RequestUser } from '../common/decorators/current-user.decorator';
import { BillingService } from './billing.service';
import { CancelSaleDto, CreateSaleDto, ListSalesQueryDto } from './dto/billing.dto';

@ApiTags('Billing')
@ApiBearerAuth()
@Controller('billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get()
  @RequirePermissions(Permission.VIEW_OWN_BILLS)
  @ApiOperation({ summary: 'List sales and invoices (Employees see own bills only)' })
  findAll(@Query() query: ListSalesQueryDto, @CurrentUser() actor: RequestUser) {
    return this.billingService.findAll(query, actor);
  }

  @Post()
  @RequirePermissions(Permission.CREATE_BILLS)
  @ApiOperation({
    summary: 'Create a transaction-safe bill (validates prices, deducts stock, records payments)',
  })
  createSale(@Body() dto: CreateSaleDto, @CurrentUser() actor: RequestUser, @Req() req: Request) {
    return this.billingService.createSale(dto, actor, req.ip);
  }

  @Get('my-dashboard')
  @RequirePermissions(Permission.VIEW_OWN_BILLS)
  @ApiOperation({ summary: "Get authenticated employee's real-time today stats (Asia/Kolkata)" })
  getMyDashboard(@CurrentUser() actor: RequestUser) {
    return this.billingService.getMyDashboard(actor);
  }

  @Get(':id')
  @RequirePermissions(Permission.VIEW_OWN_BILLS)
  @ApiOperation({ summary: 'Get invoice details and payment records' })
  findOne(@Param('id') id: string, @CurrentUser() actor: RequestUser) {
    return this.billingService.findOne(id, actor);
  }

  @Get(':id/receipt')
  @RequirePermissions(Permission.VIEW_OWN_BILLS)
  @ApiOperation({ summary: 'Get printable receipt data and WhatsApp share payload' })
  getReceipt(@Param('id') id: string, @CurrentUser() actor: RequestUser) {
    return this.billingService.getReceipt(id, actor);
  }

  @Post(':id/cancel')
  @Roles(Role.OWNER)
  @ApiOperation({ summary: 'Cancel an invoice with stock & payment reversal (Owner only)' })
  cancelSale(
    @Param('id') id: string,
    @Body() dto: CancelSaleDto,
    @CurrentUser() actor: RequestUser,
    @Req() req: Request,
  ) {
    return this.billingService.cancelSale(id, dto, actor, req.ip);
  }
}
