require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const os = require('os');

const Room = require('./models/Room');
const User = require('./models/User');
const Session = require('./models/Session');
const Entry = require('./models/Entry');

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/workdi';

const AVATAR_COLORS = [
  '#6366F1', '#06B6D4', '#10B981', '#F59E0B',
  '#F43F5E', '#8B5CF6', '#EC4899', '#14B8A6',
  '#FB923C', '#3B82F6', '#84CC16', '#A855F7',
];

const VALID_STATUSES = new Set(['done', 'in-progress', 'blocked']);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function normalizeRoomCode(raw) {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 20);
}

function normalizeName(raw) {
  return String(raw || '').trim().replace(/\s+/g, ' ').slice(0, 40);
}

function hashPin(pin, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(String(pin), salt, 32).toString('hex');
  return { hash: derived, salt };
}

function verifyPin(pin, expectedHash, salt) {
  const actual = crypto.scryptSync(String(pin), salt, 32);
  const expected = Buffer.from(expectedHash, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function isValidDate(str) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(str || ''));
}

function isValidMonth(str) {
  return /^\d{4}-\d{2}$/.test(String(str || ''));
}

function getTodayDateStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isFutureDate(dateStr) {
  return dateStr > getTodayDateStr();
}

function formatRoom(room) {
  return {
    code: room.code,
    name: room.name,
    createdAt: room.createdAt,
  };
}

function formatEntry(entry, userDoc) {
  const author = userDoc || (entry.userId && entry.userId.name ? entry.userId : null);
  const userIdStr = author && author._id ? String(author._id) : String(entry.userId);
  return {
    id: String(entry._id),
    roomCode: entry.roomCode,
    userId: userIdStr,
    authorName: author ? author.name : 'Unknown',
    authorColor: author ? author.color : '#64748B',
    date: entry.date,
    title: entry.title,
    content: entry.content || '',
    status: entry.status,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
  };
}

async function getRoomMembers(roomCode) {
  const users = await User.find({ roomCode }).sort({ name: 1 });
  return users.map((u) => u.toPublic());
}

// ---------------------------------------------------------------------------
// SSE Real-Time Broadcast per Lobby
// ---------------------------------------------------------------------------
const roomStreams = new Map();

function addStreamClient(roomCode, res) {
  if (!roomStreams.has(roomCode)) roomStreams.set(roomCode, new Set());
  roomStreams.get(roomCode).add(res);
}

function removeStreamClient(roomCode, res) {
  const clients = roomStreams.get(roomCode);
  if (!clients) return;
  clients.delete(res);
  if (clients.size === 0) roomStreams.delete(roomCode);
}

function broadcast(roomCode, event, payload) {
  const clients = roomStreams.get(roomCode);
  if (!clients) return;
  const msg = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) {
    try {
      res.write(msg);
    } catch {
      clients.delete(res);
    }
  }
}

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------
const allowedOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map((s) => s.trim().replace(/\/$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins.length > 0 ? allowedOrigins : true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);
app.use(express.json({ limit: '256kb' }));

function extractToken(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  if (req.query && typeof req.query.token === 'string') return req.query.token.trim();
  return '';
}

async function requireAuth(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Not signed in. Please join the lobby again.' });
    }
    const session = await Session.findOne({ token });
    if (!session) {
      return res.status(401).json({ error: 'Session expired. Please join the lobby again.' });
    }
    const [user, room] = await Promise.all([
      User.findById(session.userId),
      Room.findOne({ code: session.roomCode }),
    ]);
    if (!user || !room) {
      await Session.deleteOne({ _id: session._id });
      return res.status(401).json({ error: 'Session expired. Please join the lobby again.' });
    }
    req.token = token;
    req.user = user;
    req.room = room;
    next();
  } catch (err) {
    console.error('Auth error:', err);
    res.status(500).json({ error: 'Authentication error.' });
  }
}

// ---------------------------------------------------------------------------
// API Routes
// ---------------------------------------------------------------------------
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    dbState: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    today: getTodayDateStr(),
  });
});

// Create or join a lobby
app.post('/api/rooms/join', async (req, res) => {
  try {
    const name = normalizeName(req.body.name);
    const roomCode = normalizeRoomCode(req.body.roomCode);
    const roomName = normalizeName(req.body.roomName);
    const pin = String(req.body.pin || '').trim();

    if (!name || name.length < 2) {
      return res.status(400).json({ error: 'Please enter your name (at least 2 characters).' });
    }
    if (!roomCode) {
      return res.status(400).json({ error: 'Please enter a lobby code (e.g. TEAM-2026).' });
    }

    let room = await Room.findOne({ code: roomCode });
    let roomCreated = false;
    if (!room) {
      room = await Room.create({
        code: roomCode,
        name: roomName || roomCode,
      });
      roomCreated = true;
    }

    const nameKey = name.toLowerCase();
    let user = await User.findOne({ roomCode, nameKey });
    let isNewUser = false;

    if (user) {
      if (user.pinHash) {
        if (!pin) {
          return res.status(401).json({
            error: 'This name is protected with a PIN. Enter your PIN to rejoin.',
            needsPin: true,
          });
        }
        if (!verifyPin(pin, user.pinHash, user.pinSalt)) {
          return res.status(401).json({ error: 'Incorrect PIN for this name.' });
        }
      }
    } else {
      if (pin && (pin.length < 4 || pin.length > 20)) {
        return res.status(400).json({ error: 'PIN must be at least 4 characters.' });
      }
      const memberCount = await User.countDocuments({ roomCode });
      let pinHash = null;
      let pinSalt = null;
      if (pin) {
        const hashed = hashPin(pin);
        pinHash = hashed.hash;
        pinSalt = hashed.salt;
      }
      user = await User.create({
        roomCode,
        name,
        nameKey,
        color: AVATAR_COLORS[memberCount % AVATAR_COLORS.length],
        pinHash,
        pinSalt,
      });
      isNewUser = true;
    }

    const token = crypto.randomBytes(32).toString('hex');
    await Session.create({
      token,
      userId: user._id,
      roomCode,
    });

    const members = await getRoomMembers(roomCode);
    if (isNewUser) {
      broadcast(roomCode, 'member-joined', { member: user.toPublic(), members });
    }

    res.status(roomCreated || isNewUser ? 201 : 200).json({
      token,
      user: user.toPublic(),
      room: formatRoom(room),
      members,
      isNewUser,
      roomCreated,
    });
  } catch (err) {
    console.error('Join error:', err);
    res.status(500).json({ error: 'Could not join lobby. Please try again.' });
  }
});

// Restore persistent session
app.get('/api/me', requireAuth, async (req, res) => {
  try {
    const members = await getRoomMembers(req.room.code);
    res.json({
      user: req.user.toPublic(),
      room: formatRoom(req.room),
      members,
    });
  } catch (err) {
    console.error('Me error:', err);
    res.status(500).json({ error: 'Could not load session.' });
  }
});

// Explicit logout (removes session only; keeps all entries & profile)
app.post('/api/logout', requireAuth, async (req, res) => {
  try {
    await Session.deleteOne({ token: req.token });
    res.json({ ok: true });
  } catch (err) {
    console.error('Logout error:', err);
    res.status(500).json({ error: 'Could not log out.' });
  }
});

// Fetch entries for a month or specific date
app.get('/api/entries', requireAuth, async (req, res) => {
  try {
    const { month, date } = req.query;
    const filter = { roomCode: req.room.code };

    if (date) {
      if (!isValidDate(date)) {
        return res.status(400).json({ error: 'Invalid date format. Use YYYY-MM-DD.' });
      }
      filter.date = date;
    } else if (month) {
      if (!isValidMonth(month)) {
        return res.status(400).json({ error: 'Invalid month format. Use YYYY-MM.' });
      }
      filter.date = { $regex: `^${month}-` };
    }

    const [docs, members] = await Promise.all([
      Entry.find(filter).populate('userId', 'name color').sort({ date: 1, updatedAt: -1 }),
      getRoomMembers(req.room.code),
    ]);

    res.json({
      entries: docs.map((d) => formatEntry(d)),
      members,
    });
  } catch (err) {
    console.error('Get entries error:', err);
    res.status(500).json({ error: 'Could not load work entries.' });
  }
});

// Create entry (today or past dates ONLY)
app.post('/api/entries', requireAuth, async (req, res) => {
  try {
    const date = String(req.body.date || '').trim();
    const title = String(req.body.title || '').trim().slice(0, 120);
    const content = String(req.body.content || '').trim().slice(0, 4000);
    const rawStatus = String(req.body.status || 'done').trim().toLowerCase();
    const status = VALID_STATUSES.has(rawStatus) ? rawStatus : 'done';

    if (!isValidDate(date)) {
      return res.status(400).json({ error: 'Please select a valid date (YYYY-MM-DD).' });
    }
    if (isFutureDate(date)) {
      return res.status(400).json({ error: 'You cannot add work for future dates.' });
    }
    if (!title && !content) {
      return res.status(400).json({ error: 'Please add a short title or description of your work.' });
    }

    const doc = await Entry.create({
      roomCode: req.room.code,
      userId: req.user._id,
      date,
      title: title || content.split('\n')[0].slice(0, 80),
      content,
      status,
    });

    const enriched = formatEntry(doc, req.user);
    broadcast(req.room.code, 'entry-created', { entry: enriched });
    res.status(201).json({ entry: enriched });
  } catch (err) {
    console.error('Create entry error:', err);
    res.status(500).json({ error: 'Could not save work entry.' });
  }
});

// Edit entry (strictly owner-only, no future dates)
app.put('/api/entries/:id', requireAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ error: 'Entry not found.' });
    }
    const entry = await Entry.findById(req.params.id);
    if (!entry || entry.roomCode !== req.room.code) {
      return res.status(404).json({ error: 'Entry not found.' });
    }
    if (String(entry.userId) !== String(req.user._id)) {
      return res.status(403).json({ error: 'You can only edit your own work entries.' });
    }

    const title = req.body.title !== undefined ? String(req.body.title).trim().slice(0, 120) : entry.title;
    const content = req.body.content !== undefined ? String(req.body.content).trim().slice(0, 4000) : entry.content;
    const rawStatus = req.body.status !== undefined ? String(req.body.status).trim().toLowerCase() : entry.status;
    const status = VALID_STATUSES.has(rawStatus) ? rawStatus : entry.status;
    const date = req.body.date !== undefined ? String(req.body.date).trim() : entry.date;

    if (!isValidDate(date)) {
      return res.status(400).json({ error: 'Invalid date format.' });
    }
    if (isFutureDate(date)) {
      return res.status(400).json({ error: 'You cannot move work to future dates.' });
    }
    if (!title && !content) {
      return res.status(400).json({ error: 'Work entry cannot be empty.' });
    }

    entry.date = date;
    entry.title = title || content.split('\n')[0].slice(0, 80);
    entry.content = content;
    entry.status = status;
    await entry.save();

    const enriched = formatEntry(entry, req.user);
    broadcast(req.room.code, 'entry-updated', { entry: enriched });
    res.json({ entry: enriched });
  } catch (err) {
    console.error('Update entry error:', err);
    res.status(500).json({ error: 'Could not update work entry.' });
  }
});

// Delete entry (strictly owner-only)
app.delete('/api/entries/:id', requireAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ error: 'Entry not found.' });
    }
    const entry = await Entry.findById(req.params.id);
    if (!entry || entry.roomCode !== req.room.code) {
      return res.status(404).json({ error: 'Entry not found.' });
    }
    if (String(entry.userId) !== String(req.user._id)) {
      return res.status(403).json({ error: 'You can only delete your own work entries.' });
    }

    await Entry.deleteOne({ _id: entry._id });
    broadcast(req.room.code, 'entry-deleted', { id: String(entry._id), date: entry.date });
    res.json({ ok: true, id: String(entry._id) });
  } catch (err) {
    console.error('Delete entry error:', err);
    res.status(500).json({ error: 'Could not delete work entry.' });
  }
});

// Real-time event stream (SSE)
app.get('/api/stream', requireAuth, (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const roomCode = req.room.code;
  addStreamClient(roomCode, res);
  res.write(`event: connected\ndata: ${JSON.stringify({ roomCode })}\n\n`);

  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepAlive);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    removeStreamClient(roomCode, res);
  });
});

// Serve built React app in production
const clientDist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.use((req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'API endpoint not found.' });
    }
    res.sendFile(path.join(clientDist, 'index.html'));
  });
} else {
  app.use((req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'API endpoint not found.' });
    }
    res.status(200).send('API running. Run "npm run build" in root or "npm run dev:client" for the React UI.');
  });
}

function getLanAddresses() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) ips.push(net.address);
    }
  }
  return ips;
}

function startKeepAlive() {
  const baseUrl = (process.env.KEEP_ALIVE_URL || process.env.RENDER_EXTERNAL_URL || '')
    .trim()
    .replace(/\/$/, '');
  if (!baseUrl) return;

  const intervalMs = 12 * 60 * 1000; // 12 minutes
  const healthUrl = `${baseUrl}/api/health`;
  console.log(`Keep-alive enabled: pinging ${healthUrl} every 12 min`);

  setInterval(async () => {
    try {
      const res = await fetch(healthUrl);
      console.log(`Keep-alive ping: ${res.status}`);
    } catch (err) {
      console.warn('Keep-alive ping failed:', err.message);
    }
  }, intervalMs);
}

async function start() {
  await mongoose.connect(MONGO_URI);
  console.log(`MongoDB connected: ${MONGO_URI}`);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`\nWorkDi Server running:`);
    console.log(`  Local:   http://localhost:${PORT}`);
    for (const ip of getLanAddresses()) {
      console.log(`  Mobile:  http://${ip}:${PORT}`);
    }
    console.log('');
    startKeepAlive();
  });
}

if (require.main === module) {
  start().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

module.exports = { app, MONGO_URI };
