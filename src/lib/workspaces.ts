export interface WorkspaceDef { id: string; route: string; label: string; description: string; adminOnly?: boolean; }
export const WORKSPACES: WorkspaceDef[] = [
  { id: 'compliance', route: '/workspace/compliance', label: 'Compliance & Audits', description: 'Validate claims, apply rules, and track corrective actions.' },
  { id: 'sites', route: '/workspace/sites', label: 'Sites & Eligibility', description: 'Build crosswalks, map MCR lines, and confirm OPAIS alignment.' },
  { id: 'pharmacy', route: '/workspace/pharmacy', label: 'Pharmacy Network', description: 'Manage contract pharmacies, Medicaid handling, and missed claims.' },
  { id: 'finance', route: '/workspace/finance', label: 'Finance & Contracts', description: 'Compare billed vs. contract and verify pricing.', adminOnly: true },
  { id: 'policy', route: '/workspace/policy', label: 'Policy Center', description: 'HRSA-aligned policies, Q&A builder, recertification & breach.' },
  { id: 'dataops', route: '/workspace/data-ops', label: 'Data Ops', description: 'Import, clean, reconcile, and manage documents.', adminOnly: true },
  { id: 'predictive-modeling', route: '/workspace/predictive-modeling', label: 'Predictive Modeling', description: 'Model financial impact of 340B designation changes.' },
  { id: 'dsh-rrc-impact', route: '/workspace/dsh-rrc-impact', label: 'DSH→RRC Impact', description: 'Analyze financial impact of converting DSH hospital to RRC.' },
];
export function isAdmin(): boolean { return (localStorage.getItem('user_role')||'basic') === 'admin'; }
export function visibleWorkspaces(): WorkspaceDef[] { const admin = isAdmin(); return WORKSPACES.filter(w => !w.adminOnly || admin); }
