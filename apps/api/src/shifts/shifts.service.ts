import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CashDrawerLogType, PaymentMethod, ShiftStatus, TransactionStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import { AuthUser } from '../common/decorators/current-user.decorator';

@Injectable()
export class ShiftsService {
  constructor(
    private prisma: PrismaService,
    private authService: AuthService,
  ) {}

  async getCurrentShift(userId: string) {
    return this.prisma.shift.findFirst({
      where: { cashierId: userId, status: ShiftStatus.OPEN },
      include: {
        cashDrawerLogs: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { openedAt: 'desc' },
    });
  }

  async getStandardOpeningCash(): Promise<number> {
    const setting = await this.prisma.storeSetting.findUnique({
      where: { key: 'standard_opening_cash' },
    });
    return Number((setting?.value as { amount?: number } | null)?.amount ?? 300000);
  }

  async openShift(
    user: AuthUser,
    openingCash: number,
    approvalToken?: string,
    reason?: string,
  ) {
    const existing = await this.getCurrentShift(user.id);
    if (existing) {
      throw new ConflictException('Anda masih memiliki shift yang aktif.');
    }

    const standardCash = await this.getStandardOpeningCash();
    let approverId: string | undefined;
    let approverName: string | undefined;

    if (openingCash !== standardCash) {
      if (!approvalToken || !reason?.trim()) {
        throw new BadRequestException(
          `Modal awal berbeda dari standar toko (Rp${standardCash.toLocaleString('id-ID')}). Wajib masukkan PIN Kepala Toko & alasan.`,
        );
      }
      const approval = this.authService.verifyApprovalToken(approvalToken, 'SHIFT_OPEN_OVERRIDE');
      approverId = approval.approverId;
      approverName = approval.approverName;
    }

    const shift = await this.prisma.shift.create({
      data: {
        cashierId: user.id,
        openingCash,
        status: ShiftStatus.OPEN,
        ...(reason ? { notes: `Modal awal disesuaikan: ${reason}` } : {}),
      },
    });

    if (openingCash !== standardCash && approverId) {
      await this.prisma.auditLog.create({
        data: {
          actorId: user.id,
          approverId,
          action: 'SHIFT_OPEN_VARIANCE',
          entityType: 'shifts',
          entityId: shift.id,
          beforeData: { standardOpeningCash: standardCash },
          afterData: { openingCash },
          reason,
        },
      });

      const ownerSetting = await this.prisma.storeSetting.findUnique({
        where: { key: 'owner_wa_number' },
      });
      const ownerPhone = (ownerSetting?.value as { text?: string } | null)?.text || '6281200000001';

      await this.prisma.notificationOutbox.create({
        data: {
          channel: 'WHATSAPP',
          recipient: ownerPhone,
          eventType: 'SHIFT_OPEN_VARIANCE',
          message: [
            `[PERINGATAN MODAL BUKA SHIFT - KEJORA]`,
            `Kasir: ${user.name}`,
            `Standar Laci: Rp${standardCash.toLocaleString('id-ID')}`,
            `Diinput: Rp${openingCash.toLocaleString('id-ID')}`,
            `Disetujui oleh: ${approverName}`,
            `Alasan: ${reason}`,
          ].join('\n'),
          status: process.env.WHATSAPP_PROVIDER === 'mock' ? 'SENT_MOCK' : 'QUEUED',
        },
      });
    }

    return shift;
  }

  async addCashLog(
    shiftId: string,
    user: AuthUser,
    dto: { type: CashDrawerLogType; amount?: number; reason: string; approvalToken?: string },
  ) {
    const shift = await this.prisma.shift.findUnique({ where: { id: shiftId } });
    if (!shift || shift.status !== ShiftStatus.OPEN) {
      throw new BadRequestException('Shift tidak ditemukan atau sudah ditutup.');
    }
    if (user.role === 'CASHIER' && shift.cashierId !== user.id) {
      throw new ForbiddenException('Anda hanya dapat mengelola kas pada shift Anda sendiri.');
    }

    let approverId: string | undefined;
    if (dto.type === CashDrawerLogType.NO_SALE_OPEN) {
      if (!dto.approvalToken) {
        throw new BadRequestException('Buka laci tanpa transaksi wajib otorisasi PIN Supervisor.');
      }
      const approval = this.authService.verifyApprovalToken(dto.approvalToken, 'NO_SALE_OPEN');
      approverId = approval.approverId;
    }

    const log = await this.prisma.cashDrawerLog.create({
      data: {
        shiftId,
        type: dto.type,
        amount: dto.type === CashDrawerLogType.NO_SALE_OPEN ? 0 : (dto.amount ?? 0),
        reason: dto.reason,
        approvedBy: approverId,
      },
    });

    if (dto.type === CashDrawerLogType.NO_SALE_OPEN) {
      await this.prisma.auditLog.create({
        data: {
          actorId: user.id,
          approverId,
          action: 'NO_SALE_OPEN',
          entityType: 'shifts',
          entityId: shiftId,
          reason: dto.reason,
        },
      });
    }

    return log;
  }

  async closeShift(
    shiftId: string,
    user: AuthUser,
    dto: { actualCash: number; cashDenominations?: Record<string, number>; notes?: string },
  ) {
    const shift = await this.prisma.shift.findUnique({
      where: { id: shiftId },
      include: {
        cashDrawerLogs: true,
        transactions: { include: { payments: true } },
        salesReturns: true,
      },
    });

    if (!shift || shift.status !== ShiftStatus.OPEN) {
      throw new NotFoundException('Shift aktif tidak ditemukan.');
    }
    if (user.role === 'CASHIER' && shift.cashierId !== user.id) {
      throw new ForbiddenException('Anda hanya dapat menutup shift milik Anda sendiri.');
    }

    const pendingQris = shift.transactions.filter(
      (t) => t.status === TransactionStatus.PENDING_PAYMENT,
    );
    if (pendingQris.length > 0) {
      throw new BadRequestException(
        `Masih ada ${pendingQris.length} transaksi QRIS yang menunggu pembayaran. Selesaikan atau batalkan terlebih dahulu.`,
      );
    }

    // Calculate Expected Cash (Blind Cash Count)
    let cashSales = 0;
    let nonCashSales = 0;
    let voidCount = 0;

    for (const tx of shift.transactions) {
      if (tx.status === TransactionStatus.VOIDED) {
        voidCount++;
        continue;
      }
      if (tx.status !== TransactionStatus.COMPLETED && tx.status !== TransactionStatus.PARTIAL_RETURN) {
        continue;
      }
      for (const p of tx.payments) {
        if (p.status !== 'PAID') continue;
        if (p.method === PaymentMethod.CASH) {
          cashSales += Number(p.amount);
        } else {
          nonCashSales += Number(p.amount);
        }
      }
    }

    let cashIn = 0;
    let cashOut = 0;
    for (const log of shift.cashDrawerLogs) {
      if (log.type === CashDrawerLogType.CASH_IN) cashIn += Number(log.amount);
      if (log.type === CashDrawerLogType.CASH_OUT) cashOut += Number(log.amount);
    }

    const cashRefunds = shift.salesReturns
      .filter((r) => r.refundMethod === 'CASH')
      .reduce((acc, r) => acc + Number(r.totalRefund), 0);

    const expectedCash = Number(shift.openingCash) + cashSales + cashIn - cashOut - cashRefunds;
    const cashVariance = dto.actualCash - expectedCash;

    const closedShift = await this.prisma.shift.update({
      where: { id: shiftId },
      data: {
        status: ShiftStatus.CLOSED,
        closedAt: new Date(),
        expectedCash,
        actualCash: dto.actualCash,
        cashDenominations: dto.cashDenominations ?? undefined,
        cashVariance,
        notes: dto.notes,
      },
    });

    // Queue WhatsApp summary to Owner (Notification Outbox)
    const ownerSetting = await this.prisma.storeSetting.findUnique({
      where: { key: 'owner_wa_number' },
    });
    const ownerPhone = (ownerSetting?.value as { text?: string } | null)?.text || '6281200000001';
    const message = [
      `[LAPORAN TUTUP SHIFT - MINIMARKET KEJORA]`,
      `Kasir: ${user.name}`,
      `Modal Awal: Rp${Number(shift.openingCash).toLocaleString('id-ID')}`,
      `Penjualan Tunai: Rp${cashSales.toLocaleString('id-ID')}`,
      `Penjualan Non-Tunai: Rp${nonCashSales.toLocaleString('id-ID')}`,
      `Ekspektasi Kas Laci: Rp${expectedCash.toLocaleString('id-ID')}`,
      `Uang Fisik (Blind Count): Rp${dto.actualCash.toLocaleString('id-ID')}`,
      `Selisih Kas: Rp${cashVariance.toLocaleString('id-ID')}`,
      `Jumlah Void: ${voidCount}`,
    ].join('\n');

    await this.prisma.notificationOutbox.create({
      data: {
        channel: 'WHATSAPP',
        recipient: ownerPhone,
        eventType: 'SHIFT_CLOSED',
        message,
        status: process.env.WHATSAPP_PROVIDER === 'mock' ? 'SENT_MOCK' : 'QUEUED',
      },
    });

    return {
      shift: closedShift,
      summary: {
        openingCash: Number(shift.openingCash),
        cashSales,
        nonCashSales,
        cashIn,
        cashOut,
        cashRefunds,
        expectedCash,
        actualCash: dto.actualCash,
        cashVariance,
        voidCount,
        waNotificationQueued: true,
      },
    };
  }

  async findAll() {
    return this.prisma.shift.findMany({
      include: { cashier: { select: { id: true, name: true, username: true } } },
      orderBy: { openedAt: 'desc' },
      take: 30,
    });
  }
}
