import { Link } from "wouter";

interface LogoProps {
  className?: string;
  showImage?: boolean;
}

export default function Logo({ className = "", showImage = true }: LogoProps) {
  if (showImage) {
    return (
      <Link href="/">
        <img
          src="/stablecoinintel-logo.webp"
          alt="Stablecoin Intelligence"
          width={144}
          height={48}
          className={`h-12 w-auto ${className}`}
        />
      </Link>
    );
  }

  return (
    <Link href="/">
      <div className={`font-bold text-3xl ${className}`}>
        <span className="text-primary">stablecoinintel</span>
        <span className="text-foreground">.cx</span>
      </div>
    </Link>
  );
}
