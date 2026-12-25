import { useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal } from 'lucide-react'
import { categories, dateLabel, dayKey, priorities, statuses, statusGroup, studentById, type Ticket } from './data'
import { Badge, Empty, IconButton, PageHead, RowLink } from './ui'
import { ticketUrl, useWorkspace } from './workspace'

type Column = { label: string; cell: (ticket: Ticket) => ReactNode; wide?: boolean }
const id: Column = { label: 'Complaint', cell: ticket => <a className="data-link" href={ticketUrl(ticket.id)}>{ticket.id}</a> }
const student: Column = { label: 'Student', cell: ticket => studentById(ticket.student).name }
const pc: Column = { label: 'Computer', cell: ticket => <span className="mono">{ticket.pc}</span> }
const issue: Column = { label: 'Issue', cell: ticket => <><strong className="cell-title">{ticket.issue}</strong><span className="cell-sub">{ticket.category}</span></> }
const desc: Column = { label: 'Description', wide: true, cell: ticket => <span className="cell-clamp" title={ticket.description}>{ticket.description}</span> }
const priority: Column = { label: 'Priority', cell: ticket => <Badge value={ticket.priority} /> }
const assigned: Column = { label: 'Assigned to', cell: ticket => ticket.assigned || 'Unassigned' }
const date: Column = { label: 'Reported', cell: ticket => dateLabel(ticket.created) }
const status: Column = { label: 'Status', cell: ticket => <Badge value={ticket.status} /> }
const action: Column = { label: 'Details', cell: ticket => <RowLink to={ticketUrl(ticket.id)} label={`View complaint ${ticket.id}`} /> }

export function TicketTable({ tickets, variant = 'student', empty }: {
  tickets: Ticket[]; variant?: 'student' | 'staff' | 'staff-summary' | 'history'; empty?: ReactNode
}) {
  const columns = variant === 'staff' ? [id, student, pc, issue, desc, priority, assigned, date, status, action]
    : variant === 'staff-summary' ? [id, student, pc, issue, priority, date, status, action]
    : variant === 'history' ? [id, student, issue, date, status, action] : [id, pc, issue, date, status, action]
  if (!tickets.length) return empty ?? <Empty title="No complaints yet" description="New reports will appear here." />
  return <div className="table-wrap"><table className="responsive-table">
    <thead><tr>{columns.map(column => <th scope="col" key={column.label}>{column.label}</th>)}</tr></thead>
    <tbody>{tickets.map(ticket => <tr key={ticket.id}>{columns.map(column =>
      <td key={column.label} data-label={column.label} className={column.wide ? 'wide-cell' : ''}>{column.cell(ticket)}</td>)}</tr>)}</tbody>
  </table></div>
}

const pageSize = 8

export function Complaints({ preset }: { preset: string }) {
  const { data, session } = useWorkspace()
  const admin = session.role === 'staff'
  const [query, setQuery] = useState('')
  const [statusFilter, setStatus] = useState(preset || '')
  const [category, setCategory] = useState('')
  const [priority, setPriority] = useState('')
  const [sort, setSort] = useState('newest')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [dateFilters, setDateFilters] = useState(false)
  const [page, setPage] = useState(1)
  const q = query.trim().toLowerCase()
  const results = data.tickets.filter(ticket => {
    const matchesQuery = [ticket.id, ticket.pc, ticket.issue, ticket.category, ticket.description, studentById(ticket.student).name, ticket.assigned]
      .some(value => value.toLowerCase().includes(q))
    const day = dayKey(ticket.created)
    return (admin || session.student === ticket.student) && matchesQuery
      && (!statusFilter || ticket.status === statusFilter || statusGroup(ticket.status) === statusFilter)
      && (!category || category === ticket.category) && (!priority || priority === ticket.priority)
      && (!from || day >= from) && (!to || day <= to)
  }).sort((a, b) => sort === 'oldest' ? a.created.localeCompare(b.created)
    : sort === 'priority' ? priorities.indexOf(b.priority) - priorities.indexOf(a.priority) || b.created.localeCompare(a.created)
      : b.created.localeCompare(a.created))
  const pageCount = Math.max(1, Math.ceil(results.length / pageSize))
  const current = Math.min(page, pageCount)
  const title = admin ? ({ Pending: 'Pending issues', 'In Progress': 'In progress', Resolved: 'Resolved complaints' }[preset] ?? 'All complaints') : 'My complaints'
  const reset = () => { setQuery(''); setStatus(preset); setCategory(''); setPriority(''); setSort('newest'); setFrom(''); setTo(''); setPage(1) }
  function change(set: (value: string) => void, value: string) { set(value); setPage(1) }

  return <>
    <PageHead title={title} description={admin ? 'Review and manage reports from across your computer labs.' : 'Find your reports and follow each repair from start to finish.'}
      actions={!admin && <a className="button primary" href="#/report">Report an issue</a>} />
    <section className="panel">
      <div className="filter-bar">
        <label className="search-field"><Search size={18} /><input aria-label="Search complaints" placeholder="Search complaints…" value={query} onChange={event => change(setQuery, event.target.value)} /></label>
        <div className="filter-controls">
          <select aria-label="Filter by status" value={statusFilter} onChange={event => change(setStatus, event.target.value)}><option value="">All statuses</option><option>Pending</option>{statuses.map(value => <option key={value}>{value}</option>)}</select>
          {admin && <><select aria-label="Filter by category" value={category} onChange={event => change(setCategory, event.target.value)}><option value="">All categories</option>{categories.map(value => <option key={value}>{value}</option>)}</select>
            <select aria-label="Filter by priority" value={priority} onChange={event => change(setPriority, event.target.value)}><option value="">All priorities</option>{priorities.map(value => <option key={value}>{value}</option>)}</select>
            <button className="button outline compact" type="button" aria-expanded={dateFilters} onClick={() => setDateFilters(!dateFilters)}><SlidersHorizontal size={15} /> Dates{(from || to) && ' •'}</button></>}
          <select aria-label="Sort complaints" value={sort} onChange={event => change(setSort, event.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option>{admin && <option value="priority">Highest priority</option>}</select>
        </div>
      </div>
      {dateFilters && <div className="date-filters">
        <label>From<input type="date" value={from} max={to || undefined} onChange={event => change(setFrom, event.target.value)} /></label>
        <label>To<input type="date" value={to} min={from || undefined} onChange={event => change(setTo, event.target.value)} /></label>
        <button className="button text-button" onClick={() => { setFrom(''); setTo(''); setPage(1) }}>Clear dates</button>
      </div>}
      <TicketTable tickets={results.slice((current - 1) * pageSize, current * pageSize)} variant={admin ? 'staff' : 'student'}
        empty={<Empty title="No matching complaints" description="Try another search or clear your filters." action={<button className="button outline" onClick={reset}>Reset filters</button>} />} />
      <div className="pagination"><span>{results.length ? `${(current - 1) * pageSize + 1}–${Math.min(current * pageSize, results.length)} of ${results.length} complaints` : '0 complaints'}</span>
        {pageCount > 1 && <div><IconButton icon={ChevronLeft} label="Previous page" onClick={() => setPage(Math.max(1, current - 1))} /><span>Page {current} of {pageCount}</span><IconButton icon={ChevronRight} label="Next page" onClick={() => setPage(Math.min(pageCount, current + 1))} /></div>}
      </div>
    </section>
  </>
}
