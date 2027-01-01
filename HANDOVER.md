# Meridian — Transferability, Security & Handover Guide

This document records the verified operational, legal, technical, and verification status of **Meridian** as of `2026-12-30`.

> **Important disclaimer:** This repository is a technical handover draft, not legal advice. For accounts involving payment processing, contracts, customer money, business registration, or commercial ownership, involve a parent or guardian if applicable and follow each provider's eligibility requirements.

---

## 1. Repository & Legal Ownership Checklist
- [ ] **Git repository ownership:** Confirm repository host, owner account, branch protection, and transfer permissions before closing any transfer.
- [ ] **Source license:** No proprietary or open-source `LICENSE` file currently exists in the repository root. Choose and add one before public release or commercial handover.
- [ ] **Brand / domain rights:** **Do NOT advertise `meridian.com` as included.** No custom domain ownership, registrar control, or Vercel/DNS verification has been confirmed in this repository. Only transfer or market a domain after registrar ownership and DNS verification are independently confirmed.
- [ ] **Independent-tool status:** Meridian is not affiliated with Y Combinator. Keep that disclosure visible in UI copy and marketing materials.
- [ ] **Generated media & editorial assets:** Confirm commercial usage rights for all assets inside `src/assets/images/` before redistribution.

---

## 2. Firebase & Cloud Access
- **Firebase Project ID:** `kingly-notch-bf6jr`
- **Firestore Database ID:** `ai-studio-ycmegahubos-57d9a13b-1c7a-401d-b905-1ed4b3493bf2`
- **Config file:** `firebase-applet-config.json` (client web config only; no Admin SDK service account credentials stored).
- **Security rules file:** `firestore.rules` (linted with `@firebase/eslint-plugin-security-rules`; **review and test against the live Firestore Emulator before broad launch**).
- **Composite indexes file:** `firestore.indexes.json`
- **Before handover:**
  - [ ] Confirm Firebase / Google Cloud IAM Owner transfer or export into the buyer's own Firebase project (and update `firebase-applet-config.json` + Authorized domains).
  - [ ] Add every production hostname under **Firebase Console → Authentication → Settings → Authorized domains**.
  - [ ] Deploy the latest `firestore.rules` and `firestore.indexes.json` to the target project.

---

## 3. Environment Configuration (Names Only — Never Commit Secrets)
All variables declared in `.env.example`:
- `GEMINI_API_KEY` — server-side AI strategy/search API key (never prefix with `VITE_`).
- `APP_URL` — canonical hosted origin used for self-referential links & callbacks.
- `STRIPE_SECRET_KEY` — optional server-side Stripe secret key.
- `STRIPE_WEBHOOK_SECRET` — optional webhook signing secret for `POST /api/billing/webhook`.
- `STRIPE_PRICE_STARTER_MONTHLY`, `STRIPE_PRICE_STARTER_ANNUAL`, `STRIPE_PRICE_GROWTH_MONTHLY`, `STRIPE_PRICE_GROWTH_ANNUAL` — optional Stripe Price IDs.
- `ENTITLEMENT_SIGNING_SECRET` — optional server-side signing secret for entitlement tokens.

---

## 4. Canonical Product Story & Listing Facts
- **Title:** `Meridian — Founder Research & Validation Workspace`
- **Description:** `Explore 67 opportunity briefs, validate ideas with dated evidence, and log decisions in one workspace. Independent tool, not affiliated with Y Combinator.`
- **Verified counts:** `67` opportunity briefs (`ALL_VENTURES.length`), `6` playbook stages, `19` validation milestones (`PLAYBOOK_TASKS.length`).
- **Billing & teams status:** Preview pricing tiers generate internal configuration quotes only (`live payments are not connected` unless server Stripe keys are configured). Team & Mentor workflows are a local-first preview today; multi-seat cloud sync is planned.

## 5. What Is Local vs. Synced to Firebase vs. Planned
See the live in-app **Settings and billing → What is local, what syncs to Firebase, and what is planned** table (`src/components/StorageSyncMatrix.tsx`):

| Category | Features |
| :--- | :--- |
| **Local browser only (today)** | Team & Mentor roster, notes, and 12-point rubrics (Markdown export; no cloud RBAC yet). Anonymous previews cache deterministic **DEMO DATA** records locally until signed in. |
| **Synced to Firebase (signed-in, verified email/Google)** | Watchlist bookmarks, reviewed dates, validation workspaces & 8-section briefs, experiment tracker, decision journal, 19-milestone Operating Guide & Founder Fit inputs (`users/{uid}/workspaceSync/*`), venture progress notes, CRM deals, cloud decisions, Google Forms registry, workflow automations, activity log, org settings, and optional Arena sandbox (non-monetary Founder Credits). |
| **Planned / Not yet live** | Multi-seat shared cloud teams & real-time collaboration (`src/lib/teamDb.ts` is not yet wired into `TeamMentorPanel.tsx`), shared durable billing database replacing local `.data/billing-store.json`, live card checkout (unless Stripe keys are provisioned), custom domain ownership/DNS verification. |

---

## 5. Two-Account Authentication & Isolation Test Runbook
Run these checks in a real browser (and against the Firebase Emulator Suite for automated rule testing) before claiming multi-user readiness:
1. **Account A sign-in & persistence:** Sign in with Google Account A on `/`, save a venture note, create a CRM deal, and log a cloud decision. Refresh the page and confirm all three persist. Sign in on a second device/incognito window with Account A and verify they appear unchanged.
2. **Logout cleanup:** Sign out of Account A and confirm private cloud tabs gate behind sign-in again with no residual Account A cloud records shown.
3. **Account B isolation:** Sign in with Google Account B. Verify Account A's venture notes, CRM deals, decisions, forms, automations, and activity logs do **not** appear. Attempt to read/write `users/{accountA_uid}/...` directly via the Firestore SDK or Emulator and verify every operation is denied (`permission-denied`).
4. **Email verification gate:** Sign up with an unverified email/password account (if enabled) and confirm cloud writes surface a clear plain-English verification prompt rather than a raw permission crash.
5. **Account deletion:** Delete a disposable test account via **Settings and billing → Account protection** and verify both Firestore user docs and `DELETE /api/billing/account-data` are cleared.

---

## 6. Third-Party Dependency Licenses
Direct packages declared in `package.json` (verified from installed `node_modules/*/package.json`):

### Runtime dependencies
| Package | Version | License |
| :--- | :--- | :--- |
| `@firebase/eslint-plugin-security-rules` | `^0.0.2` | Apache-2.0 |
| `@google/genai` | `^2.4.0` | Apache-2.0 |
| `@tailwindcss/vite` | `^4.3.3` | MIT |
| `@types/three` | `^0.188.0` | MIT |
| `@vitejs/plugin-react` | `^6.1.1` | MIT |
| `dotenv` | `^17.2.3` | BSD-2-Clause |
| `express` | `^4.21.2` | MIT |
| `firebase` | `^13.5.1` | Apache-2.0 |
| `framer-motion` | `^15.0.3` | MIT |
| `lucide-react` | `^0.546.0` | ISC |
| `react` | `^19.0.1` | MIT |
| `react-dom` | `^19.0.1` | MIT |
| `three` | `^0.188.0` | MIT |
| `vite` | `^8.3.0` | MIT |

### Dev dependencies
| Package | Version | License |
| :--- | :--- | :--- |
| `@types/node` | `^22.14.0` | MIT |
| `@types/react` | `^19.3.0` | MIT |
| `@types/react-dom` | `^19.3.0` | MIT |
| `autoprefixer` | `^10.4.21` | MIT |
| `esbuild` | `^0.25.0` | MIT |
| `tailwindcss` | `^4.3.3` | MIT |
| `tsx` | `^4.21.0` | MIT |
| `typescript` | `^7.0.2` | Apache-2.0 |
| `@types/express` | `^4.17.21` | MIT |

*Note:* Move `@firebase/eslint-plugin-security-rules` and `@types/three` to `devDependencies` during cleanup if desired, and keep full transitive license/audit scans current before distribution.

---

## 7. Known Gaps Requiring Follow-Up Before Full Commercial Launch
- Replace local `.data/billing-store.json` with a shared durable database before running multiple server instances.
- Complete a live test-mode card checkout, renewal, cancellation, and refund webhook test end to end.
- Wire `src/lib/teamDb.ts` into `TeamMentorPanel.tsx` if selling multi-seat cloud collaboration (otherwise ship Team & Mentor clearly marked local-only).
- Gate `/api/gemini/chat`, `/api/gemini/analyze`, `/api/gemini/score-idea`, and `/api/search/semantic` with `requireAuth` if tightening API quota protection.
- Refine Arena outbid credit accounting (refund previous holder when outbid/stolen).
- Compress bundled JPEGs in `src/assets/images/` for faster initial media transfer.
- Add `firebase.json` / `.firebaserc` if managing deployments via Firebase CLI outside AI Studio.
