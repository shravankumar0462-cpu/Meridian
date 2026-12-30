import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { getAuthHeaders } from '../lib/firebase';
import type { SubscriptionTier } from '../utils/entitlements';
import type {
  BillingAuditEvent,
  BillingPolicyItem,
  ResolvedEntitlement,
} from '../utils/billing';

interface BillingApiResponse {
  entitlement: ResolvedEntitlement;
  signature: string;
  liveProcessorConfigured: boolean;
  webhookVerificationConfigured: boolean;
  auditEvents: BillingAuditEvent[];
  policies: BillingPolicyItem[];
}

interface Props {
  user: User;
  onEntitlementResolved?: (tier: SubscriptionTier) => void;
  onOpenCheckout?: () => void;
}

const FALLBACK_POLICIES: readonly BillingPolicyItem[] = [
  {
    id: 'renewal',
    title: 'Clear renewal schedule',
    summary: 'Monthly plans renew every 30 days; annual plans renew once per 12-month term.',
    detail: 'No hidden trial-to-paid charges or countdowns. Paid access unlocks only after our server verifies a signed payment webhook.',
  },
  {
    id: 'cancellation',
    title: 'Cancel anytime in one step',
    summary: 'Keep paid access through the end of your already-paid billing period.',
    detail: 'Canceling stops automatic renewal immediately and returns your account cleanly to Free Preview when the paid term ends.',
  },
  {
    id: 'refunds',
    title: '14-day first-charge refund policy',
    summary: 'Request a full refund within 14 days of your initial paid charge.',
    detail: 'Verified refunds immediately revoke paid entitlements on the server while keeping all your research records intact.',
  },
  {
    id: 'failed-payments',
    title: 'Failed payments & expired terms',
    summary: '3-day grace window for failed renewals, then automatic downgrade to Free Preview.',
    detail: 'If payment remains unresolved past the grace window or a term expires without renewal, paid access pauses automatically server-side.',
  },
  {
    id: 'data-retention',
    title: 'Your research stays yours on downgrade',
    summary: 'Cancellation, expiration, or refund never deletes your saved records.',
    detail: 'Export your workspace archive as JSON or Markdown anytime, or permanently delete your account from Account Protection.',
  },
  {
    id: 'eligibility',
    title: 'Age, identity & guardian requirements',
    summary: 'Involve a parent or guardian for commercial accounts and follow provider eligibility rules.',
    detail: 'Accounts involving payment processing, contracts, customer money, business registration, or commercial ownership must meet the provider’s age and identity requirements or be directly overseen by a parent or legal guardian. Never bypass age or identity checks.',
  },
];

function formatUtcDate(unixSec: number | null): string | null {
  if (typeof unixSec !== 'number' || !Number.isFinite(unixSec) || unixSec <= 0) return null;
  return new Date(unixSec * 1000).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function getStatusBadge(ent: ResolvedEntitlement | null): {
  label: string;
  className: string;
  icon: typeof ShieldCheck;
} {
  if (!ent || ent.status === 'free') {
    return {
      label: 'Free Preview · Server verified',
      className: 'border-[#DCE2DC] bg-[#F2F3ED] text-[#364440]',
      icon: ShieldCheck,
    };
  }
  switch (ent.status) {
    case 'active':
      return {
        label: ent.cancelAtPeriodEnd
          ? `${ent.effectiveTier} · Ends at term`
          : `${ent.effectiveTier} · Active`,
        className: 'border-[#B8D7CE] bg-[#EDF5F3] text-[#1D6257]',
        icon: CheckCircle2,
      };
    case 'trialing':
      return {
        label: `${ent.effectiveTier} · Trialing`,
        className: 'border-[#B8D7CE] bg-[#EDF5F3] text-[#1D6257]',
        icon: CheckCircle2,
      };
    case 'past_due':
      return {
        label: 'Past due · Grace period',
        className: 'border-amber-200 bg-amber-50 text-amber-900',
        icon: AlertTriangle,
      };
    case 'canceled':
      return {
        label: 'Canceled · Access remaining',
        className: 'border-amber-200 bg-amber-50 text-amber-900',
        icon: CalendarClock,
      };
    case 'refunded':
      return {
        label: 'Refunded · Revoked',
        className: 'border-[#DCE2DC] bg-[#F2F3ED] text-[#43504C]',
        icon: RotateCcw,
      };
    case 'unpaid':
    case 'expired':
    default:
      return {
        label: ent.status === 'unpaid' ? 'Unpaid · Paused' : 'Expired · Free Preview',
        className: 'border-red-200 bg-red-50 text-red-800',
        icon: XCircle,
      };
  }
}

export function BillingEntitlementPanel({
  user,
  onEntitlementResolved,
  onOpenCheckout,
}: Props) {
  const [data, setData] = useState<BillingApiResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [canceling, setCanceling] = useState(false);

  const loadEntitlement = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const headers = await getAuthHeaders();
      const resp = await fetch('/api/billing/entitlement', { headers });
      const payload = (await resp.json()) as BillingApiResponse & { error?: string };
      if (!resp.ok) {
        throw new Error(payload.error || 'Could not verify subscription status with the server.');
      }
      setData(payload);
      onEntitlementResolved?.(payload.entitlement.effectiveTier);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check subscription status.');
    } finally {
      setLoading(false);
    }
  }, [onEntitlementResolved]);

  useEffect(() => {
    void loadEntitlement();
  }, [user.uid, loadEntitlement]);

  const handleCancelSubscription = async () => {
    setCanceling(true);
    setError(null);
    setNotice(null);
    try {
      const headers = await getAuthHeaders();
      const resp = await fetch('/api/billing/cancel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...headers,
        },
      });
      const payload = (await resp.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
        entitlement?: ResolvedEntitlement;
        auditEvents?: BillingAuditEvent[];
      };
      if (!resp.ok || !payload.ok) {
        throw new Error(payload.message || payload.error || 'Could not cancel subscription.');
      }
      setNotice(payload.message || 'Auto-renewal turned off.');
      setConfirmCancel(false);
      await loadEntitlement();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel subscription.');
    } finally {
      setCanceling(false);
    }
  };

  const entitlement = data?.entitlement ?? null;
  const badge = getStatusBadge(entitlement);
  const BadgeIcon = badge.icon;
  const policies = data?.policies?.length ? data.policies : FALLBACK_POLICIES;
  const periodEndLabel = formatUtcDate(entitlement?.currentPeriodEnd ?? null);
  const graceEndLabel = formatUtcDate(entitlement?.gracePeriodEnd ?? null);
  const refundUntilLabel = formatUtcDate(entitlement?.refundEligibleUntil ?? null);
  const canCancel = Boolean(
    entitlement?.hasActivePaidAccess && !entitlement.cancelAtPeriodEnd
  );

  return (
    <section
      aria-label="Subscription verification and billing policies"
      className="rounded-xl border border-[#DCE2DC] bg-white p-6 space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#EAECE5] pb-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#B97945]">
            <CreditCard className="w-3.5 h-3.5" />
            <span>Subscription &amp; payment protection</span>
          </div>
          <h2 className="text-lg font-semibold text-[#172321]">
            Server-verified plan entitlement
          </h2>
          <p className="text-xs text-[#68736F] max-w-2xl leading-relaxed">
            Paid features unlock only after our server verifies a signed payment webhook. Frontend quotes, browser storage edits, and checkout return URLs never grant paid access.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium capitalize ${badge.className}`}
          >
            <BadgeIcon className="w-3.5 h-3.5 shrink-0" />
            {badge.label}
          </span>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadEntitlement()}
            className="h-8 px-3 rounded-lg border border-[#C6CFC7] bg-white hover:bg-[#F7F6F1] disabled:opacity-50 text-xs font-medium text-[#172321] inline-flex items-center gap-1.5 transition-colors"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            Refresh status
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="rounded-lg border border-[#B8D7CE] bg-[#EDF5F3] px-3.5 py-2.5 text-xs text-[#1D6257] flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {entitlement?.actionRequired && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 space-y-1">
          <div className="font-semibold flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>Action needed on your subscription</span>
          </div>
          <p className="leading-relaxed">
            {entitlement.statusMessage}
            {entitlement.failureReason ? ` (${entitlement.failureReason})` : ''}
          </p>
        </div>
      )}

      {/* Key live status facts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="rounded-lg border border-[#DCE2DC] bg-[#F7F6F1] p-3.5 space-y-1">
          <div className="text-[#68736F]">Verified tier</div>
          <div className="text-sm font-semibold text-[#172321] capitalize">
            {entitlement?.effectiveTier ?? 'free'}
          </div>
          <div className="text-[11px] text-[#68736F]">
            Checked server-side
          </div>
        </div>

        <div className="rounded-lg border border-[#DCE2DC] bg-[#F7F6F1] p-3.5 space-y-1">
          <div className="text-[#68736F]">
            {entitlement?.cancelAtPeriodEnd ? 'Access through' : 'Renewal / term end'}
          </div>
          <div className="text-sm font-semibold text-[#172321] font-mono tabular-nums">
            {periodEndLabel ?? 'No active paid term'}
          </div>
          <div className="text-[11px] text-[#68736F]">
            {entitlement?.inGracePeriod && graceEndLabel
              ? `Grace ends ${graceEndLabel}`
              : entitlement?.cancelAtPeriodEnd
                ? 'Auto-renewal off'
                : entitlement?.hasActivePaidAccess
                  ? `${entitlement.billingCycle} cycle`
                  : 'Free Preview'}
          </div>
        </div>

        <div className="rounded-lg border border-[#DCE2DC] bg-[#F7F6F1] p-3.5 space-y-1">
          <div className="text-[#68736F]">14-day refund window</div>
          <div className="text-sm font-semibold text-[#172321] font-mono tabular-nums">
            {refundUntilLabel ?? 'Applies on first charge'}
          </div>
          <div className="text-[11px] text-[#68736F]">
            Full refund on initial payment
          </div>
        </div>

        <div className="rounded-lg border border-[#DCE2DC] bg-[#F7F6F1] p-3.5 space-y-1">
          <div className="text-[#68736F]">Payment processor</div>
          <div className="text-sm font-semibold text-[#172321]">
            {data?.liveProcessorConfigured ? 'Connected (Live)' : 'Not connected yet'}
          </div>
          <div className="text-[11px] text-[#68736F]">
            {data?.webhookVerificationConfigured
              ? 'Signed webhooks active'
              : 'No cards charged in preview'}
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2.5">
          {onOpenCheckout && (
            <button
              type="button"
              onClick={onOpenCheckout}
              className="h-9 px-4 rounded-lg bg-[#24786A] hover:bg-[#1C6055] text-white text-xs font-semibold transition-colors"
            >
              {entitlement?.hasActivePaidAccess ? 'Review plan quote' : 'Compare plans & quotes'}
            </button>
          )}
          {canCancel && !confirmCancel && (
            <button
              type="button"
              onClick={() => setConfirmCancel(true)}
              className="h-9 px-3.5 rounded-lg border border-[#C6CFC7] bg-white hover:bg-[#F7F6F1] text-xs font-medium text-[#172321] transition-colors"
            >
              Cancel auto-renewal
            </button>
          )}
          {canCancel && confirmCancel && (
            <div className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs">
              <span className="text-amber-900 font-medium">
                Stop auto-renewal at period end?
              </span>
              <button
                type="button"
                disabled={canceling}
                onClick={() => void handleCancelSubscription()}
                className="h-7 px-2.5 rounded-md bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white font-semibold"
              >
                {canceling ? 'Canceling…' : 'Confirm cancel'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmCancel(false)}
                className="h-7 px-2.5 rounded-md border border-[#C6CFC7] bg-white text-[#172321] font-medium"
              >
                Keep plan
              </button>
            </div>
          )}
        </div>
        <span className="text-[11px] text-[#68736F]">
          {entitlement?.statusMessage ?? 'Free Preview is active.'}
        </span>
      </div>

      {/* Clear Renewal, Cancellation & Refund Policies */}
      <div className="space-y-3 pt-2 border-t border-[#EAECE5]">
        <h3 className="text-sm font-semibold text-[#172321]">
          Renewal, cancellation &amp; refund terms
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {policies.map((p) => (
            <div
              key={p.id}
              className="rounded-xl border border-[#DCE2DC] bg-[#F7F6F1] p-4 space-y-1.5"
            >
              <div className="text-xs font-semibold text-[#172321]">{p.title}</div>
              <p className="text-[11px] font-medium text-[#24786A] leading-snug">
                {p.summary}
              </p>
              <p className="text-[11px] text-[#43504C] leading-relaxed">{p.detail}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Verified Webhook Audit Trail */}
      {data && data.auditEvents.length > 0 && (
        <div className="space-y-2.5 pt-2 border-t border-[#EAECE5]">
          <h3 className="text-sm font-semibold text-[#172321]">
            Recent billing verification events
          </h3>
          <div className="divide-y divide-[#EAECE5] rounded-xl border border-[#DCE2DC] bg-[#F7F6F1] px-4">
            {data.auditEvents.map((ev) => (
              <div
                key={`${ev.eventId}-${ev.occurredAt}`}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-medium text-[#172321]">{ev.summary}</div>
                  <div className="text-[11px] text-[#68736F] font-mono">
                    {ev.type} · {ev.outcome}
                  </div>
                </div>
                <span className="text-[11px] text-[#68736F] font-mono shrink-0">
                  {formatUtcDate(ev.occurredAt)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
