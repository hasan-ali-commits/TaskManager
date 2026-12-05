import React from 'react'
import { NoteButton } from './DailyNote'
import { DeadlineBadge, groupByDeadline, worstUrgency } from './Deadlines'

type Occurrence = { task_id: string; title: string; date: string; priority: string; status?: string; is_recurring?: boolean }

function getWeekStart(d: Date) {
  const result = new Date(d)
  // Monday as start of week: compute offset where Monday=0
  const day = result.getDay()
  const offset = (day + 6) % 7
  result.setDate(result.getDate() - offset)
  result.setHours(0, 0, 0, 0)
  return result
}

function toYMD(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function formatDayLabel(date: Date) {
  return date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}

function formatTime(iso: string) {
  try {
    const d = new Date(iso)
    if (d.getHours() === 0 && d.getMinutes() === 0) return ''
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

export default function WeekView({ occurrences, weekDate, onSlotClick, onOccurrenceClick, onToggleStatus, noteCounts, onNoteClick, deadlines = [], onDeadlineClick }: any) {
  const start = getWeekStart(weekDate ? new Date(weekDate) : new Date())
  const days = Array.from({ length: 7 }).map((_, index) => {
    const d = new Date(start)
    d.setDate(start.getDate() + index)
    return d
  })

  const byDate: Record<string, Occurrence[]> = {}
  ;(occurrences || []).forEach((occ: any) => {
    const key = occ && occ.date ? toYMD(new Date(occ.date)) : ''
    if (!byDate[key]) byDate[key] = []
    byDate[key].push(occ)
  })
  const deadlinesByDate = groupByDeadline(deadlines)

  return (
    <div className="card">
      <h3 style={{ marginTop: 0, marginBottom: 12 }}>Week view</h3>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 10 }}>
        {days.map(day => {
          const key = toYMD(day)
          const dayItems = (byDate[key] || []).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
          const dayDeadlines = deadlinesByDate[key] || []
          const dlClass = dayDeadlines.length ? `deadline-cell dl-${worstUrgency(dayDeadlines)}` : ''
          return (
            <div key={key} className={dlClass} style={{ minWidth: 0, borderRadius: 14, padding: 12, background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)' }}>
              <div style={{ marginBottom: 10, fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                <span>{formatDayLabel(day)}</span>
                <NoteButton date={key} counts={noteCounts} onOpen={onNoteClick} />
              </div>
              {dayDeadlines.length > 0 && (
                <div className="dl-list" style={{ marginBottom: 8 }}>
                  {dayDeadlines.map((d: any) => <DeadlineBadge key={d.task_id} d={d} onClick={onDeadlineClick} showWhen />)}
                </div>
              )}
              {dayItems.length === 0 ? (
                <div className="small" style={{ marginBottom: 8 }}>No tasks</div>
              ) : (
                dayItems.map((item: any) => (
                  <div key={item.task_id + item.date} style={{ marginBottom: 8 }}>
                    <div className={`prio-item prio-${item.priority}`} title={item.priority} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor:'pointer', padding:'6px 8px', borderRadius:8 }} onClick={() => onOccurrenceClick && onOccurrenceClick(item.task_id, item.date)}>
                      <input
                        type="checkbox"
                        checked={item.status === 'COMPLETED'}
                        onClick={e => e.stopPropagation()}
                        onChange={e => {
                          e.stopPropagation()
                          if (typeof onToggleStatus === 'function') onToggleStatus(item.task_id, item.date, Boolean(item.is_recurring), e.target.checked)
                        }}
                      />
                      <div className="occ-title" style={{ textDecoration: item.status === 'COMPLETED' ? 'line-through' : 'none' }}>
                        <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 2 }}>{formatTime(item.date)}</div>
                        <div>{item.title}</div>
                      </div>
                    </div>
                  </div>
                ))
              )}
              <button className="btn" type="button" style={{ marginTop: 4 }} onClick={() => onSlotClick && onSlotClick(key)}>
                + Add
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
