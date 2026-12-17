'use client';

import { useState } from 'react';
import { Package } from 'lucide-react';
import { getProductImage } from '@/lib/product-media';

interface ProductImageProps {
  sku?: string;
  category?: string;
  alt: string;
  className?: string;
}

export function ProductImage({ sku, category, alt, className = 'w-full h-full object-cover' }: ProductImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#F0EFEA] text-[#777777]">
        <Package className="w-5 h-5 text-[#777777]" />
      </div>
    );
  }

  return (
    <img
      src={getProductImage(sku, category)}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
