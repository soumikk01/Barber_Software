import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Role } from '@barber-pos/shared';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser, RequestUser } from '../common/decorators/current-user.decorator';
import { ServicesService } from './services.service';
import { CreateServiceDto, ListServicesQueryDto, UpdateServiceDto } from './dto/service.dto';

@ApiTags('Services')
@ApiBearerAuth()
@Controller('services')
export class ServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  @Get()
  @ApiOperation({ summary: 'List services with search and category filters' })
  findAll(@Query() query: ListServicesQueryDto) {
    return this.servicesService.findAll(query);
  }

  @Post()
  @Roles(Role.OWNER)
  @ApiOperation({ summary: 'Create a barber service (Owner only)' })
  create(@Body() dto: CreateServiceDto, @CurrentUser() actor: RequestUser, @Req() req: Request) {
    return this.servicesService.create(dto, actor, req.ip);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get service details and sales history stats' })
  findOne(@Param('id') id: string) {
    return this.servicesService.findOne(id);
  }

  @Patch(':id')
  @Roles(Role.OWNER)
  @ApiOperation({ summary: 'Update a service (historical invoices stay untouched)' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateServiceDto,
    @CurrentUser() actor: RequestUser,
    @Req() req: Request,
  ) {
    return this.servicesService.update(id, dto, actor, req.ip);
  }

  @Delete(':id')
  @Roles(Role.OWNER)
  @ApiOperation({ summary: 'Archive a service (soft delete, Owner only)' })
  archive(@Param('id') id: string, @CurrentUser() actor: RequestUser, @Req() req: Request) {
    return this.servicesService.archive(id, actor, req.ip);
  }
}
