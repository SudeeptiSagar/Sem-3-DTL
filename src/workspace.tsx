import { createContext, useContext } from 'react'
import { dateTime, eventKey, statuses, type DemoData, type Session, type Ticket } from './data'

export type Workspace = {
  data: DemoData
  session: Session
  save: (data: DemoData) => boolean
  notify: (message: string, error?: boolean) => void
  changeRole: () => void
  logout: () => void
}

export const WorkspaceContext = createContext<Workspace | null>(null)
export function useWorkspace() {
  const workspace = useContext(WorkspaceContext)
  if (!workspace) throw new Error('The FixTrack workspace is unavailable.')
  return workspace
}

export const go = (where: string) => { window.location.hash = where }
export const ticketUrl = (id: string) => `#/ticket/${id}`
export const pcUrl = (id: string) => `#/computer/${id}`
export const statusCopy: Record<typeof statuses[number], string> = {
  Submitted: 'Report received',
  Acknowledged: 'Report acknowledged',
  Assigned: 'Assistant assigned',
  'In Progress': 'Work started',
  Resolved: 'Issue resolved',
}

export function activity(tickets: Ticket[]) {
  return tickets.flatMap(ticket => ticket.events.map((event, index) => ({
    ...event,
    key: eventKey(ticket.id, index, event.at),
    title: statusCopy[event.status],
    detail: `${ticket.id} · ${ticket.pc}`,
    date: dateTime(event.at),
    ticket,
  }))).sort((a, b) => b.at.localeCompare(a.at))
}
