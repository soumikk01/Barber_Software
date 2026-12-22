import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Role } from '@barber-pos/shared';
import { Roles } from '../common/decorators/roles.decorator';
import { SkipTransform } from '../common/decorators/public.decorator';
import { CurrentUser, RequestUser } from '../common/decorators/current-user.decorator';
import { ExpensesService } from './expenses.service';
import {
  CreateExpenseDto,
  ListExpensesQueryDto,
  UpdateExpenseDto,
} from './dto/expense.dto';

@ApiTags('Expenses')
@ApiBearerAuth()
@Roles(Role.OWNER)
@Controller('expenses')
export class ExpensesController {
  constructor(private readonly expensesService: ExpensesService) {}

  @Get()
  @ApiOperation({ summary: 'List expenses with date/category filters (Owner only)' })
  findAll(@Query() query: ListExpensesQueryDto) {
    return this.expensesService.findAll(query);
  }

  @Get('export')
  @SkipTransform()
  @ApiOperation({ summary: 'Export expenses as CSV (Owner only)' })
  async exportCsv(@Query() query: ListExpensesQueryDto, @Res() res: Response) {
    const csv = await this.expensesService.exportCsv(query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="expenses-report.csv"');
    res.send(csv);
  }

  @Post()
  @ApiOperation({ summary: 'Record a business expense (Owner only)' })
  create(@Body() dto: CreateExpenseDto, @CurrentUser() actor: RequestUser, @Req() req: Request) {
    return this.expensesService.create(dto, actor, req.ip);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit an expense with audit tracking (Owner only)' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateExpenseDto,
    @CurrentUser() actor: RequestUser,
    @Req() req: Request,
  ) {
    return this.expensesService.update(id, dto, actor, req.ip);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an expense with audit tracking (Owner only)' })
  remove(@Param('id') id: string, @CurrentUser() actor: RequestUser, @Req() req: Request) {
    return this.expensesService.remove(id, actor, req.ip);
  }
}
