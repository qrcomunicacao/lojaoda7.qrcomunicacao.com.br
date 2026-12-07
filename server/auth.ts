import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { getSetting, setSetting, setSettingIfAbsent } from './db.ts';

const ADMIN_EMAIL_KEY = 'admin_email';
const ADMIN_HASH_KEY = 'admin_passcode_hash';
const RUNTIME_SALT = crypto.randomBytes(32).toString('hex');
const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() ||
  (process.env.ADMIN_PASSCODE || process.env.MYSQL_PASSWORD
    ? crypto
        .createHmac('sha256', 'lojao7-session-key')
        .update(`${process.env.ADMIN_PASSCODE || ''}:${process.env.MYSQL_PASSWORD || ''}:${process.env.MYSQL_USER || ''}`)
        .digest('hex')
    : RUNTIME_SALT);
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface AuthenticatedAdminRequest extends Request {
  adminEmail?: string;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordHash(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

function constantTimeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function issueAdminToken(email: string): string {
  const payload = JSON.stringify({
    role: 'admin',
    email: normalizeEmail(email),
    exp: Date.now() + TOKEN_TTL_MS,
    nonce: crypto.randomBytes(8).toString('hex'),
  });
  const encoded = Buffer.from(payload, 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyAdminToken(token: string): { valid: boolean; email?: string } {
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false };
  const [encoded, sig] = parts;
  if (!encoded || !sig) return { valid: false };

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  if (!constantTimeMatch(sig, expectedSig)) return { valid: false };

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      role?: string;
      email?: string;
      exp?: number;
    };
    if (parsed.role !== 'admin') return { valid: false };
    if (!parsed.exp || Date.now() > parsed.exp) return { valid: false };
    return { valid: true, email: parsed.email };
  } catch {
    return { valid: false };
  }
}

export async function getAdminAuthState(): Promise<{
  envConfigured: boolean;
  hasAdminAccount: boolean;
}> {
  const envEmail = process.env.ADMIN_EMAIL?.trim();
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envEmail && envPasscode) {
    return { envConfigured: true, hasAdminAccount: true };
  }
  const [storedEmail, storedHash] = await Promise.all([
    getSetting(ADMIN_EMAIL_KEY),
    getSetting(ADMIN_HASH_KEY),
  ]);
  return {
    envConfigured: false,
    hasAdminAccount: Boolean(storedEmail && storedHash),
  };
}

export async function claimFirstAdminAccount(
  email: string,
  passcode: string
): Promise<{ ok: boolean; error?: string; token?: string; adminEmail?: string }> {
  if (process.env.ADMIN_EMAIL?.trim() && process.env.ADMIN_PASSCODE?.trim()) {
    return { ok: false, error: 'O administrador já está configurado via variáveis de ambiente.' };
  }
  if (typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
    return { ok: false, error: 'Informe um e-mail válido para o administrador.' };
  }
  if (typeof passcode !== 'string' || passcode.trim().length < 6) {
    return { ok: false, error: 'Escolha uma senha com pelo menos 6 caracteres.' };
  }

  const normalizedEmail = normalizeEmail(email);
  const insertedEmail = await setSettingIfAbsent(ADMIN_EMAIL_KEY, normalizedEmail);
  if (!insertedEmail) {
    return { ok: false, error: 'Já existe um administrador cadastrado neste sistema.' };
  }

  const hashed = hashPassword(passcode.trim());
  const insertedHash = await setSettingIfAbsent(ADMIN_HASH_KEY, hashed);
  if (!insertedHash) {
    return { ok: false, error: 'Já existe um administrador cadastrado neste sistema.' };
  }

  return {
    ok: true,
    token: issueAdminToken(normalizedEmail),
    adminEmail: normalizedEmail,
  };
}

export async function verifyAdminLogin(
  email: string,
  passcode: string
): Promise<{ valid: boolean; adminEmail?: string }> {
  if (typeof email !== 'string' || typeof passcode !== 'string') return { valid: false };
  const normalizedEmail = normalizeEmail(email);
  const cleanPass = passcode.trim();
  if (!normalizedEmail || !cleanPass) return { valid: false };

  const envEmail = process.env.ADMIN_EMAIL?.trim();
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envEmail && envPasscode) {
    const emailOk = constantTimeMatch(normalizedEmail, normalizeEmail(envEmail));
    const passOk = constantTimeMatch(cleanPass, envPasscode);
    return emailOk && passOk ? { valid: true, adminEmail: normalizeEmail(envEmail) } : { valid: false };
  }

  const [storedEmail, storedHash] = await Promise.all([
    getSetting(ADMIN_EMAIL_KEY),
    getSetting(ADMIN_HASH_KEY),
  ]);
  if (!storedEmail || !storedHash) return { valid: false };

  const emailOk = constantTimeMatch(normalizedEmail, normalizeEmail(storedEmail));
  const passOk = verifyPasswordHash(cleanPass, storedHash);
  return emailOk && passOk ? { valid: true, adminEmail: normalizeEmail(storedEmail) } : { valid: false };
}

export async function changeAdminPassword(
  currentPasscode: string,
  newPasscode: string
): Promise<{ ok: boolean; error?: string }> {
  if (process.env.ADMIN_EMAIL?.trim() && process.env.ADMIN_PASSCODE?.trim()) {
    return {
      ok: false,
      error: 'A senha é gerenciada pelas variáveis de ambiente (ADMIN_PASSCODE).',
    };
  }
  if (typeof newPasscode !== 'string' || newPasscode.trim().length < 6) {
    return { ok: false, error: 'A nova senha deve ter pelo menos 6 caracteres.' };
  }
  const storedHash = await getSetting(ADMIN_HASH_KEY);
  if (!storedHash || !verifyPasswordHash(currentPasscode.trim(), storedHash)) {
    return { ok: false, error: 'Senha atual incorreta.' };
  }
  await setSetting(ADMIN_HASH_KEY, hashPassword(newPasscode.trim()));
  return { ok: true };
}

export function requireAdmin(req: AuthenticatedAdminRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Autenticação necessária para acessar o painel da loja.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const verified = verifyAdminToken(token);
  if (!verified.valid) {
    res.status(401).json({ error: 'Sessão expirada ou inválida. Faça login novamente.' });
    return;
  }
  req.adminEmail = verified.email;
  next();
}
