import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  PaymentMethod,
  PaymentStatus,
  RefundMethod,
  ReturnItemCondition,
  ShiftStatus,
  StockMovementType,
  TransactionStatus,
} from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import { PromotionsService } from '../promotions/promotions.service';
import { AuthUser } from '../common/decorators/current-user.decorator';

export interface CartItemInput {
  unitId: string;
  qty: number;
}

export interface CreateTransactionInput {
  clientTxId?: string;
  items: CartItemInput[];
  paymentMethod: PaymentMethod;
  cashReceived?: number;
  customerPhone?: string;
  isOfflineSynced?: boolean;
}

@Injectable()
export class TransactionsService {
  constructor(
    private prisma: PrismaService,
    private authService: AuthService,
    private promotionsService: PromotionsService,
  ) {}

  private generateInvoiceNumber(): string {
    const now = new Date();
    const ymd = now.toISOString().slice(0, 10).replace(/-/g, '');
    const rand = Math.floor(1000 + Math.random() * 9000);
    return `KJR-${ymd}-${rand}`;
  }

  async create(user: AuthUser, input: CreateTransactionInput) {
    if (!input.items || input.items.length === 0) {
      throw new BadRequestException('Keranjang belanja kosong.');
    }

    const clientTxId = input.clientTxId || randomUUID();

    // Idempotency check (crucial for PWA Offline Sync)
    const existing = await this.prisma.transaction.findUnique({
      where: { clientTxId },
      include: { items: { include: { product: true, unit: true } }, payments: true },
    });
    if (existing) {
      return existing;
    }

    const activeShift = await this.prisma.shift.findFirst({
      where: { cashierId: user.id, status: ShiftStatus.OPEN },
    });
    if (!activeShift) {
      throw new BadRequestException('Buka shift terlebih dahulu sebelum bertransaksi.');
    }

    // Evaluate wholesale + active smart promos server-side
    const promoEval = await this.promotionsService.evaluateCart(input.items);

    return this.prisma.$transaction(async (tx) => {
      let subtotal = 0;
      let totalCost = 0;
      let hasStockDiscrepancy = false;

      const preparedItems: Array<{
        productId: string;
        unitId: string;
        qty: number;
        baseQtyDeducted: number;
        unitPrice: number;
        costPriceSnapshot: number;
        discountAmount: number;
        subtotal: number;
        batchAllocs: Array<{ batchId: string | null; qtyDeducted: number; costPrice: number }>;
      }> = [];

      for (const item of input.items) {
        const unit = await tx.productUnit.findUnique({
          where: { id: item.unitId },
          include: {
            product: true,
            priceTiers: { orderBy: { minQty: 'desc' } },
          },
        });

        if (!unit || !unit.product.isActive) {
          throw new NotFoundException(`Satuan produk tidak ditemukan.`);
        }
        if (!unit.product.isWeighted && !Number.isInteger(item.qty)) {
          throw new BadRequestException(
            `Produk "${unit.product.name}" bukan barang curah/timbangan sehingga jumlah beli harus bilangan bulat.`,
          );
        }

        // Server-side wholesale tier price calculation
        let effectivePrice = Number(unit.sellPrice);
        for (const tier of unit.priceTiers) {
          if (item.qty >= Number(tier.minQty)) {
            effectivePrice = Number(tier.unitPrice);
            break;
          }
        }

        const lineSubtotal = effectivePrice * item.qty;
        subtotal += lineSubtotal;

        const promoLine = promoEval.lines.find((l) => l.unitId === unit.id);
        const itemDiscount = promoLine ? Number(promoLine.promoDiscount.toFixed(2)) : 0;
        const itemNetSubtotal = promoLine ? Number(promoLine.finalSubtotal.toFixed(2)) : lineSubtotal;

        const baseQtyNeeded = item.qty * Number(unit.conversionQty);

        // FEFO multi-batch deduction with PostgreSQL Row-Level Lock (FOR UPDATE)
        const batches = await tx.$queryRaw<
          Array<{ id: string; remaining_qty: any; cost_price: any }>
        >`
          SELECT id, remaining_qty, cost_price
          FROM stock_batches
          WHERE product_id = ${unit.productId}::uuid AND remaining_qty > 0
          ORDER BY expired_date ASC NULLS LAST, received_at ASC
          FOR UPDATE
        `;

        let remainingToDeduct = baseQtyNeeded;
        let lineCostTotal = 0;
        const batchAllocs: Array<{ batchId: string | null; qtyDeducted: number; costPrice: number }> = [];

        for (const batch of batches) {
          if (remainingToDeduct <= 0) break;
          const avail = Number(batch.remaining_qty);
          const take = Math.min(avail, remainingToDeduct);

          await tx.stockBatch.update({
            where: { id: batch.id },
            data: { remainingQty: avail - take },
          });

          const batchCost = Number(batch.cost_price);
          lineCostTotal += take * batchCost;
          batchAllocs.push({ batchId: batch.id, qtyDeducted: take, costPrice: batchCost });
          remainingToDeduct -= take;
        }

        if (remainingToDeduct > 0) {
          if (!input.isOfflineSynced) {
            throw new BadRequestException(
              `Stok ${unit.product.name} tidak mencukupi (tersedia ${Number(unit.product.stockQty)} ${unit.product.baseUnitName}).`,
            );
          }
          // Offline Force-Commit Policy
          hasStockDiscrepancy = true;
          const fallbackCost = Number(unit.product.costPrice);
          lineCostTotal += remainingToDeduct * fallbackCost;
          batchAllocs.push({ batchId: null, qtyDeducted: remainingToDeduct, costPrice: fallbackCost });
        }

        const updatedProduct = await tx.product.update({
          where: { id: unit.productId },
          data: { stockQty: { decrement: baseQtyNeeded } },
        });

        for (const alloc of batchAllocs) {
          await tx.stockMovement.create({
            data: {
              productId: unit.productId,
              batchId: alloc.batchId,
              type: StockMovementType.SALE,
              qtyChange: -alloc.qtyDeducted,
              balanceAfter: Number(updatedProduct.stockQty),
              createdBy: user.id,
              notes: `Penjualan POS`,
            },
          });
        }

        totalCost += lineCostTotal;
        preparedItems.push({
          productId: unit.productId,
          unitId: unit.id,
          qty: item.qty,
          baseQtyDeducted: baseQtyNeeded,
          unitPrice: effectivePrice,
          costPriceSnapshot: baseQtyNeeded > 0 ? lineCostTotal / baseQtyNeeded : Number(unit.product.costPrice),
          discountAmount: itemDiscount,
          subtotal: itemNetSubtotal,
          batchAllocs,
        });
      }

      // Apply smart promo discounts + Cash rounding (Rp100 nearest for CASH)
      const discountTotal = promoEval.totalPromoDiscount;
      const netBeforeRounding = Math.max(0, subtotal - discountTotal);
      let roundingAmount = 0;
      if (input.paymentMethod === PaymentMethod.CASH) {
        const rounded = Math.round(netBeforeRounding / 100) * 100;
        roundingAmount = rounded - netBeforeRounding;
      }
      const grandTotal = netBeforeRounding + roundingAmount;

      const isQris = input.paymentMethod === PaymentMethod.QRIS;
      const txStatus = isQris ? TransactionStatus.PENDING_PAYMENT : TransactionStatus.COMPLETED;
      const paymentStatus = isQris ? PaymentStatus.PENDING : PaymentStatus.PAID;

      let cashChange: number | undefined;
      if (input.paymentMethod === PaymentMethod.CASH) {
        const received = input.cashReceived ?? grandTotal;
        if (received < grandTotal) {
          throw new BadRequestException('Uang tunai diterima kurang dari total belanja.');
        }
        cashChange = received - grandTotal;
      }

      const createdTx = await tx.transaction.create({
        data: {
          clientTxId,
          invoiceNumber: this.generateInvoiceNumber(),
          shiftId: activeShift.id,
          cashierId: user.id,
          status: txStatus,
          subtotal,
          discountTotal,
          roundingAmount,
          grandTotal,
          totalCost,
          customerPhone: input.customerPhone,
          isOfflineSynced: Boolean(input.isOfflineSynced),
          hasStockDiscrepancy,
          promos: {
            create: promoEval.appliedPromos.map((p) => ({
              promotionId: p.promotionId,
              discountAmount: p.discountAmount,
            })),
          },
          items: {
            create: preparedItems.map((i) => ({
              productId: i.productId,
              unitId: i.unitId,
              qty: i.qty,
              baseQtyDeducted: i.baseQtyDeducted,
              unitPrice: i.unitPrice,
              costPriceSnapshot: i.costPriceSnapshot,
              discountAmount: i.discountAmount,
              subtotal: i.subtotal,
              batchAllocs: {
                create: i.batchAllocs.map((b) => ({
                  batchId: b.batchId,
                  qtyDeducted: b.qtyDeducted,
                  costPrice: b.costPrice,
                })),
              },
            })),
          },
          payments: {
            create: {
              method: input.paymentMethod,
              amount: grandTotal,
              cashReceived: input.paymentMethod === PaymentMethod.CASH ? (input.cashReceived ?? grandTotal) : undefined,
              cashChange,
              gatewayRefId: isQris ? `SIM-QRIS-${Date.now()}` : undefined,
              status: paymentStatus,
              paidAt: paymentStatus === PaymentStatus.PAID ? new Date() : undefined,
            },
          },
        },
        include: {
          items: { include: { product: true, unit: true } },
          payments: true,
        },
      });

      return createdTx;
    });
  }

  async simulateQrisPaid(transactionId: string) {
    const tx = await this.prisma.transaction.findUnique({
      where: { id: transactionId },
      include: { payments: true },
    });
    if (!tx || tx.status !== TransactionStatus.PENDING_PAYMENT) {
      throw new BadRequestException('Transaksi tidak dalam status menunggu pembayaran QRIS.');
    }

    const qrisPayment = tx.payments.find((p) => p.method === PaymentMethod.QRIS);
    if (!qrisPayment) {
      throw new BadRequestException('Pembayaran QRIS tidak ditemukan.');
    }

    await this.prisma.$transaction([
      this.prisma.payment.update({
        where: { id: qrisPayment.id },
        data: { status: PaymentStatus.PAID, paidAt: new Date() },
      }),
      this.prisma.transaction.update({
        where: { id: tx.id },
        data: { status: TransactionStatus.COMPLETED },
      }),
    ]);

    return this.prisma.transaction.findUnique({
      where: { id: tx.id },
      include: { items: { include: { product: true, unit: true } }, payments: true },
    });
  }

  async cancelPendingTransaction(transactionId: string, user: AuthUser) {
    const tx = await this.prisma.transaction.findUnique({
      where: { id: transactionId },
      include: {
        items: { include: { batchAllocs: true } },
        payments: true,
      },
    });

    if (!tx) {
      throw new NotFoundException('Transaksi tidak ditemukan.');
    }
    if (tx.status !== TransactionStatus.PENDING_PAYMENT) {
      throw new BadRequestException('Hanya transaksi yang masih menunggu pembayaran QRIS yang dapat dibatalkan tanpa PIN.');
    }
    if (user.role === 'CASHIER' && tx.cashierId !== user.id) {
      throw new BadRequestException('Anda hanya dapat membatalkan transaksi QRIS pada sesi Anda sendiri.');
    }

    return this.prisma.$transaction(async (db) => {
      for (const item of tx.items) {
        for (const alloc of item.batchAllocs) {
          if (alloc.batchId) {
            await db.stockBatch.update({
              where: { id: alloc.batchId },
              data: { remainingQty: { increment: Number(alloc.qtyDeducted) } },
            });
          }
        }
        const updatedProduct = await db.product.update({
          where: { id: item.productId },
          data: { stockQty: { increment: Number(item.baseQtyDeducted) } },
        });
        await db.stockMovement.create({
          data: {
            productId: item.productId,
            type: StockMovementType.VOID_RESTORE,
            qtyChange: Number(item.baseQtyDeducted),
            balanceAfter: Number(updatedProduct.stockQty),
            referenceId: tx.id,
            notes: `Batal QRIS belum dibayar (${tx.invoiceNumber})`,
            createdBy: user.id,
          },
        });
      }

      await db.payment.updateMany({
        where: { transactionId: tx.id, status: PaymentStatus.PENDING },
        data: { status: PaymentStatus.EXPIRED },
      });

      return db.transaction.update({
        where: { id: tx.id },
        data: {
          status: TransactionStatus.VOIDED,
          voidReason: 'Pembayaran QRIS dibatalkan sebelum lunas',
        },
      });
    });
  }

  async voidTransaction(
    transactionId: string,
    user: AuthUser,
    dto: { approvalToken: string; reason: string },
  ) {
    const approval = this.authService.verifyApprovalToken(dto.approvalToken, 'TX_VOID');

    const tx = await this.prisma.transaction.findUnique({
      where: { id: transactionId },
      include: {
        shift: true,
        items: { include: { batchAllocs: true } },
      },
    });

    if (!tx) {
      throw new NotFoundException('Transaksi tidak ditemukan.');
    }
    if (tx.status === TransactionStatus.VOIDED) {
      throw new BadRequestException('Transaksi sudah di-void sebelumnya.');
    }
    if (tx.shift.status !== ShiftStatus.OPEN) {
      throw new BadRequestException(
        'VOID hanya diizinkan pada shift yang masih aktif. Gunakan fitur Retur Penjualan untuk shift yang sudah ditutup.',
      );
    }

    const voided = await this.prisma.$transaction(async (db) => {
      for (const item of tx.items) {
        for (const alloc of item.batchAllocs) {
          if (alloc.batchId) {
            await db.stockBatch.update({
              where: { id: alloc.batchId },
              data: { remainingQty: { increment: Number(alloc.qtyDeducted) } },
            });
          }
        }
        const updatedProduct = await db.product.update({
          where: { id: item.productId },
          data: { stockQty: { increment: Number(item.baseQtyDeducted) } },
        });
        await db.stockMovement.create({
          data: {
            productId: item.productId,
            type: StockMovementType.VOID_RESTORE,
            qtyChange: Number(item.baseQtyDeducted),
            balanceAfter: Number(updatedProduct.stockQty),
            referenceId: tx.id,
            notes: `Void ${tx.invoiceNumber}: ${dto.reason}`,
            createdBy: user.id,
          },
        });
      }

      const updatedTx = await db.transaction.update({
        where: { id: tx.id },
        data: {
          status: TransactionStatus.VOIDED,
          voidReason: dto.reason,
          voidedBy: approval.approverId,
        },
      });

      await db.auditLog.create({
        data: {
          actorId: user.id,
          approverId: approval.approverId,
          action: 'TX_VOID',
          entityType: 'transactions',
          entityId: tx.id,
          beforeData: { status: tx.status, grandTotal: Number(tx.grandTotal) },
          afterData: { status: 'VOIDED' },
          reason: dto.reason,
        },
      });

      await db.notificationOutbox.create({
        data: {
          channel: 'WHATSAPP',
          recipient: '6281200000001',
          eventType: 'TX_VOID_ALERT',
          message: `[ALERT VOID - KEJORA]\nInvoice: ${tx.invoiceNumber}\nTotal: Rp${Number(tx.grandTotal).toLocaleString('id-ID')}\nKasir: ${user.name}\nDisetujui oleh: ${approval.approverName}\nAlasan: ${dto.reason}`,
          status: 'SENT_MOCK',
        },
      });

      return updatedTx;
    });

    return voided;
  }

  async findRecent(user: AuthUser) {
    const where =
      user.role === 'CASHIER'
        ? { cashierId: user.id }
        : {};

    return this.prisma.transaction.findMany({
      where,
      include: {
        cashier: { select: { name: true } },
        items: { include: { product: { select: { name: true } }, unit: { select: { unitName: true } } } },
        payments: true,
        salesReturns: { include: { items: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
  }

  async syncOfflineTransactions(user: AuthUser, txs: CreateTransactionInput[]) {
    const results: Array<{ clientTxId?: string; status: string; invoiceNumber?: string; hasStockDiscrepancy?: boolean; error?: string }> = [];

    for (const txInput of txs) {
      try {
        const synced = await this.create(user, {
          ...txInput,
          paymentMethod: PaymentMethod.CASH,
          isOfflineSynced: true,
        });
        results.push({
          clientTxId: txInput.clientTxId,
          status: 'SYNCED',
          invoiceNumber: synced.invoiceNumber,
          hasStockDiscrepancy: synced.hasStockDiscrepancy,
        });

        if (synced.hasStockDiscrepancy) {
          await this.prisma.notificationOutbox.create({
            data: {
              channel: 'WHATSAPP',
              recipient: '6281200000001',
              eventType: 'OFFLINE_STOCK_DISCREPANCY',
              message: `[ALERT REKONSILIASI STOK - OFFLINE SYNC]\nInvoice: ${synced.invoiceNumber}\nTransaksi tunai offline berhasil disimpan (Force-Commit), namun stok server sempat tidak mencukupi. Harap lakukan cek fisik / Stok Opname.`,
              status: 'SENT_MOCK',
            },
          });
        }
      } catch (err: any) {
        results.push({
          clientTxId: txInput.clientTxId,
          status: 'ERROR',
          error: err.message,
        });
      }
    }

    return { syncedCount: results.filter((r) => r.status === 'SYNCED').length, results };
  }

  async returnTransaction(
    transactionId: string,
    user: AuthUser,
    dto: {
      approvalToken: string;
      refundMethod: RefundMethod;
      reason: string;
      items: Array<{ transactionItemId: string; qtyReturned: number; condition: ReturnItemCondition }>;
    },
  ) {
    const approval = this.authService.verifyApprovalToken(dto.approvalToken, 'TX_RETURN');

    const activeShift = await this.prisma.shift.findFirst({
      where: { status: ShiftStatus.OPEN },
      orderBy: { openedAt: 'desc' },
    });
    if (!activeShift) {
      throw new BadRequestException('Harus ada shift kasir yang aktif (OPEN) untuk memproses retur & pengeluaran kas refund.');
    }

    const tx = await this.prisma.transaction.findUnique({
      where: { id: transactionId },
      include: {
        items: { include: { product: true, unit: true, batchAllocs: true } },
      },
    });
    if (!tx) throw new NotFoundException('Transaksi tidak ditemukan.');
    if (tx.status === TransactionStatus.VOIDED) {
      throw new BadRequestException('Transaksi yang sudah di-void tidak dapat diretur.');
    }

    return this.prisma.$transaction(async (db) => {
      let totalRefund = 0;
      const preparedReturnItems: Array<{
        transactionItemId: string;
        qtyReturned: number;
        condition: ReturnItemCondition;
        refundAmount: number;
      }> = [];

      for (const reqItem of dto.items) {
        const origItem = tx.items.find((i) => i.id === reqItem.transactionItemId);
        if (!origItem) {
          throw new BadRequestException('Item transaksi tidak ditemukan.');
        }
        const origQty = Number(origItem.qty);
        const existingReturns = await db.salesReturnItem.aggregate({
          where: { transactionItemId: origItem.id },
          _sum: { qtyReturned: true },
        });
        const alreadyReturned = Number(existingReturns._sum.qtyReturned || 0);
        const remainingReturnable = Number((origQty - alreadyReturned).toFixed(3));

        if (reqItem.qtyReturned <= 0 || reqItem.qtyReturned > remainingReturnable) {
          throw new BadRequestException(
            `Jumlah retur ${origItem.product.name} melebihi sisa yang dapat diretur (sisa: ${remainingReturnable} dari ${origQty}).`,
          );
        }

        // Proportional refund (anti wholesale/promo return abuse)
        const effectivePricePerUnit = Number(origItem.subtotal) / origQty;
        const refundAmount = Number((effectivePricePerUnit * reqItem.qtyReturned).toFixed(2));
        totalRefund += refundAmount;

        const baseQtyReturned = reqItem.qtyReturned * Number(origItem.unit.conversionQty);

        if (reqItem.condition === ReturnItemCondition.GOOD) {
          // Restore to original FEFO batch if available
          const firstBatch = origItem.batchAllocs.find((b) => b.batchId);
          if (firstBatch?.batchId) {
            await db.stockBatch.update({
              where: { id: firstBatch.batchId },
              data: { remainingQty: { increment: baseQtyReturned } },
            });
          }
          const updatedProd = await db.product.update({
            where: { id: origItem.productId },
            data: { stockQty: { increment: baseQtyReturned } },
          });
          await db.stockMovement.create({
            data: {
              productId: origItem.productId,
              batchId: firstBatch?.batchId ?? null,
              type: StockMovementType.RETURN_IN,
              qtyChange: baseQtyReturned,
              balanceAfter: Number(updatedProd.stockQty),
              referenceId: tx.id,
              notes: `Retur LAYAK JUAL (${tx.invoiceNumber}): ${dto.reason}`,
              createdBy: user.id,
            },
          });
        } else {
          // DAMAGED: Do NOT restore to sellable stock — record quarantine write-off
          await db.stockMovement.create({
            data: {
              productId: origItem.productId,
              type: StockMovementType.DAMAGED_WRITE_OFF,
              qtyChange: 0,
              balanceAfter: Number(origItem.product.stockQty),
              referenceId: tx.id,
              notes: `Retur RUSAK/CACAT (${reqItem.qtyReturned} ${origItem.unit.unitName} tidak dikembalikan ke rak): ${dto.reason}`,
              createdBy: user.id,
            },
          });
        }

        preparedReturnItems.push({
          transactionItemId: origItem.id,
          qtyReturned: reqItem.qtyReturned,
          condition: reqItem.condition,
          refundAmount,
        });
      }

      const returnNumber = `RET-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

      const salesReturn = await db.salesReturn.create({
        data: {
          returnNumber,
          originalTransactionId: tx.id,
          shiftId: activeShift.id,
          processedBy: user.id,
          approvedBy: approval.approverId,
          refundMethod: dto.refundMethod,
          totalRefund,
          reason: dto.reason,
          items: { create: preparedReturnItems },
        },
        include: { items: true },
      });

      await db.transaction.update({
        where: { id: tx.id },
        data: { status: TransactionStatus.PARTIAL_RETURN },
      });

      await db.auditLog.create({
        data: {
          actorId: user.id,
          approverId: approval.approverId,
          action: 'TX_RETURN',
          entityType: 'sales_returns',
          entityId: salesReturn.id,
          afterData: { returnNumber, totalRefund, refundMethod: dto.refundMethod, items: preparedReturnItems },
          reason: dto.reason,
        },
      });

      await db.notificationOutbox.create({
        data: {
          channel: 'WHATSAPP',
          recipient: '6281200000001',
          eventType: 'TX_RETURN_ALERT',
          message: `[ALERT RETUR PENJUALAN - KEJORA]\nNo Retur: ${returnNumber}\nRef Invoice: ${tx.invoiceNumber}\nTotal Refund (${dto.refundMethod}): Rp${totalRefund.toLocaleString('id-ID')}\nDisetujui oleh: ${approval.approverName}\nAlasan: ${dto.reason}`,
          status: 'SENT_MOCK',
        },
      });

      return salesReturn;
    });
  }
}
