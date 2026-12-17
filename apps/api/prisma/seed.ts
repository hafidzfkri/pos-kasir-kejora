import {
  PrismaClient,
  UserRole,
  PromotionType,
  StockMovementType,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

function addDays(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d;
}

interface SeedProductDef {
  sku: string;
  name: string;
  category: string;
  baseUnitName: string;
  isWeighted?: boolean;
  costPrice: number;
  sellPrice: number;
  stockQty: number;
  minStock: number;
  trackExpiry: boolean;
  units: Array<{ unitName: string; barcode: string; conversionQty: number; sellPrice: number; isBase: boolean }>;
  wholesale?: { minQty: number; unitPrice: number };
  batches: Array<{ batchCode: string; expDays?: number; costPrice: number; qty: number }>;
}

const CATALOG: SeedProductDef[] = [
  // 1. Sembako
  {
    sku: 'KJR-SMB-001',
    name: 'Minyak Goreng Bimoli Pouch 1L',
    category: 'Sembako',
    baseUnitName: 'pcs',
    costPrice: 15500,
    sellPrice: 18500,
    stockQty: 36,
    minStock: 8,
    trackExpiry: true,
    units: [
      { unitName: 'pcs', barcode: '8991002101012', conversionQty: 1, sellPrice: 18500, isBase: true },
      { unitName: 'dus', barcode: '8991002101128', conversionQty: 12, sellPrice: 210000, isBase: false },
    ],
    batches: [{ batchCode: 'MNY-01', expDays: 180, costPrice: 15500, qty: 36 }],
  },
  {
    sku: 'KJR-SMB-002',
    name: 'Beras Ramos Setra Kepala 5kg',
    category: 'Sembako',
    baseUnitName: 'sak',
    costPrice: 64000,
    sellPrice: 73500,
    stockQty: 24,
    minStock: 6,
    trackExpiry: true,
    units: [{ unitName: 'sak', barcode: '8991002102001', conversionQty: 1, sellPrice: 73500, isBase: true }],
    wholesale: { minQty: 3, unitPrice: 71500 },
    batches: [{ batchCode: 'BRS-01', expDays: 150, costPrice: 64000, qty: 24 }],
  },
  {
    sku: 'KJR-SMB-003',
    name: 'Gula Pasir Gulaku Premium 1kg',
    category: 'Sembako',
    baseUnitName: 'pcs',
    costPrice: 14800,
    sellPrice: 17500,
    stockQty: 40,
    minStock: 10,
    trackExpiry: true,
    units: [
      { unitName: 'pcs', barcode: '8995177101014', conversionQty: 1, sellPrice: 17500, isBase: true },
      { unitName: 'dus', barcode: '8995177101243', conversionQty: 24, sellPrice: 402000, isBase: false },
    ],
    wholesale: { minQty: 6, unitPrice: 17000 },
    batches: [{ batchCode: 'GLK-01', expDays: 300, costPrice: 14800, qty: 40 }],
  },
  {
    sku: 'KJR-SMB-004',
    name: 'Kecap Manis Bango Pouch 520ml',
    category: 'Sembako',
    baseUnitName: 'pcs',
    costPrice: 18500,
    sellPrice: 23000,
    stockQty: 22,
    minStock: 6,
    trackExpiry: true,
    units: [{ unitName: 'pcs', barcode: '8999999001124', conversionQty: 1, sellPrice: 23000, isBase: true }],
    batches: [{ batchCode: 'BNG-01', expDays: 210, costPrice: 18500, qty: 22 }],
  },

  // 2. Mie & Makanan Instan
  {
    sku: 'KJR-MIE-001',
    name: 'Indomie Goreng Original 85g',
    category: 'Mie & Makanan Instan',
    baseUnitName: 'pcs',
    costPrice: 2700,
    sellPrice: 3500,
    stockQty: 120,
    minStock: 24,
    trackExpiry: true,
    units: [
      { unitName: 'pcs', barcode: '8998866200011', conversionQty: 1, sellPrice: 3500, isBase: true },
      { unitName: 'dus', barcode: '8998866200040', conversionQty: 40, sellPrice: 122000, isBase: false },
    ],
    wholesale: { minQty: 6, unitPrice: 3200 },
    batches: [
      { batchCode: 'IND-B01', expDays: 45, costPrice: 2650, qty: 40 },
      { batchCode: 'IND-B02', expDays: 150, costPrice: 2725, qty: 80 },
    ],
  },
  {
    sku: 'KJR-MIE-002',
    name: 'Indomie Kuah Soto Mie 70g',
    category: 'Mie & Makanan Instan',
    baseUnitName: 'pcs',
    costPrice: 2600,
    sellPrice: 3400,
    stockQty: 80,
    minStock: 20,
    trackExpiry: true,
    units: [
      { unitName: 'pcs', barcode: '8998866200028', conversionQty: 1, sellPrice: 3400, isBase: true },
      { unitName: 'dus', barcode: '8998866200057', conversionQty: 40, sellPrice: 118000, isBase: false },
    ],
    wholesale: { minQty: 6, unitPrice: 3100 },
    batches: [{ batchCode: 'SOT-01', expDays: 120, costPrice: 2600, qty: 80 }],
  },
  {
    sku: 'KJR-MIE-003',
    name: 'Pop Mie Rasa Ayam Cup 75g',
    category: 'Mie & Makanan Instan',
    baseUnitName: 'cup',
    costPrice: 4300,
    sellPrice: 5500,
    stockQty: 48,
    minStock: 12,
    trackExpiry: true,
    units: [
      { unitName: 'cup', barcode: '8998866203012', conversionQty: 1, sellPrice: 5500, isBase: true },
      { unitName: 'dus', barcode: '8998866203241', conversionQty: 24, sellPrice: 120000, isBase: false },
    ],
    batches: [{ batchCode: 'POP-01', expDays: 110, costPrice: 4300, qty: 48 }],
  },
  {
    sku: 'KJR-MIE-004',
    name: 'Sarden ABC Saus Tomat 155g',
    category: 'Mie & Makanan Instan',
    baseUnitName: 'kaleng',
    costPrice: 8200,
    sellPrice: 10500,
    stockQty: 30,
    minStock: 6,
    trackExpiry: true,
    units: [{ unitName: 'kaleng', barcode: '8991004101058', conversionQty: 1, sellPrice: 10500, isBase: true }],
    batches: [{ batchCode: 'SRD-01', expDays: 360, costPrice: 8200, qty: 30 }],
  },

  // 3. Minuman
  {
    sku: 'KJR-MNM-001',
    name: 'Aqua Botol 600ml',
    category: 'Minuman',
    baseUnitName: 'pcs',
    costPrice: 2500,
    sellPrice: 4000,
    stockQty: 72,
    minStock: 18,
    trackExpiry: true,
    units: [
      { unitName: 'pcs', barcode: '8886008101053', conversionQty: 1, sellPrice: 4000, isBase: true },
      { unitName: 'dus', barcode: '8886008101244', conversionQty: 24, sellPrice: 68000, isBase: false },
    ],
    wholesale: { minQty: 6, unitPrice: 3500 },
    batches: [{ batchCode: 'AQU-01', expDays: 240, costPrice: 2500, qty: 72 }],
  },
  {
    sku: 'KJR-MNM-002',
    name: 'Teh Pucuk Harum Melati 350ml',
    category: 'Minuman',
    baseUnitName: 'pcs',
    costPrice: 2800,
    sellPrice: 4000,
    stockQty: 60,
    minStock: 12,
    trackExpiry: true,
    units: [
      { unitName: 'pcs', barcode: '8996001600351', conversionQty: 1, sellPrice: 4000, isBase: true },
      { unitName: 'dus', barcode: '8996001602409', conversionQty: 24, sellPrice: 82000, isBase: false },
    ],
    wholesale: { minQty: 6, unitPrice: 3600 },
    batches: [{ batchCode: 'TPH-01', expDays: 160, costPrice: 2800, qty: 60 }],
  },
  {
    sku: 'KJR-MNM-003',
    name: 'Kopi Good Day Cappuccino 250ml',
    category: 'Minuman',
    baseUnitName: 'pcs',
    costPrice: 5200,
    sellPrice: 7000,
    stockQty: 36,
    minStock: 8,
    trackExpiry: true,
    units: [{ unitName: 'pcs', barcode: '8991002305014', conversionQty: 1, sellPrice: 7000, isBase: true }],
    batches: [{ batchCode: 'KGD-01', expDays: 95, costPrice: 5200, qty: 36 }],
  },
  {
    sku: 'KJR-MNM-004',
    name: 'Pocari Sweat Isotonik 500ml',
    category: 'Minuman',
    baseUnitName: 'pcs',
    costPrice: 5800,
    sellPrice: 7500,
    stockQty: 42,
    minStock: 10,
    trackExpiry: true,
    units: [{ unitName: 'pcs', barcode: '8997035600016', conversionQty: 1, sellPrice: 7500, isBase: true }],
    batches: [{ batchCode: 'PCR-01', expDays: 190, costPrice: 5800, qty: 42 }],
  },

  // 4. Susu & Roti
  {
    sku: 'KJR-SUS-001',
    name: 'Ultra Milk Full Cream 250ml',
    category: 'Susu & Roti',
    baseUnitName: 'pcs',
    costPrice: 5200,
    sellPrice: 6500,
    stockQty: 30,
    minStock: 10,
    trackExpiry: true,
    units: [
      { unitName: 'pcs', barcode: '8998009010118', conversionQty: 1, sellPrice: 6500, isBase: true },
      { unitName: 'pack', barcode: '8998009010163', conversionQty: 6, sellPrice: 36000, isBase: false },
    ],
    batches: [
      { batchCode: 'UHT-NEAR-7', expDays: 5, costPrice: 5000, qty: 8 },
      { batchCode: 'UHT-NEAR-30', expDays: 25, costPrice: 5300, qty: 22 },
    ],
  },
  {
    sku: 'KJR-ROT-001',
    name: 'Sari Roti Tawar Kupas',
    category: 'Susu & Roti',
    baseUnitName: 'pcs',
    costPrice: 12000,
    sellPrice: 15500,
    stockQty: 4,
    minStock: 5,
    trackExpiry: true,
    units: [{ unitName: 'pcs', barcode: '8992760221015', conversionQty: 1, sellPrice: 15500, isBase: true }],
    batches: [{ batchCode: 'ROT-01', expDays: 3, costPrice: 12000, qty: 4 }],
  },
  {
    sku: 'KJR-SUS-002',
    name: 'Bear Brand Susu Steril 189ml',
    category: 'Susu & Roti',
    baseUnitName: 'kaleng',
    costPrice: 8900,
    sellPrice: 10800,
    stockQty: 45,
    minStock: 12,
    trackExpiry: true,
    units: [
      { unitName: 'kaleng', barcode: '8992696401112', conversionQty: 1, sellPrice: 10800, isBase: true },
      { unitName: 'pack', barcode: '8992696401167', conversionQty: 6, sellPrice: 61500, isBase: false },
    ],
    batches: [{ batchCode: 'BBR-01', expDays: 210, costPrice: 8900, qty: 45 }],
  },
  {
    sku: 'KJR-SUS-003',
    name: 'Cimory Yogurt Drink Strawberry 250ml',
    category: 'Susu & Roti',
    baseUnitName: 'pcs',
    costPrice: 7400,
    sellPrice: 9500,
    stockQty: 18,
    minStock: 6,
    trackExpiry: true,
    units: [{ unitName: 'pcs', barcode: '8997014401012', conversionQty: 1, sellPrice: 9500, isBase: true }],
    batches: [{ batchCode: 'CMR-01', expDays: 18, costPrice: 7400, qty: 18 }],
  },

  // 5. Snack & Biskuit
  {
    sku: 'KJR-SNK-001',
    name: 'Chitato Sapi Panggang 68g',
    category: 'Snack & Biskuit',
    baseUnitName: 'pcs',
    costPrice: 9000,
    sellPrice: 11500,
    stockQty: 28,
    minStock: 6,
    trackExpiry: true,
    units: [{ unitName: 'pcs', barcode: '8996001600269', conversionQty: 1, sellPrice: 11500, isBase: true }],
    batches: [{ batchCode: 'CHT-01', expDays: 90, costPrice: 9000, qty: 28 }],
  },
  {
    sku: 'KJR-SNK-002',
    name: 'Oreo Biskuit Vanilla Original 133g',
    category: 'Snack & Biskuit',
    baseUnitName: 'pcs',
    costPrice: 7200,
    sellPrice: 9500,
    stockQty: 32,
    minStock: 8,
    trackExpiry: true,
    units: [{ unitName: 'pcs', barcode: '8992760211023', conversionQty: 1, sellPrice: 9500, isBase: true }],
    batches: [{ batchCode: 'ORO-01', expDays: 140, costPrice: 7200, qty: 32 }],
  },
  {
    sku: 'KJR-SNK-003',
    name: 'SilverQueen Chocolate Cashew 58g',
    category: 'Snack & Biskuit',
    baseUnitName: 'pcs',
    costPrice: 11800,
    sellPrice: 15000,
    stockQty: 25,
    minStock: 5,
    trackExpiry: true,
    units: [{ unitName: 'pcs', barcode: '8991001101051', conversionQty: 1, sellPrice: 15000, isBase: true }],
    batches: [{ batchCode: 'SLV-01', expDays: 120, costPrice: 11800, qty: 25 }],
  },

  // 6. Kebutuhan Rumah Tangga
  {
    sku: 'KJR-RMT-001',
    name: 'Lifebuoy Sabun Cair Pouch 450ml',
    category: 'Kebutuhan Rumah Tangga',
    baseUnitName: 'pcs',
    costPrice: 19500,
    sellPrice: 24500,
    stockQty: 15,
    minStock: 4,
    trackExpiry: false,
    units: [{ unitName: 'pcs', barcode: '8999999036454', conversionQty: 1, sellPrice: 24500, isBase: true }],
    batches: [{ batchCode: 'LFB-01', costPrice: 19500, qty: 15 }],
  },
  {
    sku: 'KJR-RMT-002',
    name: 'Sunlight Cuci Piring Jeruk Nipis 755ml',
    category: 'Kebutuhan Rumah Tangga',
    baseUnitName: 'pcs',
    costPrice: 12500,
    sellPrice: 16000,
    stockQty: 26,
    minStock: 6,
    trackExpiry: false,
    units: [{ unitName: 'pcs', barcode: '8999999045128', conversionQty: 1, sellPrice: 16000, isBase: true }],
    batches: [{ batchCode: 'SNL-01', costPrice: 12500, qty: 26 }],
  },
  {
    sku: 'KJR-RMT-003',
    name: 'Pepsodent Pasta Gigi Pencegah Gigi Berlubang 190g',
    category: 'Kebutuhan Rumah Tangga',
    baseUnitName: 'pcs',
    costPrice: 10200,
    sellPrice: 13500,
    stockQty: 3,
    minStock: 6,
    trackExpiry: false,
    units: [{ unitName: 'pcs', barcode: '8999999051907', conversionQty: 1, sellPrice: 13500, isBase: true }],
    batches: [{ batchCode: 'PPS-01', costPrice: 10200, qty: 3 }],
  },

  // 7. Produk Curah & Kemasan
  {
    sku: 'KJR-CRH-001',
    name: 'Telur Ayam Negeri Curah (per kg)',
    category: 'Produk Curah & Kemasan',
    baseUnitName: 'kg',
    isWeighted: true,
    costPrice: 25000,
    sellPrice: 28500,
    stockQty: 25.5,
    minStock: 5,
    trackExpiry: true,
    units: [{ unitName: 'kg', barcode: '2000000000018', conversionQty: 1, sellPrice: 28500, isBase: true }],
    batches: [{ batchCode: 'TLR-01', expDays: 14, costPrice: 25000, qty: 25.5 }],
  },
  {
    sku: 'KJR-GLN-ISI',
    name: 'Aqua Galon 19L (Isi Ulang)',
    category: 'Produk Curah & Kemasan',
    baseUnitName: 'galon',
    costPrice: 17000,
    sellPrice: 21000,
    stockQty: 20,
    minStock: 5,
    trackExpiry: false,
    units: [{ unitName: 'galon', barcode: '2000000000025', conversionQty: 1, sellPrice: 21000, isBase: true }],
    batches: [{ batchCode: 'GLN-01', costPrice: 17000, qty: 20 }],
  },
];

async function main() {
  console.log('🌱 Resetting & seeding Minimarket Kejora database (mulai dari 0 transaksi)...');

  // 1. Users: 1 Owner, 2 Supervisors, 3 Cashiers
  const ownerPassword = await bcrypt.hash('owner123', 10);
  const spvPassword = await bcrypt.hash('spv123', 10);
  const cashierPassword = await bcrypt.hash('kasir123', 10);

  const ownerPin = await bcrypt.hash('999999', 10);
  const spvPin = await bcrypt.hash('123456', 10);

  await prisma.user.upsert({
    where: { username: 'owner' },
    update: {},
    create: {
      name: 'Bapak Hendra Wijaya',
      username: 'owner',
      passwordHash: ownerPassword,
      pinHash: ownerPin,
      role: UserRole.OWNER,
      phone: '6281200000001',
    },
  });

  const supervisor1 = await prisma.user.upsert({
    where: { username: 'supervisor' },
    update: {},
    create: {
      name: 'Budi Santoso',
      username: 'supervisor',
      passwordHash: spvPassword,
      pinHash: spvPin,
      role: UserRole.SUPERVISOR,
      phone: '6281200000002',
    },
  });

  await prisma.user.upsert({
    where: { username: 'spv_rina' },
    update: {},
    create: {
      name: 'Rina Kusuma',
      username: 'spv_rina',
      passwordHash: spvPassword,
      pinHash: spvPin,
      role: UserRole.SUPERVISOR,
      phone: '6281200000004',
    },
  });

  const cashiers = [
    { username: 'kasir', name: 'Siti Rahma', phone: '6281200000003' },
    { username: 'kasir_andi', name: 'Andi Pratama', phone: '6281200000005' },
    { username: 'kasir_dewi', name: 'Dewi Lestari', phone: '6281200000006' },
  ];

  for (const c of cashiers) {
    await prisma.user.upsert({
      where: { username: c.username },
      update: {},
      create: {
        name: c.name,
        username: c.username,
        passwordHash: cashierPassword,
        role: UserRole.CASHIER,
        phone: c.phone,
      },
    });
  }

  // 2. Store Settings
  const defaultSettings: Array<{ key: string; value: object }> = [
    { key: 'store_name', value: { text: 'Minimarket Kejora' } },
    { key: 'store_address', value: { text: 'Jl. Kejora Raya No. 18, Bandung' } },
    { key: 'store_phone', value: { text: '0812-0000-0001' } },
    { key: 'receipt_footer', value: { text: 'Terima kasih telah berbelanja di Minimarket Kejora!' } },
    { key: 'owner_wa_number', value: { text: '6281200000001' } },
    { key: 'cash_rounding_step', value: { amount: 100, mode: 'nearest' } },
    { key: 'standard_opening_cash', value: { amount: 300000 } },
    { key: 'variance_alert_threshold', value: { amount: 10000 } },
  ];

  for (const s of defaultSettings) {
    await prisma.storeSetting.upsert({
      where: { key: s.key },
      update: { value: s.value },
      create: s,
    });
  }

  // 3. Categories
  const categoryDefs = [
    { name: 'Sembako', isPerishable: false },
    { name: 'Mie & Makanan Instan', isPerishable: true },
    { name: 'Minuman', isPerishable: true },
    { name: 'Susu & Roti', isPerishable: true },
    { name: 'Snack & Biskuit', isPerishable: true },
    { name: 'Kebutuhan Rumah Tangga', isPerishable: false },
    { name: 'Produk Curah & Kemasan', isPerishable: true },
  ];

  const categories: Record<string, string> = {};
  for (const c of categoryDefs) {
    const rec = await prisma.category.upsert({
      where: { name: c.name },
      update: {},
      create: c,
    });
    categories[c.name] = rec.id;
  }

  // 4. Products (24 SKU)
  let chitatoId = '';
  let minyakId = '';

  for (const def of CATALOG) {
    const exists = await prisma.product.findUnique({ where: { sku: def.sku } });
    if (exists) {
      if (def.sku === 'KJR-SNK-001') chitatoId = exists.id;
      if (def.sku === 'KJR-SMB-001') minyakId = exists.id;
      continue;
    }

    const created = await prisma.product.create({
      data: {
        categoryId: categories[def.category],
        sku: def.sku,
        name: def.name,
        baseUnitName: def.baseUnitName,
        isWeighted: Boolean(def.isWeighted),
        costPrice: def.costPrice,
        sellPrice: def.sellPrice,
        stockQty: def.stockQty,
        minStock: def.minStock,
        trackExpiry: def.trackExpiry,
        units: { create: def.units },
        stockBatches: {
          create: def.batches.map((b) => ({
            batchCode: b.batchCode,
            expiredDate: b.expDays ? addDays(b.expDays) : null,
            costPrice: b.costPrice,
            initialQty: b.qty,
            remainingQty: b.qty,
          })),
        },
      },
      include: { units: true, stockBatches: true },
    });

    if (def.sku === 'KJR-SNK-001') chitatoId = created.id;
    if (def.sku === 'KJR-SMB-001') minyakId = created.id;

    if (def.wholesale) {
      const baseUnit = created.units.find((u) => u.isBase);
      if (baseUnit) {
        await prisma.productPriceTier.create({
          data: {
            productId: created.id,
            unitId: baseUnit.id,
            minQty: def.wholesale.minQty,
            unitPrice: def.wholesale.unitPrice,
          },
        });
      }
    }

    for (const batch of created.stockBatches) {
      await prisma.stockMovement.create({
        data: {
          productId: created.id,
          batchId: batch.id,
          type: StockMovementType.STOCK_IN,
          qtyChange: batch.initialQty,
          balanceAfter: batch.remainingQty,
          notes: 'Stok awal Minimarket Kejora',
          createdBy: supervisor1.id,
        },
      });
    }
  }

  // 5. Sample Active Promotions
  const promoCount = await prisma.promotion.count();
  if (promoCount === 0 && chitatoId && minyakId) {
    await prisma.promotion.createMany({
      data: [
        {
          name: 'Beli 2 Gratis 1 Chitato',
          type: PromotionType.BUY_X_GET_Y,
          rulesJson: { productId: chitatoId, buyQty: 2, freeQty: 1 },
          priority: 1,
          isStackable: false,
          allowOnWholesale: false,
          startAt: addDays(-1),
          endAt: addDays(30),
          isActive: true,
        },
        {
          name: 'Tebus Murah Minyak Goreng 1L (Min Belanja Rp50.000)',
          type: PromotionType.TEBUS_MURAH,
          rulesJson: { minSpend: 50000, targetProductId: minyakId, specialPrice: 15900, maxQty: 1 },
          priority: 2,
          isStackable: true,
          allowOnWholesale: false,
          startAt: addDays(-1),
          endAt: addDays(30),
          isActive: true,
        },
      ],
    });
  }

  console.log('✅ Seeding selesai (24 Produk, 6 Staf: 1 Owner, 2 Kepala Toko, 3 Kasir, 0 Transaksi).');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
