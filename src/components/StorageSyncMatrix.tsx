import { Cloud, Clock, HardDrive } from 'lucide-react';

type StorageTier = 'local' | 'firebase' | 'planned';

interface MatrixItem {
  feature: string;
  tier: StorageTier;
  detail: string;
}

const ITEMS: readonly MatrixItem[] = [
  {
    feature: 'Opportunity bookmarks & reviewed dates',
    tier: 'firebase',
    detail: 'Cached locally (meridian_watchlist_v1) and synced to users/{uid}/workspaceSync/research when signed in with a verified account. Cleared locally on sign-out.',
  },
  {
    feature: 'Validation workspaces & 8-section briefs',
    tier: 'firebase',
    detail: 'Cached locally and synced to users/{uid}/workspaceSync/workspaces when signed in with a verified account. Export JSON/Markdown backups anytime.',
  },
  {
    feature: 'Experiment tracker (incl. 3 DEMO DATA starters)',
    tier: 'firebase',
    detail: 'Cached locally and synced to users/{uid}/workspaceSync/experiments when signed in with a verified account. Starter examples are tagged DEMO DATA.',
  },
  {
    feature: 'Decision journal (incl. 2 DEMO DATA starters)',
    tier: 'firebase',
    detail: 'Cached locally and synced to users/{uid}/workspaceSync/decisions when signed in with a verified account. Starter examples are tagged DEMO DATA.',
  },
  {
    feature: '19-milestone Operating Guide & Founder Fit inputs',
    tier: 'firebase',
    detail: 'Cached locally and synced to users/{uid}/workspaceSync/{research,founderFit} when signed in with a verified account.',
  },
  {
    feature: 'Team & Mentor roster, notes & 12-point rubrics',
    tier: 'local',
    detail: 'Local-first preview with Markdown packet export. Cloud team RBAC roles (editor/reviewer/mentor) are NOT yet wired or enforced in Firestore.',
  },
  {
    feature: 'Venture progress notes & status',
    tier: 'firebase',
    detail: 'Synced to your private Firestore user path when signed in with a verified email or Google account.',
  },
  {
    feature: 'CRM deals, Cloud decisions & Google Forms links',
    tier: 'firebase',
    detail: 'Isolated per authenticated UID under Firestore ownership rules. Signed-out visitors see a sign-in gate.',
  },
  {
    feature: 'Workflow automations, activity trail & org settings',
    tier: 'firebase',
    detail: 'Stored per user in Firestore (users/{uid}/...) and included in account-deletion cleanup.',
  },
  {
    feature: 'Arena profile, bids, steals & community posts',
    tier: 'firebase',
    detail: 'Shared Firestore board using non-monetary Founder Credits only. No real money is wagered.',
  },
  {
    feature: 'Multi-seat shared cloud teams & real-time comments',
    tier: 'planned',
    detail: 'Cloud team database helpers exist in source but are not yet wired into the live Team & Mentor UI.',
  },
  {
    feature: 'Shared durable billing store for multi-instance hosting',
    tier: 'planned',
    detail: 'Server billing currently writes to local .data/billing-store.json; replace with a shared database before scaling.',
  },
  {
    feature: 'Custom domain ownership & verification',
    tier: 'planned',
    detail: 'No custom domain (such as meridian.com) is claimed or included until ownership and DNS verification are complete.',
  },
];

const TIER_META: Record<StorageTier, { label: string; colorClass: string; icon: typeof HardDrive }> = {
  local: {
    label: 'Local browser',
    colorClass: 'text-[#8A562B] dark:text-[#FBBF24]',
    icon: HardDrive,
  },
  firebase: {
    label: 'Firebase cloud',
    colorClass: 'text-[#24786A] dark:text-[#5EEAD4]',
    icon: Cloud,
  },
  planned: {
    label: 'Planned',
    colorClass: 'text-[#68736F] dark:text-[#9CA3AF]',
    icon: Clock,
  },
};

export function StorageSyncMatrix({ isAuthenticated }: { isAuthenticated?: boolean }) {
  return (
    <section
      aria-labelledby="storage-sync-matrix-heading"
      className="rounded-2xl border border-[#DCE2DC] bg-white overflow-hidden"
    >
      <div className="px-6 py-5 border-b border-[#DCE2DC] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="space-y-1">
          <p className="text-xs font-mono text-[#8A562B]">Data &amp; release status</p>
          <h2 id="storage-sync-matrix-heading" className="text-lg font-semibold text-[#172321]">
            What is local, what syncs to Firebase, and what is planned
          </h2>
        </div>
        <div className="text-xs text-[#43504C] font-mono">
          {isAuthenticated ? 'Signed in · Cloud features unlocked' : 'Signed out · Local preview active'}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[640px] text-xs">
          <thead>
            <tr className="border-b border-[#DCE2DC] bg-[#F2F3ED] dark:bg-[#111A17] text-[#68736F]">
              <th className="py-2.5 px-6 font-medium">Feature / record</th>
              <th className="py-2.5 px-4 font-medium w-[150px]">Storage / status</th>
              <th className="py-2.5 px-6 font-medium">How it behaves today</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAECE5]">
            {ITEMS.map((item) => {
              const meta = TIER_META[item.tier];
              const Icon = meta.icon;
              return (
                <tr key={item.feature} className="hover:bg-[#FAFAF7] dark:hover:bg-[#141925]">
                  <td className="py-3 px-6 font-medium text-[#172321]">{item.feature}</td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className={`inline-flex items-center gap-1.5 font-mono font-semibold ${meta.colorClass}`}>
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      {meta.label}
                    </span>
                  </td>
                  <td className="py-3 px-6 text-[#43504C] leading-relaxed">{item.detail}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
