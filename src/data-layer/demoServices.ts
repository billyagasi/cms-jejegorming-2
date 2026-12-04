import { buildDemoClinical } from './demoClinical';
import type { InventoryItem, POSGroomingTransaction } from '../types';
import type { Customer } from './customers';
import type { HotelRoom, HotelStay, ShopOrder } from './services';
import type { IssuedDocument } from './documents';
import type { Member, Payroll, PointEntry, PurchaseOrder, StaffLeave, StaffShift, ShiftExchange, StaffTask, Supplier } from './backoffice';
import { hotelBill } from './services';
import { invoiceRecord, serviceRecords } from './documents';
import { daysFromNow, isoAt } from './demoDates';
import type { StockMovement } from './stock';

export const demoCustomer: Customer = {
  id: 'demo-customer-nara',
  name: 'Nara (Demo)',
  phone: '080000000000',
  email: 'nara@example.test',
  address: 'Alamat simulasi',
  emergency: '080000000001',
  pets: [
    { id: 'demo-pet-mochi', name: 'Mochi', species: 'Kucing', breed: 'Domestik', birthday: '2023-06-15', microchip: '', allergy: '', sterile: true, gender: 'Betina', color: 'Putih', photo: '/demo/images.jpg', weights: [{date: '2026-01-12', kg: 3.9}, {date: '2026-04-15', kg: 4.1}, {date: '2026-08-04', kg: 4.2}] },
    { id: 'demo-pet-piko', name: 'Piko', species: 'Kelinci', breed: 'Lop', birthday: '2024-03-08', microchip: '', allergy: '', sterile: false, weights: [] },
  ],
};

export function buildDemoStorefront() {
  const today = daysFromNow(0);
  const rooms: HotelRoom[] = [
    { id: 'demo-room-a', name: 'Kandang Standar A', rate: 75000, active: true },
    { id: 'demo-room-b', name: 'Kandang Standar B', rate: 75000, active: true },
    { id: 'demo-room-c', name: 'Kandang Premium C', rate: 110000, active: true },
  ];
  const catalog: InventoryItem[] = [
    { id: 'demo-shop-food', sku: 'DEMO-FOOD', name: 'Pakan Kucing Adult 500 g', category: 'Makanan', stock: 18, minStock: 5,
      unit: 'pak', lastUpdated: today, purchasePrice: 21000, sellingPrice: 32000, storageLocation: 'Rak A1',
      shop: { description: 'Pakan kering 500 g untuk kucing dewasa.' } },
    { id: 'demo-shop-litter', sku: 'DEMO-LITTER', name: 'Pasir Kucing 5 L', category: 'Perlengkapan', stock: 7, minStock: 4,
      unit: 'pak', lastUpdated: today, purchasePrice: 19000, sellingPrice: 29000, storageLocation: 'Rak A2',
      shop: { description: 'Pasir tanpa pewangi dalam kemasan 5 liter.' } },
    { id: 'demo-shop-toy', sku: 'DEMO-TOY', name: 'Mainan Bola Rajut', category: 'Mainan', stock: 3, minStock: 3,
      unit: 'buah', lastUpdated: today, purchasePrice: 7000, sellingPrice: 12000, storageLocation: 'Rak B1',
      shop: { description: 'Bola rajut ringan untuk sesi bermain bersama.' } },
  ];
  return { rooms, catalog };
}

export function buildDemoServices() {
  const today = daysFromNow(0);
  const timestamp = isoAt(0, 8);
  const { rooms, catalog } = buildDemoStorefront();
  const owner = { customerId: demoCustomer.id, ownerName: demoCustomer.name, ownerPhone: demoCustomer.phone };
  const stay: HotelStay = {
    ...owner, id: 'demo-hotel-in', petId: demoCustomer.pets[0].id, petName: 'Mochi', room: rooms[0],
    date: daysFromNow(-1), departure: daysFromNow(2), emergency: demoCustomer.emergency,
    care: 'Pakan dari rumah dua kali sehari. Satu sendok setiap makan.', consentAt: timestamp, status: 'Checked In',
    arrival: { condition: 'Aktif dan responsif', weight: 4.2, belongings: 'Pakan dan selimut', actor: 'senior', at: isoAt(-1, 9) },
    reports: [{ day: today, period: 'Pagi', condition: 'Nafsu makan baik', meal: '40 g', water: '70 mL', elimination: 'Normal',
      activity: 'Bermain di area pengawasan', medication: '', actor: 'senior', timestamp },
      { day: daysFromNow(-1), period: 'Sore', condition: 'Aktif setelah bermain', meal: '35 g', water: '60 mL', elimination: 'Normal',
        activity: 'Bermain di ruang penitipan', medication: '', actor: 'senior', timestamp: isoAt(-1, 16) }],
    extras: [],
  };
  const checkedOut: HotelStay = {
    ...stay, id: 'demo-hotel-out', room: rooms[1], date: daysFromNow(-4), departure: daysFromNow(-2), status: 'Checked Out',
    consentAt: isoAt(-4, 8), reports: [], departureNotes: 'Kondisi baik. Pakan dan selimut dikembalikan.',
    arrival: { ...stay.arrival!, at: isoAt(-4, 9) },
    handover: { recipient: demoCustomer.name, actor: 'senior', at: isoAt(-2, 10) },
  };
  const upcoming: HotelStay = {
    ...owner, id: 'demo-hotel-upcoming', petId: demoCustomer.pets[1].id, petName: 'Piko', room: rooms[1],
    date: daysFromNow(2), departure: daysFromNow(3), emergency: demoCustomer.emergency, care: 'Jerami dan air tersedia sepanjang hari.',
    consentAt: timestamp, status: 'Booked', reports: [], extras: [],
  };
  const line = { itemId: catalog[0].id, itemName: catalog[0].name, itemType: 'pembelian', price: 32000, quantity: 2, subtotal: 64000 };
  const orders: ShopOrder[] = [
    { ...owner, id: 'demo-shop-new', date: today, status: 'Menunggu Konfirmasi', items: [line] },
    { ...owner, id: 'demo-shop-confirmed', date: today, status: 'Dikonfirmasi', items: [line] },
    { ...owner, id: 'demo-shop-paid', date: daysFromNow(-2), status: 'Diserahkan', items: [line] },
  ];
  const tx: POSGroomingTransaction = {
    ...owner, id: 'demo-pos-hotel-shop', cashier: 'admin', sources: [{ kind: 'hotel', id: checkedOut.id }, { kind: 'shop', id: 'demo-shop-paid' }],
    timestamp: isoAt(-2, 10), petName: checkedOut.petName, items: [...hotelBill(checkedOut), line], totalPembelian: 64000,
    totalAlat: 0, totalJasa: 150000, totalTransaction: 214000, paymentMethod: 'QRIS', amountPaid: 214000,
  };
  const documents: IssuedDocument[] = [{
    ...invoiceRecord(tx), number: 'DEMO-INV-001', version: 1, issuedAt: tx.timestamp,
  }];
  const clinical = buildDemoClinical(demoCustomer);
  const clinicTx: POSGroomingTransaction = {
    ...tx, id: 'demo-pos-clinic-grooming', timestamp: isoAt(-3, 13), totalPembelian: 0, totalJasa: 150000, totalTransaction: 150000,
    amountPaid: 150000, sources: [{ kind: 'clinic', id: clinical.clinic[0].id }, { kind: 'grooming', id: clinical.grooming[0].id }],
    items: [
      { itemName: 'Pemeriksaan umum', itemType: 'jasa', price: 85000, quantity: 1, subtotal: 85000, petId: demoCustomer.pets[0].id, visitId: clinical.clinic[0].pets[0].visitId },
      { itemName: clinical.grooming[0].packageType, itemType: 'jasa', price: 65000, quantity: 1, subtotal: 65000, petId: demoCustomer.pets[0].id },
    ],
  };
  const records = serviceRecords({ ...clinical, hotel: [checkedOut], invoices: [clinicTx] });
  documents.push(...records.filter(row => row.final).map((row, index) => ({
    ...row, number: `DEMO-DOC-${String(index + 1).padStart(3, '0')}`, version: 1, issuedAt: timestamp,
  })));
  const supplier: Supplier = { id: 'demo-supplier', name: 'Pemasok Nusantara (Demo)', contact: 'supplier@example.test' };
  const purchases: PurchaseOrder[] = [{
    id: 'demo-po', supplier, itemId: catalog[0].id, itemName: catalog[0].name, quantity: 30, unitCost: 21000,
    actor: 'admin', date: daysFromNow(-6), status: 'Diterima Sebagian',
    receipts: [{ id: 'demo-receipt', quantity: 20, batch: 'BATCH-DEMO-01', expiry: daysFromNow(180), date: daysFromNow(-5), actor: 'admin' }],
  }];
  const stockMovements: StockMovement[] = [
    { id: 'demo-stock-receipt', sourceId: 'demo-receipt', itemId: catalog[0].id, delta: 20, balance: 20, timestamp: isoAt(-5, 9), reason: 'Penerimaan PO demo', pic: 'admin' },
    { id: 'demo-stock-sold', sourceId: tx.id, itemId: catalog[0].id, delta: -2, balance: 18, timestamp: tx.timestamp, reason: 'Pembayaran POS', pic: 'admin' },
  ];
  const tasks: StaffTask[] = [{ id: 'demo-task', name: 'Periksa kandang dan porsi makan Mochi', due: `${today}T14:30`, assignee: 'senior', status: 'Pending' }];
  const shifts: StaffShift[] = [{ id: 'demo-shift', assignee: 'senior', date: today, start: '08:00', end: '16:00', confirmed: timestamp }];
  shifts.push(
    { id: 'demo-shift-senior-future', assignee: 'senior', date: daysFromNow(2), start: '08:00', end: '12:00' },
    { id: 'demo-shift-dokter-future', assignee: 'dokter-demo', date: daysFromNow(3), start: '13:00', end: '17:00' },
  );
  const exchanges: ShiftExchange[] = [{ id: 'demo-swap', offeredId: shifts[1].id, requestedId: shifts[2].id,
    from: 'senior', to: 'dokter-demo', status: 'Menunggu rekan' }];
  const leaves: StaffLeave[] = [{ id: 'demo-leave', assignee: 'senior', from: daysFromNow(4), to: daysFromNow(4), reason: 'Cuti pribadi', status: 'Diajukan' }];
  const payroll: Payroll[] = [{
    id: 'demo-slip', assignee: 'senior', month: daysFromNow(-35).slice(0, 7), base: 3000000, commissionRate: 10000,
    completedSteps: 18, allowance: 100000, deductions: 0, net: 3280000, actor: 'admin', at: isoAt(0, 8),
  }];
  const members: Member[] = [{ customerId: demoCustomer.id, tier: 'Silver' }];
  const points: PointEntry[] = [{ id: 'demo-points', customerId: demoCustomer.id, delta: 21, reason: 'Transaksi Hotel dan Shop', actor: 'admin', date: tx.timestamp, source: tx.id }];
  return { catalog, transactions: [tx, clinicTx], collections: {
    hotelRooms: rooms, hotelStays: [stay, upcoming, checkedOut], shopOrders: orders, issuedDocuments: documents,
    suppliers: [supplier], purchaseOrders: purchases, stockMovements, staffTasks: tasks, staffShifts: shifts,
    staffLeaves: leaves, shiftExchanges: exchanges, payroll, members, pointEntries: points,
    jeje_cached_reservations: clinical.grooming, jpc_appointments: clinical.clinic, jpc_inpatients: clinical.stays,
    jpc_surgeries: clinical.operations, jpc_vaccinations: clinical.vaccines, jpc_clinical_follow_ups: clinical.followUps,
  } };
}
