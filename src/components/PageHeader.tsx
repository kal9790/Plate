import { Link } from 'react-router-dom'
import { IconChevron } from './icons'

type PageHeaderProps = {
  title: string
  backTo: string
  backLabel?: string
  subtitle?: string
}

export function PageHeader({ title, backTo, backLabel = 'Back', subtitle }: PageHeaderProps) {
  return (
    <header className="px-4">
      <Link to={backTo} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-muted">
        <IconChevron className="size-5" />
        {backLabel}
      </Link>
      <h1 className="font-display text-4xl leading-none tracking-tight">{title}</h1>
      {subtitle ? <p className="mt-2 text-sm text-muted">{subtitle}</p> : null}
    </header>
  )
}
