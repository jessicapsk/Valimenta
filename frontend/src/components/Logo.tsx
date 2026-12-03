import { Link } from 'react-router-dom';

const sizeClasses = {
  sm: 'h-7 sm:h-8 w-auto',
  md: 'h-9 sm:h-10 w-auto',
  lg: 'h-12 sm:h-14 w-auto',
  xl: 'h-14 sm:h-16 w-auto',
} as const;

export type LogoSize = keyof typeof sizeClasses;

export interface LogoProps {
  size?: LogoSize;
  to?: string;
  onClick?: () => void;
  className?: string;
}

export function Logo({ size = 'md', to, onClick, className = '' }: LogoProps) {
  const image = (
    <img
      src="/logo-valimenta.png"
      alt="Valimenta"
      className={`object-contain ${sizeClasses[size]} ${className}`.trim()}
    />
  );

  if (to) {
    return (
      <Link to={to} onClick={onClick} className="inline-flex cursor-pointer items-center">
        {image}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className="inline-flex cursor-pointer items-center">
        {image}
      </button>
    );
  }

  return image;
}
