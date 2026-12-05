import React, { useEffect, useRef, useState } from 'react'
import { NoteButton, NoteCounts } from './DailyNote'
import { Deadline, DeadlineBadge, groupByDeadline, worstUrgency } from './Deadlines'

type Occurrence = {
  task_id: string
  title: string
  date: string
  status?: string
  is_recurring?: boolean
  priority?: string
}

function startOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1)
}

function endOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0)
}

function addDays(d: Date, n: number) {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

function toYMD(d: Date) {
  try {
    if (!d) return ''
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  } catch (err) {
    console.error('toYMD error', d, err)
    return ''
  }
}

type MonthProps = {
  occurrences: Occurrence[] | any
  monthDate?: Date
  onDayClick?: (isoDate: string) => void
  onOccurrenceClick?: (taskId: string, iso: string) => void
  onToggleStatus?: (taskId: string, iso: string, isRecurring: boolean, done: boolean) => void
  noteCounts?: NoteCounts
  onNoteClick?: (ymd: string) => void
  onMoreClick?: (ymd: string) => void
  deadlines?: Deadline[]
  onDeadlineClick?: (d: Deadline) => void
  // false = only today's tasks show; other days show them when hovered or pinned
  tasksVisible?: boolean
  pinnedDays?: string[]
  onTogglePin?: (ymd: string) => void
}

export default function MonthView({ occurrences, monthDate, onDayClick, onOccurrenceClick, onToggleStatus, noteCounts, onNoteClick, onMoreClick, deadlines = [], onDeadlineClick, tasksVisible = true, pinnedDays = [], onTogglePin }: MonthProps) {
  const base = monthDate || new Date()
  const start = startOfMonth(base)
  // compute start weekday with Monday as 0 (so Monday..Sunday => 0..6)
  const startWeekDay = (start.getDay() + 6) % 7
  const firstGridDate = addDays(start, -startWeekDay)
  const days: Date[] = []
  for (let i = 0; i < 42; i++) days.push(addDays(firstGridDate, i))

  // group occurrences by date (YYYY-MM-DD)
  const byDate: Record<string, Occurrence[]> = {}
  const occList: Occurrence[] = Array.isArray(occurrences) ? occurrences : []
  occList.forEach((o:any) => {
    const key = (o && o.date) ? toYMD(new Date(o.date)) : ''
    if (!byDate[key]) byDate[key] = []
    byDate[key].push(o)
  })
  const deadlinesByDate = groupByDeadline(deadlines)

  const todayKey = toYMD(new Date())

  // the day whose hidden tasks are open in a pop-up (opened by clicking the day)
  const [openPeek, setOpenPeek] = useState<string | null>(null)
  const peekRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!openPeek) return
    // close when clicking anywhere outside the pop-up, or pressing Esc
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      if (peekRef.current?.contains(target)) return
      // clicking the same day again is handled by its own click (it toggles closed)
      if (target.closest?.('[data-day]')?.getAttribute('data-day') === openPeek) return
      setOpenPeek(null)
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpenPeek(null) }
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey) }
  }, [openPeek])

  // one task row (checkbox + name); used inside the cell and inside the hover pop-up
  function taskRow(it: Occurrence, clamp: boolean) {
    return (
      <div key={it.task_id + it.date} className={`occ-item prio-item prio-${it.priority}`} title={`${it.title} (${it.priority})`} style={{display:'flex', alignItems:'center', gap:6}}>
        <input
          type="checkbox"
          checked={it.status === 'COMPLETED'}
          aria-label={`Mark ${it.title} done`}
          onClick={e => e.stopPropagation()}
          onChange={e => {
            e.stopPropagation()
            if (typeof onToggleStatus === 'function') onToggleStatus(it.task_id, it.date, Boolean(it.is_recurring), e.target.checked)
          }}
        />
        <div
          className={`occ-title ${clamp ? 'clamp' : ''}`}
          style={{textDecoration: it.status === 'COMPLETED' ? 'line-through' : 'none', cursor:'pointer'}}
          onClick={e => { e.stopPropagation(); if (typeof onOccurrenceClick === 'function') onOccurrenceClick(it.task_id, it.date) }}
        >
          {it.title}
        </div>
      </div>
    )
  }

  try {
    return (
      <div className="card">
      <div className="month-grid small">
        {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d => (
          <div key={d} style={{fontWeight:700, textAlign:'center'}}>{d}</div>
        ))}
      </div>
      <div className="month-grid" style={{marginTop:10}}>
        {days.map((day, index) => {
          const key = toYMD(day)
          const items = byDate[key] || []
          const dayDeadlines = deadlinesByDate[key] || []
          const isCurrentMonth = day.getMonth() === base.getMonth()
          const pinned = pinnedDays.includes(key)
          const showInline = tasksVisible || key === todayKey || pinned
          const hasHidden = !showInline && items.length > 0
          const classes = ['day-cell']
          if (!isCurrentMonth) classes.push('outside')
          if (key === todayKey) classes.push('today')
          if (dayDeadlines.length) classes.push('deadline-cell', `dl-${worstUrgency(dayDeadlines)}`)
          return (
            <div key={key} data-day={key} className={classes.join(' ')} onClick={() => {
              // a day with hidden tasks opens its pop-up; any other day opens "New task"
              if (hasHidden) { setOpenPeek(p => p === key ? null : key); return }
              if (typeof onDayClick === 'function') onDayClick(key)
            }} style={{cursor: typeof onDayClick === 'function'? 'pointer':'default'}}>
              <div className="day-number" style={{display:'flex', justifyContent:'space-between', alignItems:'center', gap:4}}>
                <span>{day.getDate()}</span>
                <NoteButton date={key} counts={noteCounts} onOpen={onNoteClick} />
              </div>
              {dayDeadlines.length > 0 && (
                <div className="dl-list">
                  {dayDeadlines.map(d => <DeadlineBadge key={d.task_id} d={d} onClick={onDeadlineClick} />)}
                </div>
              )}
              <div style={{marginTop:6}}>
                {showInline ? (
                  <>
                    {items.slice(0,3).map(it => taskRow(it, true))}
                    {items.length > 3 && (
                      <button
                        type="button"
                        className="more-link"
                        title="Show all tasks for this day"
                        onClick={e => { e.stopPropagation(); if (typeof onMoreClick === 'function') onMoreClick(key) }}
                      >
                        +{items.length - 3} more
                      </button>
                    )}
                    {pinned && !tasksVisible && key !== todayKey && (
                      <button type="button" className="pin-btn" title="Hide this day's tasks again" onClick={e => { e.stopPropagation(); onTogglePin && onTogglePin(key) }}>
                        🙈 Hide
                      </button>
                    )}
                  </>
                ) : items.length > 0 && (
                  <>
                    {/* hidden: just coloured dots, the full list appears on hover */}
                    <div className="hidden-hint" aria-label={`${items.length} hidden tasks, click the day to see`}>
                      {items.slice(0,5).map(it => <span key={it.task_id + it.date} className={`prio-dot prio-${it.priority}`} />)}
                      <span>{items.length}</span>
                    </div>
                    {openPeek === key && (
                    <div ref={peekRef} className={`peek ${index % 7 >= 4 ? 'peek-right' : ''}`} role="dialog" aria-label={`Tasks on ${key}`} onClick={e => e.stopPropagation()}>
                      <div className="peek-head">
                        <strong>{day.toLocaleDateString(undefined, { weekday:'short', month:'short', day:'numeric' })}</strong>
                        <span style={{display:'flex', gap:4}}>
                          <button type="button" className="pin-btn" title="Keep this day's tasks showing" onClick={e => { e.stopPropagation(); setOpenPeek(null); onTogglePin && onTogglePin(key) }}>
                            📌 Keep visible
                          </button>
                          <button type="button" className="pin-btn" aria-label="Close" onClick={e => { e.stopPropagation(); setOpenPeek(null) }}>✕</button>
                        </span>
                      </div>
                      <div className="peek-list">{items.map(it => taskRow(it, false))}</div>
                      <button type="button" className="more-link" style={{marginTop:4}} onClick={e => { e.stopPropagation(); setOpenPeek(null); onDayClick && onDayClick(key) }}>
                        + Add task
                      </button>
                    </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )
        })}
      </div>
      </div>
    )
  } catch (err) {
    console.error('MonthView render caught', err, { occurrences, monthDate })
    return <div className="card">Error rendering month view</div>
  }
}
