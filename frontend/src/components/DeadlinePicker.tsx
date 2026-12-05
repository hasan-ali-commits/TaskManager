import React, { useRef } from 'react'
import { dueText } from './Deadlines'

// Opens the browser's own calendar for a hidden date box
export function openDatePicker(el: HTMLInputElement | null) {
  if (!el) return
  try { (el as any).showPicker ? (el as any).showPicker() : el.focus() } catch { el.focus() }
}

// Deadline = pick a day from the calendar; ✕ removes it. value is YYYY-MM-DD or ''.
export default function DeadlinePicker({ value, onChange }: { value: string; onChange: (ymd: string) => void }) {
  const dateRef = useRef<HTMLInputElement>(null)
  const pretty = value ? new Date(`${value}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : ''

  return (
    <div className="field-pill-wrap">
      <button type="button" className={`field-pill ${value ? 'set' : ''}`} onClick={() => openDatePicker(dateRef.current)}>
        {value ? <>⏰ {pretty} <span className="field-hint">· {dueText(value).replace(/^Due /, '')}</span></> : '📅 Pick a date'}
      </button>
      {value && (
        <button type="button" className="field-clear" aria-label="Remove deadline" title="Remove deadline" onClick={() => onChange('')}>✕</button>
      )}
      {/* hidden date box: the button above opens its calendar */}
      <input
        ref={dateRef}
        type="date"
        aria-label="Deadline date"
        className="hidden-date"
        value={value}
        onChange={e => onChange(e.target.value)}
        tabIndex={-1}
      />
    </div>
  )
}
