import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BILLING_POLICIES,
  GRACE_PERIOD_SECONDS,
  REFUND_WINDOW_DAYS,
  applyVerifiedWebhookEvent,
  buildWebhookSignatureHeader,
  createEmptyBillingState,
  createFreeSubscriptionRecord,
  parseWebhookEventPayload,
  resolveEntitlement,
  signEntitlementSnapshot,
  validateCommercialEligibilityAck,
  verifyEntitlementSnapshotSignature,
  verifyWebhookSignature,
  type PriceMapping,
} from './billing';

const SECRET = 'whsec_test_signing_secret_1234567890';
const PRICE_MAP: Record<string, PriceMapping> = {
  price_starter_mo: { tier: 'starter', billingCycle: 'monthly' },
  price_starter_yr: { tier: 'starter', billingCycle: 'annual' },
  price_growth_mo: { tier: 'growth', billingCycle: 'monthly' },
};

test('resolveEntitlement defaults to free for missing or mismatched user records', () => {
  const now = 1_700_000_000;
  const empty = resolveEntitlement(null, 'u1', now);
  assert.equal(empty.effectiveTier, 'free');
  assert.equal(empty.hasActivePaidAccess, false);

  const otherUser = resolveEntitlement(
    {
      ...createFreeSubscriptionRecord('u2', now),
      tier: 'growth',
      status: 'active',
      currentPeriodEnd: now + 86_400,
    },
    'u1',
    now
  );
  assert.equal(otherUser.effectiveTier, 'free');
  assert.equal(otherUser.hasActivePaidAccess, false);
});

test('resolveEntitlement expires active subscription immediately after currentPeriodEnd', () => {
  const now = 1_700_000_000;
  const active = resolveEntitlement(
    {
      uid: 'u1',
      tier: 'starter',
      status: 'active',
      billingCycle: 'monthly',
      seatCount: 3,
      provider: 'stripe',
      cancelAtPeriodEnd: false,
      currentPeriodEnd: now + 60,
      firstPaidAt: now - 3600,
      updatedAt: now - 3600,
    },
    'u1',
    now
  );
  assert.equal(active.effectiveTier, 'starter');
  assert.equal(active.hasActivePaidAccess, true);
  assert.equal(active.refundEligibleUntil, now - 3600 + REFUND_WINDOW_DAYS * 86_400);

  const expired = resolveEntitlement(
    {
      uid: 'u1',
      tier: 'starter',
      status: 'active',
      billingCycle: 'monthly',
      seatCount: 3,
      provider: 'stripe',
      cancelAtPeriodEnd: false,
      currentPeriodEnd: now - 1,
      updatedAt: now - 3600,
    },
    'u1',
    now
  );
  assert.equal(expired.effectiveTier, 'free');
  assert.equal(expired.status, 'expired');
  assert.equal(expired.hasActivePaidAccess, false);
  assert.equal(expired.actionRequired, true);
});

test('resolveEntitlement handles past_due grace window and expiry cleanly', () => {
  const now = 1_700_000_000;
  const inGrace = resolveEntitlement(
    {
      uid: 'u1',
      tier: 'growth',
      status: 'past_due',
      billingCycle: 'monthly',
      seatCount: 5,
      provider: 'stripe',
      cancelAtPeriodEnd: false,
      gracePeriodEnd: now + GRACE_PERIOD_SECONDS,
      updatedAt: now,
    },
    'u1',
    now
  );
  assert.equal(inGrace.effectiveTier, 'growth');
  assert.equal(inGrace.inGracePeriod, true);
  assert.equal(inGrace.actionRequired, true);

  const pastGrace = resolveEntitlement(
    {
      uid: 'u1',
      tier: 'growth',
      status: 'past_due',
      billingCycle: 'monthly',
      seatCount: 5,
      provider: 'stripe',
      cancelAtPeriodEnd: false,
      gracePeriodEnd: now - 10,
      updatedAt: now - GRACE_PERIOD_SECONDS,
    },
    'u1',
    now
  );
  assert.equal(pastGrace.effectiveTier, 'free');
  assert.equal(pastGrace.status, 'expired');
  assert.equal(pastGrace.hasActivePaidAccess, false);
  assert.equal(pastGrace.actionRequired, true);
});

test('resolveEntitlement respects cancelAtPeriodEnd and revokes immediately on refund', () => {
  const now = 1_700_000_000;
  const canceling = resolveEntitlement(
    {
      uid: 'u1',
      tier: 'starter',
      status: 'canceled',
      billingCycle: 'annual',
      seatCount: 2,
      provider: 'stripe',
      cancelAtPeriodEnd: true,
      currentPeriodEnd: now + 86_400 * 10,
      updatedAt: now,
    },
    'u1',
    now
  );
  assert.equal(canceling.effectiveTier, 'starter');
  assert.equal(canceling.hasActivePaidAccess, true);

  const canceledExpired = resolveEntitlement(
    {
      uid: 'u1',
      tier: 'starter',
      status: 'canceled',
      billingCycle: 'annual',
      seatCount: 2,
      provider: 'stripe',
      cancelAtPeriodEnd: true,
      currentPeriodEnd: now - 5,
      updatedAt: now - 100,
    },
    'u1',
    now
  );
  assert.equal(canceledExpired.effectiveTier, 'free');
  assert.equal(canceledExpired.hasActivePaidAccess, false);

  const refunded = resolveEntitlement(
    {
      uid: 'u1',
      tier: 'growth',
      status: 'refunded',
      billingCycle: 'annual',
      seatCount: 5,
      provider: 'stripe',
      cancelAtPeriodEnd: false,
      currentPeriodEnd: now + 86_400 * 200,
      updatedAt: now,
    },
    'u1',
    now
  );
  assert.equal(refunded.effectiveTier, 'free');
  assert.equal(refunded.status, 'refunded');
  assert.equal(refunded.hasActivePaidAccess, false);
});

test('verifyWebhookSignature accepts valid HMAC and rejects tampered, wrong-secret, malformed, and stale deliveries', () => {
  const now = 1_700_000_000;
  const body = JSON.stringify({ id: 'evt_1', type: 'invoice.payment_succeeded' });
  const header = buildWebhookSignatureHeader(body, SECRET, now);

  assert.equal(verifyWebhookSignature({ rawBody: body, signatureHeader: header, secret: SECRET, nowSec: now }).ok, true);
  assert.equal(
    verifyWebhookSignature({ rawBody: body + ' ', signatureHeader: header, secret: SECRET, nowSec: now }).ok,
    false
  );
  assert.equal(
    verifyWebhookSignature({ rawBody: body, signatureHeader: header, secret: 'wrong_secret_1234', nowSec: now }).ok,
    false
  );
  assert.equal(
    verifyWebhookSignature({ rawBody: body, signatureHeader: 'bad-header', secret: SECRET, nowSec: now }).ok,
    false
  );
  assert.equal(
    verifyWebhookSignature({ rawBody: body, signatureHeader: header, secret: SECRET, nowSec: now + 600 }).ok,
    false
  );
});

test('webhook lifecycle enforces idempotency, out-of-order protection, price allowlist, failure grace, and refund revocation', () => {
  const state = createEmptyBillingState();
  const t0 = 1_700_000_000;

  // Unpaid checkout must NOT unlock
  const unpaid = parseWebhookEventPayload({
    id: 'evt_unpaid_1',
    type: 'checkout.session.completed',
    created: t0,
    data: {
      object: {
        client_reference_id: 'user_abc',
        payment_status: 'unpaid',
        items: { data: [{ price: { id: 'price_starter_mo' }, quantity: 2 }] },
      },
    },
  });
  assert.equal(unpaid.ok, true);
  if (unpaid.ok) {
    const res = applyVerifiedWebhookEvent(state, unpaid.event, PRICE_MAP, t0);
    assert.equal(res.outcome, 'ignored-unmapped');
    assert.equal(resolveEntitlement(state.subscriptions.user_abc, 'user_abc', t0).effectiveTier, 'free');
  }

  // Unmapped price ID must NOT unlock
  const unmappedPrice = parseWebhookEventPayload({
    id: 'evt_badprice_1',
    type: 'checkout.session.completed',
    created: t0 + 1,
    data: {
      object: {
        client_reference_id: 'user_abc',
        payment_status: 'paid',
        items: { data: [{ price: { id: 'price_forged_enterprise' }, quantity: 99 }] },
      },
    },
  });
  assert.equal(unmappedPrice.ok, true);
  if (unmappedPrice.ok) {
    const res = applyVerifiedWebhookEvent(state, unmappedPrice.event, PRICE_MAP, t0 + 1);
    assert.equal(res.outcome, 'ignored-unmapped');
    assert.equal(resolveEntitlement(state.subscriptions.user_abc, 'user_abc', t0 + 1).effectiveTier, 'free');
  }

  // Paid checkout activates starter
  const paid = parseWebhookEventPayload({
    id: 'evt_paid_1',
    type: 'checkout.session.completed',
    created: t0 + 10,
    data: {
      object: {
        client_reference_id: 'user_abc',
        customer: 'cus_123',
        subscription: 'sub_456',
        payment_status: 'paid',
        current_period_end: t0 + 30 * 86_400,
        items: { data: [{ price: { id: 'price_starter_mo' }, quantity: 3 }] },
      },
    },
  });
  assert.equal(paid.ok, true);
  if (paid.ok) {
    const first = applyVerifiedWebhookEvent(state, paid.event, PRICE_MAP, t0 + 10);
    assert.equal(first.outcome, 'applied');
    assert.equal(first.entitlement?.effectiveTier, 'starter');

    // Duplicate delivery is safely ignored
    const dup = applyVerifiedWebhookEvent(state, paid.event, PRICE_MAP, t0 + 15);
    assert.equal(dup.outcome, 'duplicate');
  }

  // Failed renewal activates grace period
  const failed = parseWebhookEventPayload({
    id: 'evt_fail_1',
    type: 'invoice.payment_failed',
    created: t0 + 20,
    data: { object: { customer: 'cus_123', last_payment_error: 'Insufficient funds' } },
  });
  if (failed.ok) {
    const res = applyVerifiedWebhookEvent(state, failed.event, PRICE_MAP, t0 + 20);
    assert.equal(res.outcome, 'applied');
    assert.equal(res.entitlement?.status, 'past_due');
    assert.equal(res.entitlement?.inGracePeriod, true);
    assert.equal(res.entitlement?.effectiveTier, 'starter');
  }

  // Recovery payment clears past_due
  const recovered = parseWebhookEventPayload({
    id: 'evt_recover_1',
    type: 'invoice.payment_succeeded',
    created: t0 + 30,
    data: { object: { customer: 'cus_123', period_end: t0 + 60 * 86_400 } },
  });
  if (recovered.ok) {
    const res = applyVerifiedWebhookEvent(state, recovered.event, PRICE_MAP, t0 + 30);
    assert.equal(res.entitlement?.status, 'active');
    assert.equal(res.entitlement?.effectiveTier, 'starter');
    assert.equal(res.entitlement?.currentPeriodEnd, t0 + 60 * 86_400);
  }

  // Refund immediately revokes access
  const refund = parseWebhookEventPayload({
    id: 'evt_refund_1',
    type: 'charge.refunded',
    created: t0 + 100,
    data: { object: { customer: 'cus_123' } },
  });
  if (refund.ok) {
    const res = applyVerifiedWebhookEvent(state, refund.event, PRICE_MAP, t0 + 100);
    assert.equal(res.entitlement?.status, 'refunded');
    assert.equal(res.entitlement?.effectiveTier, 'free');
    assert.equal(res.entitlement?.hasActivePaidAccess, false);
  }

  // Stale out-of-order active event must NOT resurrect refunded subscription
  const stale = parseWebhookEventPayload({
    id: 'evt_stale_active',
    type: 'customer.subscription.updated',
    created: t0 + 50,
    data: {
      object: {
        customer: 'cus_123',
        status: 'active',
        current_period_end: t0 + 90 * 86_400,
        items: { data: [{ price: { id: 'price_growth_mo' }, quantity: 5 }] },
      },
    },
  });
  if (stale.ok) {
    const res = applyVerifiedWebhookEvent(state, stale.event, PRICE_MAP, t0 + 110);
    assert.equal(res.outcome, 'ignored-stale');
    assert.equal(resolveEntitlement(state.subscriptions.user_abc, 'user_abc', t0 + 110).effectiveTier, 'free');
  }
});

test('entitlement snapshot signature detects tampering', () => {
  const now = 1_700_000_000;
  const ent = resolveEntitlement(null, 'u1', now);
  const sig = signEntitlementSnapshot(ent, SECRET);
  assert.equal(verifyEntitlementSnapshotSignature(ent, sig, SECRET), true);
  assert.equal(
    verifyEntitlementSnapshotSignature({ ...ent, effectiveTier: 'enterprise' }, sig, SECRET),
    false
  );
});

test('validateCommercialEligibilityAck requires explicit boolean true and policy documents guardian rules', () => {
  assert.equal(validateCommercialEligibilityAck(true).ok, true);
  assert.equal(validateCommercialEligibilityAck(false).ok, false);
  assert.equal(validateCommercialEligibilityAck(undefined).ok, false);
  assert.equal(validateCommercialEligibilityAck('true').ok, false);
  assert.equal(validateCommercialEligibilityAck(1).ok, false);

  const policy = BILLING_POLICIES.find((p) => p.id === 'eligibility');
  assert.ok(policy);
  assert.match(policy.detail, /parent or legal guardian/i);
  assert.match(policy.detail, /payment processing/i);
  assert.match(policy.detail, /business registration/i);
});

test('handles line-item-less checkout.session.completed gracefully and blocks post-refund reactivation', () => {
  const state = createEmptyBillingState();
  const t0 = 1_700_000_000;

  const sessionOnly = parseWebhookEventPayload({
    id: 'evt_session_no_items',
    type: 'checkout.session.completed',
    created: t0,
    data: {
      object: {
        client_reference_id: 'user_xyz',
        customer: 'cus_xyz',
        subscription: 'sub_xyz',
        payment_status: 'paid',
      },
    },
  });
  assert.equal(sessionOnly.ok, true);
  if (sessionOnly.ok) {
    const res = applyVerifiedWebhookEvent(state, sessionOnly.event, PRICE_MAP, t0);
    assert.equal(res.outcome, 'ignored-unmapped');
    assert.equal(state.customerToUid.cus_xyz, 'user_xyz');
    assert.equal(state.subscriptions.user_xyz.providerSubscriptionId, 'sub_xyz');
    assert.equal(resolveEntitlement(state.subscriptions.user_xyz, 'user_xyz', t0).effectiveTier, 'free');
  }

  const subCreated = parseWebhookEventPayload({
    id: 'evt_sub_created',
    type: 'customer.subscription.created',
    created: t0 + 5,
    data: {
      object: {
        id: 'sub_xyz',
        customer: 'cus_xyz',
        status: 'active',
        current_period_start: t0 + 5,
        current_period_end: t0 + 30 * 86_400,
        items: { data: [{ price: { id: 'price_starter_mo' }, quantity: 1 }] },
      },
    },
  });
  assert.equal(subCreated.ok, true);
  if (subCreated.ok) {
    const res = applyVerifiedWebhookEvent(state, subCreated.event, PRICE_MAP, t0 + 5);
    assert.equal(res.outcome, 'applied');
    assert.equal(res.entitlement?.effectiveTier, 'starter');
  }

  const refund = parseWebhookEventPayload({
    id: 'evt_refund_xyz',
    type: 'charge.refunded',
    created: t0 + 20,
    data: { object: { customer: 'cus_xyz' } },
  });
  if (refund.ok) {
    applyVerifiedWebhookEvent(state, refund.event, PRICE_MAP, t0 + 20);
  }

  // Even a NEWER subscription.updated event must NOT reactivate a refunded account
  const newerActive = parseWebhookEventPayload({
    id: 'evt_sub_after_refund',
    type: 'customer.subscription.updated',
    created: t0 + 50,
    data: {
      object: {
        id: 'sub_xyz',
        customer: 'cus_xyz',
        status: 'active',
        current_period_end: t0 + 60 * 86_400,
        items: { data: [{ price: { id: 'price_growth_mo' }, quantity: 2 }] },
      },
    },
  });
  if (newerActive.ok) {
    const res = applyVerifiedWebhookEvent(state, newerActive.event, PRICE_MAP, t0 + 50);
    assert.equal(res.outcome, 'ignored-stale');
    assert.equal(resolveEntitlement(state.subscriptions.user_xyz, 'user_xyz', t0 + 50).effectiveTier, 'free');
    assert.equal(resolveEntitlement(state.subscriptions.user_xyz, 'user_xyz', t0 + 50).status, 'refunded');
  }
});
