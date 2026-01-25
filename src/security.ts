// Security utilities and middleware

export interface RateLimitStore {
  [key: string]: {
    count: number;
    resetAt: number;
  };
}

// Simple in-memory rate limiter (for production, use Cloudflare KV or Durable Objects)
const rateLimitStore: RateLimitStore = {};

export function rateLimit(
  maxRequests: number = 100,
  windowMs: number = 60000 // 1 minute
): (c: any, next: () => Promise<void>) => Promise<void> {
  return async (c: any, next: () => Promise<void>) => {
    const ip = c.req.header('CF-Connecting-IP') || 
               c.req.header('X-Forwarded-For') || 
               'unknown';
    const key = `ratelimit:${ip}`;
    const now = Date.now();

    // Clean up old entries
    if (rateLimitStore[key] && rateLimitStore[key].resetAt < now) {
      delete rateLimitStore[key];
    }

    // Initialize or get current count
    if (!rateLimitStore[key]) {
      rateLimitStore[key] = {
        count: 0,
        resetAt: now + windowMs,
      };
    }

    // Check limit
    if (rateLimitStore[key].count >= maxRequests) {
      return c.json(
        {
          success: false,
          error: 'Rate limit exceeded. Please try again later.',
        },
        429
      );
    }

    // Increment count
    rateLimitStore[key].count++;

    // Add rate limit headers
    c.header('X-RateLimit-Limit', maxRequests.toString());
    c.header('X-RateLimit-Remaining', Math.max(0, maxRequests - rateLimitStore[key].count).toString());
    c.header('X-RateLimit-Reset', rateLimitStore[key].resetAt.toString());

    await next();
  };
}

// API Key authentication middleware
export function requireApiKey(apiKey: string): (c: any, next: () => Promise<void>) => Promise<void> {
  return async (c: any, next: () => Promise<void>) => {
    // Allow GET requests without API key (read-only access)
    if (c.req.method === 'GET') {
      await next();
      return;
    }

    // Require API key for write operations
    const providedKey = c.req.header('X-API-Key') || c.req.query('api_key');
    
    if (!providedKey || providedKey !== apiKey) {
      return c.json(
        {
          success: false,
          error: 'Unauthorized. API key required for this operation.',
        },
        401
      );
    }

    await next();
  };
}

// Security headers middleware
export function securityHeaders(): (c: any, next: () => Promise<void>) => Promise<void> {
  return async (c: any, next: () => Promise<void>) => {
    // Security headers
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Frame-Options', 'DENY');
    c.header('X-XSS-Protection', '1; mode=block');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    c.header('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    
    // Content Security Policy
    c.header(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.tailwindcss.com https://cdn.jsdelivr.net https://fonts.googleapis.com https://r2cdn.perplexity.ai; style-src 'self' 'unsafe-inline' https://cdn.tailwindcss.com https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com https://r2cdn.perplexity.ai; img-src 'self' data: https:; connect-src 'self' https://cdn.jsdelivr.net; worker-src 'self' blob:"
    );

    await next();
  };
}

// Request size limit middleware
export function requestSizeLimit(maxSizeBytes: number = 1024 * 1024): (c: any, next: () => Promise<void>) => Promise<void> {
  return async (c: any, next: () => Promise<void>) => {
    const contentLength = c.req.header('Content-Length');
    
    if (contentLength && parseInt(contentLength) > maxSizeBytes) {
      return c.json(
        {
          success: false,
          error: `Request too large. Maximum size is ${maxSizeBytes / 1024}KB`,
        },
        413
      );
    }

    await next();
  };
}

// Validate and sanitize input
export function sanitizeInput(input: string): string {
  if (typeof input !== 'string') return '';
  
  return input
    .replace(/[<>]/g, '') // Remove < and >
    .replace(/javascript:/gi, '') // Remove javascript: protocol
    .replace(/on\w+=/gi, '') // Remove event handlers
    .trim()
    .substring(0, 10000); // Max length
}

// Validate phone number
export function validatePhone(phone: string): boolean {
  return /^[0-9]{10,11}$/.test(phone);
}

// Validate email
export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Generate secure API key
export function generateApiKey(): string {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return Array.from(array, byte => byte.toString(16).padStart(2, '0')).join('');
}

// Password hashing using PBKDF2 (Web Crypto)
export async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), { name: 'PBKDF2' }, false, ['deriveBits']);
  const derived = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, keyMaterial, 256);
  const hashArray = Array.from(new Uint8Array(derived));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  const saltHex = Array.from(salt).map(b => b.toString(16).padStart(2, '0')).join('');
  return `${saltHex}$${hashHex}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  try {
    const [saltHex, hashHex] = stored.split('$');
    if (!saltHex || !hashHex) return false;
    const salt = new Uint8Array(saltHex.match(/.{1,2}/g)!.map(h => parseInt(h, 16)));
    const enc = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), { name: 'PBKDF2' }, false, ['deriveBits']);
    const derived = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, keyMaterial, 256);
    const derivedHex = Array.from(new Uint8Array(derived)).map(b => b.toString(16).padStart(2, '0')).join('');
    return derivedHex === hashHex;
  } catch (e) {
    return false;
  }
}

// Simple JWT HS256 sign/verify using Web Crypto
function base64UrlEncode(buffer: Uint8Array) {
  let str = '';
  for (const b of buffer) str += String.fromCharCode(b);
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlEncodeStr(str: string) {
  return btoa(unescape(encodeURIComponent(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecodeToStr(input: string) {
  input = input.replace(/-/g, '+').replace(/_/g, '/');
  while (input.length % 4) input += '=';
  return decodeURIComponent(escape(atob(input)));
}

export async function signJwt(payload: any, secret: string, expiresInSec: number = 3600): Promise<string> {
  const header = { alg: 'HS256', typ: 'JWT' };
  const exp = Math.floor(Date.now() / 1000) + expiresInSec;
  const body = { ...payload, exp };
  const enc = new TextEncoder();
  const data = `${base64UrlEncodeStr(JSON.stringify(header))}.${base64UrlEncodeStr(JSON.stringify(body))}`;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
  return `${data}.${base64UrlEncode(sig)}`;
}

export async function verifyJwt(token: string, secret: string): Promise<any | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, bodyB64, sigB64] = parts;
    const data = `${headerB64}.${bodyB64}`;
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    const sig = Uint8Array.from(atob(sigB64.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const valid = await crypto.subtle.verify('HMAC', key, sig, enc.encode(data));
    if (!valid) return null;
    const bodyStr = base64UrlDecodeToStr(bodyB64);
    const payload = JSON.parse(bodyStr);
    if (payload.exp && Math.floor(Date.now() / 1000) > payload.exp) return null;
    return payload;
  } catch (e) {
    return null;
  }
}

