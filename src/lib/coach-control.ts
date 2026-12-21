import type { Client, WorkoutProgram } from '@/types';
import { computeStatus, type ClientSubscription, type ClientPayment } from './subscriptions';

export function hasCurrentRoutine(clientId: string, programs: Pick<WorkoutProgram, 'client_id' | 'is_latest'>[]) {
  return programs.some(p => p.client_id === clientId && p.is_latest);
}

export function membershipBucket(client: Pick<Client, 'status'>, status: ReturnType<typeof computeStatus>) {
  if (client.status === 'inactive') return 'inactive';
  if (client.status === 'suspended') return 'suspended';
  return status.status;
}

export function isPendingRenewal(sub: ClientSubscription | null, status: ReturnType<typeof computeStatus>, client: Pick<Client, 'status'>) {
  return client.status !== 'inactive' && !!sub && sub.auto_renew_pending !== false && status.daysUntilDue !== null && status.daysUntilDue <= 0;
}