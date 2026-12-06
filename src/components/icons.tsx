type IconProps = { className?: string }

export function Mark({ className }: IconProps) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="currentColor" className="text-protein" />
      <circle cx="16" cy="16" r="9" fill="none" stroke="currentColor" strokeWidth="2" className="text-bg" opacity="0.35" />
      <path d="M16 7 A9 9 0 1 1 9 21.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="text-bg" />
      <circle cx="16" cy="16" r="1.6" fill="#f0c48a" />
    </svg>
  )
}

export function IconToday({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="12" cy="12" r="8" />
      <path d="M12 4.5 A7.5 7.5 0 1 1 6.2 16.2" strokeLinecap="round" />
    </svg>
  )
}

export function IconLog({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M12 5v14M5 12h14" strokeLinecap="round" />
    </svg>
  )
}

export function IconHistory({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M4 16V9M10 16V6M16 16v-4M22 16H2" strokeLinecap="round" />
    </svg>
  )
}

export function IconSettings({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.5v2.2M12 18.3v2.2M4.8 6.2l1.6 1.6M17.6 16.2l1.6 1.6M3.5 12h2.2M18.3 12h2.2M4.8 17.8l1.6-1.6M17.6 7.8l1.6-1.6" strokeLinecap="round" />
    </svg>
  )
}

export function IconChevron({ className, direction = 'left' }: IconProps & { direction?: 'left' | 'right' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d={direction === 'left' ? 'M14.5 6.5 8.5 12l6 5.5' : 'M9.5 6.5 15.5 12l-6 5.5'} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function IconBarcode({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <rect x="3" y="4" width="1.6" height="16" />
      <rect x="6.2" y="4" width="0.8" height="16" />
      <rect x="8.4" y="4" width="2" height="16" />
      <rect x="11.6" y="4" width="0.8" height="16" />
      <rect x="13.8" y="4" width="1.4" height="16" />
      <rect x="16.6" y="4" width="0.8" height="16" />
      <rect x="18.8" y="4" width="2.2" height="16" />
    </svg>
  )
}

export function IconStar({ className, filled = false }: IconProps & { filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="m12 3.6 2.3 4.7 5.2.8-3.8 3.6.9 5.2L12 15.5 7.4 17.9l.9-5.2L4.5 9.1l5.2-.8L12 3.6Z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  )
}
