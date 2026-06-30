import { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface PageTitleProps {
  emoji?: string;
  blackText: string;
  greenText: string;
  subtitle?: string;
  className?: string;
}

/**
 * PageTitle - Standardized page title component following Stablecoin Intelligence design system
 * 
 * Design pattern: [emoji] [ALL CAPS BLACK] [ALL CAPS GREEN]
 * Examples:
 * - "STABLES AGGREGATOR" (black + green)
 * - "STABLES SWAP" (black + green)
 * - "KNOWLEDGE CENTER" (black + green)
 * - "📖 GLOSSARY" (emoji + all caps)
 * 
 * Typography: text-3xl sm:text-4xl md:text-5xl lg:text-6xl xl:text-7xl font-bold
 * Reference: News.tsx and Stablecoins.tsx
 */
export function PageTitle({ 
  emoji, 
  blackText, 
  greenText, 
  subtitle,
  className 
}: PageTitleProps) {
  return (
    <div className={className}>
      <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl xl:text-7xl font-bold mb-3 sm:mb-4">
        {emoji && <span className="mr-4">{emoji}</span>}
        <span className="text-black">{blackText.toUpperCase()} </span>
        <span className="text-[#00D26A]">{greenText.toUpperCase()}</span>
      </h1>
      {subtitle && (
        <p className="text-sm sm:text-base md:text-lg lg:text-xl text-gray-600 max-w-3xl">
          {subtitle}
        </p>
      )}
    </div>
  );
}

/**
 * SectionTitle - Smaller section title component
 * 
 * Design pattern: [emoji] [ALL CAPS]
 * Example: "📖 GLOSSARY"
 * 
 * Typography: text-2xl font-bold
 */
export function SectionTitle({
  emoji,
  icon,
  text,
  className
}: {
  emoji?: string;
  icon?: ReactNode;
  text: string;
  className?: string;
}) {
  return (
    <h2 className={cn("text-2xl font-bold flex items-center gap-2", className)}>
      {icon ? icon : emoji && <span>{emoji}</span>}
      <span>{text.toUpperCase()}</span>
    </h2>
  );
}
