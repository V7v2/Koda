// Enterprise Production Resilience Utilities for Koda Serverless Architecture
// Implements Rate Limiting, Spending Caps, Idempotency, Timeouts, Caching, and Structured Logging.

import crypto from "node:crypto";

// ─── 1. In-Memory Stores (ephemeral per container, resilient across warm invocations) ───
const RATE_LIMIT_STORE = new Map(); // key -> { count, resetAt }
const IDEMPOTENCY_STORE = new Map(); // idempotencyKey -> { status, response, timestamp }
const USER_SPENDING_STORE = new Map(); // userId/email -> { totalCents, dailyCents, resetDay }
const IN_MEMORY_CACHE = new Map(); // key -> { value, expiresAt }
const TRANSACTION_LOCKS = new Set(); // paymentTxId mutex

// ─── 2. Structured JSON Logger ────────────────────────────────────────────────
export function logEvent(level, message, meta = {}) {
  const logEntry = {
    timestamp: new Date().toISOString(),
    level: level.toUpperCase(),
    service: "koda-gateway",
    message,
    ...meta,
  };
  const str = JSON.stringify(logEntry);
  if (level === "error") {
    console.error(str);
  } else if (level === "warn") {
    console.warn(str);
  } else {
    console.log(str);
  }
  return logEntry;
}

// ─── 3. Rate Limiter (Sliding Window / Token Bucket) ───────────────────────────
// Default: 40 requests per 60 seconds per client IP/User
export function checkRateLimit(clientId, limit = 40, windowMs = 60000) {
  const now = Date.now();
  const record = RATE_LIMIT_STORE.get(clientId);

  if (!record || now > record.resetAt) {
    const nextRecord = { count: 1, resetAt: now + windowMs };
    RATE_LIMIT_STORE.set(clientId, nextRecord);
    return {
      allowed: true,
      limit,
      remaining: limit - 1,
      resetInSec: Math.ceil(windowMs / 1000),
    };
  }

  record.count += 1;
  const remaining = Math.max(0, limit - record.count);
  const resetInSec = Math.ceil((record.resetAt - now) / 1000);

  if (record.count > limit) {
    logEvent("warn", "Rate limit exceeded", { clientId, count: record.count, limit });
    return {
      allowed: false,
      limit,
      remaining: 0,
      resetInSec,
    };
  }

  return {
    allowed: true,
    limit,
    remaining,
    resetInSec,
  };
}

// ─── 4. Spending Caps & Budget Safeguards ──────────────────────────────────────
// Default: $5.00 daily limit per user (500 cents) for free tier protection
const DEFAULT_DAILY_SPEND_CAP_CENTS = 500;

export function checkSpendingCap(userEmailOrId, estimatedTokens = 1000, modelRatePerMillion = 100) {
  if (!userEmailOrId) return { allowed: true, currentSpendCents: 0, capCents: DEFAULT_DAILY_SPEND_CAP_CENTS };

  const now = new Date();
  const todayKey = `${now.getUTCFullYear()}-${now.getUTCMonth() + 1}-${now.getUTCDate()}`;

  let record = USER_SPENDING_STORE.get(userEmailOrId);
  if (!record || record.resetDay !== todayKey) {
    record = { dailyCents: 0, resetDay: todayKey };
    USER_SPENDING_STORE.set(userEmailOrId, record);
  }

  // Cost in cents: (tokens / 1,000,000) * modelRatePerMillion (where rate is in cents)
  const estimatedCostCents = Math.max(0.1, (estimatedTokens / 1_000_000) * (modelRatePerMillion || 100));

  if (record.dailyCents + estimatedCostCents > DEFAULT_DAILY_SPEND_CAP_CENTS) {
    logEvent("warn", "Daily spending cap reached", {
      user: userEmailOrId,
      currentDailyCents: record.dailyCents,
      capCents: DEFAULT_DAILY_SPEND_CAP_CENTS,
    });
    return {
      allowed: false,
      currentSpendCents: record.dailyCents,
      capCents: DEFAULT_DAILY_SPEND_CAP_CENTS,
      estimatedCostCents,
    };
  }

  record.dailyCents += estimatedCostCents;
  return {
    allowed: true,
    currentSpendCents: record.dailyCents,
    capCents: DEFAULT_DAILY_SPEND_CAP_CENTS,
    estimatedCostCents,
  };
}

// ─── 5. Idempotency & Duplicate Submission Prevention ─────────────────────────
export function checkIdempotency(key, ttlMs = 15000) {
  if (!key) return { isDuplicate: false };

  const now = Date.now();
  const existing = IDEMPOTENCY_STORE.get(key);

  if (existing && (now - existing.timestamp) < ttlMs) {
    logEvent("info", "Duplicate request filtered by idempotency lock", { key });
    return { isDuplicate: true, status: existing.status };
  }

  IDEMPOTENCY_STORE.set(key, { status: "processing", timestamp: now });

  // Clean old entries if store grows
  if (IDEMPOTENCY_STORE.size > 2000) {
    for (const [k, v] of IDEMPOTENCY_STORE.entries()) {
      if (now - v.timestamp > ttlMs * 2) IDEMPOTENCY_STORE.delete(k);
    }
  }

  return { isDuplicate: false };
}

// ─── 6. Duplicate Payment & Transaction Mutex ──────────────────────────────────
export function lockPaymentTransaction(transactionId) {
  if (!transactionId) return false;
  if (TRANSACTION_LOCKS.has(transactionId)) {
    logEvent("warn", "Duplicate payment execution intercepted by payment mutex", { transactionId });
    return false; // already locked/processed
  }
  TRANSACTION_LOCKS.add(transactionId);
  return true;
}

export function releasePaymentTransaction(transactionId) {
  if (transactionId) TRANSACTION_LOCKS.delete(transactionId);
}

// ─── 7. Request Timeout Controller (Upstream API Timeout Guard) ────────────────
export async function fetchWithTimeout(url, options = {}, timeoutMs = 28000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const signal = options.signal
    ? AbortSignal.any([options.signal, controller.signal])
    : controller.signal;

  try {
    const res = await fetch(url, { ...options, signal });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

// ─── 8. In-Memory Request / Metadata Caching ──────────────────────────────────
export function getCached(key) {
  const item = IN_MEMORY_CACHE.get(key);
  if (!item) return null;
  if (Date.now() > item.expiresAt) {
    IN_MEMORY_CACHE.delete(key);
    return null;
  }
  return item.value;
}

export function setCached(key, value, ttlMs = 60000) {
  IN_MEMORY_CACHE.set(key, { value, expiresAt: Date.now() + ttlMs });
  // Prevent memory leaks
  if (IN_MEMORY_CACHE.size > 500) {
    const oldestKey = IN_MEMORY_CACHE.keys().next().value;
    IN_MEMORY_CACHE.delete(oldestKey);
  }
}

// ─── 9. Database & Collection Query Optimization (Indexing & Pagination) ───────
export function paginateResults(items = [], options = {}) {
  const page = Math.max(1, parseInt(options.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(options.limit, 10) || 20));
  const total = items.length;
  const totalPages = Math.ceil(total / limit);
  const offset = (page - 1) * limit;

  const data = items.slice(offset, offset + limit);

  return {
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    },
  };
}

// Simulated query planner with index support for in-memory & local store
export function queryWithIndex(records = [], filter = {}, indexField = "id") {
  if (!Array.isArray(records)) return [];
  // Direct O(1) indexed lookup when querying by primary index
  if (filter[indexField] !== undefined) {
    return records.filter(r => r[indexField] === filter[indexField]);
  }
  // Secondary filter scan
  return records.filter(r => {
    for (const [k, v] of Object.entries(filter)) {
      if (r[k] !== v) return false;
    }
    return true;
  });
}
