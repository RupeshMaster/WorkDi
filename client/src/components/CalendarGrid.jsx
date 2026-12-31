import React, { useMemo } from 'react';
import { ChevronLeft, ChevronRight, Lock, Plus } from 'lucide-react';
import { formatMonthLabel, getTodayStr, toDateStr } from '../utils';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function CalendarGrid({
  viewYear,
  viewMonth,
  selectedDate,
  entries,
  onSelectDate,
  onPrevMonth,
  onNextMonth,
  onToday,
}) {
  const todayStr = getTodayStr();

  const byDate = useMemo(() => {
    const map = new Map();
    for (const entry of entries) {
      if (!map.has(entry.date)) map.set(entry.date, []);
      map.get(entry.date).push(entry);
    }
    return map;
  }, [entries]);

  const cells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();
    const list = [];

    for (let i = startWeekday - 1; i >= 0; i--) {
      const d = prevMonthDays - i;
      const dt = new Date(viewYear, viewMonth - 1, d);
      list.push({ dateStr: toDateStr(dt.getFullYear(), dt.getMonth(), d), day: d, other: true });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      list.push({ dateStr: toDateStr(viewYear, viewMonth, d), day: d, other: false });
    }
    const rem = list.length % 7;
    if (rem !== 0) {
      for (let d = 1; d <= 7 - rem; d++) {
        const dt = new Date(viewYear, viewMonth + 1, d);
        list.push({ dateStr: toDateStr(dt.getFullYear(), dt.getMonth(), d), day: d, other: true });
      }
    }
    return list;
  }, [viewYear, viewMonth]);

  return (
    <section className="calendar-section" aria-label="Monthly calendar">
      <div className="cal-head">
        <div className="cal-head-left">
          <h2 className="cal-month">{formatMonthLabel(viewYear, viewMonth)}</h2>
          <div className="cal-arrows">
            <button type="button" className="icon-btn-flat" onClick={onPrevMonth} aria-label="Previous month">
              <ChevronLeft size={17} />
            </button>
            <button type="button" className="icon-btn-flat" onClick={onNextMonth} aria-label="Next month">
              <ChevronRight size={17} />
            </button>
          </div>
        </div>
        <div className="cal-head-right">
          <div className="cal-legend" aria-hidden="true">
            <span><i className="leg-dot is-today" />Today</span>
            <span><i className="leg-dot is-logged" />Logged</span>
            <span><i className="leg-dot is-future" />Locked</span>
          </div>
          <button type="button" className="btn-secondary btn-xs" onClick={onToday}>
            Today
          </button>
        </div>
      </div>

      <div className="cal-card">
        <div className="cal-weekdays" aria-hidden="true">
          {WEEKDAYS.map((w, idx) => (
            <div key={w} className={`cal-weekday ${idx === 0 || idx === 6 ? 'is-weekend' : ''}`}>
              {w}
            </div>
          ))}
        </div>

        <div className="cal-grid" role="grid">
          {cells.map(({ dateStr, day, other }, index) => {
            const col = index % 7;
            const isWeekend = col === 0 || col === 6;
            const dayEntries = byDate.get(dateStr) || [];
            const isToday = dateStr === todayStr;
            const isSelected = dateStr === selectedDate;
            const isFuture = dateStr > todayStr;

            const uniqueColors = [];
            for (const e of dayEntries) {
              if (!uniqueColors.includes(e.authorColor)) uniqueColors.push(e.authorColor);
            }

            const classes = ['cal-cell'];
            if (other) classes.push('is-other');
            if (isWeekend) classes.push('is-weekend');
            if (isFuture) classes.push('is-future');
            if (isToday) classes.push('is-today');
            if (isSelected) classes.push('is-selected');
            if (dayEntries.length > 0) classes.push('has-entries');

            return (
              <button
                key={dateStr}
                type="button"
                className={classes.join(' ')}
                onClick={() => onSelectDate(dateStr)}
                role="gridcell"
                aria-label={dateStr}
                aria-pressed={isSelected}
              >
                <div className="cal-cell-top">
                  <span className="cal-num">{day}</span>
                  {isFuture ? (
                    <Lock size={10} className="cal-lock" aria-hidden="true" />
                  ) : dayEntries.length > 0 ? (
                    <span className="cal-count">{dayEntries.length}</span>
                  ) : !other ? (
                    <Plus size={12} className="cal-hover-plus" aria-hidden="true" />
                  ) : null}
                </div>

                {!isFuture && dayEntries.length > 0 && (
                  <div className="cal-bars">
                    {uniqueColors.slice(0, 4).map((c) => (
                      <span key={c} className="cal-dot" style={{ background: c }} />
                    ))}
                  </div>
                )}

                {!isFuture && dayEntries.length > 0 && (
                  <div className="cal-previews" aria-hidden="true">
                    {dayEntries.slice(0, 2).map((e) => (
                      <span key={e.id} className="cal-preview" style={{ '--c': e.authorColor }}>
                        {e.title}
                      </span>
                    ))}
                    {dayEntries.length > 2 && (
                      <span className="cal-more">+{dayEntries.length - 2} more</span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

