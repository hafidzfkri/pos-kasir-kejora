import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators/current-user.decorator';

export interface CreateProductInput {
  categoryId: string;
  sku: string;
  name: string;
  baseUnitName: string;
  baseBarcode: string;
  isWeighted?: boolean;
  costPrice: number;
  sellPrice: number;
  minStock?: number;
  trackExpiry?: boolean;
  extraUnits?: Array<{ unitName: string; barcode: string; conversionQty: number; sellPrice: number }>;
  wholesaleMinQty?: number;
  wholesalePrice?: number;
}

@Injectable()
export class ProductsService {
  constructor(private prisma: PrismaService) {}

  async listCategories() {
    return this.prisma.category.findMany({ orderBy: { name: 'asc' } });
  }

  async create(user: AuthUser, dto: CreateProductInput) {
    const skuTrimmed = dto.sku.trim();
    const baseBarcodeTrimmed = dto.baseBarcode.trim();
    if (!skuTrimmed || !baseBarcodeTrimmed || !dto.name.trim()) {
      throw new BadRequestException('SKU, nama produk, dan barcode wajib diisi.');
    }

    const existingSku = await this.prisma.product.findUnique({ where: { sku: skuTrimmed } });
    if (existingSku) throw new ConflictException(`SKU ${skuTrimmed} sudah digunakan.`);

    const allBarcodes = [
      baseBarcodeTrimmed,
      ...(dto.extraUnits || []).map((u) => u.barcode.trim()),
    ];
    const uniqueBarcodes = new Set(allBarcodes);
    if (uniqueBarcodes.size !== allBarcodes.length) {
      throw new BadRequestException('Barcode antar satuan pada produk yang sama tidak boleh duplikat.');
    }

    const existingUnits = await this.prisma.productUnit.findMany({
      where: { barcode: { in: allBarcodes } },
      select: { barcode: true },
    });
    if (existingUnits.length > 0) {
      throw new ConflictException(`Barcode ${existingUnits[0].barcode} sudah terdaftar pada produk lain.`);
    }

    const product = await this.prisma.product.create({
      data: {
        categoryId: dto.categoryId,
        sku: dto.sku,
        name: dto.name,
        baseUnitName: dto.baseUnitName,
        isWeighted: Boolean(dto.isWeighted),
        costPrice: dto.costPrice,
        sellPrice: dto.sellPrice,
        stockQty: 0,
        minStock: dto.minStock ?? 5,
        trackExpiry: Boolean(dto.trackExpiry),
        units: {
          create: [
            {
              unitName: dto.baseUnitName,
              barcode: dto.baseBarcode,
              conversionQty: 1,
              sellPrice: dto.sellPrice,
              isBase: true,
            },
            ...(dto.extraUnits || []).map((u) => ({
              unitName: u.unitName,
              barcode: u.barcode,
              conversionQty: u.conversionQty,
              sellPrice: u.sellPrice,
              isBase: false,
            })),
          ],
        },
      },
      include: { units: true, category: true },
    });

    if (dto.wholesaleMinQty && dto.wholesalePrice && dto.wholesaleMinQty > 1) {
      const baseUnit = product.units.find((u) => u.isBase);
      if (baseUnit) {
        await this.prisma.productPriceTier.create({
          data: {
            productId: product.id,
            unitId: baseUnit.id,
            minQty: dto.wholesaleMinQty,
            unitPrice: dto.wholesalePrice,
          },
        });
      }
    }

    await this.prisma.auditLog.create({
      data: {
        actorId: user.id,
        action: 'PRODUCT_CREATE',
        entityType: 'products',
        entityId: product.id,
        afterData: { sku: product.sku, name: product.name, sellPrice: Number(product.sellPrice) },
      },
    });

    return product;
  }

  async updatePrice(user: AuthUser, productId: string, sellPrice: number, minStock?: number) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      include: { units: true },
    });
    if (!product) throw new NotFoundException('Produk tidak ditemukan.');

    const updated = await this.prisma.$transaction(async (tx) => {
      const res = await tx.product.update({
        where: { id: productId },
        data: {
          sellPrice,
          ...(minStock !== undefined ? { minStock } : {}),
        },
      });
      const baseUnit = product.units.find((u) => u.isBase);
      if (baseUnit) {
        await tx.productUnit.update({
          where: { id: baseUnit.id },
          data: { sellPrice },
        });
      }
      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: 'PRICE_UPDATE',
          entityType: 'products',
          entityId: productId,
          beforeData: { sellPrice: Number(product.sellPrice), minStock: Number(product.minStock) },
          afterData: { sellPrice, minStock: minStock ?? Number(product.minStock) },
        },
      });
      return res;
    });

    return updated;
  }

  private maskSensitiveFields<T extends Record<string, any>>(product: T, hideCost = false): T {
    if (!hideCost || !product) return product;
    const { costPrice: _cp, ...rest } = product as Record<string, any>;
    if (Array.isArray(rest.stockBatches)) {
      rest.stockBatches = rest.stockBatches.map(({ costPrice: _bc, ...b }: any) => b);
    }
    return rest as T;
  }

  async findAll(query?: { q?: string; categoryId?: string; lowStock?: boolean }, hideCost = false) {
    const products = await this.prisma.product.findMany({
      where: {
        isActive: true,
        ...(query?.categoryId ? { categoryId: query.categoryId } : {}),
        ...(query?.q
          ? {
              OR: [
                { name: { contains: query.q, mode: 'insensitive' } },
                { sku: { contains: query.q, mode: 'insensitive' } },
                { units: { some: { barcode: { contains: query.q, mode: 'insensitive' } } } },
              ],
            }
          : {}),
      },
      include: {
        category: true,
        units: { include: { priceTiers: { orderBy: { minQty: 'asc' } } } },
        stockBatches: {
          where: { remainingQty: { gt: 0 } },
          orderBy: [{ expiredDate: 'asc' }, { receivedAt: 'asc' }],
        },
      },
      orderBy: { name: 'asc' },
    });

    const filtered = query?.lowStock
      ? products.filter((p) => Number(p.stockQty) <= Number(p.minStock))
      : products;

    return filtered.map((p) => this.maskSensitiveFields(p, hideCost));
  }

  async findByBarcode(barcode: string, hideCost = false) {
    const unit = await this.prisma.productUnit.findUnique({
      where: { barcode },
      include: {
        priceTiers: { orderBy: { minQty: 'asc' } },
        product: {
          include: {
            category: true,
            units: { include: { priceTiers: { orderBy: { minQty: 'asc' } } } },
            stockBatches: {
              where: { remainingQty: { gt: 0 } },
              orderBy: [{ expiredDate: 'asc' }, { receivedAt: 'asc' }],
            },
          },
        },
      },
    });

    if (!unit || !unit.product.isActive) {
      throw new NotFoundException(`Barcode ${barcode} tidak ditemukan.`);
    }

    return { matchedUnit: unit, product: this.maskSensitiveFields(unit.product, hideCost) };
  }

  async getCatalogSync(updatedSince?: string, hideCost = false) {
    const sinceDate = updatedSince ? new Date(updatedSince) : undefined;
    const [products, promotions, categories] = await Promise.all([
      this.prisma.product.findMany({
        where: {
          isActive: true,
          ...(sinceDate ? { updatedAt: { gte: sinceDate } } : {}),
        },
        include: {
          category: true,
          units: { include: { priceTiers: { orderBy: { minQty: 'asc' } } } },
        },
      }),
      this.prisma.promotion.findMany({
        where: {
          isActive: true,
          endAt: { gte: new Date() },
        },
        orderBy: { priority: 'asc' },
      }),
      this.prisma.category.findMany({ orderBy: { name: 'asc' } }),
    ]);

    return {
      syncedAt: new Date().toISOString(),
      categories,
      products: products.map((p) => this.maskSensitiveFields(p, hideCost)),
      promotions,
    };
  }
}
