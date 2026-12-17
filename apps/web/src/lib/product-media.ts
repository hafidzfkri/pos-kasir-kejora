// Curated retail/grocery imagery & subtle semantic category styles for Minimarket Kejora

const SKU_IMAGE_MAP: Record<string, string> = {
  // Sembako
  'KJR-SMB-001': 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?auto=format&fit=crop&w=480&q=80',
  'KJR-SMB-002': 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=480&q=80',
  'KJR-SMB-003': 'https://images.unsplash.com/photo-1581441363689-1f3c3c414635?auto=format&fit=crop&w=480&q=80',
  'KJR-SMB-004': 'https://images.unsplash.com/photo-1607623814075-e51df1bdc82f?auto=format&fit=crop&w=480&q=80',

  // Mie & Makanan Instan
  'KJR-MIE-001': 'https://images.unsplash.com/photo-1612929633738-8fe44f7ec841?auto=format&fit=crop&w=480&q=80',
  'KJR-MIE-002': 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=480&q=80',
  'KJR-MIE-003': 'https://images.unsplash.com/photo-1555126634-323283e090fa?auto=format&fit=crop&w=480&q=80',
  'KJR-MIE-004': 'https://images.unsplash.com/photo-1534422298391-e4f8c172dddb?auto=format&fit=crop&w=480&q=80',

  // Minuman
  'KJR-MNM-001': 'https://images.unsplash.com/photo-1548839140-29a749e1cf4d?auto=format&fit=crop&w=480&q=80',
  'KJR-MNM-002': 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=480&q=80',
  'KJR-MNM-003': 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=480&q=80',
  'KJR-MNM-004': 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?auto=format&fit=crop&w=480&q=80',

  // Susu & Roti
  'KJR-SUS-001': 'https://images.unsplash.com/photo-1563636619-e9143da7973b?auto=format&fit=crop&w=480&q=80',
  'KJR-ROT-001': 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=480&q=80',
  'KJR-SUS-002': 'https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=480&q=80',
  'KJR-SUS-003': 'https://images.unsplash.com/photo-1571212515416-fef01fc43637?auto=format&fit=crop&w=480&q=80',

  // Snack & Biskuit
  'KJR-SNK-001': 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?auto=format&fit=crop&w=480&q=80',
  'KJR-SNK-002': 'https://images.unsplash.com/photo-1558961363-fa8fdf82db35?auto=format&fit=crop&w=480&q=80',
  'KJR-SNK-003': 'https://images.unsplash.com/photo-1549007994-cb92caebd54b?auto=format&fit=crop&w=480&q=80',

  // Kebutuhan Rumah Tangga
  'KJR-RMT-001': 'https://images.unsplash.com/photo-1584305574647-0cc949a2bb9f?auto=format&fit=crop&w=480&q=80',
  'KJR-RMT-002': 'https://images.unsplash.com/photo-1585421514284-efb74c2b69ba?auto=format&fit=crop&w=480&q=80',
  'KJR-RMT-003': 'https://images.unsplash.com/photo-1559591937-abc368045469?auto=format&fit=crop&w=480&q=80',

  // Produk Curah & Kemasan
  'KJR-CRH-001': 'https://images.unsplash.com/photo-1582722872445-44dc5f7e3c8f?auto=format&fit=crop&w=480&q=80',
  'KJR-GLN-ISI': 'https://images.unsplash.com/photo-1523362628745-0c100150b504?auto=format&fit=crop&w=480&q=80',
};

const CATEGORY_FALLBACK_IMAGE: Record<string, string> = {
  'Sembako': 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=480&q=80',
  'Mie & Makanan Instan': 'https://images.unsplash.com/photo-1612929633738-8fe44f7ec841?auto=format&fit=crop&w=480&q=80',
  'Minuman': 'https://images.unsplash.com/photo-1548839140-29a749e1cf4d?auto=format&fit=crop&w=480&q=80',
  'Susu & Roti': 'https://images.unsplash.com/photo-1563636619-e9143da7973b?auto=format&fit=crop&w=480&q=80',
  'Snack & Biskuit': 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?auto=format&fit=crop&w=480&q=80',
  'Kebutuhan Rumah Tangga': 'https://images.unsplash.com/photo-1584305574647-0cc949a2bb9f?auto=format&fit=crop&w=480&q=80',
  'Produk Curah & Kemasan': 'https://images.unsplash.com/photo-1582722872445-44dc5f7e3c8f?auto=format&fit=crop&w=480&q=80',
};

export const CATEGORY_STYLE: Record<string, { color: string; bg: string; dot: string }> = {
  'Sembako': { color: '#C65B25', bg: '#FFF3E9', dot: '#E87532' },
  'Mie & Makanan Instan': { color: '#B45309', bg: '#FEF3C7', dot: '#E99A35' },
  'Minuman': { color: '#1E5FA8', bg: '#EBF3FC', dot: '#4285D4' },
  'Susu & Roti': { color: '#4338CA', bg: '#EEF2FF', dot: '#4F46E5' },
  'Snack & Biskuit': { color: '#B91C1C', bg: '#FEE2E2', dot: '#D94B4B' },
  'Kebutuhan Rumah Tangga': { color: '#333333', bg: '#F0EFEA', dot: '#777777' },
  'Produk Curah & Kemasan': { color: '#1A7A52', bg: '#E8F7F0', dot: '#239B69' },
};

export function getProductImage(sku?: string, categoryName?: string): string {
  if (sku && SKU_IMAGE_MAP[sku]) return SKU_IMAGE_MAP[sku];
  if (categoryName && CATEGORY_FALLBACK_IMAGE[categoryName]) return CATEGORY_FALLBACK_IMAGE[categoryName];
  return 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=480&q=80';
}

export function getCategoryTheme(categoryName?: string) {
  if (categoryName && CATEGORY_STYLE[categoryName]) return CATEGORY_STYLE[categoryName];
  return { color: '#C65B25', bg: '#FFF3E9', dot: '#E87532' };
}
