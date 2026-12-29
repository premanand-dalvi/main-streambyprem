import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const FRONTEND_DIR = path.join(__dirname, 'frontend');
const FRONTEND_DIST_DIR = path.join(FRONTEND_DIR, 'dist');
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, 'uploads'));

// Server-side payment gateway configuration (never exposed as secrets to client)
const RAZORPAY_KEY_ID = (process.env.RAZORPAY_KEY_ID || '').trim();
const RAZORPAY_KEY_SECRET = (process.env.RAZORPAY_KEY_SECRET || '').trim();
const RAZORPAY_ENABLED = Boolean(RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET);
const MERCHANT_UPI_ID = (process.env.MERCHANT_UPI_ID || '').trim();
const MERCHANT_NAME = (process.env.MERCHANT_NAME || 'StreamVerse').trim();

// Server-side Gemini client helper (key never leaves the server)
function createGeminiClient() {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// Canonical Subscription Plans (server-authoritative pricing & entitlements)
// ---------------------------------------------------------------------------
const PLANS = {
  FREE: {
    id: 'FREE',
    name: 'Free Guest',
    priceInr: 0,
    amountPaise: 0,
    billingCycle: 'Free',
    maxResolution: '720p',
    maxUploadMb: 200,
    devices: 'Mobile & Browser',
    screens: 1,
    downloads: 0,
    tagline: 'Sample open-license cinema and upload clips up to 200 MB.',
    perks: [
      '480p and 720p streaming on open titles',
      '1 screen at a time',
      'Upload clips up to 200 MB',
      'Personal watchlist, likes & comments',
    ],
  },
  MOBILE: {
    id: 'MOBILE',
    name: 'Mobile',
    priceInr: 149,
    amountPaise: 14900,
    billingCycle: 'per month',
    maxResolution: '480p',
    maxUploadMb: 300,
    devices: 'Phone, Tablet',
    screens: 1,
    downloads: 1,
    tagline: 'Good video quality for phones and tablets on the go.',
    perks: [
      '480p streaming on phones & tablets',
      'Watch on 1 device at a time',
      'Download videos on 1 device',
      'Upload clips up to 300 MB',
    ],
  },
  BASIC: {
    id: 'BASIC',
    name: 'Basic',
    priceInr: 199,
    amountPaise: 19900,
    billingCycle: 'per month',
    maxResolution: '720p',
    maxUploadMb: 500,
    devices: 'TV, Laptop, Phone, Tablet',
    screens: 1,
    downloads: 1,
    tagline: 'Good HD streaming across all your favorite screens.',
    perks: [
      '720p HD video quality',
      'Watch on TV, laptop, phone & tablet',
      '1 supported device at a time',
      'Upload videos up to 500 MB',
    ],
  },
  STANDARD: {
    id: 'STANDARD',
    name: 'Standard',
    priceInr: 499,
    amountPaise: 49900,
    billingCycle: 'per month',
    maxResolution: '1080p',
    maxUploadMb: 1024,
    devices: 'TV, Laptop, Phone, Tablet',
    screens: 2,
    downloads: 2,
    tagline: 'Great Full HD clarity for duo watch nights and creators.',
    perks: [
      '1080p Full HD video quality',
      'Watch on 2 devices at the same time',
      'Download on 2 supported devices',
      'Upload videos up to 1 GB',
    ],
  },
  PREMIUM: {
    id: 'PREMIUM',
    name: 'Premium',
    priceInr: 649,
    amountPaise: 64900,
    billingCycle: 'per month',
    maxResolution: '4K',
    maxUploadMb: 2048,
    devices: 'TV, Laptop, Phone, Tablet',
    screens: 4,
    downloads: 6,
    tagline: 'Best 4K Ultra HD + HDR with spatial audio for the whole crew.',
    perks: [
      '4K Ultra HD + HDR & spatial audio',
      'Watch on 4 devices at the same time',
      'Download on 6 supported devices',
      'Studio uploads up to 2 GB per video',
    ],
  },
};

// ---------------------------------------------------------------------------
// Password & token helpers (Node built-in crypto)
// ---------------------------------------------------------------------------
function hashPassword(raw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(raw), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(raw, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, originalHex] = stored.split(':');
  const derived = crypto.scryptSync(String(raw), salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

function safeCompareHex(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

const PLAYBACK_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

function signPlayback(filename, quality, exp) {
  return crypto
    .createHmac('sha256', PLAYBACK_SECRET)
    .update(`${filename}|${quality}|${exp}`)
    .digest('hex');
}

function verifyPlayback(filename, quality, exp, sig) {
  const expNum = Number(exp);
  if (!Number.isFinite(expNum) || Date.now() > expNum || !sig) return false;
  return safeCompareHex(signPlayback(filename, quality, expNum), sig);
}

// ---------------------------------------------------------------------------
// In-memory stores (mirrors MySQL/RDS tables for AI Studio preview)
// ---------------------------------------------------------------------------
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const sessions = new Map(); // token -> { userId, expiresAt }
const users = new Map(); // id -> user
const videos = new Map(); // id -> video
const orders = new Map(); // orderId -> order
const payments = new Map(); // paymentRecordId -> receipt
const userWatchlists = new Map(); // userId -> Set<videoId>
const userLikes = new Map(); // userId -> Set<videoId>
const userDislikes = new Map(); // userId -> Set<videoId>
const userSubscriptions = new Map(); // userId -> Set<channelHandle>
const userHistory = new Map(); // userId -> Map<videoId, { positionSec, durationSec, updatedAt }>
const channels = new Map([
  [
    'blender_studio',
    {
      handle: 'blender_studio',
      displayName: 'Blender Studio',
      description: 'Independent open-movie animation and live-action VFX studio based in Amsterdam.',
      baseSubscribers: 124000,
    },
  ],
  [
    'orange_project',
    {
      handle: 'orange_project',
      displayName: 'Orange Open Movie Project',
      description: 'Experimental animated cinema collective behind the pioneering short film Elephants Dream.',
      baseSubscribers: 48200,
    },
  ],
]);

let nextUserId = 1;
let nextVideoId = 1;
let nextCommentId = 1;
let nextPaymentId = 1;

function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { userId, expiresAt: Date.now() + SESSION_TTL_MS });
  return token;
}

function getAuthenticatedUser(req) {
  const authHeader = String(req.headers.authorization || '');
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    sessions.delete(token);
    return null;
  }
  const user = users.get(session.userId);
  if (!user) {
    sessions.delete(token);
    return null;
  }
  // Auto-expire paid plan if past validity
  if (user.premiumValidUntil && Date.now() > new Date(user.premiumValidUntil).getTime()) {
    user.plan = 'FREE';
    user.premium = false;
    user.planPriceInr = 0;
    user.premiumValidUntil = null;
  }
  return { user, token };
}

function requireAuth(req, res, next) {
  const auth = getAuthenticatedUser(req);
  if (!auth) {
    return res.status(401).json({ error: 'Please sign in to continue.' });
  }
  req.user = auth.user;
  req.sessionToken = auth.token;
  return next();
}

function getUserPlan(user) {
  if (!user) return PLANS.FREE;
  return PLANS[user.plan] || PLANS.FREE;
}

function canWatchQuality(user, quality) {
  const q = String(quality || '720p').toUpperCase();
  if (q === '480P' || q === '720P') return true;
  const plan = getUserPlan(user);
  if (q === '1080P') return plan.id === 'STANDARD' || plan.id === 'PREMIUM';
  if (q === '4K') return plan.id === 'PREMIUM';
  return false;
}

function sanitizeUser(u, includeEmail = true) {
  const plan = getUserPlan(u);
  const base = {
    id: u.id,
    username: u.username,
    displayName: u.displayName || u.username,
    bio: u.bio,
    avatarColor: u.avatarColor,
    plan: plan.id,
    planName: plan.name,
    maxResolution: plan.maxResolution,
    maxUploadMb: plan.maxUploadMb,
    screens: plan.screens,
    devices: plan.devices,
    downloads: plan.downloads,
    premium: plan.id !== 'FREE',
    planPriceInr: plan.priceInr,
    premiumValidUntil: u.premiumValidUntil,
    followersCount: u.followersCount,
    followingCount: u.followingCount,
    createdAt: u.createdAt,
  };
  if (includeEmail) base.email = u.email;
  return base;
}

function getChannelSubscriberCount(handle) {
  const normalized = String(handle || '').toLowerCase();
  const base = channels.get(normalized)?.baseSubscribers ?? 0;
  let dynamicCount = 0;
  for (const subSet of userSubscriptions.values()) {
    if (subSet.has(normalized)) dynamicCount += 1;
  }
  return base + dynamicCount;
}

function getChannelInfo(handle) {
  const normalized = String(handle || '').toLowerCase();
  const existing = channels.get(normalized);
  if (existing) {
    return {
      handle: existing.handle,
      displayName: existing.displayName,
      description: existing.description,
    };
  }
  return {
    handle: normalized,
    displayName: handle,
    description: 'Independent creator channel on StreamVerse.',
  };
}

function formatVideoForUser(video, user) {
  const likedSet = user ? userLikes.get(user.id) : null;
  const dislikedSet = user ? userDislikes.get(user.id) : null;
  const watchSet = user ? userWatchlists.get(user.id) : null;
  const subSet = user ? userSubscriptions.get(user.id) : null;
  const histMap = user ? userHistory.get(user.id) : null;
  const handle = String(video.ownerUsername || '').toLowerCase();
  const chInfo = getChannelInfo(video.ownerUsername);
  return {
    ...video,
    channelName: chInfo.displayName,
    channelSubscribers: getChannelSubscriberCount(handle),
    subscribedToChannel: Boolean(subSet && subSet.has(handle)),
    likedByMe: Boolean(likedSet && likedSet.has(video.id)),
    dislikedByMe: Boolean(dislikedSet && dislikedSet.has(video.id)),
    inWatchlist: Boolean(watchSet && watchSet.has(video.id)),
    watchProgress: histMap ? histMap.get(video.id) || null : null,
  };
}

function isSafeMediaUrl(raw) {
  if (typeof raw !== 'string') return false;
  if (
    raw.startsWith('/api/videos/stream/') ||
    raw.startsWith('/api/videos/thumbnail/') ||
    raw.startsWith('/images/')
  ) {
    return true;
  }
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Seed genuine open-license full films ONLY (zero filler/promo clips)
// ---------------------------------------------------------------------------
function seedDemoVideos() {
  const now = Date.now();
  const seeds = [
    {
      ownerId: 1001,
      ownerUsername: 'blender_studio',
      title: 'Tears of Steel',
      description:
        'In a rain-drenched futuristic Amsterdam, a group of warriors and scientists assemble inside the Oude Kerk to enact a desperate plan to save humanity from rogue machines.',
      director: 'Ian Hubert',
      formatType: 'NETFLIX',
      genre: 'Sci-Fi',
      year: 2012,
      duration: '12:14',
      durationSec: 734,
      maturity: 'U/A 13+',
      visibility: 'PUBLIC',
      fileSizeMb: 185.0,
      maxResolution: '4K',
      thumbnailUrl: '/images/cinema-tears-of-steel.jpg',
      backdropUrl: '/images/cinema-tears-of-steel.jpg',
      videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
      views: 428500,
      likes: 61420,
      featured: true,
      comments: [
        {
          id: nextCommentId++,
          username: 'maya_vfx',
          text: 'Remarkable cinematography and practical compositing — still sets the benchmark for independent sci-fi.',
          createdAt: new Date(now - 7200_000).toISOString(),
        },
        {
          id: nextCommentId++,
          username: 'kunal_s',
          text: 'The atmospheric lighting over the Amsterdam canal scenes holds up beautifully in theater mode.',
          createdAt: new Date(now - 3600_000).toISOString(),
        },
      ],
      createdAt: new Date(now - 1000).toISOString(),
    },
    {
      ownerId: 1001,
      ownerUsername: 'blender_studio',
      title: 'Sintel',
      description:
        'A solitary young wanderer journeys across stark desert dunes, frozen mountain passes, and forgotten ruins in search of a wounded dragon she once rescued and named Scales.',
      director: 'Colin Levy',
      formatType: 'NETFLIX',
      genre: 'Fantasy',
      year: 2010,
      duration: '14:48',
      durationSec: 888,
      maturity: 'U/A 13+',
      visibility: 'PUBLIC',
      fileSizeMb: 162.0,
      maxResolution: '4K',
      thumbnailUrl: '/images/cinema-sintel.jpg',
      backdropUrl: '/images/cinema-sintel.jpg',
      videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4',
      views: 512000,
      likes: 84300,
      featured: true,
      comments: [
        {
          id: nextCommentId++,
          username: 'ananya_r',
          text: 'A haunting, deeply moving piece of short cinema. The score alone stays with you.',
          createdAt: new Date(now - 5400_000).toISOString(),
        },
      ],
      createdAt: new Date(now - 2000).toISOString(),
    },
    {
      ownerId: 1001,
      ownerUsername: 'blender_studio',
      title: 'Big Buck Bunny',
      description:
        'An oversized rabbit awakens to a tranquil sunlit meadow — until three reckless forest rodents disrupt the peace and provoke an elaborate, carefully timed response.',
      director: 'Sacha Goedegebure',
      formatType: 'NETFLIX',
      genre: 'Animation',
      year: 2008,
      duration: '09:56',
      durationSec: 596,
      maturity: 'U',
      visibility: 'PUBLIC',
      fileSizeMb: 158.0,
      maxResolution: '4K',
      thumbnailUrl: '/images/cinema-big-buck-bunny.jpg',
      backdropUrl: '/images/cinema-big-buck-bunny.jpg',
      videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
      views: 689400,
      likes: 92150,
      featured: true,
      comments: [
        {
          id: nextCommentId++,
          username: 'tara_m',
          text: 'Impeccable comedic timing and timeless lighting craft throughout the forest sequences.',
          createdAt: new Date(now - 10800_000).toISOString(),
        },
      ],
      createdAt: new Date(now - 3000).toISOString(),
    },
    {
      ownerId: 1002,
      ownerUsername: 'orange_project',
      title: 'Elephants Dream',
      description:
        'Inside an immense, shifting clockwork apparatus, mentor Proog and young Emo confront opposing visions of reality within a surreal architectural machine.',
      director: 'Bassam Kurdali',
      formatType: 'NETFLIX',
      genre: 'Sci-Fi',
      year: 2006,
      duration: '10:53',
      durationSec: 653,
      maturity: 'U/A 13+',
      visibility: 'PUBLIC',
      fileSizeMb: 140.0,
      maxResolution: '1080p',
      thumbnailUrl: '/images/cinema-elephants-dream.jpg',
      backdropUrl: '/images/cinema-elephants-dream.jpg',
      videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
      views: 294800,
      likes: 41200,
      featured: true,
      comments: [],
      createdAt: new Date(now - 4000).toISOString(),
    },
  ];

  for (const item of seeds) {
    const id = nextVideoId++;
    videos.set(id, { id, ...item });
  }
}

seedDemoVideos();

// ---------------------------------------------------------------------------
// Multer upload storage configuration (video + custom thumbnail image)
// ---------------------------------------------------------------------------
const ALLOWED_VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov', '.m4v', '.mkv']);
const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_THUMBNAIL_BYTES = 10 * 1024 * 1024;

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const original = path.basename(file.originalname || (file.fieldname === 'thumbnail' ? 'thumb.jpg' : 'video.mp4'));
    const ext = path.extname(original).toLowerCase();
    const isThumb = file.fieldname === 'thumbnail';
    const safeExt = isThumb
      ? ALLOWED_IMAGE_EXTS.has(ext) ? ext : '.jpg'
      : ALLOWED_VIDEO_EXTS.has(ext) ? ext : '.mp4';
    const prefix = isThumb ? 'thumb_' : '';
    const base = path.basename(original, ext).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 50) || (isThumb ? 'poster' : 'clip');
    cb(null, `${prefix}${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${base}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 2048 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (file.fieldname === 'thumbnail') {
      const mime = String(file.mimetype || '').toLowerCase();
      if (!ALLOWED_IMAGE_MIMES.has(mime) && !ALLOWED_IMAGE_EXTS.has(ext)) {
        return cb(new Error('Thumbnail must be a JPG, PNG, or WebP image.'));
      }
      return cb(null, true);
    }
    const isVideoMime = String(file.mimetype || '').startsWith('video/');
    if (!isVideoMime && !ALLOWED_VIDEO_EXTS.has(ext)) {
      return cb(new Error('Only video files (MP4, WebM, MOV, M4V, MKV) are allowed.'));
    }
    return cb(null, true);
  },
});

function resolveSafeUploadPath(rawFilename) {
  const safeName = path.basename(String(rawFilename || ''));
  const resolved = path.resolve(UPLOAD_DIR, safeName);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) return null;
  return { safeName, resolved };
}

function getContentTypeForExt(filename) {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.webm') return 'video/webm';
  if (ext === '.mov') return 'video/quicktime';
  if (ext === '.mkv') return 'video/x-matroska';
  return 'video/mp4';
}

function getImageContentTypeForExt(filename) {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

// ---------------------------------------------------------------------------
// Express App
// ---------------------------------------------------------------------------
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// ---- Auth Service Routes (/api/auth) ----
const authRouter = express.Router();

authRouter.get('/health', (_req, res) => {
  res.json({
    service: 'auth-service',
    status: 'UP',
    timestamp: new Date().toISOString(),
  });
});

authRouter.post('/signup', (req, res) => {
  const username = String(req.body?.username ?? '').trim().replace(/^@+/, '');
  const displayName = String(req.body?.displayName ?? username).trim();
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');

  if (!username || !email || !password) {
    return res.status(400).json({ error: 'Username, email, and password are required.' });
  }
  if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(username)) {
    return res.status(400).json({ error: 'Username must be 3–30 characters (letters, numbers, _, ., -).' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
  }

  for (const existing of users.values()) {
    if (existing.email === email) {
      return res.status(400).json({ error: 'Email is already registered.' });
    }
    if (existing.username.toLowerCase() === username.toLowerCase()) {
      return res.status(400).json({ error: 'Username is already taken.' });
    }
  }

  const palette = ['#ff3b5c', '#3a86ff', '#ffb703', '#06d6a0', '#ff7b00'];
  const id = nextUserId++;
  const user = {
    id,
    username,
    displayName: displayName || username,
    email,
    password: hashPassword(password),
    bio: 'Creator & cinephile on StreamVerse.',
    avatarColor: palette[id % palette.length],
    plan: 'FREE',
    premium: false,
    planPriceInr: 0,
    premiumValidUntil: null,
    followersCount: 0,
    followingCount: 0,
    createdAt: new Date().toISOString(),
  };
  users.set(id, user);
  const token = createSession(id);
  return res.status(201).json({ user: sanitizeUser(user, true), token });
});

authRouter.post('/login', (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  let found = null;
  for (const u of users.values()) {
    if (u.email === email) {
      found = u;
      break;
    }
  }
  if (!found || !verifyPassword(password, found.password)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const token = createSession(found.id);
  return res.json({ user: sanitizeUser(found, true), token });
});

authRouter.post('/logout', (req, res) => {
  const auth = getAuthenticatedUser(req);
  if (auth) sessions.delete(auth.token);
  return res.json({ ok: true });
});

authRouter.get('/me', requireAuth, (req, res) => {
  return res.json({ user: sanitizeUser(req.user, true) });
});

authRouter.put('/profile', requireAuth, (req, res) => {
  if (typeof req.body?.bio === 'string') {
    req.user.bio = req.body.bio.trim().slice(0, 300);
  }
  if (typeof req.body?.displayName === 'string' && req.body.displayName.trim()) {
    req.user.displayName = req.body.displayName.trim().slice(0, 60);
  }
  if (typeof req.body?.avatarColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(req.body.avatarColor)) {
    req.user.avatarColor = req.body.avatarColor;
  }
  return res.json({ user: sanitizeUser(req.user, true) });
});

authRouter.get('/profile/:id', (req, res) => {
  const id = Number(req.params.id);
  const target = users.get(id);
  if (!target) return res.status(404).json({ error: 'User not found.' });
  const auth = getAuthenticatedUser(req);
  const isOwner = Boolean(auth && auth.user.id === id);
  return res.json(sanitizeUser(target, isOwner));
});

app.use('/api/auth', authRouter);

// ---- Payments Routes (/api/payments) ----
const paymentsRouter = express.Router();

paymentsRouter.get('/config', (_req, res) => {
  res.json({
    razorpayEnabled: RAZORPAY_ENABLED,
    razorpayKeyId: RAZORPAY_ENABLED ? RAZORPAY_KEY_ID : null,
    upiConfigured: Boolean(MERCHANT_UPI_ID),
    upiId: MERCHANT_UPI_ID || null,
    merchantName: MERCHANT_NAME,
    plans: Object.values(PLANS),
  });
});

paymentsRouter.post('/create-order', requireAuth, async (req, res) => {
  const planId = String(req.body?.planId || '').toUpperCase();
  const plan = PLANS[planId];
  if (!plan || plan.id === 'FREE') {
    return res.status(400).json({ error: 'Please choose a valid plan (Mobile, Basic, Standard, or Premium).' });
  }

  const receiptRef = `sv_${req.user.id}_${Date.now()}`;

  if (RAZORPAY_ENABLED) {
    try {
      const basicAuth = Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64');
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: plan.amountPaise,
          currency: 'INR',
          receipt: receiptRef,
          notes: {
            userId: String(req.user.id),
            username: req.user.username,
            planId: plan.id,
          },
        }),
      });
      const rzpData = await rzpRes.json();
      if (!rzpRes.ok || !rzpData?.id) {
        return res.status(502).json({ error: rzpData?.error?.description || 'Failed to create payment order.' });
      }
      orders.set(rzpData.id, {
        orderId: rzpData.id,
        userId: req.user.id,
        planId: plan.id,
        amountPaise: plan.amountPaise,
        currency: 'INR',
        mode: 'RAZORPAY',
        status: 'CREATED',
        createdAt: new Date().toISOString(),
      });
      return res.json({
        mode: 'RAZORPAY',
        orderId: rzpData.id,
        amountPaise: plan.amountPaise,
        currency: 'INR',
        keyId: RAZORPAY_KEY_ID,
        plan,
      });
    } catch {
      return res.status(502).json({ error: 'Could not reach Razorpay payment gateway.' });
    }
  }

  // Sandbox mode when live Razorpay keys are not configured on the server
  const orderId = `order_sbx_${crypto.randomBytes(6).toString('hex')}`;
  orders.set(orderId, {
    orderId,
    userId: req.user.id,
    planId: plan.id,
    amountPaise: plan.amountPaise,
    currency: 'INR',
    mode: 'SANDBOX',
    status: 'CREATED',
    createdAt: new Date().toISOString(),
  });

  return res.json({
    mode: 'SANDBOX',
    orderId,
    amountPaise: plan.amountPaise,
    currency: 'INR',
    upiConfigured: Boolean(MERCHANT_UPI_ID),
    upiId: MERCHANT_UPI_ID || null,
    merchantName: MERCHANT_NAME,
    plan,
  });
});

paymentsRouter.post('/verify', requireAuth, (req, res) => {
  const orderId = String(req.body?.orderId || req.body?.razorpay_order_id || '').trim();
  const paymentId = String(req.body?.paymentId || req.body?.razorpay_payment_id || '').trim();
  const signature = String(req.body?.signature || req.body?.razorpay_signature || '').trim();
  const method = String(req.body?.method || 'CARD').toUpperCase();

  const order = orders.get(orderId);
  if (!order) {
    return res.status(404).json({ error: 'Payment order not found.' });
  }
  if (order.userId !== req.user.id) {
    return res.status(403).json({ error: 'This order does not belong to your account.' });
  }
  if (order.status === 'PAID') {
    return res.status(400).json({ error: 'This order has already been completed.' });
  }

  if (order.mode === 'RAZORPAY') {
    if (!paymentId || !signature) {
      return res.status(400).json({ error: 'Missing Razorpay payment confirmation fields.' });
    }
    const expected = crypto
      .createHmac('sha256', RAZORPAY_KEY_SECRET)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');
    if (!safeCompareHex(expected, signature)) {
      return res.status(400).json({ error: 'Payment signature verification failed.' });
    }
  }

  const plan = PLANS[order.planId];
  order.status = 'PAID';

  req.user.plan = plan.id;
  req.user.premium = true;
  req.user.planPriceInr = plan.priceInr;
  req.user.premiumValidUntil = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

  const recordId = nextPaymentId++;
  const receipt = {
    id: recordId,
    userId: req.user.id,
    orderId,
    paymentId: paymentId || `pay_sbx_${crypto.randomBytes(6).toString('hex')}`,
    planId: plan.id,
    planName: plan.name,
    amountInr: plan.priceInr,
    currency: 'INR',
    method: order.mode === 'RAZORPAY' ? method : `${method} (Sandbox)`,
    mode: order.mode,
    status: 'PAID',
    validUntil: req.user.premiumValidUntil,
    createdAt: new Date().toISOString(),
  };
  payments.set(recordId, receipt);

  return res.json({
    user: sanitizeUser(req.user, true),
    receipt,
  });
});

paymentsRouter.get('/history', requireAuth, (req, res) => {
  const list = Array.from(payments.values())
    .filter((p) => p.userId === req.user.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json(list);
});

app.use('/api/payments', paymentsRouter);

// ---- Video Service Routes (/api/videos) ----
const videoRouter = express.Router();

videoRouter.get('/health', (_req, res) => {
  res.json({
    service: 'video-service',
    status: 'UP',
    timestamp: new Date().toISOString(),
  });
});

videoRouter.get('/', (req, res) => {
  const auth = getAuthenticatedUser(req);
  const currentUser = auth ? auth.user : null;
  const format = typeof req.query.format === 'string' ? req.query.format.trim().toUpperCase() : '';
  const genre = typeof req.query.genre === 'string' ? req.query.genre.trim().toLowerCase() : '';
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const sort = typeof req.query.sort === 'string' ? req.query.sort.trim().toLowerCase() : 'newest';

  let result = Array.from(videos.values()).filter((v) => v.visibility === 'PUBLIC');
  if (format && format !== 'ALL') {
    result = result.filter((v) => v.formatType.toUpperCase() === format);
  }
  if (genre && genre !== 'all') {
    result = result.filter((v) => String(v.genre || '').toLowerCase() === genre);
  }
  if (q) {
    result = result.filter((v) =>
      `${v.title} ${v.description} ${v.ownerUsername} ${v.genre}`.toLowerCase().includes(q)
    );
  }

  if (sort === 'views') {
    result.sort((a, b) => b.views - a.views);
  } else if (sort === 'likes') {
    result.sort((a, b) => b.likes - a.likes);
  } else {
    result.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  res.json(result.map((v) => formatVideoForUser(v, currentUser)));
});

videoRouter.get('/mine', requireAuth, (req, res) => {
  const list = Array.from(videos.values())
    .filter((v) => v.ownerId === req.user.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map((v) => formatVideoForUser(v, req.user));
  res.json(list);
});

videoRouter.get('/watchlist', requireAuth, (req, res) => {
  const set = userWatchlists.get(req.user.id) || new Set();
  const list = Array.from(videos.values())
    .filter((v) => set.has(v.id) && (v.visibility === 'PUBLIC' || v.ownerId === req.user.id))
    .map((v) => formatVideoForUser(v, req.user));
  res.json(list);
});

videoRouter.get('/history', requireAuth, (req, res) => {
  const histMap = userHistory.get(req.user.id);
  if (!histMap || histMap.size === 0) return res.json([]);
  const list = Array.from(histMap.entries())
    .map(([videoId, entry]) => ({ video: videos.get(videoId), entry }))
    .filter((x) => x.video && (x.video.visibility === 'PUBLIC' || x.video.ownerId === req.user.id))
    .sort((a, b) => new Date(b.entry.updatedAt).getTime() - new Date(a.entry.updatedAt).getTime())
    .map((x) => formatVideoForUser(x.video, req.user));
  return res.json(list);
});

videoRouter.get('/subscriptions', requireAuth, (req, res) => {
  const subSet = userSubscriptions.get(req.user.id) || new Set();
  const list = Array.from(subSet).map((handle) => ({
    ...getChannelInfo(handle),
    subscribersCount: getChannelSubscriberCount(handle),
    videoCount: Array.from(videos.values()).filter(
      (v) => v.visibility === 'PUBLIC' && String(v.ownerUsername || '').toLowerCase() === handle
    ).length,
  }));
  res.json(list);
});

videoRouter.get('/thumbnail/:filename', (req, res) => {
  const safe = resolveSafeUploadPath(req.params.filename);
  if (!safe || !fs.existsSync(safe.resolved)) {
    return res.status(404).end();
  }
  const ext = path.extname(safe.safeName).toLowerCase();
  if (!ALLOWED_IMAGE_EXTS.has(ext)) {
    return res.status(404).end();
  }
  res.setHeader('Content-Type', getImageContentTypeForExt(safe.safeName));
  res.setHeader('Cache-Control', 'public, max-age=86400');
  return fs.createReadStream(safe.resolved).pipe(res);
});

videoRouter.post(
  '/upload',
  requireAuth,
  upload.fields([
    { name: 'file', maxCount: 1 },
    { name: 'thumbnail', maxCount: 1 },
  ]),
  (req, res) => {
    const videoFile = req.files?.file?.[0] || null;
    const thumbFile = req.files?.thumbnail?.[0] || null;

    const cleanup = () => {
      if (videoFile?.path) fs.unlink(videoFile.path, () => {});
      if (thumbFile?.path) fs.unlink(thumbFile.path, () => {});
    };

    if (!videoFile) {
      cleanup();
      return res.status(400).json({ error: 'Please select a video file to upload.' });
    }

    if (thumbFile && thumbFile.size > MAX_THUMBNAIL_BYTES) {
      cleanup();
      return res.status(400).json({ error: 'Thumbnail image must be 10 MB or smaller.' });
    }

    const plan = getUserPlan(req.user);
    const sizeMb = videoFile.size / (1024 * 1024);

    if (sizeMb > plan.maxUploadMb) {
      cleanup();
      return res.status(403).json({
        error: `This file is ${sizeMb.toFixed(1)} MB. Your ${plan.name} plan allows up to ${plan.maxUploadMb} MB per video.`,
      });
    }

    const title = String(req.body?.title ?? '').trim().slice(0, 120);
    if (!title) {
      cleanup();
      return res.status(400).json({ error: 'Video title is required.' });
    }

    const description = String(req.body?.description ?? '').trim().slice(0, 1500);
    const rawFormat = String(req.body?.formatType ?? 'YOUTUBE').toUpperCase();
    const formatType = ['NETFLIX', 'YOUTUBE', 'REEL'].includes(rawFormat) ? rawFormat : 'YOUTUBE';
    const rawVisibility = String(req.body?.visibility ?? 'PUBLIC').toUpperCase();
    const visibility = ['PUBLIC', 'PRIVATE'].includes(rawVisibility) ? rawVisibility : 'PUBLIC';
    const genre = String(req.body?.genre ?? 'Independent').trim().slice(0, 40) || 'Independent';
    const maturity = String(req.body?.maturity ?? 'U').trim().slice(0, 16) || 'U';
    const durationRaw = String(req.body?.duration ?? '').trim().slice(0, 16);
    const duration = durationRaw || (formatType === 'REEL' ? 'Short' : 'HD Upload');
    const thumbUrl = thumbFile ? `/api/videos/thumbnail/${thumbFile.filename}` : '';
    const id = nextVideoId++;

    const item = {
      id,
      ownerId: req.user.id,
      ownerUsername: req.user.username,
      title,
      description,
      director: req.user.displayName || req.user.username,
      formatType,
      genre,
      year: new Date().getFullYear(),
      duration,
      durationSec: 0,
      maturity,
      visibility,
      fileSizeMb: Math.max(0.1, Math.round(sizeMb * 10) / 10),
      maxResolution: plan.maxResolution,
      thumbnailUrl: thumbUrl,
      backdropUrl: thumbUrl,
      videoUrl: `/api/videos/stream/${videoFile.filename}`,
      views: 0,
      likes: 0,
      featured: false,
      comments: [],
      createdAt: new Date().toISOString(),
    };

    videos.set(id, item);
    return res.status(201).json(formatVideoForUser(item, req.user));
  }
);

videoRouter.get('/:id/playback', (req, res) => {
  const id = Number(req.params.id);
  const video = videos.get(id);
  if (!video) return res.status(404).json({ error: 'Video not found.' });

  const auth = getAuthenticatedUser(req);
  const user = auth ? auth.user : null;

  if (video.visibility === 'PRIVATE' && (!user || user.id !== video.ownerId)) {
    return res.status(403).json({ error: 'This video is private.' });
  }

  const quality = String(req.query.quality ?? '720p');
  if (!canWatchQuality(user, quality)) {
    const needed = quality.toUpperCase() === '4K' ? 'Premium (₹649/mo)' : 'Standard (₹499/mo)';
    return res.status(403).json({ error: `${quality} playback requires ${needed}.` });
  }

  if (!video.videoUrl.startsWith('/api/videos/stream/')) {
    return res.json({ url: video.videoUrl, quality });
  }

  const filename = path.basename(video.videoUrl.replace('/api/videos/stream/', ''));
  const exp = Date.now() + 30 * 60 * 1000;
  const sig = signPlayback(filename, quality, exp);
  return res.json({
    url: `/api/videos/stream/${encodeURIComponent(filename)}?quality=${encodeURIComponent(quality)}&exp=${exp}&sig=${sig}`,
    quality,
  });
});

videoRouter.get('/stream/:filename', (req, res) => {
  const safe = resolveSafeUploadPath(req.params.filename);
  if (!safe || !fs.existsSync(safe.resolved)) {
    return res.status(404).end();
  }

  const quality = String(req.query.quality ?? '720p');
  const hasValidSig = verifyPlayback(safe.safeName, quality, req.query.exp, req.query.sig);

  if (!hasValidSig) {
    const targetUrl = `/api/videos/stream/${safe.safeName}`;
    const video = Array.from(videos.values()).find((v) => v.videoUrl === targetUrl);
    const auth = getAuthenticatedUser(req);
    const user = auth ? auth.user : null;

    if (video && video.visibility === 'PRIVATE' && (!user || user.id !== video.ownerId)) {
      return res.status(403).end();
    }
    if (!canWatchQuality(user, quality)) {
      return res.status(403).end();
    }
  }

  const stat = fs.statSync(safe.resolved);
  const fileSize = stat.size;
  const range = req.headers.range;
  const contentType = getContentTypeForExt(safe.safeName);

  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `inline; filename="${safe.safeName}"`);
  res.setHeader('Accept-Ranges', 'bytes');

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    if (Number.isNaN(start) || Number.isNaN(end) || start >= fileSize || end >= fileSize || start > end) {
      return res.status(416).set('Content-Range', `bytes */${fileSize}`).end();
    }
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
    res.setHeader('Content-Length', end - start + 1);
    return fs.createReadStream(safe.resolved, { start, end }).pipe(res);
  }

  res.setHeader('Content-Length', fileSize);
  return fs.createReadStream(safe.resolved).pipe(res);
});

videoRouter.get('/download/:id', (req, res) => {
  const id = Number(req.params.id);
  const video = videos.get(id);
  if (!video) return res.status(404).json({ error: 'Video not found.' });

  const auth = getAuthenticatedUser(req);
  const user = auth ? auth.user : null;

  if (video.visibility === 'PRIVATE' && (!user || user.id !== video.ownerId)) {
    return res.status(403).json({ error: 'This video is private.' });
  }

  const quality = String(req.query.quality ?? '720p');
  if (!canWatchQuality(user, quality)) {
    const needed = quality.toUpperCase() === '4K' ? 'Premium (₹649/mo)' : 'Standard (₹499/mo)';
    return res.status(403).json({ error: `${quality} downloads require ${needed}.` });
  }

  if (video.videoUrl.startsWith('http')) {
    if (!isSafeMediaUrl(video.videoUrl)) {
      return res.status(400).json({ error: 'Invalid media source.' });
    }
    return res.json({ downloadUrl: video.videoUrl, quality, title: video.title });
  }

  const rawFilename = video.videoUrl.replace('/api/videos/stream/', '');
  const safe = resolveSafeUploadPath(rawFilename);
  if (!safe || !fs.existsSync(safe.resolved)) {
    return res.status(404).json({ error: 'Video file not found on server.' });
  }

  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${safe.safeName}"`);
  return fs.createReadStream(safe.resolved).pipe(res);
});

videoRouter.patch('/:id/visibility', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const video = videos.get(id);
  if (!video) return res.status(404).json({ error: 'Video not found.' });
  if (video.ownerId !== req.user.id) {
    return res.status(403).json({ error: 'You can only update visibility for your own uploads.' });
  }

  const nextVis = String(req.body?.visibility || (video.visibility === 'PUBLIC' ? 'PRIVATE' : 'PUBLIC')).toUpperCase();
  video.visibility = nextVis === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC';
  return res.json(formatVideoForUser(video, req.user));
});

videoRouter.delete('/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const video = videos.get(id);
  if (!video) return res.status(404).json({ error: 'Video not found.' });
  if (video.ownerId !== req.user.id) {
    return res.status(403).json({ error: 'You can only delete your own uploads.' });
  }

  if (video.videoUrl.startsWith('/api/videos/stream/')) {
    const rawFilename = video.videoUrl.replace('/api/videos/stream/', '');
    const safe = resolveSafeUploadPath(rawFilename);
    if (safe && fs.existsSync(safe.resolved)) {
      fs.unlink(safe.resolved, () => {});
    }
  }
  if (video.thumbnailUrl && video.thumbnailUrl.startsWith('/api/videos/thumbnail/')) {
    const rawThumb = video.thumbnailUrl.replace('/api/videos/thumbnail/', '');
    const safeThumb = resolveSafeUploadPath(rawThumb);
    if (safeThumb && fs.existsSync(safeThumb.resolved)) {
      fs.unlink(safeThumb.resolved, () => {});
    }
  }
  videos.delete(id);
  return res.json({ ok: true, id });
});

videoRouter.post('/:id/like', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const video = videos.get(id);
  if (!video) return res.status(404).json({ error: 'Video not found.' });
  if (video.visibility === 'PRIVATE' && video.ownerId !== req.user.id) {
    return res.status(403).json({ error: 'This video is private.' });
  }

  let liked = userLikes.get(req.user.id);
  if (!liked) {
    liked = new Set();
    userLikes.set(req.user.id, liked);
  }
  const disliked = userDislikes.get(req.user.id);
  if (disliked && disliked.has(id)) {
    disliked.delete(id);
  }
  if (liked.has(id)) {
    liked.delete(id);
    video.likes = Math.max(0, video.likes - 1);
  } else {
    liked.add(id);
    video.likes += 1;
  }
  return res.json(formatVideoForUser(video, req.user));
});

videoRouter.post('/:id/dislike', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const video = videos.get(id);
  if (!video) return res.status(404).json({ error: 'Video not found.' });
  if (video.visibility === 'PRIVATE' && video.ownerId !== req.user.id) {
    return res.status(403).json({ error: 'This video is private.' });
  }

  let disliked = userDislikes.get(req.user.id);
  if (!disliked) {
    disliked = new Set();
    userDislikes.set(req.user.id, disliked);
  }
  const liked = userLikes.get(req.user.id);
  if (liked && liked.has(id)) {
    liked.delete(id);
    video.likes = Math.max(0, video.likes - 1);
  }
  if (disliked.has(id)) {
    disliked.delete(id);
  } else {
    disliked.add(id);
  }
  return res.json(formatVideoForUser(video, req.user));
});

videoRouter.post('/:id/progress', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const video = videos.get(id);
  if (!video) return res.status(404).json({ error: 'Video not found.' });
  if (video.visibility === 'PRIVATE' && video.ownerId !== req.user.id) {
    return res.status(403).json({ error: 'This video is private.' });
  }

  const positionSec = Math.max(0, Number(req.body?.positionSec) || 0);
  const durationSec = Math.max(0, Number(req.body?.durationSec) || 0);
  let histMap = userHistory.get(req.user.id);
  if (!histMap) {
    histMap = new Map();
    userHistory.set(req.user.id, histMap);
  }
  const entry = {
    positionSec: Math.round(positionSec),
    durationSec: Math.round(durationSec),
    updatedAt: new Date().toISOString(),
  };
  histMap.set(id, entry);
  return res.json({ videoId: id, watchProgress: entry });
});

videoRouter.post('/:id/watchlist', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const video = videos.get(id);
  if (!video) return res.status(404).json({ error: 'Video not found.' });
  if (video.visibility === 'PRIVATE' && video.ownerId !== req.user.id) {
    return res.status(403).json({ error: 'This video is private.' });
  }

  let list = userWatchlists.get(req.user.id);
  if (!list) {
    list = new Set();
    userWatchlists.set(req.user.id, list);
  }
  if (list.has(id)) {
    list.delete(id);
  } else {
    list.add(id);
  }
  return res.json(formatVideoForUser(video, req.user));
});

videoRouter.post('/:id/view', (req, res) => {
  const id = Number(req.params.id);
  const video = videos.get(id);
  if (!video) return res.status(404).json({ error: 'Video not found.' });
  if (video.visibility === 'PUBLIC') {
    video.views += 1;
  }
  return res.json({ views: video.views });
});

videoRouter.post('/:id/comment', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const video = videos.get(id);
  if (!video) return res.status(404).json({ error: 'Video not found.' });
  if (video.visibility === 'PRIVATE' && video.ownerId !== req.user.id) {
    return res.status(403).json({ error: 'This video is private.' });
  }

  const text = String(req.body?.text ?? '').trim().slice(0, 500);
  if (!text) {
    return res.status(400).json({ error: 'Comment text cannot be empty.' });
  }
  video.comments.unshift({
    id: nextCommentId++,
    username: req.user.username,
    text,
    createdAt: new Date().toISOString(),
  });
  return res.json(formatVideoForUser(video, req.user));
});

videoRouter.get('/:id', (req, res) => {
  const id = Number(req.params.id);
  const video = videos.get(id);
  if (!video) return res.status(404).json({ error: 'Video not found.' });
  const auth = getAuthenticatedUser(req);
  const user = auth ? auth.user : null;
  if (video.visibility === 'PRIVATE' && (!user || user.id !== video.ownerId)) {
    return res.status(403).json({ error: 'This video is private.' });
  }
  return res.json(formatVideoForUser(video, user));
});

app.use('/api/videos', videoRouter);

// ---- Channels Routes (/api/channels) ----
const channelRouter = express.Router();

channelRouter.post('/:handle/subscribe', requireAuth, (req, res) => {
  const handle = String(req.params.handle || '').trim().toLowerCase();
  if (!handle) {
    return res.status(400).json({ error: 'Channel handle is required.' });
  }
  let subSet = userSubscriptions.get(req.user.id);
  if (!subSet) {
    subSet = new Set();
    userSubscriptions.set(req.user.id, subSet);
  }
  let subscribed;
  if (subSet.has(handle)) {
    subSet.delete(handle);
    subscribed = false;
  } else {
    subSet.add(handle);
    subscribed = true;
  }
  return res.json({
    handle,
    subscribed,
    subscribersCount: getChannelSubscriberCount(handle),
  });
});

app.use('/api/channels', channelRouter);

// ---- AI Cinema Concierge Route (/api/chat) ----
app.post('/api/chat', async (req, res) => {
  const rawMessage = String(req.body?.message ?? '').trim();
  const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];

  if (!rawMessage) {
    return res.status(400).json({ error: 'Please enter a message.' });
  }
  if (rawMessage.length > 2000) {
    return res.status(400).json({ error: 'Message is too long (2000 character limit).' });
  }

  const ai = createGeminiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'The cinema concierge is unavailable right now because GEMINI_API_KEY is not configured in Settings > Secrets.',
    });
  }

  const publicCatalog = Array.from(videos.values())
    .filter((v) => v.visibility === 'PUBLIC')
    .map(
      (v) =>
        `- "${v.title}" (${v.year}, ${v.genre}, ${v.duration}, ${v.maxResolution}, directed by ${v.director || v.ownerUsername}): ${v.description}`
    )
    .join('\n');

  const planSummary = Object.values(PLANS)
    .map((p) => `- ${p.name}: ${p.priceInr === 0 ? 'Free' : `₹${p.priceInr}/month`} — up to ${p.maxResolution}, ${p.screens} screen(s), uploads up to ${p.maxUploadMb} MB`)
    .join('\n');

  const systemInstruction = `You are the StreamVerse Cinema Concierge — an articulate, warm, knowledgeable film curator and member guide.
Speak in a refined, concise, mature editorial tone (never childish, never overly chatty).
Only recommend titles that actually exist in the StreamVerse catalog below. Never invent fictional movies.
Never discuss source code, software architecture, servers, deployment, or internal systems.

Current StreamVerse catalog:
${publicCatalog}

Membership plans:
${planSummary}

Platform features you can help with:
- Watching films with theater mode, picture-in-picture, playback speed (0.75x–2x), quality selection (480p–4K), resume playback, and keyboard shortcuts (Space, F, M, arrow keys).
- Saving titles to My List, liking or disliking, subscribing to creator channels, and reviewing Watch History in Profile.
- Uploading original videos (MP4, WebM, MOV, M4V, MKV) with a custom thumbnail image uploaded directly from the creator's device (JPG, PNG, WebP up to 10 MB).`;

  // Build stateless multi-turn input array per Gemini Interactions API
  const recentHistory = rawHistory
    .slice(-10)
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string' && m.text.trim())
    .map((m) => ({
      type: m.role === 'user' ? 'user_input' : 'model_output',
      content: [{ type: 'text', text: m.text.trim().slice(0, 1500) }],
    }));

  const input =
    recentHistory.length > 0
      ? [
          ...recentHistory,
          { type: 'user_input', content: [{ type: 'text', text: rawMessage }] },
        ]
      : rawMessage;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input,
      store: false,
    });
    const reply = String(interaction?.output_text || '').trim();
    if (!reply) {
      return res.status(502).json({ error: 'The concierge returned an empty response. Please try again.' });
    }
    return res.json({ reply });
  } catch (err) {
    const status = Number(err?.status) || 502;
    const msg = String(err?.message || 'Unable to reach the concierge service.');
    console.error('Gemini concierge error:', status, msg);
    if (status === 401 || status === 403 || /api key/i.test(msg)) {
      return res.status(401).json({
        error: 'The AI service rejected the configured key. Please check GEMINI_API_KEY in Settings > Secrets.',
      });
    }
    if (status === 429) {
      return res.status(429).json({
        error: 'The concierge is receiving too many requests right now. Please wait a moment and try again.',
      });
    }
    return res.status(502).json({
      error: 'The cinema concierge encountered an error. Please try again in a moment.',
    });
  }
});

// Error handler
app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: err.message });
  }
  if (err) {
    return res.status(400).json({ error: err.message || 'Request failed.' });
  }
  return res.status(500).json({ error: 'Internal server error.' });
});

// ---------------------------------------------------------------------------
// Frontend serving (Vite middleware in dev, static frontend/dist in prod)
// ---------------------------------------------------------------------------
async function start() {
  const isProd = process.env.NODE_ENV === 'production';
  const hasDist = fs.existsSync(path.join(FRONTEND_DIST_DIR, 'index.html'));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: FRONTEND_DIR,
      configFile: path.join(FRONTEND_DIR, 'vite.config.js'),
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (hasDist) {
    app.use(express.static(FRONTEND_DIST_DIR));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(FRONTEND_DIST_DIR, 'index.html'));
    });
  } else {
    app.get('*', (_req, res) => {
      res.status(503).send('Frontend build not found. Run npm run build first.');
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`StreamVerse server listening on http://${HOST}:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start StreamVerse server:', err);
  process.exit(1);
});
