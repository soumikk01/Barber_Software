import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Permission } from '@barber-pos/shared';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { CurrentUser, RequestUser } from '../common/decorators/current-user.decorator';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { CustomersService } from './customers.service';
import { CreateCustomerDto, UpdateCustomerDto } from './dto/customer.dto';

@ApiTags('Customers')
@ApiBearerAuth()
@Controller('customers')
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Get()
  @RequirePermissions(Permission.VIEW_CUSTOMERS)
  @ApiOperation({ summary: 'List and search customers by name or phone number' })
  findAll(@Query() query: PaginationQueryDto) {
    return this.customersService.findAll(query);
  }

  @Post()
  @RequirePermissions(Permission.MANAGE_CUSTOMERS)
  @ApiOperation({ summary: 'Create a customer profile (phone optional for walk-ins)' })
  create(@Body() dto: CreateCustomerDto, @CurrentUser() actor: RequestUser, @Req() req: Request) {
    return this.customersService.create(dto, actor, req.ip);
  }

  @Get(':id')
  @RequirePermissions(Permission.VIEW_CUSTOMERS)
  @ApiOperation({ summary: 'Get customer details' })
  findOne(@Param('id') id: string) {
    return this.customersService.findOne(id);
  }

  @Patch(':id')
  @RequirePermissions(Permission.MANAGE_CUSTOMERS)
  @ApiOperation({ summary: 'Update customer profile' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateCustomerDto,
    @CurrentUser() actor: RequestUser,
    @Req() req: Request,
  ) {
    return this.customersService.update(id, dto, actor, req.ip);
  }

  @Get(':id/history')
  @RequirePermissions(Permission.VIEW_CUSTOMERS)
  @ApiOperation({ summary: 'Get customer bills, previous services, and previous products' })
  getHistory(@Param('id') id: string, @Query() query: PaginationQueryDto) {
    return this.customersService.getHistory(id, query);
  }
}
