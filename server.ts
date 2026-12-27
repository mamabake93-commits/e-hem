import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const isProd = process.env.NODE_ENV === 'production';

// Ephemeral signing secret fallback keeps tokens verifiable per server process
// without writing generated secrets to disk or .env.example.
const TOKEN_SECRET =
  (process.env.STUDENT_ACCESS_SECRET || '').trim() ||
  crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours in React memory
const MAX_ATTEMPTS = 10;
const ATTEMPT_WINDOW_MS = 5 * 60 * 1000;

interface ClaimedPasscode {
  salt: string;
  hashHex: string;
}

let claimedPasscode: ClaimedPasscode | null = null;
const failedAttempts = new Map<string, { count: number; resetAt: number }>();

function getEnvPasscode(): string {
  return (process.env.STUDENT_DATA_PASSCODE || '').trim();
}

function getClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = failedAttempts.get(ip);
  if (!entry) return false;
  if (now >= entry.resetAt) {
    failedAttempts.delete(ip);
    return false;
  }
  return entry.count >= MAX_ATTEMPTS;
}

function recordFailure(ip: string): void {
  const now = Date.now();
  const entry = failedAttempts.get(ip);
  if (!entry || now >= entry.resetAt) {
    failedAttempts.set(ip, { count: 1, resetAt: now + ATTEMPT_WINDOW_MS });
    return;
  }
  entry.count += 1;
}

function clearFailures(ip: string): void {
  failedAttempts.delete(ip);
}

function hashPasscodeWithSalt(passcode: string, salt: string): string {
  return crypto.scryptSync(passcode, salt, 64).toString('hex');
}

function timingSafeEqualHex(aHex: string, bHex: string): boolean {
  try {
    const a = Buffer.from(aHex, 'hex');
    const b = Buffer.from(bHex, 'hex');
    if (a.length !== b.length || a.length === 0) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function verifyPasscodeValue(submitted: string): boolean {
  const envPass = getEnvPasscode();
  if (envPass) {
    const submittedDigest = crypto.createHash('sha256').update(submitted).digest('hex');
    const expectedDigest = crypto.createHash('sha256').update(envPass).digest('hex');
    return timingSafeEqualHex(submittedDigest, expectedDigest);
  }
  if (!claimedPasscode) {
    return false;
  }
  const candidateHex = hashPasscodeWithSalt(submitted, claimedPasscode.salt);
  return timingSafeEqualHex(candidateHex, claimedPasscode.hashHex);
}

function signAccessToken(): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + TOKEN_TTL_MS;
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = `${expiresAt}.${nonce}`;
  const sig = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(payload)
    .digest('hex');
  return { token: `${payload}.${sig}`, expiresAt };
}

function verifyAccessToken(rawToken: string): boolean {
  const parts = rawToken.split('.');
  if (parts.length !== 3) return false;
  const [expiresStr, nonce, sig] = parts;
  const expiresAt = Number(expiresStr);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return false;
  if (!/^[a-f0-9]+$/i.test(nonce) || !/^[a-f0-9]{64}$/i.test(sig)) return false;
  const payload = `${expiresStr}.${nonce}`;
  const expectedSig = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(payload)
    .digest('hex');
  return timingSafeEqualHex(sig, expectedSig);
}

function extractBearerToken(req: Request): string {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string') return '';
  if (!authHeader.startsWith('Bearer ')) return '';
  return authHeader.slice(7).trim();
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/student-access/status', (_req: Request, res: Response) => {
    const envPass = getEnvPasscode();
    const source = envPass ? 'env' : claimedPasscode ? 'claimed' : 'unconfigured';
    res.json({
      configured: source !== 'unconfigured',
      source,
      clue: 'APDM',
    });
  });

  app.post('/api/student-access/setup', (req: Request, res: Response) => {
    if (getEnvPasscode()) {
      res.status(409).json({
        error: 'Kata laluan telah ditetapkan melalui tetapan rahsia pelayan.',
      });
      return;
    }
    if (claimedPasscode) {
      res.status(409).json({
        error: 'Kata laluan telah ditetapkan sebelum ini.',
      });
      return;
    }
    const raw = req.body?.passcode;
    if (typeof raw !== 'string') {
      res.status(400).json({ error: 'Sila masukkan kata laluan yang sah.' });
      return;
    }
    const passcode = raw.trim();
    if (passcode.length < 4 || passcode.length > 64) {
      res.status(400).json({
        error: 'Kata laluan mestilah antara 4 hingga 64 aksara.',
      });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hashHex = hashPasscodeWithSalt(passcode, salt);
    claimedPasscode = { salt, hashHex };
    const { token, expiresAt } = signAccessToken();
    res.json({ unlocked: true, configured: true, token, expiresAt });
  });

  app.post('/api/student-access/verify', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      res.status(429).json({
        error: 'Terlalu banyak percubaan gagal. Sila cuba semula selepas 5 minit.',
      });
      return;
    }

    const envPass = getEnvPasscode();
    if (!envPass && !claimedPasscode) {
      res.status(409).json({
        needsSetup: true,
        error: 'Kata laluan paparan murid belum ditetapkan oleh Owner.',
      });
      return;
    }

    const raw = req.body?.passcode;
    if (typeof raw !== 'string' || raw.trim().length === 0 || raw.length > 128) {
      res.status(400).json({ error: 'Sila masukkan kata laluan yang sah.' });
      return;
    }

    const ok = verifyPasscodeValue(raw.trim());
    if (!ok) {
      recordFailure(ip);
      res.status(401).json({
        error: 'Kata laluan tidak tepat. Sila semak klu: APDM.',
      });
      return;
    }

    clearFailures(ip);
    const { token, expiresAt } = signAccessToken();
    res.json({ unlocked: true, token, expiresAt });
  });

  app.get('/api/student-access/check', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token || !verifyAccessToken(token)) {
      res.status(401).json({ unlocked: false });
      return;
    }
    res.json({ unlocked: true });
  });

  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/.*/, (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, HOST, () => {
    console.log(`Server listening on http://${HOST}:${PORT}`);
  });
}

void startServer();
