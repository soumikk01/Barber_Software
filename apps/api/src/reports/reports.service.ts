import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import {
  BUSINESS_TIMEZONE,
  DashboardResponse,
  PaymentMethod,
  PaymentType,
  ReportPreset,
  Role,
  SaleItemType,
  SaleStatus,
  getIstDateParts,
  getIstDateRangeForPreset,
  istEndOfDay,
  istStartOfDay,
  paiseToRupees,
} from '@barber-pos/shared';
import { buildCsv, toId } from '../common/utils/helpers';

export interface ReportFilterParams {
  preset?: ReportPreset;
  from?: string;
  to?: string;
  groupBy?: 'day' | 'week' | 'month';
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

@Injectable()
export class ReportsService {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  private resolveRange(params: ReportFilterParams) {
    const preset = params.preset ?? ReportPreset.LAST_30_DAYS;
    return getIstDateRangeForPreset(preset, params.from, params.to);
  }

  private pctChange(current: number, previous: number): number | null {
    if (previous <= 0) {
      return current > 0 ? null : 0;
    }
    return Math.round(((current - previous) / previous) * 1000) / 10;
  }

  async getDashboard(): Promise<DashboardResponse> {
    const now = new Date();
    const today = getIstDateParts(now);

    const shiftDays = (delta: number) => {
      const d = new Date(Date.UTC(today.year, today.month - 1, today.day + delta));
      return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
    };

    const yest = shiftDays(-1);
    const todayFrom = istStartOfDay(today.year, today.month, today.day);
    const todayTo = istEndOfDay(today.year, today.month, today.day);
    const yestFrom = istStartOfDay(yest.year, yest.month, yest.day);
    const yestTo = istEndOfDay(yest.year, yest.month, yest.day);

    const weekStartParts = shiftDays(-6);
    const prevWeekStartParts = shiftDays(-13);
    const prevWeekEndParts = shiftDays(-7);
    const weekFrom = istStartOfDay(weekStartParts.year, weekStartParts.month, weekStartParts.day);
    const prevWeekFrom = istStartOfDay(
      prevWeekStartParts.year,
      prevWeekStartParts.month,
      prevWeekStartParts.day,
    );
    const prevWeekTo = istEndOfDay(
      prevWeekEndParts.year,
      prevWeekEndParts.month,
      prevWeekEndParts.day,
    );

    const monthFrom = istStartOfDay(today.year, today.month, 1);
    const prevMonthYear = today.month === 1 ? today.year - 1 : today.year;
    const prevMonth = today.month === 1 ? 12 : today.month - 1;
    const prevMonthLastDay = new Date(Date.UTC(today.year, today.month - 1, 0)).getUTCDate();
    const prevMonthFrom = istStartOfDay(prevMonthYear, prevMonth, 1);
    const prevMonthTo = istEndOfDay(prevMonthYear, prevMonth, prevMonthLastDay);

    const twelveMonthsAgoYear = today.month === 12 ? today.year : today.year - 1;
    const twelveMonthsAgoMonth = today.month === 12 ? 1 : today.month + 1;
    const twelveMonthsFrom = istStartOfDay(twelveMonthsAgoYear, twelveMonthsAgoMonth, 1);

    const salesCol = this.connection.collection('sales');
    const paymentsCol = this.connection.collection('payments');
    const customersCol = this.connection.collection('customers');
    const usersCol = this.connection.collection('users');
    const productsCol = this.connection.collection('products');

    const revenueInRange = async (from: Date, to: Date): Promise<number> => {
      const res = await salesCol
        .aggregate([
          { $match: { status: SaleStatus.COMPLETED, createdAt: { $gte: from, $lte: to } } },
          { $group: { _id: null, total: { $sum: '$grandTotalPaise' } } },
        ])
        .toArray();
      return (res[0]?.total as number) ?? 0;
    };

    const [
      todayRev,
      yestRev,
      weekRev,
      prevWeekRev,
      monthRev,
      prevMonthRev,
      totalBills,
      totalCustomers,
      totalEmployees,
      totalProducts,
      lowStockProducts,
      dailyAgg,
      monthlyAgg,
      paymentAgg,
      bestProductsAgg,
      popularServicesAgg,
      employeePerfAgg,
      recentDocs,
    ] = await Promise.all([
      revenueInRange(todayFrom, todayTo),
      revenueInRange(yestFrom, yestTo),
      revenueInRange(weekFrom, todayTo),
      revenueInRange(prevWeekFrom, prevWeekTo),
      revenueInRange(monthFrom, todayTo),
      revenueInRange(prevMonthFrom, prevMonthTo),
      salesCol.countDocuments({ status: SaleStatus.COMPLETED }),
      customersCol.countDocuments({}),
      usersCol.countDocuments({ role: Role.EMPLOYEE, status: 'ACTIVE' }),
      productsCol.countDocuments({ isArchived: { $ne: true } }),
      productsCol.countDocuments({
        isArchived: { $ne: true },
        isActive: true,
        $expr: { $lte: ['$currentStock', '$lowStockThreshold'] },
      }),
      salesCol
        .aggregate([
          { $match: { status: SaleStatus.COMPLETED, createdAt: { $gte: weekFrom, $lte: todayTo } } },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: '%Y-%m-%d',
                  date: '$createdAt',
                  timezone: BUSINESS_TIMEZONE,
                },
              },
              revenuePaise: { $sum: '$grandTotalPaise' },
              billCount: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ])
        .toArray(),
      salesCol
        .aggregate([
          {
            $match: {
              status: SaleStatus.COMPLETED,
              createdAt: { $gte: twelveMonthsFrom, $lte: todayTo },
            },
          },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: '%Y-%m',
                  date: '$createdAt',
                  timezone: BUSINESS_TIMEZONE,
                },
              },
              revenuePaise: { $sum: '$grandTotalPaise' },
              billCount: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ])
        .toArray(),
      paymentsCol
        .aggregate([
          { $match: { createdAt: { $gte: monthFrom, $lte: todayTo } } },
          {
            $group: {
              _id: '$method',
              amountPaise: {
                $sum: {
                  $cond: [
                    { $eq: ['$type', PaymentType.PAYMENT] },
                    '$amountPaise',
                    { $multiply: ['$amountPaise', -1] },
                  ],
                },
              },
              count: {
                $sum: { $cond: [{ $eq: ['$type', PaymentType.PAYMENT] }, 1, 0] },
              },
            },
          },
        ])
        .toArray(),
      salesCol
        .aggregate([
          { $match: { status: SaleStatus.COMPLETED } },
          { $unwind: '$items' },
          { $match: { 'items.itemType': SaleItemType.PRODUCT } },
          {
            $group: {
              _id: '$items.itemId',
              name: { $first: '$items.name' },
              quantitySold: { $sum: '$items.quantity' },
              revenuePaise: { $sum: '$items.lineTotalPaise' },
            },
          },
          { $sort: { revenuePaise: -1 } },
          { $limit: 5 },
        ])
        .toArray(),
      salesCol
        .aggregate([
          { $match: { status: SaleStatus.COMPLETED } },
          { $unwind: '$items' },
          { $match: { 'items.itemType': SaleItemType.SERVICE } },
          {
            $group: {
              _id: '$items.itemId',
              name: { $first: '$items.name' },
              count: { $sum: '$items.quantity' },
              revenuePaise: { $sum: '$items.lineTotalPaise' },
            },
          },
          { $sort: { count: -1, revenuePaise: -1 } },
          { $limit: 5 },
        ])
        .toArray(),
      salesCol
        .aggregate([
          { $match: { status: SaleStatus.COMPLETED } },
          {
            $group: {
              _id: '$employeeId',
              name: { $first: '$employeeSnapshot.name' },
              billCount: { $sum: 1 },
              revenuePaise: { $sum: '$grandTotalPaise' },
            },
          },
          { $sort: { revenuePaise: -1 } },
          { $limit: 5 },
        ])
        .toArray(),
      salesCol.find({}).sort({ createdAt: -1 }).limit(10).toArray(),
    ]);

    // Zero-fill last 7 days in IST
    const dailyMap = new Map(
      dailyAgg.map((d) => [d._id as string, { revenuePaise: d.revenuePaise as number, billCount: d.billCount as number }]),
    );
    const dailySales: DashboardResponse['dailySales'] = [];
    for (let offset = -6; offset <= 0; offset++) {
      const p = shiftDays(offset);
      const key = `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
      const hit = dailyMap.get(key);
      dailySales.push({
        date: key,
        label: `${p.day} ${MONTH_NAMES[p.month - 1]}`,
        revenuePaise: hit?.revenuePaise ?? 0,
        billCount: hit?.billCount ?? 0,
      });
    }

    // Zero-fill last 12 months
    const monthlyMap = new Map(
      monthlyAgg.map((m) => [m._id as string, { revenuePaise: m.revenuePaise as number, billCount: m.billCount as number }]),
    );
    const monthlyRevenue: DashboardResponse['monthlyRevenue'] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(Date.UTC(today.year, today.month - 1 - i, 1));
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth() + 1;
      const key = `${y}-${String(m).padStart(2, '0')}`;
      const hit = monthlyMap.get(key);
      monthlyRevenue.push({
        month: key,
        label: `${MONTH_NAMES[m - 1]} ${String(y).slice(2)}`,
        revenuePaise: hit?.revenuePaise ?? 0,
        billCount: hit?.billCount ?? 0,
      });
    }

    const paymentMap = new Map(
      paymentAgg.map((p) => [
        p._id as PaymentMethod,
        { amountPaise: Math.max(0, (p.amountPaise as number) ?? 0), count: (p.count as number) ?? 0 },
      ]),
    );
    const paymentMethods = Object.values(PaymentMethod).map((method) => ({
      method,
      amountPaise: paymentMap.get(method)?.amountPaise ?? 0,
      count: paymentMap.get(method)?.count ?? 0,
    }));

    const hasAnyData =
      totalBills > 0 || totalProducts > 0 || totalCustomers > 0 || totalEmployees > 0;

    return {
      hasAnyData,
      generatedAt: now.toISOString(),
      timezone: BUSINESS_TIMEZONE,
      summary: {
        todayRevenuePaise: {
          value: todayRev,
          previousValue: yestRev,
          changePercent: this.pctChange(todayRev, yestRev),
        },
        weeklyRevenuePaise: {
          value: weekRev,
          previousValue: prevWeekRev,
          changePercent: this.pctChange(weekRev, prevWeekRev),
        },
        monthlyRevenuePaise: {
          value: monthRev,
          previousValue: prevMonthRev,
          changePercent: this.pctChange(monthRev, prevMonthRev),
        },
        totalBills,
        totalCustomers,
        totalEmployees,
        totalProducts,
        lowStockProducts,
      },
      dailySales,
      monthlyRevenue,
      paymentMethods,
      bestSellingProducts: bestProductsAgg.map((p) => ({
        productId: toId(p._id),
        name: p.name as string,
        quantitySold: p.quantitySold as number,
        revenuePaise: p.revenuePaise as number,
      })),
      popularServices: popularServicesAgg.map((s) => ({
        serviceId: toId(s._id),
        name: s.name as string,
        count: s.count as number,
        revenuePaise: s.revenuePaise as number,
      })),
      employeePerformance: employeePerfAgg.map((e) => ({
        employeeId: toId(e._id),
        name: e.name as string,
        billCount: e.billCount as number,
        revenuePaise: e.revenuePaise as number,
      })),
      recentTransactions: recentDocs.map((s) => ({
        id: toId(s),
        invoiceNumber: s.invoiceNumber as string,
        saleType: s.saleType,
        customerId: s.customerId ? toId(s.customerId) : undefined,
        customerSnapshot: s.customerSnapshot,
        employeeId: toId(s.employeeId),
        employeeSnapshot: s.employeeSnapshot,
        items: s.items ?? [],
        subtotalPaise: s.subtotalPaise,
        discountPaise: s.discountPaise,
        taxPaise: s.taxPaise,
        grandTotalPaise: s.grandTotalPaise,
        paidPaise: s.paidPaise,
        paymentSummary: s.paymentSummary ?? [],
        primaryPaymentMethod: s.primaryPaymentMethod,
        paymentStatus: s.paymentStatus,
        status: s.status,
        createdAt: new Date(s.createdAt as Date).toISOString(),
        updatedAt: new Date(s.updatedAt as Date).toISOString(),
      })),
    };
  }

  async getSalesReport(params: ReportFilterParams) {
    const range = this.resolveRange(params);
    const groupBy = params.groupBy ?? 'day';
    const formatMap: Record<string, string> = {
      day: '%Y-%m-%d',
      week: '%G-W%V',
      month: '%Y-%m',
    };
    const dateFormat = formatMap[groupBy] ?? '%Y-%m-%d';

    const salesCol = this.connection.collection('sales');
    const [series, totalsAgg] = await Promise.all([
      salesCol
        .aggregate([
          {
            $match: {
              status: SaleStatus.COMPLETED,
              createdAt: { $gte: range.from, $lte: range.to },
            },
          },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: dateFormat,
                  date: '$createdAt',
                  timezone: BUSINESS_TIMEZONE,
                },
              },
              billCount: { $sum: 1 },
              subtotalPaise: { $sum: '$subtotalPaise' },
              discountPaise: { $sum: '$discountPaise' },
              taxPaise: { $sum: '$taxPaise' },
              revenuePaise: { $sum: '$grandTotalPaise' },
            },
          },
          { $sort: { _id: 1 } },
        ])
        .toArray(),
      salesCol
        .aggregate([
          {
            $match: {
              status: SaleStatus.COMPLETED,
              createdAt: { $gte: range.from, $lte: range.to },
            },
          },
          {
            $group: {
              _id: null,
              totalBills: { $sum: 1 },
              subtotalPaise: { $sum: '$subtotalPaise' },
              discountPaise: { $sum: '$discountPaise' },
              taxPaise: { $sum: '$taxPaise' },
              revenuePaise: { $sum: '$grandTotalPaise' },
            },
          },
        ])
        .toArray(),
    ]);

    const t = totalsAgg[0] ?? {
      totalBills: 0,
      subtotalPaise: 0,
      discountPaise: 0,
      taxPaise: 0,
      revenuePaise: 0,
    };

    return {
      range: { from: range.fromKey, to: range.toKey, timezone: BUSINESS_TIMEZONE },
      groupBy,
      totals: {
        totalBills: t.totalBills as number,
        subtotalPaise: t.subtotalPaise as number,
        discountPaise: t.discountPaise as number,
        taxPaise: t.taxPaise as number,
        revenuePaise: t.revenuePaise as number,
        averageBillPaise: t.totalBills ? Math.round((t.revenuePaise as number) / (t.totalBills as number)) : 0,
      },
      rows: series.map((r) => ({
        period: r._id as string,
        billCount: r.billCount as number,
        subtotalPaise: r.subtotalPaise as number,
        discountPaise: r.discountPaise as number,
        taxPaise: r.taxPaise as number,
        revenuePaise: r.revenuePaise as number,
      })),
    };
  }

  async getProductsReport(params: ReportFilterParams) {
    const range = this.resolveRange(params);
    const salesCol = this.connection.collection('sales');
    const rows = await salesCol
      .aggregate([
        {
          $match: {
            status: SaleStatus.COMPLETED,
            createdAt: { $gte: range.from, $lte: range.to },
          },
        },
        { $unwind: '$items' },
        { $match: { 'items.itemType': SaleItemType.PRODUCT } },
        {
          $group: {
            _id: '$items.itemId',
            name: { $first: '$items.name' },
            sku: { $first: '$items.sku' },
            quantitySold: { $sum: '$items.quantity' },
            revenuePaise: { $sum: '$items.lineTotalPaise' },
            costPaise: { $sum: { $multiply: ['$items.costPricePaise', '$items.quantity'] } },
            avgSellingPricePaise: { $avg: '$items.unitPricePaise' },
            avgCostPricePaise: { $avg: '$items.costPricePaise' },
          },
        },
        { $sort: { revenuePaise: -1 } },
      ])
      .toArray();

    return {
      range: { from: range.fromKey, to: range.toKey, timezone: BUSINESS_TIMEZONE },
      rows: rows.map((r) => {
        const rev = (r.revenuePaise as number) ?? 0;
        const cost = (r.costPaise as number) ?? 0;
        const grossProfitPaise = cost > 0 ? rev - cost : null;
        const marginPercent =
          grossProfitPaise !== null && rev > 0 ? Math.round((grossProfitPaise / rev) * 1000) / 10 : null;
        return {
          productId: toId(r._id),
          name: r.name as string,
          sku: (r.sku as string) ?? '',
          quantitySold: r.quantitySold as number,
          avgCostPricePaise: Math.round((r.avgCostPricePaise as number) ?? 0),
          avgSellingPricePaise: Math.round((r.avgSellingPricePaise as number) ?? 0),
          revenuePaise: rev,
          costPaise: cost,
          estimatedGrossProfitPaise: grossProfitPaise,
          estimatedMarginPercent: marginPercent,
        };
      }),
    };
  }

  async getServicesReport(params: ReportFilterParams) {
    const range = this.resolveRange(params);
    const rows = await this.connection
      .collection('sales')
      .aggregate([
        {
          $match: {
            status: SaleStatus.COMPLETED,
            createdAt: { $gte: range.from, $lte: range.to },
          },
        },
        { $unwind: '$items' },
        { $match: { 'items.itemType': SaleItemType.SERVICE } },
        {
          $group: {
            _id: '$items.itemId',
            name: { $first: '$items.name' },
            salesCount: { $sum: '$items.quantity' },
            revenuePaise: { $sum: '$items.lineTotalPaise' },
            avgPricePaise: { $avg: '$items.unitPricePaise' },
          },
        },
        { $sort: { revenuePaise: -1 } },
      ])
      .toArray();

    return {
      range: { from: range.fromKey, to: range.toKey, timezone: BUSINESS_TIMEZONE },
      rows: rows.map((r) => ({
        serviceId: toId(r._id),
        name: r.name as string,
        salesCount: r.salesCount as number,
        avgPricePaise: Math.round((r.avgPricePaise as number) ?? 0),
        revenuePaise: r.revenuePaise as number,
      })),
    };
  }

  async getEmployeesReport(params: ReportFilterParams) {
    const range = this.resolveRange(params);
    const rows = await this.connection
      .collection('sales')
      .aggregate([
        {
          $match: {
            status: SaleStatus.COMPLETED,
            createdAt: { $gte: range.from, $lte: range.to },
          },
        },
        {
          $group: {
            _id: '$employeeId',
            name: { $first: '$employeeSnapshot.name' },
            employeeCode: { $first: '$employeeSnapshot.employeeCode' },
            billCount: { $sum: 1 },
            revenuePaise: { $sum: '$grandTotalPaise' },
            avgBillPaise: { $avg: '$grandTotalPaise' },
          },
        },
        { $sort: { revenuePaise: -1 } },
      ])
      .toArray();

    return {
      range: { from: range.fromKey, to: range.toKey, timezone: BUSINESS_TIMEZONE },
      rows: rows.map((r) => ({
        employeeId: toId(r._id),
        name: r.name as string,
        employeeCode: r.employeeCode as string | undefined,
        billCount: r.billCount as number,
        revenuePaise: r.revenuePaise as number,
        averageBillPaise: Math.round((r.avgBillPaise as number) ?? 0),
      })),
    };
  }

  async getPaymentsReport(params: ReportFilterParams) {
    const range = this.resolveRange(params);
    const rows = await this.connection
      .collection('payments')
      .aggregate([
        { $match: { createdAt: { $gte: range.from, $lte: range.to } } },
        {
          $group: {
            _id: '$method',
            collectedPaise: {
              $sum: { $cond: [{ $eq: ['$type', PaymentType.PAYMENT] }, '$amountPaise', 0] },
            },
            refundedPaise: {
              $sum: { $cond: [{ $eq: ['$type', PaymentType.REFUND] }, '$amountPaise', 0] },
            },
            transactionCount: {
              $sum: { $cond: [{ $eq: ['$type', PaymentType.PAYMENT] }, 1, 0] },
            },
          },
        },
      ])
      .toArray();

    const map = new Map(rows.map((r) => [r._id as PaymentMethod, r]));
    return {
      range: { from: range.fromKey, to: range.toKey, timezone: BUSINESS_TIMEZONE },
      rows: Object.values(PaymentMethod).map((method) => {
        const hit = map.get(method);
        const collected = (hit?.collectedPaise as number) ?? 0;
        const refunded = (hit?.refundedPaise as number) ?? 0;
        return {
          method,
          transactionCount: (hit?.transactionCount as number) ?? 0,
          collectedPaise: collected,
          refundedPaise: refunded,
          netPaise: collected - refunded,
        };
      }),
    };
  }

  async getInventoryReport() {
    const products = await this.connection
      .collection('products')
      .find({ isArchived: { $ne: true } })
      .sort({ currentStock: 1 })
      .toArray();

    let totalCostPaise = 0;
    let totalRetailPaise = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;

    const rows = products.map((p) => {
      const stock = (p.currentStock as number) ?? 0;
      const positiveStock = Math.max(0, stock);
      const costValue = positiveStock * ((p.purchasePricePaise as number) ?? 0);
      const retailValue = positiveStock * ((p.sellingPricePaise as number) ?? 0);
      totalCostPaise += costValue;
      totalRetailPaise += retailValue;
      if (stock <= 0) outOfStockCount++;
      else if (stock <= ((p.lowStockThreshold as number) ?? 0)) lowStockCount++;

      return {
        productId: toId(p),
        name: p.name as string,
        sku: p.sku as string,
        currentStock: stock,
        lowStockThreshold: (p.lowStockThreshold as number) ?? 0,
        purchasePricePaise: (p.purchasePricePaise as number) ?? 0,
        sellingPricePaise: (p.sellingPricePaise as number) ?? 0,
        costValuePaise: costValue,
        retailValuePaise: retailValue,
        status: stock <= 0 ? 'OUT_OF_STOCK' : stock <= ((p.lowStockThreshold as number) ?? 0) ? 'LOW_STOCK' : 'IN_STOCK',
      };
    });

    return {
      summary: {
        totalProducts: rows.length,
        lowStockCount,
        outOfStockCount,
        totalCostValuePaise: totalCostPaise,
        totalRetailValuePaise: totalRetailPaise,
      },
      rows,
    };
  }

  async getExpensesReport(params: ReportFilterParams) {
    const range = this.resolveRange(params);
    const rows = await this.connection
      .collection('expenses')
      .aggregate([
        { $match: { expenseDate: { $gte: range.from, $lte: range.to } } },
        {
          $group: {
            _id: '$category',
            count: { $sum: 1 },
            totalAmountPaise: { $sum: '$amountPaise' },
          },
        },
        { $sort: { totalAmountPaise: -1 } },
      ])
      .toArray();

    const totalExpensesPaise = rows.reduce((s, r) => s + ((r.totalAmountPaise as number) ?? 0), 0);

    return {
      range: { from: range.fromKey, to: range.toKey, timezone: BUSINESS_TIMEZONE },
      totalExpensesPaise,
      rows: rows.map((r) => ({
        category: r._id as string,
        count: r.count as number,
        totalAmountPaise: r.totalAmountPaise as number,
      })),
    };
  }

  async getGrossProfitReport(params: ReportFilterParams) {
    const range = this.resolveRange(params);
    const [salesBreakdown, expensesReport] = await Promise.all([
      this.connection
        .collection('sales')
        .aggregate([
          {
            $match: {
              status: SaleStatus.COMPLETED,
              createdAt: { $gte: range.from, $lte: range.to },
            },
          },
          { $unwind: '$items' },
          {
            $group: {
              _id: '$items.itemType',
              revenuePaise: { $sum: '$items.lineTotalPaise' },
              costPaise: {
                $sum: {
                  $cond: [
                    { $eq: ['$items.itemType', SaleItemType.PRODUCT] },
                    { $multiply: ['$items.costPricePaise', '$items.quantity'] },
                    0,
                  ],
                },
              },
              itemsWithKnownCost: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ['$items.itemType', SaleItemType.PRODUCT] },
                        { $gt: ['$items.costPricePaise', 0] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              productLineCount: {
                $sum: {
                  $cond: [{ $eq: ['$items.itemType', SaleItemType.PRODUCT] }, 1, 0],
                },
              },
            },
          },
        ])
        .toArray(),
      this.getExpensesReport(params),
    ]);

    const productRow = salesBreakdown.find((r) => r._id === SaleItemType.PRODUCT);
    const serviceRow = salesBreakdown.find((r) => r._id === SaleItemType.SERVICE);

    const productRevenuePaise = (productRow?.revenuePaise as number) ?? 0;
    const productCostPaise = (productRow?.costPaise as number) ?? 0;
    const serviceRevenuePaise = (serviceRow?.revenuePaise as number) ?? 0;
    const totalRevenuePaise = productRevenuePaise + serviceRevenuePaise;
    const productLineCount = (productRow?.productLineCount as number) ?? 0;
    const itemsWithKnownCost = (productRow?.itemsWithKnownCost as number) ?? 0;
    const hasReliableProductCost = productLineCount === 0 || itemsWithKnownCost === productLineCount;

    const estimatedProductGrossProfitPaise = hasReliableProductCost
      ? productRevenuePaise - productCostPaise
      : null;

    const operatingExpensesPaise = expensesReport.totalExpensesPaise;
    const estimatedGrossOperatingProfitPaise =
      estimatedProductGrossProfitPaise !== null
        ? serviceRevenuePaise + estimatedProductGrossProfitPaise - operatingExpensesPaise
        : null;

    return {
      range: { from: range.fromKey, to: range.toKey, timezone: BUSINESS_TIMEZONE },
      productRevenuePaise,
      productCostPaise,
      serviceRevenuePaise,
      totalRevenuePaise,
      hasReliableProductCost,
      estimatedProductGrossProfitPaise,
      operatingExpensesPaise,
      estimatedNetAfterExpensesPaise: estimatedGrossOperatingProfitPaise,
      disclaimer:
        'Revenue is strictly separated from profit. Estimated product gross margin uses purchase cost snapshots recorded at the time of sale.',
    };
  }

  toSalesCsv(report: Awaited<ReturnType<ReportsService['getSalesReport']>>): string {
    return buildCsv(
      ['Period', 'Bills', 'Subtotal (INR)', 'Discount (INR)', 'Tax (INR)', 'Revenue (INR)'],
      report.rows.map((r) => [
        r.period,
        r.billCount,
        paiseToRupees(r.subtotalPaise).toFixed(2),
        paiseToRupees(r.discountPaise).toFixed(2),
        paiseToRupees(r.taxPaise).toFixed(2),
        paiseToRupees(r.revenuePaise).toFixed(2),
      ]),
    );
  }

  toProductsCsv(report: Awaited<ReturnType<ReportsService['getProductsReport']>>): string {
    return buildCsv(
      ['Product', 'SKU', 'Qty Sold', 'Avg Cost (INR)', 'Avg Sell (INR)', 'Revenue (INR)', 'Est. Gross Profit (INR)', 'Margin %'],
      report.rows.map((r) => [
        r.name,
        r.sku,
        r.quantitySold,
        paiseToRupees(r.avgCostPricePaise).toFixed(2),
        paiseToRupees(r.avgSellingPricePaise).toFixed(2),
        paiseToRupees(r.revenuePaise).toFixed(2),
        r.estimatedGrossProfitPaise !== null
          ? paiseToRupees(r.estimatedGrossProfitPaise).toFixed(2)
          : 'N/A',
        r.estimatedMarginPercent !== null ? `${r.estimatedMarginPercent}%` : 'N/A',
      ]),
    );
  }
}
