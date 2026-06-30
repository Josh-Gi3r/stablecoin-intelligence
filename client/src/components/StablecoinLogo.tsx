import { useState } from 'react';

interface StablecoinLogoProps {
  imageUrl?: string | null;
  coingeckoId?: string | null; // Keep for backwards compatibility but don't use
  name: string;
  ticker: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function StablecoinLogo({ 
  imageUrl, 
  name, 
  ticker,
  size = 'md',
  className = ''
}: StablecoinLogoProps) {
  const [imageError, setImageError] = useState(false);
  
  const sizeClasses = {
    sm: 'w-6 h-6 text-[10px]',
    md: 'w-8 h-8 text-xs',
    lg: 'w-10 h-10 text-sm'
  };
  const sizePx = { sm: 24, md: 32, lg: 40 }[size];

  const sizeClass = sizeClasses[size];
  
  // Show letter fallback if no image URL or image failed to load
  if (!imageUrl || imageError) {
    return (
      <div
        className={`${sizeClass} rounded-full bg-gradient-to-br from-[#00D26A]/20 to-emerald-500/20 flex items-center justify-center text-[#00D26A] font-bold ${className}`}
        role="img"
        aria-label={`${name} logo`}
        title={name}
      >
        <span aria-hidden="true">{(ticker || name || '?').charAt(0).toUpperCase()}</span>
      </div>
    );
  }
  
  return (
    <img
      src={imageUrl}
      alt={`${name} logo`}
      width={sizePx}
      height={sizePx}
      className={`${sizeClass} rounded-full object-cover ${className}`}
      loading="lazy"
      decoding="async"
      onError={() => setImageError(true)}
    />
  );
}
