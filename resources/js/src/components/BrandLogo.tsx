interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-8 h-8 rounded-lg p-1',
  md: 'w-9 h-9 rounded-xl p-1',
  lg: 'w-14 h-14 rounded-2xl p-2',
};

export function BrandLogo({ size = 'md', className = '' }: BrandLogoProps) {
  return (
    <div
      className={`bg-white border border-slate-200/90 shadow-xs flex items-center justify-center shrink-0 ${SIZE_CLASSES[size]} ${className}`}
    >
      <img
        src="/logo.png"
        alt="APP AGRONEX — Platform TERRA"
        className="w-full h-full object-contain"
      />
    </div>
  );
}
