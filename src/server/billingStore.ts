import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  applyVerifiedWebhookEvent,
  createEmptyBillingState,
  createFreeSubscriptionRecord,
  resolveEntitlement,
  type BillingAuditEvent,
  type BillingStateSnapshot,
  type ParsedWebhookEvent,
  type PriceMapping,
  type ProcessWebhookResult,
  type ResolvedEntitlement,
} from '../utils/billing.ts';

const DEFAULT_STORE_PATH = path.resolve(process.cwd(), '.data', 'billing-store.json');

interface PersistedEnvelope {
  version: 1;
  savedAt: number;
  state: BillingStateSnapshot;
  hmac?: string;
}

export class BillingStore {
  private readonly filePath: string;
  private readonly signingSecret: string;
  private state: BillingStateSnapshot;

  constructor(filePath = DEFAULT_STORE_PATH, signingSecret?: string) {
    this.filePath = filePath;
    this.signingSecret =
      signingSecret && signingSecret.trim().length >= 16
        ? signingSecret.trim()
        : crypto.randomBytes(32).toString('hex');
    this.state = this.load();
  }

  private computeMac(state: BillingStateSnapshot): string {
    return crypto
      .createHmac('sha256', this.signingSecret)
      .update(JSON.stringify(state))
      .digest('hex');
  }

  private load(): BillingStateSnapshot {
    try {
      if (!fs.existsSync(this.filePath)) {
        return createEmptyBillingState();
      }
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as PersistedEnvelope;
      if (
        !parsed ||
        parsed.version !== 1 ||
        !parsed.state ||
        typeof parsed.state !== 'object'
      ) {
        return createEmptyBillingState();
      }
      // If a persistent signing secret is configured, verify integrity of stored billing state
      if (
        typeof process.env.ENTITLEMENT_SIGNING_SECRET === 'string' &&
        process.env.ENTITLEMENT_SIGNING_SECRET.trim().length >= 16 &&
        parsed.hmac
      ) {
        const expected = Buffer.from(this.computeMac(parsed.state), 'hex');
        const actual = Buffer.from(String(parsed.hmac), 'hex');
        if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
          console.error('Billing store integrity mismatch — defaulting safely to empty free state.');
          return createEmptyBillingState();
        }
      }
      return {
        subscriptions: parsed.state.subscriptions ?? {},
        customerToUid: parsed.state.customerToUid ?? {},
        processedEvents: parsed.state.processedEvents ?? {},
        auditEvents: Array.isArray(parsed.state.auditEvents) ? parsed.state.auditEvents : [],
      };
    } catch (err) {
      console.warn('Could not load billing store; starting fresh:', err instanceof Error ? err.message : err);
      return createEmptyBillingState();
    }
  }

  private persist(): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
    const envelope: PersistedEnvelope = {
      version: 1,
      savedAt: Math.floor(Date.now() / 1000),
      state: this.state,
      hmac: this.computeMac(this.state),
    };
    const tmpPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(envelope, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, this.filePath);
  }

  getEntitlement(uid: string, nowSec = Math.floor(Date.now() / 1000)): ResolvedEntitlement {
    return resolveEntitlement(this.state.subscriptions[uid], uid, nowSec);
  }

  getUserAuditEvents(uid: string, limit = 10): BillingAuditEvent[] {
    return this.state.auditEvents
      .filter((e) => e.uid === uid)
      .slice(0, Math.max(1, Math.min(50, limit)));
  }

  processWebhook(
    event: ParsedWebhookEvent,
    priceMap: Readonly<Record<string, PriceMapping>>,
    nowSec = Math.floor(Date.now() / 1000)
  ): ProcessWebhookResult {
    const result = applyVerifiedWebhookEvent(this.state, event, priceMap, nowSec);
    this.persist();
    return result;
  }

  recordRejectedWebhook(eventId: string, type: string, summary: string, nowSec = Math.floor(Date.now() / 1000)): void {
    this.state.auditEvents = [
      {
        eventId: eventId.slice(0, 120),
        type: type.slice(0, 80),
        outcome: 'rejected' as const,
        summary: summary.slice(0, 240),
        occurredAt: nowSec,
      },
      ...this.state.auditEvents,
    ].slice(0, 100);
    this.persist();
  }

  cancelAtPeriodEnd(uid: string, nowSec = Math.floor(Date.now() / 1000)): {
    ok: boolean;
    message: string;
    entitlement: ResolvedEntitlement;
  } {
    const current = this.state.subscriptions[uid];
    if (!current || current.tier === 'free') {
      return {
        ok: false,
        message: 'No active paid subscription exists on this account.',
        entitlement: resolveEntitlement(current, uid, nowSec),
      };
    }
    const resolved = resolveEntitlement(current, uid, nowSec);
    if (!resolved.hasActivePaidAccess) {
      return {
        ok: false,
        message: 'This subscription is already inactive or ended.',
        entitlement: resolved,
      };
    }
    this.state.subscriptions[uid] = {
      ...current,
      status: 'canceled',
      cancelAtPeriodEnd: true,
      canceledAt: nowSec,
      updatedAt: nowSec,
    };
    this.state.auditEvents = [
      {
        eventId: `usr_cancel_${nowSec}_${uid.slice(0, 8)}`,
        type: 'subscription.cancel_requested',
        uid,
        outcome: 'user-canceled' as const,
        summary: 'Auto-renewal turned off; paid access remains active through the end of the paid period.',
        occurredAt: nowSec,
      },
      ...this.state.auditEvents,
    ].slice(0, 100);
    this.persist();
    return {
      ok: true,
      message: 'Auto-renewal turned off. Paid access remains active through the end of your paid period.',
      entitlement: resolveEntitlement(this.state.subscriptions[uid], uid, nowSec),
    };
  }

  deleteUserRecord(uid: string): void {
    const rec = this.state.subscriptions[uid];
    if (rec?.providerCustomerId) {
      delete this.state.customerToUid[rec.providerCustomerId];
    }
    if (rec) {
      delete this.state.subscriptions[uid];
      this.persist();
    }
  }

  getSubscriptionRecord(uid: string) {
    return this.state.subscriptions[uid] ?? createFreeSubscriptionRecord(uid);
  }
}
