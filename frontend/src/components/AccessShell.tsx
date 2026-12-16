import type { ReactNode } from 'react'

/** Centered card used by the screens between signing in and the planner. */
export default function AccessShell({ title, intro, children }: { title: string; intro: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-[calc(100dvh-3.5rem)] max-w-lg flex-col justify-center px-4 py-12 sm:px-0">
      <h1 className="text-3xl font-extrabold text-ink-50 sm:text-4xl">{title}</h1>
      <div className="mt-3 leading-relaxed text-ink-300">{intro}</div>
      <div className="mt-8">{children}</div>
    </div>
  )
}

export function Spinner({ label }: { label: string }) {
  return (
    <div className="flex min-h-64 items-center justify-center gap-3 text-ink-300" role="status">
      <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
      {label}
    </div>
  )
}
