import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, Copy, LogOut, Moon, Plus, Sun, Users } from 'lucide-react';
import { apiFetch, apiUrl, getStoredToken, setStoredToken } from './api';
import {
  computeUserStreak,
  getTodayStr,
  initials,
  isFutureDate,
  pad2,
  parseDateStr,
} from './utils';
import JoinScreen from './components/JoinScreen';
import CalendarGrid from './components/CalendarGrid';
import DayPanel from './components/DayPanel';
import EntryModal from './components/EntryModal';
import MembersModal from './components/MembersModal';

const THEME_KEY = 'workdi_theme';

export default function App() {
  const now = useMemo(() => new Date(), []);
  const [theme, setTheme] = useState(() => localStorage.getItem(THEME_KEY) || 'light');
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState(null);
  const [room, setRoom] = useState(null);
  const [members, setMembers] = useState([]);
  const [entries, setEntries] = useState([]);
  const [live, setLive] = useState(false);

  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(getTodayStr());
  const [filterUserId, setFilterUserId] = useState('all');

  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState(null);
  const [membersOpen, setMembersOpen] = useState(false);
  const [toast, setToast] = useState('');

  const toastTimerRef = useRef(null);
  const esRef = useRef(null);
  const monthKey = `${viewYear}-${pad2(viewMonth + 1)}`;
  const monthKeyRef = useRef(monthKey);
  monthKeyRef.current = monthKey;

  const initialRoomCode = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').toUpperCase();
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#111110' : '#f7f6f2');
  }, [theme]);

  const showToast = useCallback((msg) => {
    setToast(msg);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(''), 2400);
  }, []);

  const loadMonthEntries = useCallback(async (targetMonthKey) => {
    const key = targetMonthKey || monthKeyRef.current;
    const data = await apiFetch(`/api/entries?month=${encodeURIComponent(key)}`);
    setEntries(data.entries || []);
    if (data.members) setMembers(data.members);
  }, []);

  const stopStream = useCallback(() => {
    if (esRef.current) {
      esRef.current.close();
      esRef.current = null;
    }
    setLive(false);
  }, []);

  const startStream = useCallback(() => {
    stopStream();
    const token = getStoredToken();
    if (!token) return;
    const es = new EventSource(apiUrl(`/api/stream?token=${encodeURIComponent(token)}`));
    esRef.current = es;

    es.addEventListener('connected', () => setLive(true));
    es.onerror = () => setLive(false);

    es.addEventListener('member-joined', (ev) => {
      const { member, members: nextMembers } = JSON.parse(ev.data);
      if (nextMembers) setMembers(nextMembers);
      if (member) showToast(`${member.name} joined`);
    });

    es.addEventListener('entry-created', (ev) => {
      const { entry } = JSON.parse(ev.data);
      if (!entry || !entry.date.startsWith(`${monthKeyRef.current}-`)) return;
      setEntries((prev) => (prev.some((e) => e.id === entry.id) ? prev : [entry, ...prev]));
    });

    es.addEventListener('entry-updated', (ev) => {
      const { entry } = JSON.parse(ev.data);
      if (!entry) return;
      setEntries((prev) => {
        if (!entry.date.startsWith(`${monthKeyRef.current}-`)) {
          return prev.filter((e) => e.id !== entry.id);
        }
        const exists = prev.some((e) => e.id === entry.id);
        return exists ? prev.map((e) => (e.id === entry.id ? entry : e)) : [entry, ...prev];
      });
    });

    es.addEventListener('entry-deleted', (ev) => {
      const { id } = JSON.parse(ev.data);
      setEntries((prev) => prev.filter((e) => e.id !== id));
    });
  }, [stopStream, showToast]);

  useEffect(() => {
    let active = true;
    async function boot() {
      if (!getStoredToken()) {
        if (active) setBooting(false);
        return;
      }
      try {
        const data = await apiFetch('/api/me');
        if (!active) return;
        setUser(data.user);
        setRoom(data.room);
        setMembers(data.members || []);
        await loadMonthEntries(monthKeyRef.current);
        startStream();
      } catch {
        setStoredToken('');
      } finally {
        if (active) setBooting(false);
      }
    }
    boot();
    return () => {
      active = false;
      stopStream();
    };
  }, [loadMonthEntries, startStream, stopStream]);

  const prevMonthRef = useRef(monthKey);
  useEffect(() => {
    if (!user || prevMonthRef.current === monthKey) return;
    prevMonthRef.current = monthKey;
    loadMonthEntries(monthKey).catch((err) => showToast(err.message));
  }, [monthKey, user, loadMonthEntries, showToast]);

  async function handleJoin({ name, roomCode, pin }) {
    const data = await apiFetch('/api/rooms/join', {
      method: 'POST',
      body: JSON.stringify({ name, roomCode, pin }),
    });
    setStoredToken(data.token);
    setUser(data.user);
    setRoom(data.room);
    setMembers(data.members || []);
    setFilterUserId('all');

    const url = new URL(window.location.href);
    url.searchParams.set('room', data.room.code);
    window.history.replaceState({}, '', url);

    const today = new Date();
    const key = `${today.getFullYear()}-${pad2(today.getMonth() + 1)}`;
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setSelectedDate(getTodayStr());
    prevMonthRef.current = key;

    await loadMonthEntries(key);
    startStream();
    showToast(data.roomCreated ? `Created ${data.room.code}` : `Joined ${data.room.code}`);
  }

  async function handleLogout() {
    try {
      await apiFetch('/api/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    stopStream();
    setStoredToken('');
    setUser(null);
    setRoom(null);
    setMembers([]);
    setEntries([]);
    setMembersOpen(false);
    setEntryModalOpen(false);
    showToast('Signed out');
  }

  async function handleCopyInvite() {
    if (!room) return;
    const url = new URL(window.location.href);
    url.searchParams.set('room', room.code);
    try {
      await navigator.clipboard.writeText(url.toString());
      showToast(`Copied invite link`);
    } catch {
      showToast(room.code);
    }
  }

  function handleSelectDate(dateStr) {
    setSelectedDate(dateStr);
    const dt = parseDateStr(dateStr);
    if (dt.getFullYear() !== viewYear || dt.getMonth() !== viewMonth) {
      setViewYear(dt.getFullYear());
      setViewMonth(dt.getMonth());
    }
  }

  function handlePrevMonth() {
    const dt = new Date(viewYear, viewMonth - 1, 1);
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth());
  }

  function handleNextMonth() {
    const dt = new Date(viewYear, viewMonth + 1, 1);
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth());
  }

  function handleJumpToday() {
    const today = new Date();
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setSelectedDate(getTodayStr());
  }

  function openNewEntry() {
    if (isFutureDate(selectedDate)) {
      showToast("Can't add entries for future dates");
      return;
    }
    setEditingEntry(null);
    setEntryModalOpen(true);
  }

  function openEditEntry(entry) {
    setEditingEntry(entry);
    setEntryModalOpen(true);
  }

  async function handleSaveEntry(payload) {
    if (editingEntry) {
      const { entry } = await apiFetch(`/api/entries/${encodeURIComponent(editingEntry.id)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setEntries((prev) => {
        if (!entry.date.startsWith(`${monthKey}-`)) {
          return prev.filter((e) => e.id !== entry.id);
        }
        return prev.map((e) => (e.id === entry.id ? entry : e));
      });
      showToast('Entry updated');
    } else {
      const { entry } = await apiFetch('/api/entries', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (entry.date.startsWith(`${monthKey}-`)) {
        setEntries((prev) => (prev.some((e) => e.id === entry.id) ? prev : [entry, ...prev]));
      }
      showToast('Entry added');
    }

    const dt = parseDateStr(payload.date);
    setSelectedDate(payload.date);
    if (dt.getFullYear() !== viewYear || dt.getMonth() !== viewMonth) {
      setViewYear(dt.getFullYear());
      setViewMonth(dt.getMonth());
    }
    setEntryModalOpen(false);
    setEditingEntry(null);
  }

  async function handleDeleteEntry(id) {
    await apiFetch(`/api/entries/${encodeURIComponent(id)}`, { method: 'DELETE' });
    setEntries((prev) => prev.filter((e) => e.id !== id));
    setEntryModalOpen(false);
    setEditingEntry(null);
    showToast('Entry deleted');
  }

  const visibleEntries = useMemo(() => {
    if (filterUserId === 'all') return entries;
    return entries.filter((e) => e.userId === filterUserId);
  }, [entries, filterUserId]);

  const stats = useMemo(() => {
    const activeDays = new Set(entries.map((e) => e.date)).size;
    const activeMembers = new Set(entries.map((e) => e.userId)).size;
    const streak = user ? computeUserStreak(entries, user.id) : 0;
    return { total: entries.length, activeDays, activeMembers, streak };
  }, [entries, user]);

  if (booting) {
    return (
      <div className="boot-page">
        <span className="wordmark">WorkDi</span>
      </div>
    );
  }

  if (!user || !room) {
    return <JoinScreen initialRoomCode={initialRoomCode} onJoin={handleJoin} />;
  }

  const selectedIsFuture = isFutureDate(selectedDate);

  return (
    <div className="app">
      {/* Header */}
      <header className="header">
        <div className="header-inner">
          <div className="header-left">
            <span className="wordmark-sm">
              <span className="wordmark-dot" aria-hidden="true" />
              WorkDi
            </span>
            <span className="sep">/</span>
            <button type="button" className="room-code-btn mono" onClick={handleCopyInvite} title="Copy invite link">
              <span>{room.code}</span>
              <Copy size={11} />
            </button>
            <span className={`sync-dot ${live ? 'is-live' : ''}`} title={live ? 'Live sync' : 'Reconnecting'} />
          </div>

          <div className="header-right">
            <button type="button" className="members-btn" onClick={() => setMembersOpen(true)}>
              <span className="avatar-stack">
                {members.slice(0, 3).map((m) => (
                  <span key={m.id} className="avatar-mini" style={{ background: m.color }}>
                    {initials(m.name)}
                  </span>
                ))}
              </span>
              <span className="members-count mono">{members.length}</span>
            </button>

            <button
              type="button"
              className="icon-btn-flat"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label="Toggle theme"
              title="Switch theme"
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            <button
              type="button"
              className="icon-btn-flat"
              onClick={handleLogout}
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      {/* Toolbar: Filter Tabs + Quiet Summary */}
      <div className="subbar">
        <div className="subbar-inner">
          <div className="tabs" role="tablist" aria-label="Filter by member">
            <button
              type="button"
              className={`tab ${filterUserId === 'all' ? 'active' : ''}`}
              onClick={() => setFilterUserId('all')}
            >
              All
            </button>
            {members.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`tab ${filterUserId === m.id ? 'active' : ''}`}
                onClick={() => setFilterUserId(m.id)}
              >
                <span className="tab-dot" style={{ background: m.color }} />
                <span>{m.id === user.id ? `${m.name}` : m.name}</span>
              </button>
            ))}
          </div>

          <div className="summary-inline mono" aria-label="Month summary">
            <span><strong>{stats.total}</strong> logs</span>
            <span className="sum-sep">·</span>
            <span><strong>{stats.activeDays}</strong> days</span>
            <span className="sum-sep">·</span>
            <span><strong>{stats.activeMembers}/{members.length}</strong> active</span>
            {stats.streak > 0 && (
              <>
                <span className="sum-sep">·</span>
                <span><strong>{stats.streak}d</strong> streak</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Main Split Workspace */}
      <main className="workspace">
        <CalendarGrid
          viewYear={viewYear}
          viewMonth={viewMonth}
          selectedDate={selectedDate}
          entries={visibleEntries}
          onSelectDate={handleSelectDate}
          onPrevMonth={handlePrevMonth}
          onNextMonth={handleNextMonth}
          onToday={handleJumpToday}
        />

        <DayPanel
          selectedDate={selectedDate}
          entries={visibleEntries}
          currentUserId={user.id}
          filterUserId={filterUserId}
          onAddWork={openNewEntry}
          onEditWork={openEditEntry}
        />
      </main>

      {/* Mobile Bottom Bar */}
      <nav className="mobile-bar" aria-label="Mobile navigation">
        <button type="button" className="mobile-tab" onClick={handleJumpToday}>
          <CalendarDays size={18} />
          <span>Today</span>
        </button>
        <button
          type="button"
          className="mobile-add"
          onClick={openNewEntry}
          disabled={selectedIsFuture}
        >
          <Plus size={18} />
          <span>Log work</span>
        </button>
        <button type="button" className="mobile-tab" onClick={() => setMembersOpen(true)}>
          <Users size={18} />
          <span>Members</span>
        </button>
      </nav>

      <EntryModal
        isOpen={entryModalOpen}
        entry={editingEntry}
        defaultDate={selectedDate}
        onClose={() => {
          setEntryModalOpen(false);
          setEditingEntry(null);
        }}
        onSave={handleSaveEntry}
        onDelete={handleDeleteEntry}
      />

      <MembersModal
        isOpen={membersOpen}
        room={room}
        members={members}
        entries={entries}
        currentUserId={user.id}
        onClose={() => setMembersOpen(false)}
        onCopyInvite={handleCopyInvite}
      />

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
