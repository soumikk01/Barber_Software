import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Role } from '@barber-pos/shared';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser, RequestUser } from '../common/decorators/current-user.decorator';
import {
  CreatePaymentDto,
  ListPaymentsQueryDto,
  PaymentsService,
  RefundPaymentDto,
} from './payments.service';

@ApiTags('Payments')
@ApiBearerAuth()
@Roles(Role.OWNER)
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get()
  @ApiOperation({ summary: 'List payment and refund ledger entries (Owner only)' })
  findAll(@Query() query: ListPaymentsQueryDto) {
    return this.paymentsService.findAll(query);
  }

  @Post()
  @ApiOperation({ summary: 'Record an additional payment against an invoice (Owner only)' })
  create(@Body() dto: CreatePaymentDto, @CurrentUser() actor: RequestUser, @Req() req: Request) {
    return this.paymentsService.createPayment(dto, actor, req.ip);
  }

  @Post(':id/refund')
  @ApiOperation({ summary: 'Issue a refund against a payment (Owner only)' })
  refund(
    @Param('id') id: string,
    @Body() dto: RefundPaymentDto,
    @CurrentUser() actor: RequestUser,
    @Req() req: Request,
  ) {
    return this.paymentsService.refundPayment(id, dto, actor, req.ip);
  }
}
