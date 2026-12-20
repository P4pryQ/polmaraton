import { useEffect, type ReactNode } from 'react'

export function Sheet({ open, onClose, title, children, footer }: {
  open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px] animate-[fade_.15s_ease-out]" onClick={onClose} />
      <div className="relative flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-3xl bg-slate-900 ring-1 ring-white/10 shadow-2xl animate-[slideup_.2s_ease-out]">
        <div className="flex justify-center pt-2.5">
          <div className="h-1.5 w-10 rounded-full bg-slate-700" />
        </div>
        <div className="flex items-start gap-3 px-4 pt-2 pb-3">
          <div className="min-w-0 flex-1">{title}</div>
          <button onClick={onClose} aria-label="Zamknij" className="-mr-1 rounded-full p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-100">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-4">{children}</div>
        {footer && <div className="border-t border-white/5 px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>
  )
}
