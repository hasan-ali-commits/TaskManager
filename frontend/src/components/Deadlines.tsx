import React from 'react'

// A deadline on its own (not part of a task), as /api/core/deadlines/ returns it
export type Deadline = { id: string; title: string; date: string; done: boolean }

// how close a deadline is; decides its colour (red, orange, yellow, grey)
export type Urgency = 'overdue' | 'today' | 'soon' | 'later' | 'done'
const URGENCY_ORDER: Urgency[] = ['overdue', 'today', 'soon', 'later', 'done']

export function toYMD(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// whole days from today to the deadline (negative = already passed)
export function daysLeft(deadlineYmd: string, todayYmd = toYMD(new Date())) {
  const [ty, tm, td] = todayYmd.split('-').map(n => parseInt(n, 10))
  const [dy, dm, dd] = deadlineYmd.split('-').map(n => parseInt(n, 10))
  return Math.round((Date.UTC(dy, dm - 1, dd) - Date.UTC(ty, tm - 1, td)) / 86400000)
}

export function urgencyOf(d: Deadline): Urgency {
  if (d.done) return 'done'
  const n = daysLeft(d.date)
  if (n < 0) return 'overdue'
  if (n === 0) return 'today'
  if (n <= 3) return 'soon'
  return 'later'
}

// the most urgent colour among several deadlines on the same day
export function worstUrgency(list: Deadline[]): Urgency {
  return list.map(urgencyOf).sort((a, b) => URGENCY_ORDER.indexOf(a) - URGENCY_ORDER.indexOf(b))[0] || 'later'
}

export function dueText(deadlineYmd: string) {
  const n = daysLeft(deadlineYmd)
  if (n < -1) return `${-n} days overdue`
  if (n === -1) return '1 day overdue'
  if (n === 0) return 'Due today'
  if (n === 1) return 'Due tomorrow'
  return `Due in ${n} days`
}

export function groupByDeadline(list: Deadline[]) {
  const by: Record<string, Deadline[]> = {}
  list.forEach(d => { (by[d.date] = by[d.date] || []).push(d) })
  return by
}

// "⏰ Write report" pill shown on the deadline day in every view
export function DeadlineBadge({ d, onClick, showWhen }: { d: Deadline; onClick?: (d: Deadline) => void; showWhen?: boolean }) {
  const u = urgencyOf(d)
  return (
    <button
      type="button"
      className={`dl-badge dl-${u} ${showWhen ? 'with-when' : ''}`}
      title={`Deadline: ${d.title}, ${u === 'done' ? 'finished' : dueText(d.date)}`}
      onClick={e => { e.stopPropagation(); onClick && onClick(d) }}
    >
      <span aria-hidden="true">{u === 'done' ? '✅' : '⏰'}</span>
      <span className="dl-title">{d.title}</span>
      {showWhen && u !== 'done' && <span className="dl-when">{dueText(d.date)}</span>}
    </button>
  )
}

// Strip above the calendar: every unfinished deadline that is overdue or due in the next 14 days,
// plus the "+ Deadline" button to add a new one
export function UpcomingDeadlines({ deadlines, onClick, onAdd }: { deadlines: Deadline[]; onClick?: (d: Deadline) => void; onAdd?: () => void }) {
  return (
    <div className="dl-strip" role="region" aria-label="Deadlines coming up">
      <span className="dl-strip-label">⏰ {deadlines.length ? 'Coming up' : 'No deadlines coming up'}</span>
      {deadlines.map(d => {
        const u = urgencyOf(d)
        const day = new Date(`${d.date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
        const when = dueText(d.date).replace(/^Due /, '')
        return (
          <button key={d.id} type="button" className={`dl-chip dl-${u}`} title={`${d.title}: ${day}, ${dueText(d.date)}`} onClick={() => onClick && onClick(d)}>
            <span className="dl-dot" aria-hidden="true" />
            <span className="dl-title">{d.title}</span>
            <span className="dl-chip-when">{day} · {when}</span>
          </button>
        )
      })}
      <button type="button" className="dl-chip dl-add" onClick={() => onAdd && onAdd()}>+ Deadline</button>
    </div>
  )
}
