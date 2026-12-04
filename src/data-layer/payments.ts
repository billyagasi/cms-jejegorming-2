import type { POSGroomingTransaction } from '../types';

export interface PaymentEntry {
  id: string;
  kind: 'payment' | 'refund' | 'void';
  amount: number;
  method: string;
  reason: string;
  actor: string;
  timestamp: string;
}

export function paymentHistory(tx: POSGroomingTransaction): PaymentEntry[] {
  return tx.payments ?? [{
    id: tx.id, kind: 'payment', amount: tx.totalTransaction, method: tx.paymentMethod,
    reason: '', actor: tx.cashier ?? 'Kasir', timestamp: tx.timestamp,
  }];
}

export function paymentBalance(tx: POSGroomingTransaction) {
  const entries = paymentHistory(tx);
  const net = entries.reduce((sum, entry) => sum + (entry.kind === 'payment' ? entry.amount : -entry.amount), 0);
  const voided = entries.some((entry) => entry.kind === 'void');
  return { net, voided, due: voided ? 0 : tx.totalTransaction - net };
}
