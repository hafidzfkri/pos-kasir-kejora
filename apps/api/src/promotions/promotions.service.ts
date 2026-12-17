import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PromotionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface EvaluatedCartLine {
  productId: string;
  unitId: string;
  qty: number;
  baseUnitPrice: number;
  wholesalePrice: number;
  isWholesaleApplied: boolean;
  promoDiscount: number;
  appliedPromoName?: string;
  finalSubtotal: number;
}

export interface CartEvaluationResult {
  lines: EvaluatedCartLine[];
  subtotalBeforePromo: number;
  totalPromoDiscount: number;
  appliedPromos: Array<{ promotionId: string; name: string; discountAmount: number }>;
  netSubtotal: number;
}

@Injectable()
export class PromotionsService {
  constructor(private prisma: PrismaService) {}

  async findAll(activeOnly = false) {
    const now = new Date();
    return this.prisma.promotion.findMany({
      where: activeOnly
        ? { isActive: true, startAt: { lte: now }, endAt: { gte: now } }
        : undefined,
      orderBy: [{ isActive: 'desc' }, { priority: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async create(dto: {
    name: string;
    type: PromotionType;
    rulesJson: Record<string, any>;
    priority?: number;
    isStackable?: boolean;
    allowOnWholesale?: boolean;
    startAt: string;
    endAt: string;
  }) {
    const startDate = new Date(dto.startAt);
    const endDate = new Date(dto.endAt);
    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime()) || endDate <= startDate) {
      throw new BadRequestException('Rentang tanggal promo tidak valid (tanggal berakhir harus setelah tanggal mulai).');
    }

    if (dto.type === PromotionType.PERCENT_DISCOUNT) {
      const pct = Number(dto.rulesJson.percent);
      if (!pct || pct <= 0 || pct > 100) {
        throw new BadRequestException('Persentase diskon harus di antara 1% hingga 100%.');
      }
    } else if (dto.type === PromotionType.FIXED_DISCOUNT) {
      if (!dto.rulesJson.amount || Number(dto.rulesJson.amount) <= 0) {
        throw new BadRequestException('Nominal potongan harga harus lebih dari Rp 0.');
      }
    } else if (dto.type === PromotionType.BUY_X_GET_Y) {
      if (Number(dto.rulesJson.buyQty) < 1 || Number(dto.rulesJson.freeQty) < 1) {
        throw new BadRequestException('Jumlah Beli (X) dan Gratis (Y) minimal 1.');
      }
    } else if (dto.type === PromotionType.TEBUS_MURAH) {
      if (Number(dto.rulesJson.minSpend) < 0 || Number(dto.rulesJson.specialPrice) < 0) {
        throw new BadRequestException('Minimum belanja dan harga tebus murah tidak boleh negatif.');
      }
    }

    // Margin Floor Guard check
    let marginWarning: string | null = null;
    const targetId = dto.rulesJson.productId || dto.rulesJson.targetProductId;
    if (targetId) {
      const product = await this.prisma.product.findUnique({ where: { id: targetId } });
      if (product) {
        const sell = Number(product.sellPrice);
        const cost = Number(product.costPrice);
        let effective = sell;
        if (dto.type === PromotionType.PERCENT_DISCOUNT && dto.rulesJson.percent) {
          effective = sell * (1 - Number(dto.rulesJson.percent) / 100);
        } else if (dto.type === PromotionType.FIXED_DISCOUNT && dto.rulesJson.amount) {
          effective = sell - Number(dto.rulesJson.amount);
        } else if (dto.type === PromotionType.TEBUS_MURAH && dto.rulesJson.specialPrice) {
          effective = Number(dto.rulesJson.specialPrice);
        }
        if (effective < cost) {
          marginWarning = `Peringatan Margin Floor: Harga promo (${Math.round(effective)}) lebih rendah dari HPP (${Math.round(cost)}) untuk ${product.name}!`;
        }
      }
    }

    const promo = await this.prisma.promotion.create({
      data: {
        name: dto.name,
        type: dto.type,
        rulesJson: dto.rulesJson,
        priority: dto.priority ?? 10,
        isStackable: dto.isStackable ?? false,
        allowOnWholesale: dto.allowOnWholesale ?? false,
        startAt: new Date(dto.startAt),
        endAt: new Date(dto.endAt),
        isActive: true,
      },
    });

    return { promo, marginWarning };
  }

  async toggleActive(id: string) {
    const promo = await this.prisma.promotion.findUnique({ where: { id } });
    if (!promo) throw new NotFoundException('Promo tidak ditemukan.');
    return this.prisma.promotion.update({
      where: { id },
      data: { isActive: !promo.isActive },
    });
  }

  async evaluateCart(items: Array<{ unitId: string; qty: number }>): Promise<CartEvaluationResult> {
    if (!items || items.length === 0) {
      return { lines: [], subtotalBeforePromo: 0, totalPromoDiscount: 0, appliedPromos: [], netSubtotal: 0 };
    }

    const now = new Date();
    const activePromos = await this.prisma.promotion.findMany({
      where: { isActive: true, startAt: { lte: now }, endAt: { gte: now } },
      orderBy: { priority: 'asc' },
    });

    const lines: EvaluatedCartLine[] = [];

    for (const item of items) {
      const unit = await this.prisma.productUnit.findUnique({
        where: { id: item.unitId },
        include: { priceTiers: { orderBy: { minQty: 'desc' } } },
      });
      if (!unit) continue;

      const baseUnitPrice = Number(unit.sellPrice);
      let wholesalePrice = baseUnitPrice;
      let isWholesaleApplied = false;

      for (const tier of unit.priceTiers) {
        if (item.qty >= Number(tier.minQty)) {
          wholesalePrice = Number(tier.unitPrice);
          isWholesaleApplied = true;
          break;
        }
      }

      lines.push({
        productId: unit.productId,
        unitId: unit.id,
        qty: item.qty,
        baseUnitPrice,
        wholesalePrice,
        isWholesaleApplied,
        promoDiscount: 0,
        finalSubtotal: wholesalePrice * item.qty,
      });
    }

    const subtotalBeforePromo = lines.reduce((sum, l) => sum + l.finalSubtotal, 0);
    const appliedPromos: Array<{ promotionId: string; name: string; discountAmount: number }> = [];
    const lockedLineUnits = new Set<string>();

    // Evaluate item-level & cart-level promos (respecting priority & isStackable)
    for (const promo of activePromos) {
      const rules = promo.rulesJson as Record<string, any>;

      if (promo.type === PromotionType.BUY_X_GET_Y) {
        const line = lines.find((l) => l.productId === rules.productId);
        if (!line) continue;
        if (lockedLineUnits.has(line.unitId) && !promo.isStackable) continue;
        if (line.isWholesaleApplied && !promo.allowOnWholesale) continue;

        const buyQty = Number(rules.buyQty || 2);
        const freeQty = Number(rules.freeQty || 1);
        const bundleSize = buyQty + freeQty;
        const freeCount = Math.floor(line.qty / bundleSize) * freeQty;
        if (freeCount > 0) {
          const disc = freeCount * line.wholesalePrice;
          line.promoDiscount += disc;
          line.finalSubtotal = Math.max(0, line.finalSubtotal - disc);
          line.appliedPromoName = promo.name;
          if (!promo.isStackable) lockedLineUnits.add(line.unitId);
          appliedPromos.push({ promotionId: promo.id, name: promo.name, discountAmount: disc });
        }
      } else if (promo.type === PromotionType.PERCENT_DISCOUNT) {
        const line = lines.find((l) => l.productId === rules.productId);
        if (!line) continue;
        if (lockedLineUnits.has(line.unitId) && !promo.isStackable) continue;
        const pct = Math.min(100, Math.max(0, Number(rules.percent || 0)));
        const normalWithPromo = line.baseUnitPrice * line.qty * (1 - pct / 100);
        const wholesaleTotal = line.wholesalePrice * line.qty;

        if (!line.isWholesaleApplied || promo.allowOnWholesale) {
          const disc = line.finalSubtotal * (pct / 100);
          line.promoDiscount += disc;
          line.finalSubtotal = Math.max(0, line.finalSubtotal - disc);
          line.appliedPromoName = promo.name;
          if (!promo.isStackable) lockedLineUnits.add(line.unitId);
          appliedPromos.push({ promotionId: promo.id, name: promo.name, discountAmount: disc });
        } else if (normalWithPromo < wholesaleTotal) {
          // Best Deal Wins
          const disc = wholesaleTotal - normalWithPromo;
          line.promoDiscount += disc;
          line.finalSubtotal = normalWithPromo;
          line.appliedPromoName = `${promo.name} (Best Deal)`;
          if (!promo.isStackable) lockedLineUnits.add(line.unitId);
          appliedPromos.push({ promotionId: promo.id, name: promo.name, discountAmount: disc });
        }
      } else if (promo.type === PromotionType.FIXED_DISCOUNT) {
        const line = lines.find((l) => l.productId === rules.productId);
        if (!line) continue;
        if (lockedLineUnits.has(line.unitId) && !promo.isStackable) continue;
        if (line.isWholesaleApplied && !promo.allowOnWholesale) continue;
        const disc = Math.min(line.finalSubtotal, Number(rules.amount || 0) * line.qty);
        if (disc > 0) {
          line.promoDiscount += disc;
          line.finalSubtotal -= disc;
          line.appliedPromoName = promo.name;
          if (!promo.isStackable) lockedLineUnits.add(line.unitId);
          appliedPromos.push({ promotionId: promo.id, name: promo.name, discountAmount: disc });
        }
      } else if (promo.type === PromotionType.TEBUS_MURAH) {
        const minSpend = Number(rules.minSpend || 50000);
        const targetLine = lines.find((l) => l.productId === rules.targetProductId);
        if (!targetLine) continue;
        if (lockedLineUnits.has(targetLine.unitId) && !promo.isStackable) continue;

        const otherSpend = subtotalBeforePromo - targetLine.finalSubtotal;
        if (otherSpend >= minSpend) {
          const specialPrice = Number(rules.specialPrice || targetLine.wholesalePrice);
          const maxQty = Number(rules.maxQty || 1);
          const eligibleQty = Math.min(targetLine.qty, maxQty);
          const disc = Math.max(0, (targetLine.wholesalePrice - specialPrice) * eligibleQty);
          if (disc > 0) {
            targetLine.promoDiscount += disc;
            targetLine.finalSubtotal = Math.max(0, targetLine.finalSubtotal - disc);
            targetLine.appliedPromoName = promo.name;
            if (!promo.isStackable) lockedLineUnits.add(targetLine.unitId);
            appliedPromos.push({ promotionId: promo.id, name: promo.name, discountAmount: disc });
          }
        }
      }
    }

    const totalPromoDiscount = appliedPromos.reduce((s, p) => s + p.discountAmount, 0);
    const netSubtotal = Math.max(0, subtotalBeforePromo - totalPromoDiscount);

    return {
      lines,
      subtotalBeforePromo,
      totalPromoDiscount,
      appliedPromos,
      netSubtotal,
    };
  }
}
