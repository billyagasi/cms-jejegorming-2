import { todayISO } from '../lib/format';
import type { Reservation } from '../types';

export interface Supplier {
  id: string;
  name: string;
  contact: string;
}
export interface PurchaseReceipt {
  id: string;
  quantity: number;
  batch: string;
  expiry: string;
  date: string;
  actor: string;
}
export interface PurchaseOrder {
  id: string;
  supplier: Supplier;
  itemId: string;
  itemName: string;
  quantity: number;
  unitCost: number;
  date: string;
  actor: string;
  status: 'Dipesan' | 'Diterima Sebagian' | 'Diterima' | 'Dibatalkan';
  receipt?: Omit<PurchaseReceipt, 'id'>;
  receipts?: PurchaseReceipt[];
}
export function purchaseReceipts(order: PurchaseOrder): PurchaseReceipt[] {
  return order.receipts ?? (order.receipt ? [{ ...order.receipt, id: order.id }] : []);
}

export interface StaffTask {
  id: string;
  name: string;
  due: string;
  assignee: string;
  status: 'Pending' | 'In Progress' | 'Completed';
}
export interface StaffShift {
  id: string;
  assignee: string;
  date: string;
  start: string;
  end: string;
  confirmed?: string;
  clockIn?: string;
  clockOut?: string;
  cancelledAt?: string;
}
export interface StaffLeave {
  id: string;
  assignee: string;
  from: string;
  to: string;
  reason: string;
  status: 'Diajukan' | 'Disetujui' | 'Ditolak';
  reviewer?: string;
}
export interface Payroll {
  id: string;
  assignee: string;
  month: string;
  base: number;
  commissionRate: number;
  groomingPic?: string;
  completedSteps: number;
  allowance: number;
  deductions: number;
  net: number;
  at: string;
  actor: string;
}

type CommissionSlip = Pick<Payroll, 'assignee' | 'month' | 'groomingPic' | 'completedSteps' | 'commissionRate' | 'at'>;

export function countPayrollSteps(reservations: Reservation[], pic: string, month: string): number {
  return reservations.reduce((count, reservation) => {
    if (reservation.status !== 'Completed') return count;
    return count + reservation.steps.filter((step) => {
      if (step.pic !== pic || step.status !== 'completed') return false;
      const date = step.finishedAt ? todayISO(new Date(step.finishedAt)) : reservation.date;
      return date.startsWith(month);
    }).length;
  }, 0);
}

export function monthlyCommissions(slips: CommissionSlip[], reservations: Reservation[], month: string) {
  const latestByStaff = new Map<string, CommissionSlip>();
  for (const slip of slips) {
    if (slip.month > month) continue;
    const latest = latestByStaff.get(slip.assignee);
    if (!latest || slip.month > latest.month || (slip.month === latest.month && slip.at > latest.at)) {
      latestByStaff.set(slip.assignee, slip);
    }
  }

  const picAssignments = new Map<string, number>();
  const latestSlips = [...latestByStaff.values()];
  for (const slip of latestSlips) {
    if (slip.commissionRate <= 0) continue;
    const pic = slip.groomingPic || slip.assignee;
    picAssignments.set(pic, (picAssignments.get(pic) ?? 0) + 1);
  }

  return latestSlips.flatMap((slip) => {
    const issued = slip.month === month;
    const pic = slip.groomingPic || slip.assignee;
    if (!issued && (slip.commissionRate <= 0 || picAssignments.get(pic) !== 1)) return [];
    const steps = issued ? slip.completedSteps : countPayrollSteps(reservations, pic, month);
    if (!issued && !steps) return [];
    return [{
      assignee: slip.assignee, steps, rate: slip.commissionRate, amount: steps * slip.commissionRate,
      issued, rateMonth: slip.month,
    }];
  }).sort((a, b) => a.assignee.localeCompare(b.assignee, 'id'));
}

export function payrollPeriodConflict(existing: Payroll, input: Pick<Payroll, 'assignee' | 'month' | 'commissionRate' | 'groomingPic'>): boolean {
  return existing.month === input.month && (
    existing.assignee === input.assignee || (
      existing.commissionRate > 0 && input.commissionRate > 0 &&
      (existing.groomingPic || existing.assignee) === (input.groomingPic || input.assignee)
    )
  );
}

export interface Member {
  customerId: string;
  tier: 'Regular' | 'Silver' | 'Gold';
}
export interface PointEntry {
  id: string;
  customerId: string;
  delta: number;
  reason: string;
  date: string;
  actor: string;
  source?: string;
  reversalOf?: string;
}

export interface ShiftExchange {
  id: string;
  offeredId: string;
  requestedId: string;
  from: string;
  to: string;
  status: 'Menunggu rekan' | 'Menunggu supervisor' | 'Disetujui' | 'Ditolak';
  reviewer?: string;
}

export function demoSilverPoints(net: number) {
  return 2 * Math.floor(net / 25000);
}
