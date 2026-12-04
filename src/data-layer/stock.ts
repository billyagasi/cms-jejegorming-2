import { generateId as newId } from '../lib/format';
import type { InventoryItem } from '../types';

export interface StockMovement {
  id: string;
  itemId: string;
  delta: number;
  balance: number;
  sourceId: string;
  reason: string;
  pic: string;
  timestamp: string;
}

export type StockUsage = { itemId?: string; quantity: number };

export function stockDelta(before: StockUsage[], after: StockUsage[]) {
  const amounts = new Map<string, number>();
  const add = (usage: StockUsage[], sign: number) => {
    for (const { itemId, quantity } of usage) {
      if (!itemId) continue;
      if (!Number.isFinite(quantity) || quantity < 0) throw new Error('Jumlah pemakaian stok tidak valid.');
      amounts.set(itemId, (amounts.get(itemId) ?? 0) + sign * quantity);
    }
  };
  add(before, 1);
  add(after, -1);
  return amounts;
}

export function applyStockDelta(
  inventory: InventoryItem[],
  amounts: Map<string, number>,
  source: Pick<StockMovement, 'sourceId' | 'reason' | 'pic'>,
) {
  const items = [...inventory];
  const movements: StockMovement[] = [];
  const timestamp = new Date().toISOString();
  for (const [itemId, delta] of amounts) {
    if (!delta) continue;
    const index = items.findIndex((item) => item.id === itemId);
    const item = items[index];
    if (!item) throw new Error('Barang yang dirujuk tidak ditemukan di inventaris.');
    const balance = item.stock + delta;
    if (!Number.isFinite(balance) || balance < 0) throw new Error(`Stok ${item.name} tidak mencukupi.`);
    items[index] = { ...item, stock: balance, lastUpdated: timestamp };
    movements.push({ ...source, id: newId('ref'), itemId, delta, balance, timestamp });
  }
  return { items, movements };
}
