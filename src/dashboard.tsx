import { Activity, Bell, CalendarDays, ChartNoAxesColumnIncreasing, Check, CircleAlert, ClipboardList, Clock3, Headset, ListChecks, Monitor, Plus, ScanLine, Wrench, type LucideIcon } from 'lucide-react'
import { Distribution, Ranking, Trend } from './analytics'
import { statuses, studentById, ticketCounts, type Status, type Ticket } from './data'
import { TicketTable } from './tickets'
import { Badge, Empty, PageHead, PanelHead, Stat } from './ui'
import { activity, ticketUrl, useWorkspace } from './workspace'

const eventIcons: Record<Status, LucideIcon> = { Submitted: Plus, Acknowledged: ListChecks, Assigned: Headset, 'In Progress': Wrench, Resolved: Check }
const eventTones: Record<Status, string> = { Submitted: 'amber', Acknowledged: 'amber', Assigned: 'purple', 'In Progress': 'blue', Resolved: 'green' }

export function ActivityList({ tickets, all = false }: { tickets: Ticket[]; all?: boolean }) {
  const { data } = useWorkspace()
  const events = activity(tickets)
  return events.length ? <div className={`activity-list ${all ? 'all-events' : ''}`}>{events.slice(0, all ? undefined : 4).map(event => {
    const Icon = eventIcons[event.status]
    return <a href={ticketUrl(event.ticket.id)} className="activity-row" key={event.key}>
      <span className={`event-icon ${eventTones[event.status]}`}><Icon size={16} /></span>
      <span className="activity-text"><strong>{event.title}</strong><span>{event.detail}</span>{all && <small>{event.ticket.issue} · {event.by}</small>}</span>
      <span className="activity-date">{event.date}{all && data.settings.notifications && !data.read.includes(event.key) && <i title="Unread" />}</span>
    </a>
  })}</div> : <Empty title="No updates yet" description="Status updates will appear when a complaint is submitted or changed." />
}

export function Notifications() {
  const { data, session, save } = useWorkspace()
  const tickets = data.tickets.filter(ticket => ticket.student === session.student)
  const keys = activity(tickets).map(event => event.key)
  const unread = data.settings.notifications ? keys.filter(key => !data.read.includes(key)).length : 0
  return <>
    <PageHead title="Notifications" description={unread ? `${unread} unread ${unread === 1 ? 'update' : 'updates'} about your reports.` : 'Status updates about your lab reports.'}
      actions={unread > 0 && <button className="button outline" onClick={() => save({ ...data, read: [...new Set([...data.read, ...keys])] })}><Check size={16} /> Mark all read</button>} />
    <section className="panel"><ActivityList tickets={tickets} all /></section>
  </>
}

function TicketStats({ tickets, admin }: { tickets: Ticket[]; admin: boolean }) {
  const counts = ticketCounts(tickets)
  const links = admin ? ['#/complaints', '#/pending', '#/in-progress', '#/resolved']
    : ['#/complaints', '#/complaints/Pending', '#/complaints/In%20Progress', '#/complaints/Resolved']
  return <div className="stat-grid">
    <Stat icon={ClipboardList} label="Total complaints" value={counts.total} hint={admin ? 'Reports across all labs' : 'Reports you’ve submitted'} to={links[0]} />
    <Stat icon={Clock3} label="Pending" value={counts.pending} hint="Awaiting repair work" tone="amber" to={links[1]} />
    <Stat icon={Wrench} label="In progress" value={counts.active} hint="Currently being worked on" tone="blue" to={links[2]} />
    <Stat icon={Check} label="Resolved" value={counts.resolved} hint="Repairs marked complete" tone="green" to={links[3]} />
  </div>
}

export function StudentDashboard() {
  const { data, session } = useWorkspace()
  const student = studentById(session.student)
  const tickets = data.tickets.filter(ticket => ticket.student === student.id)
  const latest = tickets.find(ticket => ticket.status !== 'Resolved')
  const today = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'full' }).format(new Date())
  return <>
    <PageHead title={`Welcome back, ${student.name.split(' ')[0]}.`} description={`${student.name} · ${student.id}`}
      actions={<span className="date-chip"><CalendarDays size={16} /> {today}</span>} />
    <section className="dashboard-hero">
      <div className="hero-content">
        <span className="hero-eyebrow"><Headset size={15} /> LAB SUPPORT</span>
        <h2>Get back to<br /><em>your lab work.</em></h2>
        <p>Something off with your workstation? Log an issue and track the fix from here.</p>
        <div className="hero-actions">
          <a className="button primary" href="#/report"><Plus size={19} /> Report an issue</a>
          <a className="button glass" href="#/report/scan"><ScanLine size={18} /> Scan QR</a>
        </div>
      </div>
      {latest && <a className="featured-report" href={ticketUrl(latest.id)} aria-label={`Open latest report ${latest.id}`}>
        <div className="featured-top"><span><Activity size={14} /> Latest open report</span></div>
        <strong>{latest.issue}</strong>
        <div className="featured-meta"><span className="mono">{latest.id}</span><Badge value={latest.status} /></div>
      </a>}
    </section>
    <section className="dashboard-section">
      <div className="section-heading"><h2>Your reports</h2><span>All time</span></div>
      <TicketStats tickets={tickets} admin={false} />
    </section>
    <div className="dashboard-grid">
      <section className="panel">
        <PanelHead title="Recent complaints" description="The latest reports you’ve submitted" actions={<a className="button outline compact" href="#/complaints">View all</a>} />
        <TicketTable tickets={tickets.slice(0, 5)} />
      </section>
      <aside className="dashboard-rail">
        <section className="panel"><PanelHead title="Recent activity" actions={<a className="icon-button" href="#/notifications" aria-label="All notifications" title="All notifications"><Bell size={17} /></a>} /><ActivityList tickets={tickets} /></section>
        <section className="panel support-panel"><span className="stat-icon green"><ScanLine size={19} /></span><div><h3>Find your computer ID</h3><p>Look for the label on the monitor or tower. It starts with LAB-PC.</p><a className="text-link" href="#/report/scan">Try the QR scanner</a></div></section>
      </aside>
    </div>
  </>
}

export function StaffDashboard() {
  const { data } = useWorkspace()
  const tickets = data.tickets
  const urgent = tickets.filter(ticket => ticket.priority === 'Urgent' && ticket.status !== 'Resolved')
  const affected = new Set(tickets.filter(ticket => ticket.status !== 'Resolved').map(ticket => ticket.pc)).size
  return <>
    <PageHead title="Lab overview" description={`Here’s what’s happening across ${data.settings.lab}’s computer labs.`}
      actions={<a className="button primary" href="#/complaints"><ClipboardList size={17} /> Manage complaints</a>} />
    <section className="staff-hero">
      <div className="hero-content">
        <span className="hero-eyebrow"><Monitor size={15} /> LAB OPERATIONS</span>
        <h2>Keep every lab <em>ready.</em></h2>
        <p>{urgent.length ? `${urgent.length} urgent ${urgent.length === 1 ? 'issue needs' : 'issues need'} attention.` : 'There are no outstanding urgent issues.'}</p>
      </div>
      <div className="hero-actions"><a className="button primary" href="#/inventory"><Monitor size={18} /> Computer inventory</a><a className="button glass" href="#/analytics"><ChartNoAxesColumnIncreasing size={18} /> Analytics</a></div>
    </section>
    <section className="dashboard-section"><div className="section-heading"><h2>Complaint overview</h2><span>All time</span></div><TicketStats tickets={tickets} admin /></section>
    <div className="two-grid inventory-stats">
      <Stat icon={Monitor} label="Total computers" value={data.computers.length} hint={`Across ${new Set(data.computers.map(pc => pc.lab)).size} computer labs`} to="#/inventory" />
      <Stat icon={CircleAlert} label="Computers with open issues" value={affected} hint="Workstations with unresolved reports" tone="amber" to="#/inventory/reported" />
    </div>
    <div className="two-grid chart-grid"><Trend tickets={tickets} /><Distribution tickets={tickets} /></div>
    <section className="panel">
      <PanelHead title="Recent complaints" description="Latest reports across all labs" actions={<a className="button outline compact" href="#/complaints">View all</a>} />
      <TicketTable tickets={tickets.slice(0, 5)} variant="staff-summary" />
    </section>
    <div className="two-grid"><Distribution tickets={tickets} by="status" /><Ranking tickets={tickets} machines /></div>
    <div className="two-grid">
      <section className="panel">
        <PanelHead title="Urgent issues" description="Unresolved reports with urgent priority" />
        {urgent.length ? <div className="activity-list">{urgent.map(ticket => <a className="activity-row" key={ticket.id} href={ticketUrl(ticket.id)}>
          <span className="event-icon red"><CircleAlert size={17} /></span><span className="activity-text"><strong>{ticket.issue}</strong><span>{ticket.id} · {ticket.pc}</span></span></a>)}</div>
          : <Empty title="No urgent issues" description="New urgent issues will appear here." />}
      </section>
      <section className="panel"><PanelHead title="Recent activity" actions={<Activity className="muted" size={18} />} /><ActivityList tickets={tickets} /></section>
    </div>
  </>
}
