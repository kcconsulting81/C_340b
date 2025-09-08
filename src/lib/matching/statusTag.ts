import { StatusTag } from '../types';

export function computeStatusTag(epicStatus: string, hasOpais: boolean): StatusTag {
  const s = (epicStatus||'').toUpperCase();
  if (s === 'ACTIVE' && hasOpais) return 'eligible_registered_candidate';
  if (s === 'ACTIVE' && !hasOpais) return 'eligible_needs_registration_candidate';
  if (s !== 'ACTIVE' && hasOpais) return 'registered_not_active_epic';
  return 'review';
}
