import React, { useState } from 'react';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { generateRoomCode } from '../utils';

export default function JoinScreen({ initialRoomCode, onJoin }) {
  const [name, setName] = useState('');
  const [roomCode, setRoomCode] = useState(initialRoomCode || '');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [needsPin, setNeedsPin] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await onJoin({
        name: name.trim(),
        roomCode: roomCode.trim(),
        pin: pin.trim(),
      });
    } catch (err) {
      setError(err.message);
      if (err.data?.needsPin) setNeedsPin(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="join-page">
      <div className="join-container">
        <div className="join-brand">
          <span className="wordmark-dot" aria-hidden="true" />
          <span className="wordmark">WorkDi</span>
        </div>

        <div className="join-box">
          <div className="join-head">
            <h1>Join a lobby</h1>
            <p>Shared daily work log. Enter the same code as your team to view and add updates.</p>
          </div>

          <form onSubmit={handleSubmit} className="stack-form">
            <label className="field">
              <span>Name</span>
              <input
                type="text"
                placeholder="Your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={40}
                required
                autoComplete="name"
                autoFocus
              />
            </label>

            <label className="field">
              <span>Lobby code</span>
              <div className="input-group">
                <input
                  type="text"
                  placeholder="TEAM-2026"
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  maxLength={20}
                  required
                  className="mono uppercase"
                  autoCapitalize="characters"
                />
                <button
                  type="button"
                  className="btn-secondary btn-compact"
                  onClick={() => setRoomCode(generateRoomCode())}
                  title="Generate a new lobby code"
                >
                  <RefreshCw size={14} />
                  <span>Generate</span>
                </button>
              </div>
            </label>

            <label className="field">
              <div className="field-label-row">
                <span>PIN</span>
                <span className="field-note">{needsPin ? 'Required for this name' : 'Optional · protects edits'}</span>
              </div>
              <input
                type="password"
                inputMode="numeric"
                placeholder="4+ digits"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                maxLength={20}
                required={needsPin}
              />
            </label>

            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}

            <button type="submit" className="btn-primary btn-full" disabled={loading}>
              <span>{loading ? 'Entering…' : 'Continue'}</span>
              {!loading && <ArrowRight size={16} />}
            </button>
          </form>
        </div>

        <p className="join-footnote">
          Stays signed in until you log out. Past entries remain saved when you return.
        </p>
      </div>
    </div>
  );
}
