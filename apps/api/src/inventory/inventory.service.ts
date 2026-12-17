import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { StockMovementType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators/current-user.decorator';

export interface StockInDto {
  productId: string;
  unitId: string;
  qty: number;
  costPricePerUnit: number;
  batchCode?: string;
  expiredDate?: string;
  notes?: string;
}

export interface OpnameDto {
  productId: string;
  physicalQty: number;
  reason: string;
}

@Injectable()
export class InventoryService {
  constructor(private prisma: PrismaService) {}

  async stockIn(user: AuthUser, dto: StockInDto) {
    const unit = await this.prisma.productUnit.findUnique({
      where: { id: dto.unitId },
      include: { product: true },
    });
    if (!unit || unit.productId !== dto.productId) {
      throw new NotFoundException('Produk atau satuan tidak ditemukan.');
    }
    if (unit.product.trackExpiry && !dto.expiredDate) {
      throw new BadRequestException(`Produk "${unit.product.name}" wajib mencantumkan tanggal kadaluarsa (Expired Date).`);
    }

    const conversion = Number(unit.conversionQty);
    const baseQtyIn = dto.qty * conversion;
    const costPerBaseUnit = dto.costPricePerUnit / conversion;

    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.findUniqueOrThrow({ where: { id: dto.productId } });
      const oldStock = Math.max(Number(product.stockQty), 0);
      const oldCost = Number(product.costPrice);

      // Weighted Moving Average HPP formula (from BUSINESS_RULES_EDGE_CASES.md)
      const newAvgCost =
        oldStock + baseQtyIn > 0
          ? (oldStock * oldCost + baseQtyIn * costPerBaseUnit) / (oldStock + baseQtyIn)
          : costPerBaseUnit;

      const batch = await tx.stockBatch.create({
        data: {
          productId: product.id,
          batchCode: dto.batchCode || `BCH-${Date.now().toString().slice(-6)}`,
          expiredDate: dto.expiredDate ? new Date(dto.expiredDate) : null,
          costPrice: Number(costPerBaseUnit.toFixed(2)),
          initialQty: baseQtyIn,
          remainingQty: baseQtyIn,
        },
      });

      const updatedProduct = await tx.product.update({
        where: { id: product.id },
        data: {
          stockQty: { increment: baseQtyIn },
          costPrice: Number(newAvgCost.toFixed(2)),
        },
      });

      await tx.stockMovement.create({
        data: {
          productId: product.id,
          batchId: batch.id,
          type: StockMovementType.STOCK_IN,
          qtyChange: baseQtyIn,
          balanceAfter: Number(updatedProduct.stockQty),
          notes: dto.notes || `Stock-In ${dto.qty} ${unit.unitName}`,
          createdBy: user.id,
        },
      });

      return { batch, updatedProduct };
    });
  }

  async listBatches() {
    const now = new Date();
    const in7 = new Date();
    in7.setDate(in7.getDate() + 7);
    const in30 = new Date();
    in30.setDate(in30.getDate() + 30);

    const batches = await this.prisma.stockBatch.findMany({
      where: { remainingQty: { gt: 0 } },
      include: {
        product: { select: { id: true, name: true, sku: true, baseUnitName: true } },
      },
      orderBy: [{ expiredDate: 'asc' }, { receivedAt: 'asc' }],
    });

    return batches.map((b) => {
      let expiryStatus: 'EXPIRED' | 'NEAR_7' | 'NEAR_30' | 'SAFE' | 'NO_EXPIRY' = 'NO_EXPIRY';
      if (b.expiredDate) {
        if (b.expiredDate < now) expiryStatus = 'EXPIRED';
        else if (b.expiredDate <= in7) expiryStatus = 'NEAR_7';
        else if (b.expiredDate <= in30) expiryStatus = 'NEAR_30';
        else expiryStatus = 'SAFE';
      }
      return { ...b, expiryStatus };
    });
  }

  async stockOpname(user: AuthUser, dto: OpnameDto) {
    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.findUnique({ where: { id: dto.productId } });
      if (!product) throw new NotFoundException('Produk tidak ditemukan.');

      const currentStock = Number(product.stockQty);
      const diff = Number((dto.physicalQty - currentStock).toFixed(3));
      if (diff === 0) {
        return { product, diff: 0, message: 'Stok fisik sudah sama dengan stok sistem.' };
      }

      const updatedProduct = await tx.product.update({
        where: { id: product.id },
        data: { stockQty: dto.physicalQty },
      });

      if (diff > 0) {
        await tx.stockBatch.create({
          data: {
            productId: product.id,
            batchCode: `SO-PLUS-${Date.now().toString().slice(-5)}`,
            costPrice: product.costPrice,
            initialQty: diff,
            remainingQty: diff,
          },
        });
      } else {
        let toDeduct = Math.abs(diff);
        const batches = await tx.stockBatch.findMany({
          where: { productId: product.id, remainingQty: { gt: 0 } },
          orderBy: [{ expiredDate: 'asc' }, { receivedAt: 'asc' }],
        });
        for (const b of batches) {
          if (toDeduct <= 0) break;
          const take = Math.min(Number(b.remainingQty), toDeduct);
          await tx.stockBatch.update({
            where: { id: b.id },
            data: { remainingQty: Number(b.remainingQty) - take },
          });
          toDeduct -= take;
        }
      }

      await tx.stockMovement.create({
        data: {
          productId: product.id,
          type: StockMovementType.OPNAME_ADJ,
          qtyChange: diff,
          balanceAfter: Number(updatedProduct.stockQty),
          notes: `Stok Opname: ${dto.reason}`,
          createdBy: user.id,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: 'STOCK_OPNAME',
          entityType: 'products',
          entityId: product.id,
          beforeData: { stockQty: currentStock },
          afterData: { stockQty: dto.physicalQty, diff },
          reason: dto.reason,
        },
      });

      return { product: updatedProduct, diff };
    });
  }

  async writeOffBatch(user: AuthUser, batchId: string, reason: string) {
    return this.prisma.$transaction(async (tx) => {
      const batch = await tx.stockBatch.findUnique({
        where: { id: batchId },
        include: { product: true },
      });
      if (!batch || Number(batch.remainingQty) <= 0) {
        throw new NotFoundException('Batch aktif tidak ditemukan atau sudah habis.');
      }

      const qtyRemoved = Number(batch.remainingQty);

      await tx.stockBatch.update({
        where: { id: batch.id },
        data: { remainingQty: 0 },
      });

      const updatedProduct = await tx.product.update({
        where: { id: batch.productId },
        data: { stockQty: { decrement: qtyRemoved } },
      });

      await tx.stockMovement.create({
        data: {
          productId: batch.productId,
          batchId: batch.id,
          type: StockMovementType.EXPIRED_WRITE_OFF,
          qtyChange: -qtyRemoved,
          balanceAfter: Number(updatedProduct.stockQty),
          notes: `Write-off batch ${batch.batchCode}: ${reason}`,
          createdBy: user.id,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: 'BATCH_WRITE_OFF',
          entityType: 'stock_batches',
          entityId: batch.id,
          beforeData: { remainingQty: qtyRemoved },
          afterData: { remainingQty: 0 },
          reason,
        },
      });

      return { batchId: batch.id, qtyRemoved, newStock: Number(updatedProduct.stockQty) };
    });
  }

  async listMovements(productId?: string) {
    return this.prisma.stockMovement.findMany({
      where: productId ? { productId } : undefined,
      include: {
        product: { select: { name: true, sku: true, baseUnitName: true } },
        batch: { select: { batchCode: true, expiredDate: true } },
        creator: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 60,
    });
  }
}
