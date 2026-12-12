import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getPadaiDir } from '../db/index.js';

interface EncryptedPayload {
  v: 1;
  iv: string;
  tag: string;
  data: string;
}

const masterKeyCache = new Map<string, Buffer>();

function getMasterKey(): Buffer {
  const keyPath = path.join(getPadaiDir(), '.secret.key');
  const cached = masterKeyCache.get(keyPath);
  if (cached) return cached;

  if (fs.existsSync(keyPath)) {
    const hex = fs.readFileSync(keyPath, 'utf8').trim();
    const buf = Buffer.from(hex, 'hex');
    if (buf.length === 32) {
      if (masterKeyCache.size >= 8) masterKeyCache.clear();
      masterKeyCache.set(keyPath, buf);
      return buf;
    }
  }
  const fresh = crypto.randomBytes(32);
  fs.writeFileSync(keyPath, fresh.toString('hex'), { mode: 0o600 });
  if (masterKeyCache.size >= 8) masterKeyCache.clear();
  masterKeyCache.set(keyPath, fresh);
  return fresh;
}

export function encryptSecret(plaintext: string): string {
  const key = getMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  const payload: EncryptedPayload = {
    v: 1,
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: encrypted.toString('base64'),
  };
  return JSON.stringify(payload);
}

export function decryptSecret(serialized: string): string {
  const key = getMasterKey();
  const payload = JSON.parse(serialized) as EncryptedPayload;
  if (payload.v !== 1) {
    throw new Error(`Unsupported secret format version: ${String(payload.v)}`);
  }
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(payload.iv, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(payload.tag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(payload.data, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function maskSecret(secret: string): string {
  const trimmed = secret.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 6)}••••${trimmed.slice(-4)}`;
}
