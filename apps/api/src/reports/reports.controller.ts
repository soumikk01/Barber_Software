import { Controller, Get, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ReportPreset, Role } from '@barber-pos/shared';
import { Roles } from '../common/decorators/roles.decorator';
import { SkipTransform } from '../common/decorators/public.decorator';
import { ReportsService } from './reports.service';

@ApiTags('Reports')
@ApiBearerAuth()
@Roles(Role.OWNER)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Real-time dashboard metrics and charts (Asia/Kolkata)' })
  getDashboard() {
    return this.reportsService.getDashboard();
  }

  @Get('sales')
  @ApiOperation({ summary: 'Sales report grouped by day, week, or month' })
  @ApiQuery({ name: 'preset', enum: ReportPreset, required: false })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  @ApiQuery({ name: 'groupBy', enum: ['day', 'week', 'month'], required: false })
  @ApiQuery({ name: 'format', enum: ['json', 'csv'], required: false })
  async getSales(
    @Query('preset') preset: ReportPreset | undefined,
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Query('groupBy') groupBy: 'day' | 'week' | 'month' | undefined,
    @Query('format') format: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const report = await this.reportsService.getSalesReport({ preset, from, to, groupBy });
    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="sales-report.csv"');
      res.send(this.reportsService.toSalesCsv(report));
      return undefined;
    }
    return report;
  }

  @Get('sales/csv')
  @SkipTransform()
  @ApiOperation({ summary: 'Download sales report as CSV' })
  async getSalesCsv(
    @Query('preset') preset: ReportPreset | undefined,
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Query('groupBy') groupBy: 'day' | 'week' | 'month' | undefined,
    @Res() res: Response,
  ) {
    const report = await this.reportsService.getSalesReport({ preset, from, to, groupBy });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="sales-report.csv"');
    res.send(this.reportsService.toSalesCsv(report));
  }

  @Get('products')
  @ApiOperation({ summary: 'Product sales performance and estimated gross margin' })
  getProducts(
    @Query('preset') preset?: ReportPreset,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.reportsService.getProductsReport({ preset, from, to });
  }

  @Get('products/csv')
  @SkipTransform()
  @ApiOperation({ summary: 'Download product performance report as CSV' })
  async getProductsCsv(
    @Query('preset') preset: ReportPreset | undefined,
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Res() res: Response,
  ) {
    const report = await this.reportsService.getProductsReport({ preset, from, to });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="products-report.csv"');
    res.send(this.reportsService.toProductsCsv(report));
  }

  @Get('services')
  @ApiOperation({ summary: 'Service performance report' })
  getServices(
    @Query('preset') preset?: ReportPreset,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.reportsService.getServicesReport({ preset, from, to });
  }

  @Get('employees')
  @ApiOperation({ summary: 'Employee sales performance report' })
  getEmployees(
    @Query('preset') preset?: ReportPreset,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.reportsService.getEmployeesReport({ preset, from, to });
  }

  @Get('payments')
  @ApiOperation({ summary: 'Payment method breakdown report (net of refunds)' })
  getPayments(
    @Query('preset') preset?: ReportPreset,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.reportsService.getPaymentsReport({ preset, from, to });
  }

  @Get('inventory')
  @ApiOperation({ summary: 'Current inventory valuation and stock status report' })
  getInventory() {
    return this.reportsService.getInventoryReport();
  }

  @Get('expenses')
  @ApiOperation({ summary: 'Expenses summary report grouped by category' })
  getExpenses(
    @Query('preset') preset?: ReportPreset,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.reportsService.getExpensesReport({ preset, from, to });
  }

  @Get('gross-profit')
  @ApiOperation({ summary: 'Estimated gross profit report (clearly separated from revenue)' })
  getGrossProfit(
    @Query('preset') preset?: ReportPreset,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.reportsService.getGrossProfitReport({ preset, from, to });
  }
}
