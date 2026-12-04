import type { POSItem, PetType } from '../types';

export interface HotelRoom {
  id: string;
  name: string;
  rate: number;
  active: boolean;
  rateBySpecies?: Partial<Record<PetType, number>>;
  checkInTime?: string;
  checkOutTime?: string;
  earlyFee?: number;
  lateFee?: number;
  roundTo?: number;
}
export interface HotelReport {
  day: string;
  period: 'Pagi' | 'Sore';
  condition: string;
  meal: string;
  water: string;
  elimination: string;
  activity: string;
  medication: string;
  photo?: string;
  video?: string;
  actor: string;
  timestamp: string;
}
export interface HotelStay {
  id: string;
  customerId: string;
  petId: string;
  petName: string;
  ownerName: string;
  ownerPhone: string;
  room: HotelRoom;
  date: string;
  departure: string;
  emergency: string;
  care: string;
  consentAt: string;
  vaccineProof?: string;
  status: 'Booked' | 'Checked In' | 'Siap Serah Terima' | 'Checked Out' | 'Cancelled';
  arrival?: { condition: string; weight: number; belongings: string; photo?: string; actor: string; at: string };
  reports: HotelReport[];
  departureNotes?: string;
  handover?: { recipient: string; actor: string; at: string };
  extras: POSItem[];
}
export interface ShopOrder {
  id: string;
  customerId: string;
  ownerName: string;
  ownerPhone: string;
  date: string;
  status: 'Menunggu Konfirmasi' | 'Dikonfirmasi' | 'Ditagih' | 'Siap Diambil' | 'Diserahkan' | 'Dibatalkan';
  items: POSItem[];
}

export function nights(date: string, departure: string) {
  return (Date.parse(departure) - Date.parse(date)) / 86_400_000;
}

export function roomAvailable(stays: HotelStay[], roomId: string, date: string, departure: string) {
  return !stays.some((stay) => stay.room.id === roomId && stay.status !== 'Cancelled' &&
    date < stay.departure && departure > stay.date);
}

export function hotelBill(stay: HotelStay): POSItem[] {
  const quantity = nights(stay.date, stay.departure);
  const items: POSItem[] = [{
    itemName: `Penitipan · ${stay.room.name}`, itemType: 'jasa', quantity,
    price: stay.room.rate, subtotal: quantity * stay.room.rate,
    petId: stay.petId, visitId: `VIS-${stay.id}`, groomerName: stay.arrival?.actor,
  }, ...stay.extras];
  if (stay.room.roundTo && stay.room.roundTo > 1) {
    const total = items.reduce((sum, item) => sum + item.subtotal, 0);
    const difference = Math.ceil(total / stay.room.roundTo) * stay.room.roundTo - total;
    if (difference) items.push({ itemName: 'Pembulatan total Hotel', itemType: 'jasa', price: difference,
      quantity: 1, subtotal: difference, petId: stay.petId, visitId: `VIS-${stay.id}` });
  }
  return items;
}

export function reservedQuantity(orders: ShopOrder[], itemId: string, exclude: string[] = []) {
  return orders.filter((order) => order.status === 'Dikonfirmasi' && !exclude.includes(order.id))
    .reduce((sum, order) => sum + order.items.reduce((count, item) => count + (item.itemId === itemId ? item.quantity : 0), 0), 0);
}
