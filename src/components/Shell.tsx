import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useStore } from '../context/store'
import { todayISO } from '../lib/dates'
import { suggestMeal } from '../lib/meals'
import { applyAppUpdate, subscribeToAppUpdate } from '../lib/pwaUpdate'
import { addPath, dayPath } from '../lib/routes'
import { cn } from '../lib/utils'
import { IconHistory, IconLog, IconSettings, IconToday } from './icons'

export function Shell({ children }: { children: ReactNode }) {
  const { activeDate, offline, toast, dismissToast } = useStore()
  const location = useLocation()
  const logTo = addPath(activeDate || todayISO(), suggestMeal(new Date().getHours()))
  const logActive = /^\/(add|scan|food|entry|copy)/.test(location.pathname)
  const [updateReady, setUpdateReady] = useState(false)

  useEffect(() => subscribeToAppUpdate(setUpdateReady), [])

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-bg">
      <div className="pt-safe" />
      {offline ? (
        <p className="px-4 pb-2 text-center text-sm text-muted">Offline. Saved foods and logging still work.</p>
      ) : null}
      <div className="flex-1 pb-nav">{children}</div>
      {updateReady ? (
        <button
          type="button"
          onClick={() => void applyAppUpdate()}
          className="fixed bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] left-1/2 z-40 w-[min(100%-2rem,28rem)] -translate-x-1/2 rounded-2xl bg-protein px-4 py-3 text-sm font-semibold text-bg"
        >
          Update available, tap to reload
        </button>
      ) : null}
      {toast ? (
        <div className="fixed bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] left-1/2 z-30 flex w-[min(100%-2rem,28rem)] -translate-x-1/2 items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-bg shadow-lg">
          <p className="flex-1 text-sm font-medium break-words">{toast.message}</p>
          {toast.undo ? (
            <button
              type="button"
              className="min-h-10 text-sm font-semibold underline"
              onClick={() => {
                const undo = toast.undo
                dismissToast()
                undo?.()
              }}
            >
              Undo
            </button>
          ) : null}
        </div>
      ) : null}
      <nav className="fixed bottom-0 left-1/2 z-20 grid w-full max-w-[480px] -translate-x-1/2 grid-cols-4 border-t border-line bg-nav px-2 pt-1 pb-safe backdrop-blur-md">
        <Tab to={dayPath(activeDate)} end label="Today" active={location.pathname === '/' || location.pathname.startsWith('/day/') || location.pathname.startsWith('/breakdown/') || location.pathname.startsWith('/workout')}>
          <IconToday className="size-6" />
        </Tab>
        <Tab to={logTo} label="Log" active={logActive}>
          <IconLog className="size-6" />
        </Tab>
        <Tab to="/history" label="History">
          <IconHistory className="size-6" />
        </Tab>
        <Tab to="/settings" label="Settings">
          <IconSettings className="size-6" />
        </Tab>
      </nav>
    </div>
  )
}

function Tab({
  to,
  label,
  children,
  end = false,
  active,
}: {
  to: string
  label: string
  children: ReactNode
  end?: boolean
  active?: boolean
}) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          'flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold',
          (active ?? isActive) ? 'text-ink' : 'text-muted',
        )
      }
    >
      {children}
      {label}
    </NavLink>
  )
}
