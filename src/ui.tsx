import { useEffect, useRef, type ReactNode } from 'react'
import { CheckCircle2, ChevronLeft, ChevronRight, CircleAlert, Inbox, X, type LucideIcon } from 'lucide-react'
import { initials } from './data'

export function Brand() {
  return <div className="brand"><img src={import.meta.env.BASE_URL + 'mark.svg'} alt="" /><strong>FixTrack<span>.</span></strong></div>
}

export function Avatar({ name, size = '' }: { name: string; size?: string }) {
  return <span className={`avatar ${size}`} aria-hidden="true">{initials(name)}</span>
}

export function Badge({ value }: { value: string }) {
  const color = ({
    Submitted: 'amber', Acknowledged: 'amber', Pending: 'amber', Assigned: 'purple', 'In Progress': 'blue',
    Resolved: 'green', Working: 'green', Available: 'green', 'In use': 'blue', Unavailable: 'red',
    'Under Maintenance': 'amber', 'Not working': 'red', Low: 'gray', Medium: 'blue', High: 'amber', Urgent: 'red',
  } as Record<string, string>)[value] || 'gray'
  return <span className={`badge ${color}`}><i />{value}</span>
}

export function IconButton({ icon: Icon, label, onClick, className = '' }: {
  icon: LucideIcon; label: string; onClick: () => void; className?: string
}) {
  return <button type="button" onClick={onClick} className={`icon-button ${className}`} aria-label={label} title={label}><Icon size={19} /></button>
}

export function PageHead({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return <div className="page-head"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{actions && <div className="page-actions">{actions}</div>}</div>
}

export function PanelHead({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return <div className="panel-head"><div><h2>{title}</h2>{description && <p>{description}</p>}</div>{actions}</div>
}

export function Empty({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="empty"><span className="empty-icon"><Inbox size={24} /></span><h3>{title}</h3><p>{description}</p>{action}</div>
}

export function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])
  return <dialog ref={dialog} className="dialog" aria-label={title} onCancel={event => { event.preventDefault(); close() }} onClick={event => { if (event.target === event.currentTarget) close() }}>
    <div className="dialog-inner"><div className="dialog-head"><h2>{title}</h2><IconButton icon={X} label="Close dialog" onClick={close} /></div>{children}</div>
  </dialog>
}

export function Toast({ message, error, close }: { message: string; error: boolean; close: () => void }) {
  const Icon = error ? CircleAlert : CheckCircle2
  return <div className={`toast ${error ? 'toast-error' : ''}`} role={error ? 'alert' : 'status'}>
    <Icon size={21} /><span>{message}</span><IconButton icon={X} label="Dismiss message" onClick={close} />
  </div>
}

export function Pagination({ page, size, total, noun, change }: { page: number; size: number; total: number; noun: string; change: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / size))
  return <div className="pagination"><span>{total ? `${(page - 1) * size + 1}–${Math.min(page * size, total)} of ${total} ${noun}s` : `0 ${noun}s`}</span>
    {pages > 1 && <div><IconButton icon={ChevronLeft} label="Previous page" onClick={() => change(Math.max(1, page - 1))} /><span>Page {page} of {pages}</span><IconButton icon={ChevronRight} label="Next page" onClick={() => change(Math.min(pages, page + 1))} /></div>}
  </div>
}

export function RowLink({ to, label }: { to: string; label: string }) {
  return <a className="icon-button row-link" href={to} aria-label={label} title={label}><ChevronRight size={17} /></a>
}

export function Stat({ icon: Icon, label, value, hint, tone = 'green', to }: {
  icon: LucideIcon; label: string; value: ReactNode; hint: string; tone?: string; to?: string
}) {
  const content = <><div className="stat-top"><span className={`stat-icon ${tone}`}><Icon size={19} /></span>{to && <ChevronRight size={16} className="stat-arrow" />}</div><p>{label}</p><strong>{value}</strong><small>{hint}</small></>
  return to ? <a className="stat panel" href={to}>{content}</a> : <div className="stat panel">{content}</div>
}
