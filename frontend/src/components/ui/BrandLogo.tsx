import { Link } from 'react-router-dom'
import { cn } from '../../lib/utils'

interface BrandLogoIconProps {
  size?: number
  className?: string
}

export function BrandLogoIcon({ size = 36, className }: BrandLogoIconProps) {
  return (
    <img
      src="/desinify-logo-animated.gif"
      alt="Desinify"
      width={size}
      height={size}
      className={cn('block shrink-0 object-contain', className)}
    />
  )
}

interface BrandLogoProps {
  size?: number
  showBadge?: boolean
  showText?: boolean
  className?: string
  to?: string
}

export default function BrandLogo({
  size = 36,
  showBadge = true,
  showText = true,
  className,
  to = '/',
}: BrandLogoProps) {
  const content = (
    <div className={cn('flex items-center gap-3 group cursor-pointer', className)}>
      <BrandLogoIcon size={size} />
      {showText && (
        <span className="font-display font-semibold text-lg tracking-tight text-foreground flex items-center gap-1.5">
          <span>Designify</span>
          <span className="text-primary font-semibold">AI</span>
        </span>
      )}
      {showBadge && (
        <span className="hidden lg:inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono text-muted-foreground border border-border">
          by Namandip Raj
        </span>
      )}
    </div>
  )

  return to ? <Link to={to}>{content}</Link> : content
}
