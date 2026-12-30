import "server-only";
import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12; // NIST recommended 96-bit IV for GCM
const AUTH_TAG_LENGTH = 16;

function resolveEncryptionKey(): Buffer {
  const raw = process.env.INTEGRATIONS_ENCRYPTION_KEY?.trim();
  if (!raw) {
    throw new Error(
      "INTEGRATIONS_ENCRYPTION_KEY is not configured. Generate a 32-byte base64 key in .env.local."
    );
  }
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) {
    throw new Error(
      "INTEGRATIONS_ENCRYPTION_KEY must decode to exactly 32 bytes (256-bit AES key)."
    );
  }
  return key;
}

/**
 * Encrypts sensitive integration credentials (e.g., WhatsApp access token,
 * webhook signing secret) with AES-256-GCM before storing in PostgreSQL.
 * Wire format: [12-byte IV][16-byte Auth Tag][ciphertext], encoded as hex/Buffer.
 */
export function encryptCredentials(
  plaintextJson: Record<string, unknown>,
  keyOverride?: Buffer
): Buffer {
  const key = keyOverride ?? resolveEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  });

  const payload = Buffer.from(JSON.stringify(plaintextJson), "utf8");
  const encrypted = Buffer.concat([cipher.update(payload), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return Buffer.concat([iv, authTag, encrypted]);
}

/**
 * Decrypts AES-256-GCM credentials strictly server-side.
 * Throws if ciphertext, IV, or auth tag has been tampered with.
 */
export function decryptCredentials(
  packed: Buffer | Uint8Array,
  keyOverride?: Buffer
): Record<string, unknown> {
  const key = keyOverride ?? resolveEncryptionKey();
  const buf = Buffer.from(packed);
  if (buf.length < IV_LENGTH + AUTH_TAG_LENGTH + 1) {
    throw new Error("Encrypted credential payload is truncated or invalid.");
  }

  const iv = buf.subarray(0, IV_LENGTH);
  const authTag = buf.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
  const ciphertext = buf.subarray(IV_LENGTH + AUTH_TAG_LENGTH);

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  });
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return JSON.parse(decrypted.toString("utf8")) as Record<string, unknown>;
}

/**
 * Constant-time HMAC-SHA256 verification helper used by email & WhatsApp webhooks.
 */
export function verifyHmacSha256(params: {
  rawBody: string | Buffer;
  secret: string;
  signatureHeader: string;
  prefix?: string; // e.g., "sha256=" for Meta X-Hub-Signature-256
}): boolean {
  if (!params.secret || !params.signatureHeader) return false;

  const expectedHex = crypto
    .createHmac("sha256", params.secret)
    .update(params.rawBody)
    .digest("hex");

  const provided = params.prefix
    ? params.signatureHeader.startsWith(params.prefix)
      ? params.signatureHeader.slice(params.prefix.length)
      : ""
    : params.signatureHeader;

  if (!provided || provided.length !== expectedHex.length) return false;

  try {
    return crypto.timingSafeEqual(
      Buffer.from(provided, "utf8"),
      Buffer.from(expectedHex, "utf8")
    );
  } catch {
    return false;
  }
}

/**
 * Constant-time string comparison for webhook verification tokens.
 */
export function safeTokenEqual(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Generates a CSPRNG opaque token and its SHA-256 hash (only hash is stored in DB).
 */
export function generateOpaqueToken(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(24).toString("base64url");
  const tokenHash = hashToken(rawToken);
  return { rawToken, tokenHash };
}

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
}

/**
 * Formats a secret preview like `••••abcd` — never exposes the full credential.
 */
export function maskSecret(value: string | undefined | null): string | null {
  if (!value || value.trim().length === 0) return null;
  const trimmed = value.trim();
  if (trimmed.length <= 4) return "••••";
  return `••••${trimmed.slice(-4)}`;
}
