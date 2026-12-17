import { Controller, Get, Query, Res, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { TransactionStatus, UserRole } from '@prisma/client';
import { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';

@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('reports')
export class ReportsController {
  constructor(private prisma: PrismaService) {}

  @Roles(UserRole.SUPERVISOR, UserRole.OWNER)
  @Get('dashboard')
  async dashboard() {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const in7Days = new Date();
    in7Days.setDate(in7Days.getDate() + 7);

    const in30Days = new Date();
    in30Days.setDate(in30Days.getDate() + 30);

    const [todayTx, todayReturns, allProducts, expiringBatches, allCompletedItems] = await Promise.all([
      this.prisma.transaction.findMany({
        where: {
          createdAt: { gte: startOfDay },
          status: { in: [TransactionStatus.COMPLETED, TransactionStatus.PARTIAL_RETURN] },
        },
        include: { payments: true },
      }),
      this.prisma.salesReturn.findMany({
        where: { createdAt: { gte: startOfDay } },
        include: {
          items: {
            include: {
              transactionItem: {
                include: { unit: { select: { conversionQty: true } } },
              },
            },
          },
        },
      }),
      this.prisma.product.findMany({
        where: { isActive: true },
        select: { id: true, name: true, sku: true, stockQty: true, minStock: true, baseUnitName: true },
      }),
      this.prisma.stockBatch.findMany({
        where: {
          remainingQty: { gt: 0 },
          expiredDate: { not: null, lte: in30Days },
        },
        include: { product: { select: { name: true, sku: true, baseUnitName: true } } },
        orderBy: { expiredDate: 'asc' },
      }),
      this.prisma.transactionItem.findMany({
        where: {
          transaction: {
            status: { in: [TransactionStatus.COMPLETED, TransactionStatus.PARTIAL_RETURN] },
          },
        },
        include: {
          product: { include: { category: true } },
          unit: { select: { conversionQty: true } },
          returnItems: true,
        },
      }),
    ]);

    const todayGrossRevenue = todayTx.reduce((sum, t) => sum + Number(t.grandTotal), 0);
    const todayRefunds = todayReturns.reduce((sum, r) => sum + Number(r.totalRefund), 0);
    const todayRevenue = Math.max(0, todayGrossRevenue - todayRefunds);

    const todayGrossCost = todayTx.reduce((sum, t) => sum + Number(t.totalCost), 0);
    const todayReturnedGoodCost = todayReturns.reduce((sum, r) => {
      return (
        sum +
        r.items.reduce((s, ri) => {
          if (ri.condition !== 'GOOD') return s;
          const baseQty = Number(ri.qtyReturned) * Number(ri.transactionItem.unit.conversionQty);
          return s + baseQty * Number(ri.transactionItem.costPriceSnapshot);
        }, 0)
      );
    }, 0);
    const todayCost = Math.max(0, todayGrossCost - todayReturnedGoodCost);
    const lowStockProducts = allProducts.filter((p) => Number(p.stockQty) <= Number(p.minStock));

    const nearExpiry7 = expiringBatches.filter((b) => b.expiredDate && b.expiredDate <= in7Days);
    const nearExpiry30 = expiringBatches.filter((b) => b.expiredDate && b.expiredDate > in7Days);

    // Aggregate Top Selling Products & Category Breakdown (Net after Returns)
    const prodAgg = new Map<string, { id: string; sku: string; name: string; category: string; qtySold: number; revenue: number }>();
    const catAgg = new Map<string, { category: string; ordersCount: number; revenue: number }>();

    for (const item of allCompletedItems) {
      const p = item.product;
      const catName = p?.category?.name || 'Lainnya';
      const returnedBaseQty = item.returnItems.reduce(
        (s, ri) => s + Number(ri.qtyReturned) * Number(item.unit?.conversionQty || 1),
        0,
      );
      const returnedRev = item.returnItems.reduce((s, ri) => s + Number(ri.refundAmount), 0);

      const netQty = Math.max(0, Number(item.baseQtyDeducted) - returnedBaseQty);
      const netRev = Math.max(0, Number(item.subtotal) - returnedRev);
      if (netQty <= 0 && netRev <= 0) continue;

      const curP = prodAgg.get(item.productId) || {
        id: item.productId,
        sku: p?.sku || '',
        name: p?.name || 'Produk',
        category: catName,
        qtySold: 0,
        revenue: 0,
      };
      curP.qtySold += netQty;
      curP.revenue += netRev;
      prodAgg.set(item.productId, curP);

      const curC = catAgg.get(catName) || { category: catName, ordersCount: 0, revenue: 0 };
      curC.ordersCount += netQty;
      curC.revenue += netRev;
      catAgg.set(catName, curC);
    }

    const topProducts = Array.from(prodAgg.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    const categoryBreakdown = Array.from(catAgg.values()).sort((a, b) => b.revenue - a.revenue);

    // Real Hourly Trend buckets (08:00 to 22:00) from actual todayTx
    const hourSlots = [8, 10, 12, 14, 16, 18, 20, 22];
    const hourlyTrend = hourSlots.map((h) => {
      const bucketTxs = todayTx.filter((t) => {
        const localHour = new Date(t.createdAt).getHours();
        return localHour >= h - 1 && localHour <= h;
      });
      return {
        label: `${String(h).padStart(2, '0')}:00`,
        revenue: bucketTxs.reduce((s, t) => s + Number(t.grandTotal), 0),
        txCount: bucketTxs.length,
      };
    });

    const categoriesCount = await this.prisma.category.count();

    return {
      success: true,
      data: {
        todayTransactionCount: todayTx.length,
        todayRevenue,
        todayGrossProfit: todayRevenue - todayCost,
        avgOrderValue: todayTx.length > 0 ? Math.round(todayRevenue / todayTx.length) : 0,
        totalProductsCount: allProducts.length,
        categoriesCount,
        lowStockCount: lowStockProducts.length,
        lowStockProducts,
        nearExpiry7Count: nearExpiry7.length,
        nearExpiry7,
        nearExpiry30Count: nearExpiry30.length,
        nearExpiry30,
        topProducts,
        categoryBreakdown,
        hourlyTrend,
      },
    };
  }

  private parseDateRange(from?: string, to?: string) {
    const endDate = to ? new Date(`${to}T23:59:59.999Z`) : new Date();
    const startDate = from ? new Date(`${from}T00:00:00.000Z`) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    return { startDate, endDate };
  }

  @Roles(UserRole.SUPERVISOR, UserRole.OWNER)
  @Get('sales')
  async salesReport(
    @CurrentUser() user: AuthUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const { startDate, endDate } = this.parseDateRange(from, to);

    const [transactions, returns] = await Promise.all([
      this.prisma.transaction.findMany({
        where: {
          createdAt: { gte: startDate, lte: endDate },
          status: { in: [TransactionStatus.COMPLETED, TransactionStatus.PARTIAL_RETURN] },
        },
        include: {
          cashier: { select: { name: true } },
          payments: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.salesReturn.findMany({
        where: { createdAt: { gte: startDate, lte: endDate } },
        include: {
          items: {
            include: {
              transactionItem: {
                include: { unit: { select: { conversionQty: true } } },
              },
            },
          },
        },
      }),
    ]);

    const paymentBreakdown: Record<string, number> = {
      CASH: 0,
      QRIS: 0,
      DEBIT_EDC: 0,
      TRANSFER: 0,
    };

    const dailyMap = new Map<string, { date: string; revenue: number; txCount: number; profit: number }>();

    let totalRevenue = 0;
    let totalDiscount = 0;
    let totalRounding = 0;
    let totalCost = 0;

    for (const tx of transactions) {
      const rev = Number(tx.grandTotal);
      const cost = Number(tx.totalCost);
      totalRevenue += rev;
      totalDiscount += Number(tx.discountTotal);
      totalRounding += Number(tx.roundingAmount);
      totalCost += cost;

      for (const p of tx.payments) {
        if (p.status === 'PAID') {
          paymentBreakdown[p.method] = (paymentBreakdown[p.method] || 0) + Number(p.amount);
        }
      }

      const dayKey = tx.createdAt.toISOString().slice(0, 10);
      const existing = dailyMap.get(dayKey) || { date: dayKey, revenue: 0, txCount: 0, profit: 0 };
      existing.revenue += rev;
      existing.txCount += 1;
      existing.profit += rev - cost;
      dailyMap.set(dayKey, existing);
    }

    let totalRefunds = 0;
    let returnedGoodCost = 0;
    for (const r of returns) {
      totalRefunds += Number(r.totalRefund);
      if (r.refundMethod === 'CASH') {
        paymentBreakdown.CASH = Math.max(0, (paymentBreakdown.CASH || 0) - Number(r.totalRefund));
      } else if (r.refundMethod === 'TRANSFER') {
        paymentBreakdown.TRANSFER = Math.max(0, (paymentBreakdown.TRANSFER || 0) - Number(r.totalRefund));
      }
      for (const ri of r.items) {
        if (ri.condition === 'GOOD') {
          const baseQty = Number(ri.qtyReturned) * Number(ri.transactionItem.unit.conversionQty);
          returnedGoodCost += baseQty * Number(ri.transactionItem.costPriceSnapshot);
        }
      }
    }

    const netRevenue = Math.max(0, totalRevenue - totalRefunds);
    const netCost = Math.max(0, totalCost - returnedGoodCost);
    const isOwner = user.role === UserRole.OWNER;
    const grossProfit = netRevenue - netCost;
    const grossMarginPercent = netRevenue > 0 ? Number(((grossProfit / netRevenue) * 100).toFixed(2)) : 0;

    return {
      success: true,
      data: {
        period: { from: startDate.toISOString(), to: endDate.toISOString() },
        summary: {
          transactionCount: transactions.length,
          grossRevenue: totalRevenue,
          totalRefunds,
          totalRevenue: netRevenue,
          totalDiscount,
          totalRounding,
          ...(isOwner ? { totalCost: netCost, grossProfit, grossMarginPercent } : {}),
        },
        paymentBreakdown,
        dailyTrend: Array.from(dailyMap.values())
          .sort((a, b) => a.date.localeCompare(b.date))
          .map((d) => ({
            date: d.date,
            revenue: d.revenue,
            txCount: d.txCount,
            ...(isOwner ? { profit: d.profit } : {}),
          })),
        transactions: transactions.map((t) => ({
          id: t.id,
          invoiceNumber: t.invoiceNumber,
          createdAt: t.createdAt,
          cashierName: t.cashier?.name,
          status: t.status,
          paymentMethod: t.payments?.[0]?.method || '-',
          subtotal: Number(t.subtotal),
          discountTotal: Number(t.discountTotal),
          roundingAmount: Number(t.roundingAmount),
          grandTotal: Number(t.grandTotal),
          ...(isOwner
            ? {
                totalCost: Number(t.totalCost),
                grossProfit: Number(t.grandTotal) - Number(t.totalCost),
              }
            : {}),
        })),
      },
    };
  }

  @Roles(UserRole.SUPERVISOR, UserRole.OWNER)
  @Get('products-performance')
  async productsPerformance(@Query('days') daysStr?: string) {
    const days = Math.max(1, Number(daysStr || 30));
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const [products, soldItems] = await Promise.all([
      this.prisma.product.findMany({
        where: { isActive: true },
        include: { category: { select: { name: true } } },
      }),
      this.prisma.transactionItem.findMany({
        where: {
          transaction: {
            createdAt: { gte: since },
            status: { in: [TransactionStatus.COMPLETED, TransactionStatus.PARTIAL_RETURN] },
          },
        },
        select: {
          productId: true,
          baseQtyDeducted: true,
          subtotal: true,
          unit: { select: { conversionQty: true } },
          returnItems: true,
        },
      }),
    ]);

    const salesMap = new Map<string, { qtySold: number; revenue: number }>();
    for (const item of soldItems) {
      const returnedBaseQty = item.returnItems.reduce(
        (s, ri) => s + Number(ri.qtyReturned) * Number(item.unit?.conversionQty || 1),
        0,
      );
      const returnedRev = item.returnItems.reduce((s, ri) => s + Number(ri.refundAmount), 0);
      const netQty = Math.max(0, Number(item.baseQtyDeducted) - returnedBaseQty);
      const netRev = Math.max(0, Number(item.subtotal) - returnedRev);

      const cur = salesMap.get(item.productId) || { qtySold: 0, revenue: 0 };
      cur.qtySold += netQty;
      cur.revenue += netRev;
      salesMap.set(item.productId, cur);
    }

    const enriched = products.map((p) => {
      const s = salesMap.get(p.id) || { qtySold: 0, revenue: 0 };
      return {
        id: p.id,
        sku: p.sku,
        name: p.name,
        category: p.category?.name || '-',
        baseUnitName: p.baseUnitName,
        stockQty: Number(p.stockQty),
        qtySold: Number(s.qtySold.toFixed(3)),
        revenue: s.revenue,
      };
    });

    const fastMoving = [...enriched]
      .filter((p) => p.qtySold > 0)
      .sort((a, b) => b.qtySold - a.qtySold)
      .slice(0, 10);

    const deadStock = [...enriched]
      .filter((p) => p.qtySold === 0 && p.stockQty > 0)
      .sort((a, b) => b.stockQty - a.stockQty);

    return {
      success: true,
      data: { days, fastMoving, deadStock },
    };
  }

  @Roles(UserRole.SUPERVISOR, UserRole.OWNER)
  @Get('sales/export-csv')
  async exportSalesCsv(
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const { startDate, endDate } = this.parseDateRange(from, to);
    const transactions = await this.prisma.transaction.findMany({
      where: {
        createdAt: { gte: startDate, lte: endDate },
        status: { in: [TransactionStatus.COMPLETED, TransactionStatus.PARTIAL_RETURN] },
      },
      include: { cashier: { select: { name: true } }, payments: true, salesReturns: true },
      orderBy: { createdAt: 'desc' },
    });

    const isOwner = user.role === UserRole.OWNER;
    const headers = [
      'Invoice',
      'Tanggal',
      'Kasir',
      'Status',
      'Metode Bayar',
      'Subtotal',
      'Diskon',
      'Pembulatan',
      'Total Retur',
      'Grand Total Bersih',
      ...(isOwner ? ['HPP', 'Laba Kotor'] : []),
    ];

    const rows = transactions.map((t) => {
      const txRefund = t.salesReturns.reduce((s, r) => s + Number(r.totalRefund), 0);
      const netGrandTotal = Math.max(0, Number(t.grandTotal) - txRefund);
      const cols = [
        t.invoiceNumber,
        t.createdAt.toISOString(),
        `"${(t.cashier?.name || '-').replace(/"/g, '""')}"`,
        t.status,
        t.payments?.[0]?.method || '-',
        Number(t.subtotal),
        Number(t.discountTotal),
        Number(t.roundingAmount),
        txRefund,
        netGrandTotal,
        ...(isOwner ? [Number(t.totalCost), netGrandTotal - Number(t.totalCost)] : []),
      ];
      return cols.join(',');
    });

    // UTF-8 BOM so Microsoft Excel opens Indonesian characters cleanly
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const filename = `laporan-penjualan-kejora-${new Date().toISOString().slice(0, 10)}.csv`;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  }

  @Roles(UserRole.SUPERVISOR, UserRole.OWNER)
  @Get('returns-voids')
  async returnsAndVoids() {
    const [returns, voidedTransactions] = await Promise.all([
      this.prisma.salesReturn.findMany({
        include: {
          originalTransaction: { select: { invoiceNumber: true, grandTotal: true } },
          processor: { select: { name: true } },
          approver: { select: { name: true } },
          items: {
            include: {
              transactionItem: {
                include: {
                  product: { select: { name: true, sku: true } },
                  unit: { select: { unitName: true } },
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.transaction.findMany({
        where: { status: TransactionStatus.VOIDED },
        include: {
          cashier: { select: { name: true } },
          voidApprover: { select: { name: true } },
          items: {
            include: {
              product: { select: { name: true } },
              unit: { select: { unitName: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);

    return {
      success: true,
      data: { returns, voidedTransactions },
    };
  }

  @Roles(UserRole.OWNER)
  @Get('audit-logs')
  async auditLogs() {
    const data = await this.prisma.auditLog.findMany({
      include: {
        actor: { select: { name: true, role: true } },
        approver: { select: { name: true, role: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return { success: true, data };
  }

  @Roles(UserRole.OWNER)
  @Get('notifications-outbox')
  async notificationsOutbox() {
    const data = await this.prisma.notificationOutbox.findMany({
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    return { success: true, data };
  }
}
