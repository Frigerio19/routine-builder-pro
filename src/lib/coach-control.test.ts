import { describe, expect, it, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('./store', () => ({ getCurrentUserId: async () => 'coach' }));
import { hasCurrentRoutine, isPendingRenewal, membershipBucket } from './coach-control';
import { computeStatus, computeNextPeriod, type ClientPayment, type ClientSubscription } from './subscriptions';

const sub: ClientSubscription = { id: 's', client_id: 'cande', start_date: '2026-09-26', cycle_days: 30, cycle_unit: 'month', cycle_count: 1, cycle_mode: 'days', billing_day: null, amount: 50000, currency: 'ARS', notes: null, due_override_date: null, due_override_reason: null, auto_renew_pending: true };
const payments: ClientPayment[] = [{ id: 'p', client_id: 'cande', payment_date: '2026-09-26', period_start: '2026-09-26', period_end: '2026-10-25', amount: 50000, currency: 'ARS', notes: null, created_at: '2026-09-26', cycles_covered: 1, method: 'transfer', manual_period: false }];
describe('coach collection and training control', () => {
  it('an active client moves into overdue when her coverage runs out', () => {
    const status = computeStatus(sub, payments, new Date(2026, 9, 31));
    expect(membershipBucket({ status: 'active' }, status)).toBe('overdue');
  });
  it('automatic pending renewal does not extend Cande coverage or mark her paid', () => {
    const status = computeStatus(sub, payments, new Date(2026, 9, 31));
    expect(isPendingRenewal(sub, status, { status: 'suspended' })).toBe(true);
    expect(status.nextDueDate).toEqual(new Date(2026, 9, 26));
    expect(status.status).toBe('overdue');
    expect(payments).toHaveLength(1);
    expect(computeNextPeriod(sub, payments)).toEqual({ period_start: '2026-10-26', period_end: '2026-11-25', next_due: '2026-11-26' });
  });
  it('disabled renewal preference does not create a pending collection task', () => {
    expect(isPendingRenewal({ ...sub, auto_renew_pending: false }, computeStatus(sub, payments, new Date(2026,9,31)), { status: 'active' })).toBe(false);
  });
  it('inactive clients are excluded from renewal collection tasks', () => {
    expect(isPendingRenewal(sub, computeStatus(sub, payments, new Date(2026,9,31)), { status: 'inactive' })).toBe(false);
  });
  it('a previous routine version does not count as an assigned active routine', () => {
    expect(hasCurrentRoutine('cande', [{ client_id: 'cande', is_latest: false }, { client_id: 'other', is_latest: true }])).toBe(false);
    expect(hasCurrentRoutine('cande', [{ client_id: 'cande', is_latest: true }])).toBe(true);
  });
});