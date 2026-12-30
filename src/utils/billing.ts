import crypto from 'node:crypto';
import type { BillingCycle, PlanTierId } from './saas';
import type { SubscriptionTier } from './entitlements';

export type SubscriptionStatus =
  | 'free'
  | 'trialing'
  | 'active'
  | 'past_due'
  | 'canceled'
  | 'expired'
  | 'refunded'
  | 'unpaid';

export const GRACE_PERIOD_SECONDS = 3 * 24 * 60 * 60; // 3 days for failed renewal recovery
export const WEBHOOK_TOLERANCE_SECONDS = 5 * 60; // 5-minute replay window
export const REFUND_WINDOW_DAYS = 14;
export const MAX_AUDIT_EVENTS = 100;
export const MAX_PROCESSED_EVENTS = 5000;

export interface BillingPolicyItem {
  id: 'renewal' | 'cancellation' | 'refunds' | 'failed-payments' | 'data-retention' | 'eligibility';
  title: string;
  summary: string;
  detail: string;
}

export const BILLING_POLICIES: readonly BillingPolicyItem[] = [
  {
    id: 'renewal',
    title: 'Clear renewal schedule',
    summary: 'Monthly plans renew every 30 days; annual plans renew once per 12-month term.',
    detail:
      'There are no hidden trial-to-paid traps or countdown discounts. You only enter a paid subscription after completing checkout with the payment processor, and access unlocks only once a verified payment confirmation is received by our server.',
  },
  {
    id: 'cancellation',
    title: 'Cancel anytime in one step',
    summary: 'Keep paid access until the end of your already-paid billing period.',
    detail:
      'Canceling turns off automatic renewal immediately. You retain access to paid workspace features through the exact period-end date shown on your account, after which your plan transitions cleanly to Free Preview with no further charges.',
  },
  {
    id: 'refunds',
    title: `${REFUND_WINDOW_DAYS}-day first-charge refund policy`,
    summary: `Request a full refund within ${REFUND_WINDOW_DAYS} days of your initial paid charge.`,
    detail:
      'If Meridian does not fit your workflow during your first 14 days on a paid plan, we refund the charge in full. Refunds issued by the payment processor immediately revoke paid entitlements on the server once the refund webhook is verified. Renewal charges outside the initial window are reviewed case by case.',
  },
  {
    id: 'failed-payments',
    title: 'Failed payments & expired terms',
    summary: `Short 3-day grace window for failed renewals, then automatic downgrade to Free Preview.`,
    detail:
      'When a renewal charge fails (past_due), you keep temporary read/work access for up to 3 days while updating your payment method. If payment is still unresolved after the grace window or your billing period expires without renewal, paid entitlements automatically turn off server-side.',
  },
  {
    id: 'data-retention',
    title: 'Your research stays yours on downgrade',
    summary: 'Cancellation, expiration, or refund never deletes your saved workspace records.',
    detail:
      'Even after returning to Free Preview, you can still view account protection settings, export your full workspace archive as JSON or Markdown, or permanently delete your account whenever you choose.',
  },
  {
    id: 'eligibility',
    title: 'Age, identity & guardian requirements',
    summary: 'Involve a parent or guardian for commercial accounts and follow provider eligibility rules.',
    detail:
      'For accounts involving payment processing, contracts, customer money, business registration, or commercial ownership, the account holder must meet the relevant provider’s age and identity eligibility requirements or be directly overseen by a parent or legal guardian. Never bypass or work around age or identity checks.',
  },
];

export const COMMERCIAL_ELIGIBILITY_ERROR =
  'Confirm that the account holder meets the provider’s age and identity requirements, or that a parent or legal guardian is directly overseeing payments, contracts, customer money, business registration, or commercial ownership.';

/**
 * Strictly requires an explicit boolean confirmation before creating any payment checkout session.
 * Never bypasses age, identity, or guardian eligibility rules.
 */
export function validateCommercialEligibilityAck(
  confirmed: unknown
): { ok: true } | { ok: false; error: string } {
  if (confirmed === true) return { ok: true };
  return { ok: false, error: COMMERCIAL_ELIGIBILITY_ERROR };
}

export interface SubscriptionRecord {
  uid: string;
  tier: SubscriptionTier;
  status: SubscriptionStatus;
  billingCycle: BillingCycle;
  seatCount: number;
  provider: 'none' | 'stripe';
  providerCustomerId?: string;
  providerSubscriptionId?: string;
  providerPriceId?: string;
  currentPeriodStart?: number; // unix seconds
  currentPeriodEnd?: number; // unix seconds
  gracePeriodEnd?: number; // unix seconds
  cancelAtPeriodEnd: boolean;
  canceledAt?: number; // unix seconds
  refundedAt?: number; // unix seconds
  firstPaidAt?: number; // unix seconds
  failureReason?: string;
  lastWebhookEventId?: string;
  lastEventCreatedAt?: number; // unix seconds for out-of-order protection
  updatedAt: number; // unix seconds
}

export interface BillingAuditEvent {
  eventId: string;
  type: string;
  uid?: string;
  outcome: 'applied' | 'duplicate' | 'ignored-stale' | 'ignored-unmapped' | 'rejected' | 'user-canceled';
  summary: string;
  occurredAt: number; // unix seconds
}

export interface ResolvedEntitlement {
  uid: string;
  effectiveTier: SubscriptionTier;
  recordedTier: SubscriptionTier;
  status: SubscriptionStatus;
  rawStatus: SubscriptionStatus;
  hasActivePaidAccess: boolean;
  actionRequired: boolean;
  inGracePeriod: boolean;
  cancelAtPeriodEnd: boolean;
  billingCycle: BillingCycle;
  seatCount: number;
  currentPeriodEnd: number | null;
  gracePeriodEnd: number | null;
  refundEligibleUntil: number | null;
  failureReason: string | null;
  statusMessage: string;
  lastWebhookEventId: string | null;
  checkedAt: number;
  source: 'server-verified';
}

export function createFreeSubscriptionRecord(uid: string, nowSec = Math.floor(Date.now() / 1000)): SubscriptionRecord {
  return {
    uid,
    tier: 'free',
    status: 'free',
    billingCycle: 'monthly',
    seatCount: 1,
    provider: 'none',
    cancelAtPeriodEnd: false,
    updatedAt: nowSec,
  };
}

/**
 * Pure, server-authoritative entitlement resolver.
 * Never trusts frontend messages or URL parameters.
 * Automatically degrades expired terms, expired grace windows, refunded, unpaid, and ended cancellations to 'free'.
 */
export function resolveEntitlement(
  record: SubscriptionRecord | null | undefined,
  uid: string,
  nowSec = Math.floor(Date.now() / 1000)
): ResolvedEntitlement {
  if (!record || record.uid !== uid || record.tier === 'free' || record.status === 'free') {
    return {
      uid,
      effectiveTier: 'free',
      recordedTier: 'free',
      status: 'free',
      rawStatus: record?.status ?? 'free',
      hasActivePaidAccess: false,
      actionRequired: false,
      inGracePeriod: false,
      cancelAtPeriodEnd: false,
      billingCycle: record?.billingCycle ?? 'monthly',
      seatCount: record?.seatCount ?? 1,
      currentPeriodEnd: null,
      gracePeriodEnd: null,
      refundEligibleUntil: null,
      failureReason: null,
      statusMessage: 'Free Preview is active. Paid features unlock only after verified payment confirmation.',
      lastWebhookEventId: record?.lastWebhookEventId ?? null,
      checkedAt: nowSec,
      source: 'server-verified',
    };
  }

  const periodEnd = typeof record.currentPeriodEnd === 'number' ? record.currentPeriodEnd : null;
  const graceEnd = typeof record.gracePeriodEnd === 'number' ? record.gracePeriodEnd : null;
  const refundEligibleUntil =
    typeof record.firstPaidAt === 'number'
      ? record.firstPaidAt + REFUND_WINDOW_DAYS * 86_400
      : null;

  // Immediate revocation states
  if (record.status === 'refunded') {
    return {
      uid,
      effectiveTier: 'free',
      recordedTier: record.tier,
      status: 'refunded',
      rawStatus: record.status,
      hasActivePaidAccess: false,
      actionRequired: false,
      inGracePeriod: false,
      cancelAtPeriodEnd: false,
      billingCycle: record.billingCycle,
      seatCount: record.seatCount,
      currentPeriodEnd: periodEnd,
      gracePeriodEnd: null,
      refundEligibleUntil: null,
      failureReason: record.failureReason ?? 'Payment was refunded.',
      statusMessage: 'Your payment was refunded and paid access has ended. Your saved records remain intact.',
      lastWebhookEventId: record.lastWebhookEventId ?? null,
      checkedAt: nowSec,
      source: 'server-verified',
    };
  }

  if (record.status === 'unpaid') {
    return {
      uid,
      effectiveTier: 'free',
      recordedTier: record.tier,
      status: 'unpaid',
      rawStatus: record.status,
      hasActivePaidAccess: false,
      actionRequired: true,
      inGracePeriod: false,
      cancelAtPeriodEnd: record.cancelAtPeriodEnd,
      billingCycle: record.billingCycle,
      seatCount: record.seatCount,
      currentPeriodEnd: periodEnd,
      gracePeriodEnd: null,
      refundEligibleUntil,
      failureReason: record.failureReason ?? 'Payment could not be completed.',
      statusMessage: 'Payment failed and is unpaid. Paid features are paused until billing is resolved.',
      lastWebhookEventId: record.lastWebhookEventId ?? null,
      checkedAt: nowSec,
      source: 'server-verified',
    };
  }

  // Failed renewal with bounded grace window
  if (record.status === 'past_due') {
    const inGrace = graceEnd !== null && graceEnd > nowSec;
    return {
      uid,
      effectiveTier: inGrace ? record.tier : 'free',
      recordedTier: record.tier,
      status: inGrace ? 'past_due' : 'expired',
      rawStatus: record.status,
      hasActivePaidAccess: inGrace,
      actionRequired: true,
      inGracePeriod: inGrace,
      cancelAtPeriodEnd: record.cancelAtPeriodEnd,
      billingCycle: record.billingCycle,
      seatCount: record.seatCount,
      currentPeriodEnd: periodEnd,
      gracePeriodEnd: graceEnd,
      refundEligibleUntil,
      failureReason: record.failureReason ?? 'Your last renewal payment failed.',
      statusMessage: inGrace
        ? 'Renewal payment failed. Temporary grace access is active while you update your payment method.'
        : 'Renewal payment remained unresolved after the 3-day grace window. Paid access has paused.',
      lastWebhookEventId: record.lastWebhookEventId ?? null,
      checkedAt: nowSec,
      source: 'server-verified',
    };
  }

  // Explicitly canceled subscription
  if (record.status === 'canceled') {
    const stillInPaidPeriod =
      record.cancelAtPeriodEnd && periodEnd !== null && periodEnd > nowSec;
    return {
      uid,
      effectiveTier: stillInPaidPeriod ? record.tier : 'free',
      recordedTier: record.tier,
      status: stillInPaidPeriod ? 'canceled' : 'expired',
      rawStatus: record.status,
      hasActivePaidAccess: stillInPaidPeriod,
      actionRequired: false,
      inGracePeriod: false,
      cancelAtPeriodEnd: record.cancelAtPeriodEnd,
      billingCycle: record.billingCycle,
      seatCount: record.seatCount,
      currentPeriodEnd: periodEnd,
      gracePeriodEnd: null,
      refundEligibleUntil,
      failureReason: null,
      statusMessage: stillInPaidPeriod
        ? 'Subscription canceled. Paid access stays active through the end of your current paid term.'
        : 'Your canceled subscription term has ended. You are now on Free Preview.',
      lastWebhookEventId: record.lastWebhookEventId ?? null,
      checkedAt: nowSec,
      source: 'server-verified',
    };
  }

  // Expired explicitly
  if (record.status === 'expired') {
    return {
      uid,
      effectiveTier: 'free',
      recordedTier: record.tier,
      status: 'expired',
      rawStatus: record.status,
      hasActivePaidAccess: false,
      actionRequired: true,
      inGracePeriod: false,
      cancelAtPeriodEnd: false,
      billingCycle: record.billingCycle,
      seatCount: record.seatCount,
      currentPeriodEnd: periodEnd,
      gracePeriodEnd: null,
      refundEligibleUntil,
      failureReason: record.failureReason ?? 'Billing period ended without renewal.',
      statusMessage: 'Your paid term has expired. You are currently on Free Preview.',
      lastWebhookEventId: record.lastWebhookEventId ?? null,
      checkedAt: nowSec,
      source: 'server-verified',
    };
  }

  // Active / Trialing: strictly verify currentPeriodEnd has not elapsed
  if (periodEnd === null || periodEnd <= nowSec) {
    return {
      uid,
      effectiveTier: 'free',
      recordedTier: record.tier,
      status: 'expired',
      rawStatus: record.status,
      hasActivePaidAccess: false,
      actionRequired: true,
      inGracePeriod: false,
      cancelAtPeriodEnd: record.cancelAtPeriodEnd,
      billingCycle: record.billingCycle,
      seatCount: record.seatCount,
      currentPeriodEnd: periodEnd,
      gracePeriodEnd: null,
      refundEligibleUntil,
      failureReason: 'Subscription term ended without a verified renewal event.',
      statusMessage: 'Your subscription period expired without a verified renewal. Returned to Free Preview.',
      lastWebhookEventId: record.lastWebhookEventId ?? null,
      checkedAt: nowSec,
      source: 'server-verified',
    };
  }

  return {
    uid,
    effectiveTier: record.tier,
    recordedTier: record.tier,
    status: record.status,
    rawStatus: record.status,
    hasActivePaidAccess: true,
    actionRequired: false,
    inGracePeriod: false,
    cancelAtPeriodEnd: record.cancelAtPeriodEnd,
    billingCycle: record.billingCycle,
    seatCount: record.seatCount,
    currentPeriodEnd: periodEnd,
    gracePeriodEnd: null,
    refundEligibleUntil,
    failureReason: null,
    statusMessage: record.cancelAtPeriodEnd
      ? 'Active until the end of the paid period (auto-renewal is turned off).'
      : record.status === 'trialing'
        ? 'Verified trial period is active.'
        : 'Verified subscription is active and renews automatically unless canceled.',
    lastWebhookEventId: record.lastWebhookEventId ?? null,
    checkedAt: nowSec,
    source: 'server-verified',
  };
}

/**
 * Verifies Stripe-format `Stripe-Signature: t=...,v1=...` webhook signatures using HMAC-SHA256
 * with constant-time comparison and a strict timestamp replay window.
 */
export function verifyWebhookSignature(input: {
  rawBody: Buffer | string;
  signatureHeader: string | undefined;
  secret: string;
  nowSec?: number;
  toleranceSec?: number;
}): { ok: true; timestamp: number } | { ok: false; error: string } {
  const { rawBody, signatureHeader, secret } = input;
  const nowSec = input.nowSec ?? Math.floor(Date.now() / 1000);
  const toleranceSec = input.toleranceSec ?? WEBHOOK_TOLERANCE_SECONDS;

  if (!secret || secret.trim().length < 8) {
    return { ok: false, error: 'Webhook signing secret is not configured.' };
  }
  if (!signatureHeader || typeof signatureHeader !== 'string') {
    return { ok: false, error: 'Missing webhook signature header.' };
  }

  const parts = signatureHeader.split(',').map((p) => p.trim());
  let timestampStr = '';
  const signatures: string[] = [];
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const value = part.slice(eqIdx + 1).trim();
    if (key === 't') timestampStr = value;
    if (key === 'v1' && /^[0-9a-fA-F]{64}$/.test(value)) {
      signatures.push(value.toLowerCase());
    }
  }

  if (!/^\d{9,12}$/.test(timestampStr) || signatures.length === 0) {
    return { ok: false, error: 'Malformed webhook signature header.' };
  }

  const timestamp = Number(timestampStr);
  if (!Number.isFinite(timestamp) || Math.abs(nowSec - timestamp) > toleranceSec) {
    return { ok: false, error: 'Webhook timestamp is outside the allowed tolerance window.' };
  }

  const payloadBuf = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody, 'utf8');
  const signedPayload = Buffer.concat([Buffer.from(`${timestampStr}.`, 'utf8'), payloadBuf]);
  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(signedPayload)
    .digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');

  for (const candidateHex of signatures) {
    const candidateBuf = Buffer.from(candidateHex, 'hex');
    if (candidateBuf.length === expectedBuf.length && crypto.timingSafeEqual(candidateBuf, expectedBuf)) {
      return { ok: true, timestamp };
    }
  }

  return { ok: false, error: 'Webhook signature verification failed.' };
}

/**
 * Generates a valid Stripe-format signature header for deterministic testing and integration checks.
 */
export function buildWebhookSignatureHeader(
  rawBody: Buffer | string,
  secret: string,
  timestampSec: number
): string {
  const payloadBuf = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody, 'utf8');
  const signedPayload = Buffer.concat([Buffer.from(`${timestampSec}.`, 'utf8'), payloadBuf]);
  const sig = crypto.createHmac('sha256', secret).update(signedPayload).digest('hex');
  return `t=${timestampSec},v1=${sig}`;
}

export interface PriceMapping {
  tier: PlanTierId;
  billingCycle: BillingCycle;
}

export interface ParsedWebhookEvent {
  id: string;
  type: string;
  created: number; // unix seconds
  dataObject: Record<string, unknown>;
}

export function parseWebhookEventPayload(raw: unknown): { ok: true; event: ParsedWebhookEvent } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Webhook payload must be a JSON object.' };
  }
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  const type = typeof obj.type === 'string' ? obj.type.trim() : '';
  const created = typeof obj.created === 'number' && Number.isFinite(obj.created) ? Math.floor(obj.created) : NaN;
  const data = obj.data && typeof obj.data === 'object' ? (obj.data as Record<string, unknown>) : null;
  const dataObject =
    data && data.object && typeof data.object === 'object' && !Array.isArray(data.object)
      ? (data.object as Record<string, unknown>)
      : null;

  if (!id || id.length > 160 || !/^[a-zA-Z0-9_\-]+$/.test(id)) {
    return { ok: false, error: 'Webhook event is missing a valid event id.' };
  }
  if (!type || type.length > 120) {
    return { ok: false, error: 'Webhook event is missing a valid event type.' };
  }
  if (!Number.isFinite(created) || created <= 0) {
    return { ok: false, error: 'Webhook event is missing a valid creation timestamp.' };
  }
  if (!dataObject) {
    return { ok: false, error: 'Webhook event is missing data.object.' };
  }

  return { ok: true, event: { id, type, created, dataObject } };
}

function safeUid(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const clean = val.trim();
  if (!clean || clean.length > 128 || !/^[a-zA-Z0-9_\-]+$/.test(clean)) return null;
  return clean;
}

function safeStr(val: unknown, maxLen = 128): string | undefined {
  if (typeof val !== 'string') return undefined;
  const clean = val.trim();
  return clean ? clean.slice(0, maxLen) : undefined;
}

function safePosInt(val: unknown): number | undefined {
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return undefined;
  return Math.floor(val);
}

function mapStripeStatus(raw: unknown): SubscriptionStatus {
  switch (raw) {
    case 'active':
      return 'active';
    case 'trialing':
      return 'trialing';
    case 'past_due':
      return 'past_due';
    case 'canceled':
      return 'canceled';
    case 'unpaid':
    case 'incomplete_expired':
      return 'unpaid';
    default:
      return 'expired';
  }
}

export interface BillingStateSnapshot {
  subscriptions: Record<string, SubscriptionRecord>;
  customerToUid: Record<string, string>;
  processedEvents: Record<string, number>; // eventId -> processedAtSec
  auditEvents: BillingAuditEvent[];
}

export function createEmptyBillingState(): BillingStateSnapshot {
  return {
    subscriptions: {},
    customerToUid: {},
    processedEvents: {},
    auditEvents: [],
  };
}

function appendAudit(state: BillingStateSnapshot, entry: BillingAuditEvent): void {
  state.auditEvents = [entry, ...state.auditEvents].slice(0, MAX_AUDIT_EVENTS);
}

function pruneProcessedEvents(state: BillingStateSnapshot): void {
  const entries = Object.entries(state.processedEvents);
  if (entries.length <= MAX_PROCESSED_EVENTS) return;
  entries.sort((a, b) => b[1] - a[1]);
  state.processedEvents = Object.fromEntries(entries.slice(0, MAX_PROCESSED_EVENTS));
}

function resolvePriceFromSubscriptionObj(
  obj: Record<string, unknown>,
  priceMap: Readonly<Record<string, PriceMapping>>
): { priceId?: string; mapping?: PriceMapping; seats: number } {
  let priceId: string | undefined;
  let seats = 1;

  const items = obj.items as { data?: Array<Record<string, unknown>> } | undefined;
  if (items && Array.isArray(items.data) && items.data.length > 0) {
    const first = items.data[0];
    const priceObj = first.price as Record<string, unknown> | undefined;
    priceId = safeStr(priceObj?.id, 128);
    const qty = safePosInt(first.quantity);
    if (qty) seats = Math.min(5000, qty);
  }
  if (!priceId) {
    priceId = safeStr(obj.price_id, 128);
  }
  const mapping = priceId && Object.prototype.hasOwnProperty.call(priceMap, priceId)
    ? priceMap[priceId]
    : undefined;
  return { priceId, mapping, seats };
}

function findUidForWebhookObject(
  state: BillingStateSnapshot,
  obj: Record<string, unknown>
): string | null {
  const metadata = obj.metadata && typeof obj.metadata === 'object' ? (obj.metadata as Record<string, unknown>) : null;
  const direct =
    safeUid(obj.client_reference_id) ??
    safeUid(metadata?.firebase_uid) ??
    safeUid(metadata?.uid);
  if (direct) return direct;

  const customerId = safeStr(obj.customer, 128);
  if (customerId && Object.prototype.hasOwnProperty.call(state.customerToUid, customerId)) {
    return state.customerToUid[customerId];
  }

  const subId = safeStr(obj.subscription, 128) ?? safeStr(obj.id, 128);
  if (subId) {
    for (const [uid, rec] of Object.entries(state.subscriptions)) {
      if (rec.providerSubscriptionId === subId) return uid;
    }
  }
  return null;
}

export interface ProcessWebhookResult {
  outcome: 'applied' | 'duplicate' | 'ignored-stale' | 'ignored-unmapped';
  uid?: string;
  eventType: string;
  message: string;
  entitlement?: ResolvedEntitlement;
}

/**
 * Applies a cryptographically verified webhook event to the server billing state.
 * Enforces:
 * 1. Idempotency / duplicate-event protection (by event.id)
 * 2. Out-of-order stale-event protection (by event.created)
 * 3. Server-side price-ID allowlist (never trusts client-submitted plan names or amounts)
 */
export function applyVerifiedWebhookEvent(
  state: BillingStateSnapshot,
  event: ParsedWebhookEvent,
  priceMap: Readonly<Record<string, PriceMapping>>,
  nowSec = Math.floor(Date.now() / 1000)
): ProcessWebhookResult {
  // 1. Duplicate event protection
  if (Object.prototype.hasOwnProperty.call(state.processedEvents, event.id)) {
    appendAudit(state, {
      eventId: event.id,
      type: event.type,
      outcome: 'duplicate',
      summary: `Duplicate delivery of ${event.type} ignored safely.`,
      occurredAt: nowSec,
    });
    return {
      outcome: 'duplicate',
      eventType: event.type,
      message: 'Duplicate webhook event ignored safely.',
    };
  }

  const obj = event.dataObject;
  const uid = findUidForWebhookObject(state, obj);

  if (!uid) {
    state.processedEvents[event.id] = nowSec;
    pruneProcessedEvents(state);
    appendAudit(state, {
      eventId: event.id,
      type: event.type,
      outcome: 'rejected',
      summary: `No matching account found for ${event.type}.`,
      occurredAt: nowSec,
    });
    return {
      outcome: 'ignored-unmapped',
      eventType: event.type,
      message: 'Event recorded but no linked user account was found.',
    };
  }

  const existing = state.subscriptions[uid] ?? createFreeSubscriptionRecord(uid, nowSec);

  // 2. Out-of-order event protection
  if (
    typeof existing.lastEventCreatedAt === 'number' &&
    event.created < existing.lastEventCreatedAt
  ) {
    state.processedEvents[event.id] = nowSec;
    pruneProcessedEvents(state);
    appendAudit(state, {
      eventId: event.id,
      type: event.type,
      uid,
      outcome: 'ignored-stale',
      summary: `Older ${event.type} event ignored (newer state already applied).`,
      occurredAt: nowSec,
    });
    return {
      outcome: 'ignored-stale',
      uid,
      eventType: event.type,
      message: 'Stale out-of-order event ignored.',
      entitlement: resolveEntitlement(existing, uid, nowSec),
    };
  }

  const customerId = safeStr(obj.customer, 128);
  if (customerId) {
    state.customerToUid[customerId] = uid;
  }

  const next: SubscriptionRecord = {
    ...existing,
    uid,
    provider: 'stripe',
    providerCustomerId: customerId ?? existing.providerCustomerId,
    lastWebhookEventId: event.id,
    lastEventCreatedAt: event.created,
    updatedAt: nowSec,
  };

  let summary = `Processed ${event.type}.`;

  switch (event.type) {
    case 'checkout.session.completed': {
      const paymentStatus = safeStr(obj.payment_status, 40);
      if (paymentStatus !== 'paid' && paymentStatus !== 'no_payment_required') {
        state.processedEvents[event.id] = nowSec;
        pruneProcessedEvents(state);
        appendAudit(state, {
          eventId: event.id,
          type: event.type,
          uid,
          outcome: 'rejected',
          summary: `Checkout completed with payment_status="${paymentStatus ?? 'unknown'}" — not unlocked.`,
          occurredAt: nowSec,
        });
        return {
          outcome: 'ignored-unmapped',
          uid,
          eventType: event.type,
          message: 'Checkout session is not paid yet — no entitlement unlocked.',
          entitlement: resolveEntitlement(existing, uid, nowSec),
        };
      }

      const subId = safeStr(obj.subscription, 128);
      const { priceId, mapping, seats } = resolvePriceFromSubscriptionObj(obj, priceMap);
      if (!priceId) {
        // Real Stripe checkout.session.completed payloads omit line items by default;
        // persist customer/subscription linkage and wait for customer.subscription.* to activate tier.
        if (subId) next.providerSubscriptionId = subId;
        state.subscriptions[uid] = next;
        state.processedEvents[event.id] = nowSec;
        pruneProcessedEvents(state);
        appendAudit(state, {
          eventId: event.id,
          type: event.type,
          uid,
          outcome: 'ignored-unmapped',
          summary: 'Checkout session paid; awaiting mapped subscription event to activate tier.',
          occurredAt: nowSec,
        });
        return {
          outcome: 'ignored-unmapped',
          uid,
          eventType: event.type,
          message: 'Checkout session paid; awaiting mapped customer.subscription event.',
          entitlement: resolveEntitlement(existing, uid, nowSec),
        };
      }
      if (!mapping) {
        state.processedEvents[event.id] = nowSec;
        pruneProcessedEvents(state);
        appendAudit(state, {
          eventId: event.id,
          type: event.type,
          uid,
          outcome: 'rejected',
          summary: `Unrecognized server price ID on checkout.session.completed — unlock blocked.`,
          occurredAt: nowSec,
        });
        return {
          outcome: 'ignored-unmapped',
          uid,
          eventType: event.type,
          message: 'Unrecognized server price ID — no entitlement unlocked.',
          entitlement: resolveEntitlement(existing, uid, nowSec),
        };
      }

      const periodDuration = mapping.billingCycle === 'annual' ? 365 * 86_400 : 30 * 86_400;
      const periodEnd = safePosInt(obj.current_period_end) ?? event.created + periodDuration;
      next.tier = mapping.tier;
      next.billingCycle = mapping.billingCycle;
      next.seatCount = seats;
      next.status = 'active';
      next.providerPriceId = priceId;
      next.providerSubscriptionId = subId ?? next.providerSubscriptionId;
      next.currentPeriodStart = event.created;
      next.currentPeriodEnd = periodEnd;
      next.gracePeriodEnd = undefined;
      next.cancelAtPeriodEnd = false;
      next.failureReason = undefined;
      if (!next.firstPaidAt) next.firstPaidAt = event.created;
      summary = `Verified payment activated ${mapping.tier} (${mapping.billingCycle}).`;
      break;
    }

    case 'customer.subscription.created':
    case 'customer.subscription.updated': {
      const subId = safeStr(obj.id, 128);
      const { priceId, mapping, seats } = resolvePriceFromSubscriptionObj(obj, priceMap);
      const mappedStatus = mapStripeStatus(obj.status);
      const periodStart = safePosInt(obj.current_period_start);
      const periodEnd = safePosInt(obj.current_period_end);
      const cancelAtPeriodEnd = obj.cancel_at_period_end === true;

      if (
        existing.status === 'refunded' &&
        (mappedStatus === 'active' || mappedStatus === 'trialing')
      ) {
        state.processedEvents[event.id] = nowSec;
        pruneProcessedEvents(state);
        appendAudit(state, {
          eventId: event.id,
          type: event.type,
          uid,
          outcome: 'ignored-stale',
          summary: 'Subscription update ignored because payment was previously refunded.',
          occurredAt: nowSec,
        });
        return {
          outcome: 'ignored-stale',
          uid,
          eventType: event.type,
          message: 'Refunded subscription cannot be reactivated by a subscription update.',
          entitlement: resolveEntitlement(existing, uid, nowSec),
        };
      }
      if (mapping) {
        next.tier = mapping.tier;
        next.billingCycle = mapping.billingCycle;
        next.providerPriceId = priceId;
      } else if (existing.tier === 'free') {
        // Do not grant a paid tier without a known server-mapped price ID
        next.tier = 'free';
      }
      next.seatCount = seats || next.seatCount;
      next.providerSubscriptionId = subId ?? next.providerSubscriptionId;
      next.status = next.tier === 'free' ? 'free' : mappedStatus;
      next.currentPeriodStart = periodStart ?? next.currentPeriodStart;
      next.currentPeriodEnd = periodEnd ?? next.currentPeriodEnd;
      next.cancelAtPeriodEnd = cancelAtPeriodEnd;
      if (mappedStatus === 'active' || mappedStatus === 'trialing') {
        next.gracePeriodEnd = undefined;
        next.failureReason = undefined;
        if (!next.firstPaidAt && mappedStatus === 'active') next.firstPaidAt = event.created;
      } else if (mappedStatus === 'past_due') {
        next.gracePeriodEnd = next.gracePeriodEnd ?? event.created + GRACE_PERIOD_SECONDS;
        next.failureReason = 'Renewal payment failed. Please update your payment method.';
      }
      summary = cancelAtPeriodEnd
        ? `Subscription set to cancel at period end.`
        : `Subscription status updated to ${next.status}.`;
      break;
    }

    case 'customer.subscription.deleted': {
      next.status = 'canceled';
      next.cancelAtPeriodEnd = false;
      next.canceledAt = event.created;
      next.currentPeriodEnd = Math.min(next.currentPeriodEnd ?? event.created, event.created);
      next.gracePeriodEnd = undefined;
      summary = 'Subscription ended; account downgraded to Free Preview.';
      break;
    }

    case 'invoice.payment_succeeded': {
      const periodEnd = safePosInt(obj.period_end) ?? (
        next.billingCycle === 'annual' ? event.created + 365 * 86_400 : event.created + 30 * 86_400
      );
      if (next.tier !== 'free') {
        next.status = 'active';
        next.currentPeriodEnd = Math.max(next.currentPeriodEnd ?? 0, periodEnd);
        next.gracePeriodEnd = undefined;
        next.failureReason = undefined;
        if (!next.firstPaidAt) next.firstPaidAt = event.created;
        summary = 'Renewal payment verified and billing period extended.';
      } else {
        summary = 'Payment received; awaiting mapped subscription price event.';
      }
      break;
    }

    case 'invoice.payment_failed': {
      const rawErr = obj.last_payment_error;
      const errMessage =
        rawErr && typeof rawErr === 'object' && 'message' in rawErr
          ? safeStr((rawErr as { message?: unknown }).message, 200)
          : safeStr(rawErr, 200);
      const attemptReason =
        errMessage ??
        safeStr(obj.charge_failure_message, 200) ??
        'Your card or bank declined the renewal charge.';
      if (next.tier !== 'free') {
        next.status = 'past_due';
        next.gracePeriodEnd = event.created + GRACE_PERIOD_SECONDS;
        next.failureReason = attemptReason;
      }
      summary = 'Renewal payment failed; 3-day grace window activated.';
      break;
    }

    case 'charge.refunded':
    case 'charge.dispute.created': {
      next.status = 'refunded';
      next.refundedAt = event.created;
      next.cancelAtPeriodEnd = false;
      next.gracePeriodEnd = undefined;
      next.failureReason =
        event.type === 'charge.refunded'
          ? 'Payment refunded via processor.'
          : 'Payment disputed — paid access paused pending resolution.';
      summary =
        event.type === 'charge.refunded'
          ? 'Refund verified; paid entitlement revoked immediately.'
          : 'Dispute received; paid entitlement paused immediately.';
      break;
    }

    default: {
      state.processedEvents[event.id] = nowSec;
      pruneProcessedEvents(state);
      appendAudit(state, {
        eventId: event.id,
        type: event.type,
        uid,
        outcome: 'ignored-unmapped',
        summary: `Unhandled event type ${event.type} acknowledged.`,
        occurredAt: nowSec,
      });
      return {
        outcome: 'ignored-unmapped',
        uid,
        eventType: event.type,
        message: 'Event acknowledged without entitlement change.',
        entitlement: resolveEntitlement(existing, uid, nowSec),
      };
    }
  }

  state.subscriptions[uid] = next;
  state.processedEvents[event.id] = nowSec;
  pruneProcessedEvents(state);
  const entitlement = resolveEntitlement(next, uid, nowSec);
  appendAudit(state, {
    eventId: event.id,
    type: event.type,
    uid,
    outcome: 'applied',
    summary,
    occurredAt: nowSec,
  });

  return {
    outcome: 'applied',
    uid,
    eventType: event.type,
    message: summary,
    entitlement,
  };
}

/**
 * Signs an entitlement snapshot with HMAC-SHA256 so integrity can be verified server-side.
 */
export function signEntitlementSnapshot(entitlement: ResolvedEntitlement, secret: string): string {
  const canonical = JSON.stringify({
    uid: entitlement.uid,
    effectiveTier: entitlement.effectiveTier,
    status: entitlement.status,
    hasActivePaidAccess: entitlement.hasActivePaidAccess,
    currentPeriodEnd: entitlement.currentPeriodEnd,
    checkedAt: entitlement.checkedAt,
  });
  return crypto.createHmac('sha256', secret).update(canonical).digest('hex');
}

export function verifyEntitlementSnapshotSignature(
  entitlement: ResolvedEntitlement,
  signatureHex: string,
  secret: string
): boolean {
  if (!/^[0-9a-fA-F]{64}$/.test(signatureHex)) return false;
  const expected = Buffer.from(signEntitlementSnapshot(entitlement, secret), 'hex');
  const provided = Buffer.from(signatureHex, 'hex');
  return expected.length === provided.length && crypto.timingSafeEqual(expected, provided);
}

/**
 * Formats unix seconds cleanly into a readable UTC date string.
 */
export function formatBillingDate(unixSec: number | null | undefined): string | null {
  if (typeof unixSec !== 'number' || !Number.isFinite(unixSec) || unixSec <= 0) return null;
  return new Date(unixSec * 1000).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
