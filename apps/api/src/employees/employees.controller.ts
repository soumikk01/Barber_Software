import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Role } from '@barber-pos/shared';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser, RequestUser } from '../common/decorators/current-user.decorator';
import { EmployeesService } from './employees.service';
import {
  CreateEmployeeDto,
  ListEmployeesQueryDto,
  ResetEmployeePasswordDto,
  UpdateEmployeeDto,
  UpdateEmployeeStatusDto,
} from './dto/employee.dto';

@ApiTags('Employees')
@ApiBearerAuth()
@Roles(Role.OWNER)
@Controller('employees')
export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) {}

  @Get()
  @ApiOperation({ summary: 'List employees with filtering and pagination (Owner only)' })
  findAll(@Query() query: ListEmployeesQueryDto) {
    return this.employeesService.findAll(query);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new employee account (Owner only)' })
  create(@Body() dto: CreateEmployeeDto, @CurrentUser() actor: RequestUser, @Req() req: Request) {
    return this.employeesService.create(dto, actor, req.ip);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get employee details, sales stats, and activity (Owner only)' })
  findOne(@Param('id') id: string) {
    return this.employeesService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update employee details and permissions (Owner only)' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateEmployeeDto,
    @CurrentUser() actor: RequestUser,
    @Req() req: Request,
  ) {
    return this.employeesService.update(id, dto, actor, req.ip);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Activate or deactivate an employee (Owner only)' })
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateEmployeeStatusDto,
    @CurrentUser() actor: RequestUser,
    @Req() req: Request,
  ) {
    return this.employeesService.updateStatus(id, dto, actor, req.ip);
  }

  @Post(':id/reset-password')
  @ApiOperation({ summary: 'Reset employee password and revoke sessions (Owner only)' })
  resetPassword(
    @Param('id') id: string,
    @Body() dto: ResetEmployeePasswordDto,
    @CurrentUser() actor: RequestUser,
    @Req() req: Request,
  ) {
    return this.employeesService.resetPassword(id, dto, actor, req.ip);
  }
}
