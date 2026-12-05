import { groomingStagesComplete, surgeryTransitionError } from './serviceFinalization';
import { clinicalCharges } from './clinicalCharges';
import { countPayrollSteps, demoSilverPoints, payrollPeriodConflict, purchaseReceipts } from './backoffice';
import type { Supplier, PurchaseOrder, StaffTask, StaffShift, ShiftExchange, StaffLeave, Payroll, Member, PointEntry } from './backoffice';
import { serviceRecords, type IssuedDocument, type ServiceRecord } from './documents';
import { currentCustomer, customerByContact, customerByEmail, customerKey, customers, newPet, normalizeEmail, saveCustomer, setCustomerSession, type Customer } from './customers';
import { hotelBill, nights, reservedQuantity, roomAvailable, type HotelRoom, type HotelStay, type HotelReport, type ShopOrder } from './services';
import { generateId, todayISO, toWAPhone } from '../lib/format';
import { mapAttachments } from './attachments';
import { isDischargeRole, allowedAction, type StaffAction } from '../app/permissions';
import { checkBooking } from './booking';
import { paymentBalance, paymentHistory, type PaymentEntry } from './payments';
import { appointmentIdentity, clinicalIdentity, inpatientIdentity, reservationIdentity } from './patientIdentity';
import {
  Reservation,
  NotificationLog,
  InventoryItem,
  StaffActivityLog,
  POSGroomingTransaction,
  AppConfig,
  WhatsAppTemplate,
  Appointment,
  PetType,
  Inpatient,
  Surgery,
  VaccinationRecord,
  ClinicalFollowUp,
} from '../types';
import { AppRepository } from './repository';
import { loadFromStorage as readStorage, saveToStorage as writeStorage } from './storage';
import { DEFAULT_APP_CONFIG, DEFAULT_WA_TEMPLATES } from './seeds';
import { applyStockDelta, stockDelta, type StockMovement, type StockUsage } from './stock';
import { clinicBill, groomingBill } from '../features/pos/serviceBill';
import { buildDemoCommission, buildDemoServices, buildDemoStorefront, demoCustomer } from './demoServices';
import { seedDemoDataToStorage } from './demoSeed';

/**
 * Implementasi repository berbasis localStorage.
 * Menggunakan key yang sama dengan aplikasi lama (jeje_cached_*) agar data
 * existing di browser pelanggan tetap terbaca.
 *
 * Mode demo: jika localStorage kosong, otomatis diisi data dummy dengan
 * tanggal relatif terhadap hari ini (lihat demoSeed.ts). Nonaktifkan via
 * VITE_DEMO_SEED=false.
 */

const KEYS = {
  reservations: 'jeje_cached_reservations',
  appointments: 'jpc_appointments',
  inpatients: 'jpc_inpatients',
  surgeries: 'jpc_surgeries',
  vaccinations: 'jpc_vaccinations',
  clinicalFollowUps: 'jpc_clinical_follow_ups',
  logs: 'jeje_cached_logs',
  inventory: 'jeje_cached_inventory',
  activityLogs: 'jeje_cached_activityLogs',
  posTransactions: 'jeje_cached_pos_transactions',
  config: 'jpc_config',
  suppliers: 'suppliers',
  purchases: 'purchaseOrders',
  tasks: 'staffTasks',
  shifts: 'staffShifts',
  exchanges: 'shiftExchanges',
  leaves: 'staffLeaves',
  payroll: 'payroll',
  members: 'members',
  points: 'pointEntries',
  documents: 'issuedDocuments',
  hotelRooms: 'hotelRooms',
  hotelStays: 'hotelStays',
  shopOrders: 'shopOrders',
  waTemplates: 'jeje_whatsapp_templates',
};

const OPERATIONS_KEY = 'jpc_operations_v1';
const OPERATION_KEYS = new Set<string>([
  KEYS.reservations, KEYS.appointments, KEYS.inpatients, KEYS.surgeries,
  'stockMovements', KEYS.suppliers, KEYS.purchases, KEYS.tasks, KEYS.shifts, KEYS.exchanges, KEYS.leaves, KEYS.payroll, KEYS.members, KEYS.points,
  KEYS.documents, KEYS.hotelRooms, KEYS.hotelStays, KEYS.shopOrders,
  KEYS.vaccinations, KEYS.inventory, KEYS.posTransactions, KEYS.clinicalFollowUps,
]);
const MOVEMENTS = 'stockMovements';

function loadFromStorage<T>(key: string, fallback: T): T {
  if (OPERATION_KEYS.has(key)) {
    const state = readStorage<Record<string, unknown>>(OPERATIONS_KEY, {});
    if (Object.hasOwn(state, key)) return state[key] as T;
  }
  return readStorage(key, fallback);
}

function commitOperations(patch: Record<string, unknown>) {
  const state = readStorage<Record<string, unknown>>(OPERATIONS_KEY, {});
  const next = { ...state, ...patch };
  if (!next.schemaVersion) {
    const records = <T>(key: string): T[] => next[key] as T[] ?? readStorage<T[]>(key, []);
    const appointments = records<Appointment>(KEYS.appointments).map(appointmentIdentity);
    next[KEYS.appointments] = appointments;
    next[KEYS.reservations] = records<Reservation>(KEYS.reservations).map(reservationIdentity);
    next[KEYS.inpatients] = records<Inpatient>(KEYS.inpatients).map((item) => inpatientIdentity(item, appointments));
    next.schemaVersion = 1;
  }
  writeStorage(OPERATIONS_KEY, next);
}

function saveToStorage<T>(key: string, data: T) {
  if (OPERATION_KEYS.has(key)) commitOperations({ [key]: data });
  else writeStorage(key, data);
}

function saveCustomerWithOperations(profile: Customer, patch: Record<string, unknown>) {
  const before = localStorage.getItem(customerKey);
  saveCustomer(profile);
  try {
    commitOperations(patch);
  } catch (error) {
    if (before === null) localStorage.removeItem(customerKey);
    else localStorage.setItem(customerKey, before);
    throw error;
  }
}

function appendDemoEntries(patch: Record<string, unknown>, key: string, sample: { id?: string; customerId?: string; number?: string }[]) {
  const items = loadFromStorage<typeof sample>(key, []);
  const rowKey = (item: typeof sample[number]) => item.id ?? item.customerId ?? item.number;
  const keys = new Set(items.map(rowKey));
  const missing = sample.filter((item) => !keys.has(rowKey(item)));
  if (missing.length) patch[key] = [...items, ...missing];
}

function stockPatch(before: StockUsage[], after: StockUsage[], sourceId: string, reason: string, pic: string, releasing: string[] = []): Record<string, unknown> {
  const amounts = stockDelta(before, after);
  if (![...amounts.values()].some(Boolean)) return {};
  const { items, movements } = applyStockDelta(loadFromStorage<InventoryItem[]>(KEYS.inventory, []), amounts, { sourceId, reason, pic });
  const orders = loadFromStorage<ShopOrder[]>(KEYS.shopOrders, []);
  for (const movement of movements) {
    if (movement.delta < 0 && movement.balance < reservedQuantity(orders, movement.itemId, releasing)) throw new Error('Sebagian stok sedang dipesan melalui Pet Shop.');
  }
  const state = readStorage<Record<string, unknown>>(OPERATIONS_KEY, {});
  return { [KEYS.inventory]: items, [MOVEMENTS]: [...(state[MOVEMENTS] as StockMovement[] ?? []), ...movements] };
}

const DEMO_FLAG = 'jpc_demo_seeded';
const DEMO_SEED_VERSION = '2';

function isDemoSeedEnabled(): boolean {
  return (import.meta.env.VITE_DEMO_SEED as string | undefined) !== 'false';
}

function missingDemoPayroll(samples: Payroll[], existing: Payroll[]) {
  return samples.filter((sample) => !existing.some((item) => item.id === sample.id || payrollPeriodConflict(item, sample)));
}

function sortDesc<T>(arr: T[], getTs: (item: T) => string): T[] {
  return [...arr].sort((a, b) => new Date(getTs(b)).getTime() - new Date(getTs(a)).getTime());
}

export class LocalRepository implements AppRepository {
  /**
   * Seed data demo saat pertama kali dijalankan (localStorage kosong).
   * Aman dipanggil di awal setiap get* — hanya melakukan cek flag murah.
   */
  private requireAction(action: StaffAction, publicCreate = false) {
    const session = readStorage<{ state?: { session?: { role: string; username: string } } }>('jpc_app_state', {}).state?.session;
    if (!session && publicCreate && action === 'create') return;
    const config = loadFromStorage<Partial<AppConfig>>(KEYS.config, {});
    const account = (config.roleAccounts ?? loadFromStorage('jeje_cached_roleAccounts', DEFAULT_APP_CONFIG.roleAccounts)).find((a) => a.username === session?.username && a.role === session.role);
    if (!allowedAction(account, action, session?.role === 'Administrator' && (session.username === 'admin' || !!account))) throw new Error('Akun tidak memiliki izin untuk tindakan ini.');
    return session;
  }

  private staffFor(tab: string, action: StaffAction) {
    const session = this.requireAction(action);
    const config = loadFromStorage<Partial<AppConfig>>(KEYS.config, {});
    const account = (config.roleAccounts ?? loadFromStorage('jeje_cached_roleAccounts', DEFAULT_APP_CONFIG.roleAccounts))
      .find((item) => item.username === session?.username && item.role === session.role);
    if (!session || (session.role !== 'Administrator' && !account?.allowedTabs?.includes(tab))) throw new Error('Akses modul diperlukan.');
    return session;
  }

  async hotelData(staff = false) {
    if (staff) this.staffFor('hotel', 'view');
    this.ensureDemoStorefront();
    const stays = loadFromStorage<HotelStay[]>(KEYS.hotelStays, []);
    const rooms = loadFromStorage<HotelRoom[]>(KEYS.hotelRooms, []);
    const customer = currentCustomer();
    return {
      rooms: rooms.filter((room) => staff || room.active),
      unavailable: stays.filter((stay) => stay.status !== 'Cancelled').map(({ room, date, departure }) => ({ roomId: room.id, date, departure })),
      stays: await mapAttachments(stays.filter((stay) => staff || (!!customer && stay.customerId === customer.id)), 'load'),
    };
  }

  async saveHotelRoom(room: HotelRoom) {
    this.staffFor('hotel', 'edit');
    const rates = [room.rate, ...Object.values(room.rateBySpecies ?? {}), room.earlyFee ?? 0, room.lateFee ?? 0, room.roundTo ?? 1];
    if (!room.name.trim() || rates.some((rate) => !Number.isSafeInteger(rate) || rate < 0) || room.roundTo === 0) throw new Error('Isi nama, tarif, dan pembulatan kamar yang valid.');
    for (const time of [room.checkInTime, room.checkOutTime]) {
      if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('Jam check-in dan check-out tidak valid.');
    }
    const rooms = loadFromStorage<HotelRoom[]>(KEYS.hotelRooms, []);
    saveToStorage(KEYS.hotelRooms, [...rooms.filter((item) => item.id !== room.id), room]);
  }

  async bookHotel(input: { id: string; petId: string; roomId: string; date: string; departure: string; emergency: string; care: string; consent: boolean; vaccineProof?: string }) {
    input = await mapAttachments(input, 'store');
    const customer = currentCustomer();
    const pet = customer?.pets.find((item) => item.id === input.petId);
    const room = loadFromStorage<HotelRoom[]>(KEYS.hotelRooms, []).find((item) => item.id === input.roomId && item.active);
    const stays = loadFromStorage<HotelStay[]>(KEYS.hotelStays, []);
    if (!customer || !pet || !room || !input.consent || !input.emergency.trim() || !input.care.trim()) throw new Error('Lengkapi hewan, kamar, kontak, rencana perawatan, dan persetujuan.');
    if (stays.some((stay) => stay.id === input.id && stay.customerId === customer.id)) return;
    const duration = nights(input.date, input.departure);
    if (input.date < todayISO() || !Number.isInteger(duration) || duration < 1) throw new Error('Tanggal keluar harus setelah tanggal masuk.');
    if (!roomAvailable(stays, room.id, input.date, input.departure) ||
        stays.some((stay) => stay.petId === pet.id && stay.status !== 'Cancelled' && input.date < stay.departure && input.departure > stay.date)) throw new Error('Kandang atau jadwal hewan sudah terisi.');
    saveToStorage(KEYS.hotelStays, [{
      id: input.id, customerId: customer.id, petId: pet.id, petName: pet.name, ownerName: customer.name, ownerPhone: customer.phone,
      room: { ...room, rate: room.rateBySpecies?.[pet.species] ?? room.rate }, date: input.date, departure: input.departure, emergency: input.emergency, care: input.care,
      consentAt: new Date().toISOString(), vaccineProof: input.vaccineProof, status: 'Booked', reports: [], extras: [],
    }, ...stays]);
  }

  async updateStay(id: string, action:
    | { kind: 'arrival'; condition: string; weight: number; belongings: string; photo?: string }
    | { kind: 'report'; report: Omit<HotelReport, 'actor' | 'timestamp'> }
    | { kind: 'prepare'; notes: string; extra?: { name: string; price: number } }
    | { kind: 'handover'; recipient: string }
    | { kind: 'cancel' }) {
    action = await mapAttachments(action, 'store');
    const staff = this.staffFor('hotel', ['cancel', 'handover'].includes(action.kind) ? 'approve' : 'edit');
    const stays = loadFromStorage<HotelStay[]>(KEYS.hotelStays, []);
    const stay = stays.find((item) => item.id === id);
    if (!stay) throw new Error('Booking tidak ditemukan.');
    const at = new Date().toISOString();
    if (action.kind === 'arrival' && stay.status === 'Booked' && action.condition.trim() && Number.isFinite(action.weight) && action.weight > 0) {
      if (todayISO() < stay.date || todayISO() >= stay.departure) throw new Error('Hari ini di luar periode booking.');
      stay.arrival = { condition: action.condition, weight: action.weight, belongings: action.belongings, photo: action.photo, actor: staff.username, at };
      stay.status = 'Checked In';
    } else if (action.kind === 'report' && stay.status === 'Checked In' && action.report.condition.trim()) {
      const { day, period } = action.report;
      if (day < stay.date || day > todayISO() || day > stay.departure) throw new Error('Tanggal laporan di luar masa perawatan.');
      stay.reports = [...stay.reports.filter((note) => note.day !== day || note.period !== period), { ...action.report, actor: staff.username, timestamp: at }];
    } else if (action.kind === 'prepare' && stay.status === 'Checked In' && action.notes.trim()) {
      const extra = action.extra;
      if (extra && (!extra.name.trim() || !Number.isSafeInteger(extra.price) || extra.price < 0)) throw new Error('Nama atau harga biaya tambahan tidak valid.');
      const room = stay.room;
      const localTime = (date: Date) => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
      const arrival = stay.arrival && new Date(stay.arrival.at);
      const departure = new Date(at);
      const charges = extra ? [extra] : [];
      if (arrival && todayISO(arrival) === stay.date && room.checkInTime && localTime(arrival) < room.checkInTime && room.earlyFee) charges.push({ name: 'Early check-in', price: room.earlyFee });
      if ((todayISO(departure) > stay.departure || (todayISO(departure) === stay.departure && room.checkOutTime && localTime(departure) > room.checkOutTime)) && room.lateFee) {
        charges.push({ name: 'Late check-out', price: room.lateFee });
      }
      stay.extras = charges.map(({ name, price }) => ({ itemName: name, itemType: 'jasa', price, subtotal: price, quantity: 1,
        petId: stay.petId, visitId: `VIS-${stay.id}`, groomerName: staff.username }));
      stay.departureNotes = action.notes;
      stay.status = 'Siap Serah Terima';
    } else if (action.kind === 'handover' && stay.status === 'Siap Serah Terima' && action.recipient.trim()) {
      if (!this.settledSource('hotel', id)) throw new Error('Lunasi invoice Hotel sebelum serah terima.');
      stay.handover = { recipient: action.recipient, actor: staff.username, at };
      stay.status = 'Checked Out';
    } else if (action.kind === 'cancel' && stay.status === 'Booked') {
      stay.status = 'Cancelled';
    } else throw new Error('Tindakan ini tidak tersedia atau data wajib belum lengkap.');
    saveToStorage(KEYS.hotelStays, stays);
  }

  async shopData(staff = false) {
    if (staff) this.staffFor('shop', 'view');
    this.ensureDemoStorefront();
    const orders = loadFromStorage<ShopOrder[]>(KEYS.shopOrders, []);
    const customer = currentCustomer();
    const products = loadFromStorage<InventoryItem[]>(KEYS.inventory, []).filter((item) => item.shop && item.sellingPrice !== undefined)
      .map(({ id, name, category, unit, sellingPrice, shop, stock }) => ({ id, name, category, unit, price: sellingPrice!, ...shop, available: stock - reservedQuantity(orders, id) }));
    return { products: await mapAttachments(products, 'load'), orders: orders.filter((item) => staff || (!!customer && item.customerId === customer.id)) };
  }

  async publishProduct(id: string, details?: InventoryItem['shop']) {
    this.staffFor('shop', 'edit');
    details = await mapAttachments(details, 'store');
    const inventory = loadFromStorage<InventoryItem[]>(KEYS.inventory, []);
    const item = inventory.find((entry) => entry.id === id);
    if (!item || (details && (!details.description.trim() || item.sellingPrice === undefined || item.sellingPrice < 0))) throw new Error('Atur harga jual dan deskripsi produk.');
    item.shop = details;
    saveToStorage(KEYS.inventory, inventory);
  }

  async createShopOrder(id: string, cart: Record<string, number>) {
    const customer = currentCustomer();
    if (!customer) throw new Error('Masuk ke akun pelanggan untuk memesan.');
    const orders = loadFromStorage<ShopOrder[]>(KEYS.shopOrders, []);
    if (orders.some((order) => order.id === id && order.customerId === customer.id)) return;
    const products = loadFromStorage<InventoryItem[]>(KEYS.inventory, []);
    const items = Object.entries(cart).filter(([, qty]) => qty !== 0).map(([itemId, quantity]) => {
      const item = products.find((entry) => entry.id === itemId && entry.shop);
      if (!item || item.sellingPrice === undefined || !Number.isSafeInteger(quantity) || quantity < 1 ||
          quantity > item.stock - reservedQuantity(orders, itemId)) throw new Error('Produk atau jumlah stok berubah.');
      return { itemId, itemName: item.name, itemType: 'pembelian', quantity, price: item.sellingPrice, subtotal: item.sellingPrice * quantity };
    });
    if (!items.length) throw new Error('Keranjang masih kosong.');
    saveToStorage(KEYS.shopOrders, [{ id, customerId: customer.id, ownerName: customer.name, ownerPhone: customer.phone,
      date: todayISO(), status: 'Menunggu Konfirmasi', items }, ...orders]);
  }

  async updateShopOrder(id: string, status: 'Dikonfirmasi' | 'Dibatalkan' | 'Diserahkan') {
    this.staffFor('shop', 'approve');
    const orders = loadFromStorage<ShopOrder[]>(KEYS.shopOrders, []);
    const order = orders.find((item) => item.id === id);
    if (!order) throw new Error('Pesanan tidak ditemukan.');
    if (order.status === status) return;
    if (status === 'Dikonfirmasi' && order.status === 'Menunggu Konfirmasi') {
      const inventory = loadFromStorage<InventoryItem[]>(KEYS.inventory, []);
      for (const item of order.items) {
        if (!item.itemId || item.quantity > (inventory.find((entry) => entry.id === item.itemId)?.stock ?? 0) - reservedQuantity(orders, item.itemId)) throw new Error(`Stok ${item.itemName} tidak mencukupi.`);
      }
    } else if (status === 'Diserahkan' && order.status === 'Siap Diambil') {
      if (!this.settledSource('shop', id)) throw new Error('Lunasi invoice Shop sebelum serah terima.');
    } else if (status !== 'Dibatalkan' || !['Menunggu Konfirmasi', 'Dikonfirmasi'].includes(order.status)) throw new Error('Status pesanan tidak dapat diubah.');
    order.status = status;
    saveToStorage(KEYS.shopOrders, orders);
  }

  private settledSource(kind: 'shop' | 'hotel', id: string) {
    return loadFromStorage<POSGroomingTransaction[]>(KEYS.posTransactions, []).some((tx) => {
      const balance = paymentBalance(tx);
      return !balance.voided && balance.due === 0 && (tx.sources ?? (tx.source ? [tx.source] : [])).some((source) => source.kind === kind && source.id === id);
    });
  }

  private otherClinicalCharges(config: AppConfig) {
    const appointments = this.appointmentRecords();
    return clinicalCharges(
      loadFromStorage<Inpatient[]>(KEYS.inpatients, []).map((item) => inpatientIdentity(item, appointments)),
      loadFromStorage<Surgery[]>(KEYS.surgeries, []).map((item) => ({ ...item, patient: clinicalIdentity(item.patient, item.id, appointments) })),
      loadFromStorage<VaccinationRecord[]>(KEYS.vaccinations, []).map((item) => ({ ...item, patient: clinicalIdentity(item.patient, item.id, appointments) })),
      config,
    );
  }

  async serviceCharges() {
    this.staffFor('pos', 'view');
    const config = await this.getAppConfig();
    return {
      hotels: loadFromStorage<HotelStay[]>(KEYS.hotelStays, []).filter((stay) => stay.status === 'Siap Serah Terima'),
      orders: loadFromStorage<ShopOrder[]>(KEYS.shopOrders, []).filter((order) => order.status === 'Dikonfirmasi'),
      clinical: this.otherClinicalCharges(config),
    };
  }

  private documentRecords(): ServiceRecord[] {
    const clinic = this.appointmentRecords();
    return serviceRecords({
      clinic,
      grooming: loadFromStorage<Reservation[]>(KEYS.reservations, []).map(reservationIdentity),
      stays: loadFromStorage<Inpatient[]>(KEYS.inpatients, []).map((item) => inpatientIdentity(item, clinic)),
      operations: loadFromStorage<Surgery[]>(KEYS.surgeries, []).map((item) => ({ ...item, patient: clinicalIdentity(item.patient, item.id, clinic) })),
      vaccines: loadFromStorage<VaccinationRecord[]>(KEYS.vaccinations, []).map((item) => ({ ...item, patient: clinicalIdentity(item.patient, item.id, clinic) })),
      hotel: loadFromStorage<HotelStay[]>(KEYS.hotelStays, []),
      invoices: loadFromStorage<POSGroomingTransaction[]>(KEYS.posTransactions, []),
    });
  }

  registerWalkInCustomer(input: { customerId?: string; owner: string; phone: string; email: string; name: string; species: PetType; breed: string }) {
    this.staffFor('appointments', 'create');
    const existing = customers().find(customer => customer.id === input.customerId);
    if (input.customerId && !existing) throw new Error('Akun tidak ditemukan.');
    if (!input.name.trim()) throw new Error('Isi nama hewan.');
    if (!existing && (!input.owner.trim() || toWAPhone(input.phone).length < 10 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email))) {
      throw new Error('Isi nama pemilik, WhatsApp, dan email yang valid.');
    }
    if (!existing && (customerByContact(input.phone) || customerByContact(input.email))) {
      throw new Error('Kontak sudah terdaftar. Cari dan pilih akun yang ada.');
    }
    const customer = existing ?? { id: generateId('CUS'), name: input.owner.trim(), phone: input.phone.trim(),
      email: input.email.trim(), address: '', emergency: '', pets: [] };
    const pet = { ...newPet(), name: input.name.trim(), species: input.species, breed: input.breed.trim() };
    const updated = { ...customer, pets: [...customer.pets, pet] };
    saveCustomer(updated);
    return { customer: updated, pet };
  }

  async customerVaccineRecords(petId: string) {
    this.ensureSeeded();
    const customer = currentCustomer();
    if (!customer?.pets.some(pet => pet.id === petId)) return [];
    const clinic = this.appointmentRecords();
    const records = loadFromStorage<VaccinationRecord[]>(KEYS.vaccinations, []).filter(record => {
      const patient = clinicalIdentity(record.patient, record.id, clinic);
      return patient.customerId === customer.id && patient.petId === petId && record.status !== 'Dibatalkan';
    });
    return mapAttachments(records.map(({ id, vaccineName, givenDate, nextDueDate, batchNumber, proof }) =>
      ({ id, vaccineName, givenDate, nextDueDate, batchNumber, proof })), 'load');
  }

  async activeCustomerServices() {
    this.ensureSeeded();
    const customer = currentCustomer();
    if (!customer) return [];
    const clinic = this.appointmentRecords();
    const active = (item: Reservation | Appointment) =>
      item.customerId === customer.id && (item.status === 'Waiting' || item.status === 'In_Progress');
    const progress = (status: string) => status === 'Waiting' ? 'Menunggu' : 'Sedang dikerjakan';
    return [
      ...loadFromStorage<Reservation[]>(KEYS.reservations, []).map(reservationIdentity).filter(active)
        .map(item => ({ id: item.id, date: item.date, status: progress(item.status), title: 'Grooming · ' + item.petName })),
      ...clinic.filter(active).map(item => ({ id: item.id, date: item.date, status: progress(item.status), title: 'Klinik · ' + item.pets.map(pet => pet.petName).join(', ') })),
      ...loadFromStorage<Inpatient[]>(KEYS.inpatients, []).map(item => inpatientIdentity(item, clinic))
        .filter(item => item.customerId === customer.id && item.status !== 'Sudah Pulang')
        .map(item => ({ id: item.id, date: item.admissionDate, status: item.status, title: 'Rawat inap · ' + item.petName })),
      ...loadFromStorage<HotelStay[]>(KEYS.hotelStays, []).filter(item => item.customerId === customer.id && !['Cancelled', 'Checked Out'].includes(item.status))
        .map(item => ({ id: item.id, date: item.date, status: item.status, title: 'Hotel · ' + item.petName })),
      ...loadFromStorage<ShopOrder[]>(KEYS.shopOrders, []).filter(item => item.customerId === customer.id && !['Diserahkan', 'Dibatalkan'].includes(item.status))
        .map(item => ({ id: item.id, date: item.date, status: item.status, title: 'Pet Shop · ' + item.id })),
    ].sort((a, b) => a.date.localeCompare(b.date));
  }

  async documentHistory(staff = false) {
    this.ensureSeeded();
    if (staff) this.staffFor('documents', 'view');
    const customer = currentCustomer();
    const visible = (record: ServiceRecord) => staff || (!!customer && record.customerId === customer.id && record.final);
    return {
      history: this.documentRecords().filter(visible).map(({ photos, ...record }) => record),
      documents: loadFromStorage<IssuedDocument[]>(KEYS.documents, []).filter(visible).map(({ photos, ...record }) => record),
    };
  }

  async issueDocument(id: string, reason = '', fromModule = false) {
    const modules: Record<string, string> = { clinic: 'appointments', grooming: 'queue', inpatient: 'inpatients', surgery: 'surgeries', vaccine: 'vaccinations', hotel: 'hotel' };
    const module = fromModule ? modules[id.split(':')[0]] : 'documents';
    if (!module) throw new Error('Sumber dokumen tidak tersedia.');
    this.staffFor(module, 'export');
    const record = this.documentRecords().find((item) => item.id === id && item.final);
    if (!record) throw new Error('Dokumen tersedia setelah layanan difinalisasi.');
    return this.issueSnapshot(record, reason);
  }

  async issueInvoice(id: string) {
    this.staffFor('pos', 'export');
    const record = this.documentRecords().find((item) => item.id === `invoice:${id}`);
    if (!record) throw new Error('Invoice belum tersedia.');
    return this.issueSnapshot(record, 'Pembaruan status pembayaran');
  }

  private issueSnapshot(record: ServiceRecord, reason: string) {
    const documents = loadFromStorage<IssuedDocument[]>(KEYS.documents, []);
    const latest = documents.find((item) => item.id === record.id);
    if (latest && JSON.stringify([record.status, record.rows, record.photos]) === JSON.stringify([latest.status, latest.rows, latest.photos])) {
      return mapAttachments(latest, 'load');
    }
    if (latest && !reason.trim()) throw new Error('Isi alasan penerbitan versi baru.');
    const document: IssuedDocument = {
      ...record, number: latest?.number ?? generateId('DOC'), version: (latest?.version ?? 0) + 1,
      issuedAt: new Date().toISOString(), reason: reason.trim() || undefined,
    };
    saveToStorage(KEYS.documents, [document, ...documents]);
    return mapAttachments(document, 'load');
  }

  async downloadDocument(number: string, version: number, staff = false) {
    if (staff) this.staffFor('documents', 'export');
    const customer = currentCustomer();
    const document = loadFromStorage<IssuedDocument[]>(KEYS.documents, []).find((item) =>
      item.number === number && item.version === version && (staff || (!!customer && item.customerId === customer.id)));
    if (!document) throw new Error('Dokumen tidak tersedia untuk akun ini.');
    return mapAttachments(document, 'load');
  }

  async backofficeData() {
    this.staffFor('backoffice', 'view');
    this.ensureSeeded();
    const inventory = loadFromStorage<InventoryItem[]>(KEYS.inventory, []).map(({ shop, ...item }) => item);
    const orders = loadFromStorage<ShopOrder[]>(KEYS.shopOrders, []);
    return {
      suppliers: loadFromStorage<Supplier[]>(KEYS.suppliers, []),
      purchases: loadFromStorage<PurchaseOrder[]>(KEYS.purchases, []),
      inventory: inventory.map((item) => ({ ...item, reserved: reservedQuantity(orders, item.id) })),
      movements: await this.getStockMovements(),
    };
  }

  async saveSupplier(supplier: Supplier) {
    const suppliers = loadFromStorage<Supplier[]>(KEYS.suppliers, []);
    this.staffFor('backoffice', suppliers.some((item) => item.id === supplier.id) ? 'edit' : 'create');
    if (!supplier.name.trim() || !supplier.contact.trim()) throw new Error('Isi nama dan kontak supplier.');
    saveToStorage(KEYS.suppliers, [...suppliers.filter((item) => item.id !== supplier.id), supplier]);
  }

  async orderPurchase(input: { id: string; supplierId: string; itemId: string; quantity: number; unitCost: number }) {
    const staff = this.staffFor('backoffice', 'create');
    const orders = loadFromStorage<PurchaseOrder[]>(KEYS.purchases, []);
    if (orders.some((order) => order.id === input.id)) return;
    const supplier = loadFromStorage<Supplier[]>(KEYS.suppliers, []).find((item) => item.id === input.supplierId);
    const item = loadFromStorage<InventoryItem[]>(KEYS.inventory, []).find((item) => item.id === input.itemId);
    if (!supplier || !item || !Number.isSafeInteger(input.quantity) || input.quantity < 1 ||
        !Number.isSafeInteger(input.unitCost) || input.unitCost < 0) throw new Error('Lengkapi supplier, barang, jumlah dan harga beli.');
    saveToStorage(KEYS.purchases, [{ id: input.id, supplier, itemId: item.id, itemName: item.name, quantity: input.quantity,
      unitCost: input.unitCost, actor: staff.username, date: todayISO(), status: 'Dipesan' }, ...orders]);
  }

  async receivePurchase(id: string, batch: string, expiry: string, quantity: number, receiptId = id) {
    const staff = this.staffFor('backoffice', 'approve');
    const orders = loadFromStorage<PurchaseOrder[]>(KEYS.purchases, []);
    const order = orders.find((item) => item.id === id);
    if (!order) throw new Error('PO tidak ditemukan.');
    const received = purchaseReceipts(order);
    if (received.some((item) => item.id === receiptId)) return;
    const remaining = order.quantity - received.reduce((total, item) => total + item.quantity, 0);
    if (!['Dipesan', 'Diterima Sebagian'].includes(order.status) || !batch.trim() || (expiry && expiry < todayISO()) ||
        !Number.isSafeInteger(quantity) || quantity < 1 || quantity > remaining) throw new Error('Periksa batch, kedaluwarsa, dan sisa jumlah pada PO.');
    const patch = stockPatch([{ itemId: order.itemId, quantity }], [], receiptId, `Penerimaan ${id} · Batch ${batch}`, staff.username);
    patch[KEYS.inventory] = (patch[KEYS.inventory] as InventoryItem[]).map((item) => item.id === order.itemId ?
      { ...item, purchasePrice: order.unitCost, purchaseDate: todayISO(), expiredDate: expiry || item.expiredDate } : item);
    order.status = quantity === remaining ? 'Diterima' : 'Diterima Sebagian';
    order.receipts = [...received, { id: receiptId, quantity, batch, expiry, date: todayISO(), actor: staff.username }];
    commitOperations({ ...patch, [KEYS.purchases]: orders });
  }

  async cancelPurchase(id: string) {
    this.staffFor('backoffice', 'approve');
    const orders = loadFromStorage<PurchaseOrder[]>(KEYS.purchases, []);
    const order = orders.find((item) => item.id === id);
    if (!order || !['Dipesan', 'Diterima Sebagian'].includes(order.status)) throw new Error('PO sudah diproses.');
    order.status = 'Dibatalkan';
    saveToStorage(KEYS.purchases, orders);
  }

  async stockCount(id: string, itemId: string, count: number, expected: number, reason: string) {
    const staff = this.staffFor('backoffice', 'approve');
    if (!Number.isSafeInteger(count) || count < 0 || !reason.trim()) throw new Error('Isi jumlah fisik dan alasan penyesuaian.');
    if ((await this.getStockMovements()).some((entry) => entry.sourceId === id)) return;
    const item = loadFromStorage<InventoryItem[]>(KEYS.inventory, []).find((entry) => entry.id === itemId);
    if (!item || item.stock !== expected) throw new Error('Saldo berubah. Periksa stok terkini.');
    if (count === item.stock) return;
    commitOperations(stockPatch([{ itemId, quantity: count }], [{ itemId, quantity: item.stock }], id, `Opname · ${reason}`, staff.username));
  }

  async saveItemAttributes(itemId: string, sku: string, storageLocation: string) {
    this.staffFor('backoffice', 'edit');
    const inventory = loadFromStorage<InventoryItem[]>(KEYS.inventory, []);
    const item = inventory.find((entry) => entry.id === itemId);
    if (!item || (sku && inventory.some((entry) => entry.id !== itemId && entry.sku?.toLowerCase() === sku.toLowerCase()))) throw new Error('Barang tidak ditemukan atau SKU sudah digunakan.');
    Object.assign(item, { sku, storageLocation });
    saveToStorage(KEYS.inventory, inventory);
  }

  async managementSummary() {
    this.staffFor('laporan', 'view');
    this.ensureSeeded();
    const inventory = loadFromStorage<InventoryItem[]>(KEYS.inventory, []);
    const payroll = loadFromStorage<Payroll[]>(KEYS.payroll, []);
    return {
      purchases: loadFromStorage<PurchaseOrder[]>(KEYS.purchases, []).flatMap((order) =>
        purchaseReceipts(order).map((receipt) => ({ date: receipt.date, cost: order.unitCost * receipt.quantity }))),
      payroll: payroll.map((item) => ({ date: item.at, cost: item.net })),
      commissionSlips: payroll.map(({ assignee, month, groomingPic, completedSteps, commissionRate, at }) => (
        { assignee, month, groomingPic, completedSteps, commissionRate, at }
      )),
      stockValue: inventory.reduce((sum, item) => sum + item.stock * (item.purchasePrice ?? 0), 0),
      lowStock: inventory.filter((item) => item.stock <= item.minStock).length,
      hotel: loadFromStorage<HotelStay[]>(KEYS.hotelStays, []).map(({ date, status }) => ({ date, status })),
      shop: loadFromStorage<ShopOrder[]>(KEYS.shopOrders, []).map(({ date, status }) => ({ date, status })),
      shifts: loadFromStorage<StaffShift[]>(KEYS.shifts, []).map(({ date, clockIn, clockOut }) => ({ date, attended: !!clockIn && !!clockOut })),
    };
  }

  private supervisor(action: StaffAction) {
    const session = this.staffFor('workforce', action);
    if (!['administrator', 'supervisor', 'hr', 'hr / supervisor'].includes(session.role.trim().toLowerCase())) throw new Error('Aksi ini memerlukan Administrator, HR, atau Supervisor.');
    return session;
  }

  async workforceData() {
    this.ensureSeeded();
    const staff = this.staffFor('workforce', 'view');
    const manager = ['administrator', 'supervisor', 'hr', 'hr / supervisor'].includes(staff.role.trim().toLowerCase());
    const config = await this.getAppConfig();
    const visible = (item: { assignee: string }) => manager || item.assignee === staff.username;
    const shifts = loadFromStorage<StaffShift[]>(KEYS.shifts, []);
    return {
      manager, staff: staff.username,
      exchangeOptions: shifts.filter(shift => shift.date >= todayISO() && !shift.cancelledAt && !shift.clockIn),
      exchanges: loadFromStorage<ShiftExchange[]>(KEYS.exchanges, []).filter(row => manager || row.from === staff.username || row.to === staff.username),
      people: manager ? [...new Set(config.roleAccounts.map((item) => item.username))] : [staff.username],
      tasks: loadFromStorage<StaffTask[]>(KEYS.tasks, []).filter(visible),
      shifts: loadFromStorage<StaffShift[]>(KEYS.shifts, []).filter(visible),
      leaves: loadFromStorage<StaffLeave[]>(KEYS.leaves, []).filter(visible),
      payroll: loadFromStorage<Payroll[]>(KEYS.payroll, []).filter(visible),
      members: manager ? customers().map(({ id, name }) => ({ id, name, tier: loadFromStorage<Member[]>(KEYS.members, []).find((item) => item.customerId === id)?.tier ?? 'Regular' })) : [],
      points: manager ? loadFromStorage<PointEntry[]>(KEYS.points, []) : [],
      invoices: manager ? loadFromStorage<POSGroomingTransaction[]>(KEYS.posTransactions, []).filter((tx) => !!tx.customerId).map((tx) => ({ id: tx.id, customerId: tx.customerId })) : [],
    };
  }

  async assignTask(task: StaffTask) {
    this.supervisor('create');
    const config = await this.getAppConfig();
    const tasks = loadFromStorage<StaffTask[]>(KEYS.tasks, []);
    if (tasks.some((item) => item.id === task.id)) return;
    if (!task.name.trim() || !task.due || !config.roleAccounts.some((role) => role.username === task.assignee)) throw new Error('Isi tugas, tenggat, dan PIC terdaftar.');
    saveToStorage(KEYS.tasks, [{ ...task, status: 'Pending' }, ...tasks]);
  }

  async advanceTask(id: string) {
    const staff = this.staffFor('workforce', 'edit');
    const tasks = loadFromStorage<StaffTask[]>(KEYS.tasks, []);
    const task = tasks.find((item) => item.id === id && item.assignee === staff.username);
    if (!task) throw new Error('Tugas tidak tersedia untuk akun ini.');
    task.status = task.status === 'Pending' ? 'In Progress' : 'Completed';
    saveToStorage(KEYS.tasks, tasks);
  }

  async assignShift(shift: StaffShift) {
    this.supervisor('create');
    const config = await this.getAppConfig();
    const shifts = loadFromStorage<StaffShift[]>(KEYS.shifts, []);
    if (shifts.some((item) => item.id === shift.id)) return;
    if (!shift.date || !shift.start || !shift.end || shift.start >= shift.end || !config.roleAccounts.some((role) => role.username === shift.assignee)) throw new Error('Isi staf, tanggal, dan rentang jam shift.');
    const leaves = loadFromStorage<StaffLeave[]>(KEYS.leaves, []);
    if (leaves.some((leave) => leave.assignee === shift.assignee && leave.status === 'Disetujui' && leave.from <= shift.date && shift.date <= leave.to) ||
        shifts.some((item) => !item.cancelledAt && item.assignee === shift.assignee && item.date === shift.date && shift.start < item.end && shift.end > item.start)) throw new Error('Shift bentrok dengan shift atau cuti yang sudah ada.');
    saveToStorage(KEYS.shifts, [shift, ...shifts]);
  }

  async cancelShift(id: string) {
    this.supervisor('approve');
    const shifts = loadFromStorage<StaffShift[]>(KEYS.shifts, []);
    const shift = shifts.find((item) => item.id === id);
    if (!shift || shift.clockIn || shift.date < todayISO()) throw new Error('Shift yang sudah dimulai atau berlalu tetap disimpan dalam riwayat.');
    shift.cancelledAt ??= new Date().toISOString();
    saveToStorage(KEYS.shifts, shifts);
  }

  async attendShift(id: string, kind: 'confirmed' | 'clockIn' | 'clockOut') {
    const staff = this.staffFor('workforce', 'edit');
    const shifts = loadFromStorage<StaffShift[]>(KEYS.shifts, []);
    const shift = shifts.find((item) => item.id === id && item.assignee === staff.username);
    if (!shift || shift.cancelledAt) throw new Error('Shift tidak tersedia untuk akun ini.');
    if (shift[kind]) return;
    if (kind !== 'confirmed' && (!shift.confirmed || shift.date !== todayISO() || (kind === 'clockOut' && !shift.clockIn))) throw new Error('Konfirmasi shift serta ikuti urutan absensi pada hari yang dijadwalkan.');
    shift[kind] = new Date().toISOString();
    saveToStorage(KEYS.shifts, shifts);
  }

  requestShiftExchange(id: string, offeredId: string, requestedId: string) {
    const staff = this.staffFor('workforce', 'create');
    const shifts = loadFromStorage<StaffShift[]>(KEYS.shifts, []);
    const offered = shifts.find(shift => shift.id === offeredId);
    const requested = shifts.find(shift => shift.id === requestedId);
    if (!offered || !requested || offered.assignee !== staff.username || offered.assignee === requested.assignee ||
        [offered, requested].some(shift => shift.date < todayISO() || shift.clockIn || shift.cancelledAt)) {
      throw new Error('Pilih shift aktif milik Anda dan milik rekan.');
    }
    const list = loadFromStorage<ShiftExchange[]>(KEYS.exchanges, []);
    if (list.some(row => row.id === id)) return;
    if (list.some(row => row.status.startsWith('Menunggu') && [row.offeredId, row.requestedId].some(value => value === offeredId || value === requestedId))) {
      throw new Error('Salah satu shift sedang diajukan.');
    }
    saveToStorage(KEYS.exchanges, [{ id, offeredId, requestedId, from: staff.username, to: requested.assignee, status: 'Menunggu rekan' }, ...list]);
  }

  reviewShiftExchange(id: string, approve: boolean) {
    const staff = this.staffFor('workforce', 'edit');
    const exchanges = loadFromStorage<ShiftExchange[]>(KEYS.exchanges, []);
    const row = exchanges.find(item => item.id === id);
    if (!row || !row.status.startsWith('Menunggu')) throw new Error('Pengajuan sudah diproses atau tidak ditemukan.');
    if (row.status === 'Menunggu rekan') {
      if (row.to !== staff.username) throw new Error('Hanya rekan yang dituju dapat merespons.');
      row.status = approve ? 'Menunggu supervisor' : 'Ditolak';
      row.reviewer = staff.username;
      saveToStorage(KEYS.exchanges, exchanges);
      return;
    }
    this.supervisor('approve');
    if (!approve) {
      row.status = 'Ditolak';
      row.reviewer = staff.username;
      saveToStorage(KEYS.exchanges, exchanges);
      return;
    }
    const shifts = loadFromStorage<StaffShift[]>(KEYS.shifts, []);
    const offered = shifts.find(shift => shift.id === row.offeredId);
    const requested = shifts.find(shift => shift.id === row.requestedId);
    if (!offered || !requested || offered.assignee !== row.from || requested.assignee !== row.to ||
        [offered, requested].some(shift => shift.date < todayISO() || shift.clockIn || shift.cancelledAt)) {
      throw new Error('Jadwal telah berubah. Tolak pengajuan ini dan buat pengajuan baru.');
    }
    const leaves = loadFromStorage<StaffLeave[]>(KEYS.leaves, []);
    const swapped = [{ ...offered, assignee: row.to, confirmed: undefined }, { ...requested, assignee: row.from, confirmed: undefined }];
    const other = shifts.filter(shift => shift.id !== offered.id && shift.id !== requested.id);
    for (const next of swapped) {
      if (other.some(shift => shift.assignee === next.assignee && shift.date === next.date && !shift.cancelledAt &&
          next.start < shift.end && next.end > shift.start) || leaves.some(leave => leave.assignee === next.assignee &&
          leave.status === 'Disetujui' && leave.from <= next.date && next.date <= leave.to)) {
        throw new Error('Pertukaran bentrok dengan shift lain atau cuti.');
      }
    }
    row.status = 'Disetujui';
    row.reviewer = staff.username;
    commitOperations({ [KEYS.exchanges]: exchanges, [KEYS.shifts]: [...other, ...swapped] });
  }

  async requestLeave(id: string, from: string, to: string, reason: string) {
    const staff = this.staffFor('workforce', 'create');
    if (!reason.trim() || !from || !to || from < todayISO() || from > to) throw new Error('Isi alasan dan rentang cuti yang valid.');
    const leaves = loadFromStorage<StaffLeave[]>(KEYS.leaves, []);
    if (leaves.some((item) => item.id === id)) return;
    if (leaves.some((item) => item.assignee === staff.username && item.status !== 'Ditolak' && from <= item.to && to >= item.from)) throw new Error('Pengajuan bertabrakan dengan cuti yang sudah tercatat.');
    saveToStorage(KEYS.leaves, [{ id, assignee: staff.username, from, to, reason, status: 'Diajukan' }, ...leaves]);
  }

  async reviewLeave(id: string, approve: boolean) {
    const staff = this.supervisor('approve');
    const leaves = loadFromStorage<StaffLeave[]>(KEYS.leaves, []);
    const leave = leaves.find((item) => item.id === id && item.status === 'Diajukan');
    if (!leave) throw new Error('Pengajuan telah diproses.');
    const shifts = loadFromStorage<StaffShift[]>(KEYS.shifts, []);
    if (approve && shifts.some((shift) => !shift.cancelledAt && shift.assignee === leave.assignee && leave.from <= shift.date && shift.date <= leave.to)) throw new Error('Cuti bertabrakan dengan shift aktif.');
    leave.status = approve ? 'Disetujui' : 'Ditolak';
    leave.reviewer = staff.username;
    saveToStorage(KEYS.leaves, leaves);
  }

  async createPayroll(input: Pick<Payroll, 'assignee' | 'month' | 'base' | 'commissionRate' | 'groomingPic' | 'allowance' | 'deductions'>) {
    const staff = this.supervisor('finalize');
    const config = await this.getAppConfig();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(input.month) || ![input.base, input.commissionRate, input.allowance, input.deductions].every((amount) => Number.isSafeInteger(amount) && amount >= 0)) throw new Error('Isi periode dan nominal payroll yang valid.');
    if (!config.roleAccounts.some((item) => item.username === input.assignee)) throw new Error('Akun staf tidak ditemukan.');
    const payroll = loadFromStorage<Payroll[]>(KEYS.payroll, []);
    const id = `SLIP-${input.assignee}-${input.month}`;
    if (payroll.some((item) => item.id === id || payrollPeriodConflict(item, input))) throw new Error('Slip untuk staf dan periode ini sudah terbit.');
    const reservations = loadFromStorage<Reservation[]>(KEYS.reservations, []);
    const completedSteps = countPayrollSteps(reservations, input.groomingPic || input.assignee, input.month);
    const net = input.base + input.commissionRate * completedSteps + input.allowance - input.deductions;
    if (!Number.isSafeInteger(net) || net < 0) throw new Error('Gaji bersih tidak valid.');
    saveToStorage(KEYS.payroll, [{ ...input, id, completedSteps, net, at: new Date().toISOString(), actor: staff.username }, ...payroll]);
  }

  async setMemberTier(customerId: string, tier: Member['tier']) {
    this.supervisor('edit');
    if (!customers().some((item) => item.id === customerId) || !['Regular', 'Silver', 'Gold'].includes(tier)) throw new Error('Pilih pelanggan dan tingkat membership.');
    const members = loadFromStorage<Member[]>(KEYS.members, []);
    saveToStorage(KEYS.members, [{ customerId, tier }, ...members.filter((item) => item.customerId !== customerId)]);
  }

  async memberData() {
    const customer = currentCustomer();
    if (!customer) return null;
    return {
      tier: loadFromStorage<Member[]>(KEYS.members, []).find((item) => item.customerId === customer.id)?.tier ?? 'Regular',
      entries: loadFromStorage<PointEntry[]>(KEYS.points, []).filter((item) => item.customerId === customer.id),
    };
  }

  async demoPosBenefit(invoiceId: string, apply = false) {
    const staff = this.staffFor('pos', apply ? 'finalize' : 'view');
    if (!isDemoSeedEnabled()) return null;
    const tx = loadFromStorage<POSGroomingTransaction[]>(KEYS.posTransactions, []).find(row => row.id === invoiceId);
    if (!tx?.customerId || !loadFromStorage<Member[]>(KEYS.members, []).some(row => row.customerId === tx.customerId && row.tier === 'Silver')) return null;
    const balance = paymentBalance(tx);
    const points = !balance.voided && !balance.due ? demoSilverPoints(balance.net) : 0;
    const recorded = loadFromStorage<PointEntry[]>(KEYS.points, []).some(row => row.source === invoiceId);
    if (apply && points > 0 && !recorded) {
      this.storeEarnedPoints({ id: `DEMO-BENEFIT-${invoiceId}`, customerId: tx.customerId, delta: points,
        reason: 'Benefit Silver (Simulasi)', source: invoiceId }, staff.username);
      return { points, recorded: true };
    }
    return { points, recorded };
  }

  private storeEarnedPoints(entry: Omit<PointEntry, 'actor' | 'date'>, actor: string) {
    const entries = loadFromStorage<PointEntry[]>(KEYS.points, []);
    if (entries.some(row => row.source === entry.source || row.id === entry.id)) return;
    saveToStorage(KEYS.points, [{ ...entry, actor, date: new Date().toISOString() }, ...entries]);
  }

  async changePoints(input: { id: string; customerId: string; delta: number; reason: string; source?: string; reversalOf?: string }) {
    const staff = this.supervisor('approve');
    const entries = loadFromStorage<PointEntry[]>(KEYS.points, []);
    if (entries.some((entry) => entry.id === input.id)) return;
    if (!customers().some((account) => account.id === input.customerId) || !input.reason.trim()) throw new Error('Pilih akun pelanggan dan isi alasan.');
    if (input.reversalOf) {
      const original = entries.find((entry) => entry.id === input.reversalOf && entry.customerId === input.customerId && !entry.reversalOf);
      if (!original || entries.some((entry) => entry.reversalOf === input.reversalOf)) throw new Error('Entri poin tidak dapat dibalik.');
      input.delta = -original.delta;
    } else if (input.delta > 0) {
      const invoice = loadFromStorage<POSGroomingTransaction[]>(KEYS.posTransactions, []).find((item) => item.id === input.source && item.customerId === input.customerId);
      if (!invoice || paymentBalance(invoice).voided || paymentBalance(invoice).due > 0 || entries.some((entry) => entry.source === input.source)) throw new Error('Poin masuk memerlukan invoice lunas yang belum digunakan.');
    }
    const balance = entries.filter((entry) => entry.customerId === input.customerId).reduce((sum, entry) => sum + entry.delta, 0);
    if (!Number.isSafeInteger(input.delta) || !input.delta || balance + input.delta < 0) throw new Error('Nominal poin atau saldo tidak valid.');
    saveToStorage(KEYS.points, [{ ...input, date: new Date().toISOString(), actor: staff.username }, ...entries]);
  }

  private checkedDemoReservationIds = false;

  private repairDemoReservationIds() {
    if (this.checkedDemoReservationIds) return;
    const list = loadFromStorage<Reservation[]>(KEYS.reservations, []);
    if (!list.some(item => item.id === 'demo-res-008') && list.some(item => item.id === 'demo-res-007' && item.petName === 'Luna')) {
      const index = list.findIndex(item => item.id === 'demo-res-007' && item.petName === 'Mochi' && item.ownerName === 'Kak Merry');
      if (index >= 0) {
        const item = list[index];
        const original = reservationIdentity({ id: item.id } as Reservation);
        const repaired = { ...item, id: 'demo-res-008' };
        for (const key of ['bookingId', 'registrationId', 'visitId', 'customerId', 'petId'] as const) {
          if (repaired[key] === original[key]) delete repaired[key];
        }
        list[index] = reservationIdentity(repaired);
        saveToStorage(KEYS.reservations, list);
      }
    }
    this.checkedDemoReservationIds = true;
  }

  private ensureSeeded(): void {
    if (!isDemoSeedEnabled()) return;
    try {
      this.repairDemoReservationIds();
      const version = localStorage.getItem(DEMO_FLAG);
      if (version === DEMO_SEED_VERSION) return;
      const reservations = loadFromStorage<Reservation[]>(KEYS.reservations, []);
      if (!reservations.length && version === null) {
        seedDemoDataToStorage((key, value) => saveToStorage(key, value));
      } else if (reservations.some((item) => item.customerId === demoCustomer.id || /^demo-res-00[1-8]$/.test(item.id))) {
        const demo = buildDemoCommission(reservations);
        const payroll = loadFromStorage<Payroll[]>(KEYS.payroll, []);
        const newReservations = demo.reservations.filter((sample) => !reservations.some((item) => item.id === sample.id));
        const newSlips = missingDemoPayroll(demo.payroll, payroll);
        if (newReservations.length || newSlips.length) {
          commitOperations({
            [KEYS.reservations]: [...reservations, ...newReservations],
            [KEYS.payroll]: [...payroll, ...newSlips],
          });
        }
      }
      localStorage.setItem(DEMO_FLAG, DEMO_SEED_VERSION);
    } catch {
      // localStorage diblokir — abaikan
    }
  }

  private storefrontChecked = false;

  private ensureDemoStorefront() {
    this.ensureSeeded();
    if (!isDemoSeedEnabled() || this.storefrontChecked) return;
    const collections = readStorage<Record<string, unknown>>(OPERATIONS_KEY, {});
    const inventory = loadFromStorage<InventoryItem[]>(KEYS.inventory, []);
    const movements = loadFromStorage<StockMovement[]>(MOVEMENTS, []);
    const roomsConfigured = Object.hasOwn(collections, KEYS.hotelRooms) || localStorage.getItem(KEYS.hotelRooms) !== null;
    const { rooms, catalog } = buildDemoStorefront();
    const demoProductIds = new Set(catalog.map(item => item.id));
    const catalogConfigured = inventory.some(item => item.shop || demoProductIds.has(item.id)) ||
      movements.some(item => demoProductIds.has(item.itemId));
    const patch: Record<string, unknown> = {};
    if (!roomsConfigured) patch[KEYS.hotelRooms] = rooms;
    if (!catalogConfigured) {
      patch[KEYS.inventory] = [...inventory, ...catalog];
      patch[MOVEMENTS] = [...movements, ...catalog.map(item => ({
        id: 'opening-' + item.id, itemId: item.id, delta: item.stock, balance: item.stock, sourceId: 'demo-storefront',
        reason: 'Saldo awal katalog demo', timestamp: new Date().toISOString(), pic: 'Data demo',
      } satisfies StockMovement))];
    }
    if (Object.keys(patch).length) commitOperations(patch);
    this.storefrontChecked = true;
  }

  findVerifiedCustomer(email: string): Customer | undefined {
    const existing = customerByEmail(email);
    if (existing || !isDemoSeedEnabled() || normalizeEmail(email) !== demoCustomer.email) return existing;
    if (customers().some((item) => item.id === demoCustomer.id)) return undefined;

    const { transactions, collections } = buildDemoServices();
    const invoices = transactions.filter((item) => item.sources?.some((source) => source.kind === 'clinic' || source.kind === 'hotel'));
    const groomingIds = new Set(invoices.flatMap((item) => item.sources ?? []).filter((source) => source.kind === 'grooming').map((source) => source.id));
    const samples = {
      [KEYS.reservations]: collections.jeje_cached_reservations.filter((item) => groomingIds.has(item.id)),
      [KEYS.appointments]: collections.jpc_appointments.filter((item) => item.status === 'Completed'),
      [KEYS.inpatients]: collections.jpc_inpatients.filter((item) => item.status === 'Sudah Pulang'),
      [KEYS.surgeries]: collections.jpc_surgeries.filter((item) => item.status === 'Selesai'),
      [KEYS.vaccinations]: collections.jpc_vaccinations,
      [KEYS.hotelStays]: collections.hotelStays.filter((item) => item.status === 'Checked Out'),
      [KEYS.shopOrders]: collections.shopOrders.filter((item) => item.status === 'Diserahkan'),
      [KEYS.posTransactions]: invoices,
      [KEYS.documents]: collections.issuedDocuments,
      [KEYS.members]: collections.members,
      [KEYS.points]: collections.pointEntries,
    };
    const patch: Record<string, unknown> = {};
    for (const [key, rows] of Object.entries(samples)) appendDemoEntries(patch, key, rows);
    saveCustomerWithOperations(demoCustomer, patch);
    return demoCustomer;
  }

  loadServiceDemo(): boolean {
    if (!isDemoSeedEnabled()) throw new Error('Data demo dinonaktifkan pada build ini.');
    const actor = this.requireAction('edit');
    if (actor?.role !== 'Administrator') throw new Error('Memuat demo memerlukan Administrator.');
    const profiles = customers();
    if (profiles.some((item) => item.email.toLowerCase() === demoCustomer.email && item.id !== demoCustomer.id)) throw new Error('Email contoh sudah dipakai oleh akun lain.');
    const { catalog, transactions, collections } = buildDemoServices(
      loadFromStorage<Reservation[]>(KEYS.reservations, []),
      loadFromStorage<POSGroomingTransaction[]>(KEYS.posTransactions, []),
    );
    const patch: Record<string, unknown> = {};
    appendDemoEntries(patch, KEYS.inventory, catalog);
    appendDemoEntries(patch, KEYS.posTransactions, transactions);
    const openingStock = new Set(loadFromStorage<StockMovement[]>(MOVEMENTS, [])
      .filter(movement => movement.sourceId === 'demo-storefront').map(movement => movement.itemId));
    const { payroll: demoPayroll, ...services } = collections;
    for (const [key, values] of Object.entries(services)) {
      appendDemoEntries(patch, key, key === MOVEMENTS ? collections.stockMovements.filter(movement => !openingStock.has(movement.itemId)) : values);
    }
    const payroll = loadFromStorage<Payroll[]>(KEYS.payroll, []);
    const missingPayroll = missingDemoPayroll(demoPayroll, payroll);
    if (missingPayroll.length) patch[KEYS.payroll] = [...payroll, ...missingPayroll];
    if (Object.keys(patch).length > 0) commitOperations(patch);
    const configured = loadFromStorage<Partial<AppConfig>>(KEYS.config, {});
    const accounts = configured.roleAccounts ?? loadFromStorage('jeje_cached_roleAccounts', DEFAULT_APP_CONFIG.roleAccounts);
    const exampleDoctor = DEFAULT_APP_CONFIG.roleAccounts.find(row => row.username === 'dokter-demo');
    const addDoctor = exampleDoctor && !accounts.some(row => row.username === exampleDoctor.username || row.password === exampleDoctor.password);
    const rates = { ...DEFAULT_APP_CONFIG.clinicalRates, ...configured.clinicalRates };
    const configChanged = !!addDoctor || (configured.clinicalRates !== undefined && JSON.stringify(rates) !== JSON.stringify(configured.clinicalRates));
    if (configChanged) saveToStorage(KEYS.config, { ...configured, clinicalRates: rates,
      ...(addDoctor ? { roleAccounts: [...accounts, exampleDoctor] } : {}) });
    let profileChanged = false;
    const saved = profiles.find(item => item.id === demoCustomer.id);
    if (!saved) writeStorage(customerKey, [...profiles, demoCustomer]);
    else {
      const pets = saved.pets.map(pet => {
        const example = demoCustomer.pets.find(item => item.id === pet.id);
        if (!example) return pet;
        return { ...example, ...pet, weights: pet.weights.length ? pet.weights : example.weights };
      });
      profileChanged = JSON.stringify(pets) !== JSON.stringify(saved.pets);
      if (profileChanged) writeStorage(customerKey, profiles.map(item => item.id === saved.id ? { ...saved, pets } : item));
    }
    return !saved || profileChanged || configChanged || Object.keys(patch).length > 0;
  }

  /** Hapus seluruh data & regenerasi data dummy demo. */
  resetDemoData(): void {
    if (!isDemoSeedEnabled()) return;
    try {
      localStorage.removeItem(OPERATIONS_KEY);
      Object.values(KEYS).forEach((key) => localStorage.removeItem(key));
      seedDemoDataToStorage((key, value) => saveToStorage(key, value));
      if (currentCustomer()?.id === demoCustomer.id) setCustomerSession(null);
      localStorage.setItem(DEMO_FLAG, DEMO_SEED_VERSION);
    } catch {
      /* diabaikan */
    }
  }

  // --- Reservasi ---
  async getReservations(): Promise<Reservation[]> {
    this.ensureSeeded();
    return mapAttachments(loadFromStorage<Reservation[]>(KEYS.reservations, []).map(reservationIdentity), 'load');
  }

  async saveReservation(res: Reservation): Promise<void> {
    res = await mapAttachments(res, 'store');
    const config = await this.getAppConfig();
    const list = loadFromStorage<Reservation[]>(KEYS.reservations, []);
    const oldSlot = list.find((item) => item.id === res.id);
    if (!oldSlot || oldSlot.date !== res.date || oldSlot.timeSlot !== res.timeSlot || (oldSlot.status === 'Cancelled' && res.status !== 'Cancelled')) {
      try {
        checkBooking(res.date, res.timeSlot, 'grooming', [res.petId], config, list.filter((item) => item.id !== res.id), [...this.appointmentRecords(), ...this.boosterSlots()]);
      } catch (error) {
        if (!res.overrideReason?.trim()) throw error;
        res = { ...res, overrideActor: this.requireAction('approve')?.username };
      }
    }
    const idx = list.findIndex((r) => r.id === res.id);
    const staff = this.requireAction(idx < 0 ? 'create' : 'edit', true);
    if (!staff && (res.status !== 'Waiting' || res.materialsUsed?.length)) throw new Error('Reservasi publik harus menunggu verifikasi.');
    if (res.status === 'Completed') {
      if (oldSlot?.status !== 'Completed') this.requireAction('finalize');
      if ((oldSlot?.status !== 'Completed' || JSON.stringify(oldSlot.steps) !== JSON.stringify(res.steps)) &&
          !groomingStagesComplete(res.steps)) throw new Error('Selesaikan kelima tahap grooming sebelum menandai layanan selesai.');
    }
    const before = list[idx]?.materialsUsed ?? [];
    const old = idx >= 0 ? reservationIdentity(list[idx]) : undefined;
    const value = reservationIdentity({ ...old, ...res, customerId: res.customerId ?? old?.customerId, petId: res.petId ?? old?.petId });
    if (idx >= 0) list[idx] = value;
    else list.unshift(value);
    commitOperations({ [KEYS.reservations]: list, ...stockPatch(before, res.materialsUsed ?? [], res.id, 'Pemakaian grooming', res.steps.map((step) => step.pic).filter(Boolean).join(', ') || 'Grooming') });
  }

  async saveReservations(list: Reservation[]): Promise<void> {
    list = await mapAttachments(list, 'store');
    const config = await this.getAppConfig();
    saveToStorage(KEYS.reservations, this.prepareGroomingReservations(list, config));
  }

  async bookCustomerGrooming(list: Reservation[], profile: Customer, verifiedEmail?: string): Promise<Customer> {
    list = await mapAttachments(list, 'store');
    const config = await this.getAppConfig();
    const signedIn = currentCustomer();
    const email = normalizeEmail(profile.email);
    if (signedIn ? signedIn.id !== profile.id || normalizeEmail(signedIn.email) !== email
      : !verifiedEmail || email !== verifiedEmail || customerByEmail(email) || customers().some((item) => item.id === profile.id)) {
      throw new Error('Verifikasi email untuk melanjutkan reservasi.');
    }
    const currentPets = signedIn?.pets ?? [];
    const updated = {
      ...(signedIn ?? profile),
      name: signedIn?.name || profile.name,
      phone: signedIn?.phone || profile.phone,
      address: signedIn?.address || profile.address,
      pets: [...currentPets, ...profile.pets.filter((pet) => !currentPets.some((item) => item.id === pet.id))],
    };
    if (!list.length || list.some((row) => row.customerId !== updated.id || !updated.pets.some((pet) => pet.id === row.petId))) {
      throw new Error('Pilih hewan dari profil Anda.');
    }
    const reservations = this.prepareGroomingReservations(list, config);
    saveCustomerWithOperations(updated, { [KEYS.reservations]: reservations });
    return updated;
  }

  private prepareGroomingReservations(list: Reservation[], config: AppConfig) {
    const existing = loadFromStorage<Reservation[]>(KEYS.reservations, []);
    const clinic = [...this.appointmentRecords(), ...this.boosterSlots()];
    list.forEach((res) => {
      const idx = existing.findIndex((r) => r.id === res.id);
      if (idx >= 0) throw new Error('Reservasi ini sudah tercatat.');
      this.requireAction('create', true);
      if (res.status !== 'Waiting' || res.materialsUsed?.length) throw new Error('Reservasi publik harus menunggu verifikasi.');
      checkBooking(res.date, res.timeSlot, 'grooming', [res.petId], config, existing, clinic);
      existing.unshift(reservationIdentity(res));
    });
    return existing;
  }

  async deleteReservation(id: string): Promise<void> {
    this.requireAction('delete');
    const list = loadFromStorage<Reservation[]>(KEYS.reservations, []);
    if (list.some((item) => item.id === id && item.materialsUsed?.length)) throw new Error('Riwayat pemakaian stok wajib dipertahankan.');
    saveToStorage(
      KEYS.reservations,
      list.filter((r) => r.id !== id)
    );
  }

  private boosterSlots(excludeId?: string) {
    return loadFromStorage<VaccinationRecord[]>(KEYS.vaccinations, [])
      .filter((r) => r.id !== excludeId && r.status !== 'Dibatalkan' && r.nextDueDate && r.boosterSlot)
      .map((r) => ({ date: r.nextDueDate!, timeSlot: r.boosterSlot!, pets: [r.patient], status: 'Waiting', doctorName: r.veterinarianName }));
  }

  private appointmentRecords() {
    return loadFromStorage<Appointment[]>(KEYS.appointments, []).map(appointmentIdentity);
  }

  // --- Appointment klinik ---
  async getAppointments(): Promise<Appointment[]> {
    this.ensureSeeded();
    return mapAttachments(this.appointmentRecords(), 'load');
  }

  async saveAppointment(appointment: Appointment): Promise<void> {
    appointment = await mapAttachments(appointment, 'store');
    const config = await this.getAppConfig();
    const list = loadFromStorage<Appointment[]>(KEYS.appointments, []);
    const oldSlot = list.find((item) => item.id === appointment.id);
    if (!oldSlot || oldSlot.date !== appointment.date || oldSlot.timeSlot !== appointment.timeSlot ||
        oldSlot.doctorName !== appointment.doctorName || (oldSlot.status === 'Cancelled' && appointment.status !== 'Cancelled')) {
      try {
        checkBooking(appointment.date, appointment.timeSlot, 'clinic', appointment.pets.map((pet) => pet.petId), config,
          loadFromStorage(KEYS.reservations, []), [...list.filter((item) => item.id !== appointment.id), ...this.boosterSlots()], appointment.doctorName);
      } catch (error) {
        if (appointment.accommodation !== 'Walk-in' || !appointment.overrideReason?.trim()) throw error;
        appointment = { ...appointment, overrideActor: this.requireAction('approve')?.username };
      }
    }
    const idx = list.findIndex((a) => a.id === appointment.id);
    const staff = this.requireAction(idx < 0 ? 'create' : 'edit', true);
    if (!staff && (appointment.status !== 'Waiting' || appointment.confirmedAt || appointment.checkedInAt || appointment.inventoryCommittedAt || appointment.billClosed)) throw new Error('Booking publik harus menunggu verifikasi.');
    if (idx >= 0 && appointment.status === 'Completed' && list[idx].status !== 'Completed') this.requireAction('finalize');
    if (idx >= 0 && !list[idx].confirmedAt && appointment.confirmedAt) this.requireAction('approve');
    const previous = list[idx];
    if (previous?.status === 'Completed' && (appointment.status !== 'Completed' || JSON.stringify(appointmentIdentity(previous).pets) !== JSON.stringify(appointmentIdentity(appointment).pets) || JSON.stringify(previous.amendments) !== JSON.stringify(appointment.amendments))) {
      throw new Error('Pemeriksaan sudah final. Tambahkan amendment pada riwayat pasien.');
    }
    if (previous?.status === 'Completed') return;
    if (previous?.billClosed) throw new Error('Tagihan telah dibayar. Perubahan memerlukan koreksi transaksi.');
    const committing = appointment.status === 'Completed' && !previous?.inventoryCommittedAt;
    const next = appointmentIdentity({
      ...appointment,
      customerId: appointment.customerId ?? previous?.customerId,
      inventoryCommittedAt: previous?.inventoryCommittedAt ?? (committing ? new Date().toISOString() : undefined),
    });
    if (idx >= 0) list[idx] = next;
    else list.unshift(next);
    const previousUsage = previous?.inventoryCommittedAt ? clinicBill(previous) : [];
    const nextUsage = next.inventoryCommittedAt ? clinicBill(next) : [];
    commitOperations({ [KEYS.appointments]: list, ...stockPatch(previousUsage, nextUsage, next.id, 'Pemakaian klinik', next.doctorName || 'Klinik') });
  }

  async linkPatient(from: string, to: string) {
    this.requireAction('edit');
    const reservations = loadFromStorage<Reservation[]>(KEYS.reservations, []).map(reservationIdentity);
    const appointments = this.appointmentRecords();
    const stays = loadFromStorage<Inpatient[]>(KEYS.inpatients, []).map((item) => inpatientIdentity(item, appointments));
    const patients = [...reservations, ...stays, ...appointments.flatMap((a) => a.pets.map((p) => ({ ...p, customerId: a.customerId })))];
    const target = patients.find((p) => p.petId === to);
    if (!target || !patients.some((p) => p.petId === from) || from === to) throw new Error('Pilih dua pasien berbeda.');
    const link = <T extends { petId?: string; customerId?: string }>(p: T) => p.petId === from ? { ...p, petId: to, customerId: target.customerId } : p;
    const linkedAppointments = appointments.map((a) => {
      if (!a.pets.some((p) => p.petId === from)) return a;
      if (a.pets.some((p) => p.petId === to) || (a.pets.length > 1 && a.customerId !== target.customerId)) throw new Error('Periksa booking multihewan ini sebelum mengubah pemilik.');
      return { ...a, customerId: target.customerId, pets: a.pets.map(link), amendments: a.amendments?.map((entry) => entry.petId === from ? { ...entry, petId: to } : entry) };
    });
    const clinical = <T extends { id: string; patient: Surgery['patient']; sourceId?: string }>(items: T[]) =>
      items.map((item) => ({ ...item, patient: link(clinicalIdentity(item.patient, item.sourceId ?? item.id, appointments)) }));
    commitOperations({
      [KEYS.reservations]: reservations.map(link), [KEYS.inpatients]: stays.map(link), [KEYS.appointments]: linkedAppointments,
      [KEYS.surgeries]: clinical(loadFromStorage<Surgery[]>(KEYS.surgeries, [])),
      [KEYS.vaccinations]: clinical(loadFromStorage<VaccinationRecord[]>(KEYS.vaccinations, [])),
      [KEYS.clinicalFollowUps]: clinical(loadFromStorage<ClinicalFollowUp[]>(KEYS.clinicalFollowUps, [])),
    });
  }

  async amendAppointment(id: string, petId: string, reason: string, note: string, actor: string) {
    const session = this.requireAction('edit');
    const list = this.appointmentRecords();
    const record = list.find((item) => item.id === id);
    if (record?.status !== 'Completed' || !record.pets.some((pet) => pet.petId === petId) || !reason.trim() || !note.trim()) throw new Error('Lengkapi alasan dan koreksi untuk pasien yang sudah selesai.');
    record.amendments = [...(record.amendments ?? []), { petId, reason, note, actor: session?.username ?? actor, timestamp: new Date().toISOString() }];
    saveToStorage(KEYS.appointments, list);
  }

  async deleteAppointment(id: string): Promise<void> {
    this.requireAction('delete');
    const list = loadFromStorage<Appointment[]>(KEYS.appointments, []);
    if (list.some((item) => item.id === id && (item.billClosed || item.inventoryCommittedAt))) {
      throw new Error('Kunjungan dengan pemakaian stok atau pembayaran tidak dapat dihapus.');
    }
    saveToStorage(
      KEYS.appointments,
      list.filter((a) => a.id !== id)
    );
  }

  // --- Rawat inap ---
  async getInpatients(): Promise<Inpatient[]> {
    this.ensureSeeded();
    return loadFromStorage<Inpatient[]>(KEYS.inpatients, []).map((item) => inpatientIdentity(item, this.appointmentRecords()));
  }

  async saveInpatient(inpatient: Inpatient): Promise<void> {
    const list = loadFromStorage<Inpatient[]>(KEYS.inpatients, []);
    const idx = list.findIndex((item) => item.id === inpatient.id);
    this.requireAction(idx < 0 ? 'create' : 'edit');
    if (inpatient.status !== 'Sudah Pulang' && (!list[idx] || list[idx].cageNumber !== inpatient.cageNumber)) {
      const active = list.filter((item) => item.id !== inpatient.id && item.status !== 'Sudah Pulang');
      const capacity = Number(localStorage.getItem('jpc_inpatient_capacity')) || 12;
      if (active.length >= capacity) throw new Error('Kapasitas rawat inap sudah penuh.');
      if (inpatient.cageNumber && active.some((item) => item.cageNumber?.trim().toLowerCase() === inpatient.cageNumber.trim().toLowerCase())) throw new Error('Kandang tersebut sedang ditempati pasien aktif.');
    }
    if (list[idx]?.status === 'Sudah Pulang') throw new Error('Pasien telah dipulangkan. Riwayat persetujuan terkunci.');
    if (inpatient.status === 'Sudah Pulang') {
      const session = readStorage<{ state?: { session?: { username: string; role: string } } }>('jpc_app_state', {}).state?.session;
      this.requireAction('approve');
      if (!session || !isDischargeRole(session.role)) throw new Error('Persetujuan dokter atau supervisor diperlukan.');
      inpatient = { ...inpatient, dischargeApproval: { actor: session.username, role: session.role, timestamp: new Date().toISOString() } };
    }
    const before = list[idx]?.dailyNotes.flatMap((note) => note.inventoryItems) ?? [];
    const next = inpatientIdentity({ ...list[idx], ...inpatient }, this.appointmentRecords());
    if (idx >= 0) list[idx] = next;
    else list.unshift(next);
    commitOperations({ [KEYS.inpatients]: list, ...stockPatch(before, inpatient.dailyNotes.flatMap((note) => note.inventoryItems), inpatient.id, 'Observasi rawat inap', inpatient.dailyNotes.at(-1)?.checkedBy || inpatient.doctorName) });
  }

  async deleteInpatient(id: string): Promise<void> {
    this.requireAction('delete');
    const list = loadFromStorage<Inpatient[]>(KEYS.inpatients, []);
    if (list.some((item) => item.id === id && item.dailyNotes.some((note) => note.inventoryItems.length))) throw new Error('Riwayat pemakaian stok wajib dipertahankan.');
    saveToStorage(KEYS.inpatients, list.filter((item) => item.id !== id));
  }

  // --- Operasi / bedah ---
  async getSurgeries(): Promise<Surgery[]> {
    this.ensureSeeded();
    const appointments = this.appointmentRecords();
    return mapAttachments(loadFromStorage<Surgery[]>(KEYS.surgeries, []).map((item) => ({
      ...item, patient: clinicalIdentity(item.patient, item.id, appointments),
    })), 'load');
  }

  async saveSurgery(surgery: Surgery): Promise<void> {
    surgery = await mapAttachments(surgery, 'store');
    const list = loadFromStorage<Surgery[]>(KEYS.surgeries, []);
    const idx = list.findIndex((item) => item.id === surgery.id);
    this.requireAction(idx < 0 ? 'create' : 'edit');
    const previous = list[idx];
    if (previous?.dischargeApproval) throw new Error('Riwayat kepulangan pasien sudah final.');
    const transitionError = surgeryTransitionError(surgery);
    if (transitionError && (previous?.status !== surgery.status || !surgeryTransitionError(previous))) throw new Error(transitionError);
    if (surgery.dischargeApproval) {
      this.requireAction('approve');
      const session = readStorage<{ state?: { session?: { username: string; role: string } } }>('jpc_app_state', {}).state?.session;
      if (!session || !isDischargeRole(session.role) || previous?.status !== 'Selesai' || surgery.inpatientId) throw new Error('Kepulangan memerlukan persetujuan dokter atau supervisor setelah operasi selesai.');
      surgery = { ...surgery, dischargeApproval: { actor: session.username, role: session.role, timestamp: new Date().toISOString() } };
    }
    const committed = previous?.inventoryCommittedAt;
    const committing = !committed && ['Selesai', 'Masa Pemulihan'].includes(surgery.status);
    const value = { ...surgery, inventoryCommittedAt: committed ?? (committing ? new Date().toISOString() : undefined) };
    if (idx >= 0) list[idx] = value;
    else list.unshift(value);
    commitOperations({ [KEYS.surgeries]: list, ...stockPatch(committed ? previous.resourceItems : [], value.inventoryCommittedAt ? surgery.resourceItems : [], surgery.id, 'Operasi', surgery.surgeonName) });
  }

  async deleteSurgery(id: string): Promise<void> {
    this.requireAction('delete');
    const list = loadFromStorage<Surgery[]>(KEYS.surgeries, []);
    if (list.some((item) => item.id === id && item.inventoryCommittedAt)) throw new Error('Riwayat pemakaian stok wajib dipertahankan.');
    saveToStorage(KEYS.surgeries, list.filter((item) => item.id !== id));
  }

  // --- Vaksinasi ---
  async getVaccinations(): Promise<VaccinationRecord[]> {
    this.ensureSeeded();
    const appointments = this.appointmentRecords();
    return mapAttachments(loadFromStorage<VaccinationRecord[]>(KEYS.vaccinations, []).map((item) => ({
      ...item, patient: clinicalIdentity(item.patient, item.id, appointments),
    })), 'load');
  }

  async saveVaccination(record: VaccinationRecord): Promise<void> {
    record = await mapAttachments(record, 'store');
    const config = await this.getAppConfig();
    const list = loadFromStorage<VaccinationRecord[]>(KEYS.vaccinations, []);
    const idx = list.findIndex((item) => item.id === record.id);
    this.requireAction(idx < 0 ? 'create' : 'edit');
    const committed = list[idx]?.inventoryCommittedAt;
    if (record.status !== 'Dibatalkan' && record.nextDueDate && record.boosterSlot &&
        (record.nextDueDate !== list[idx]?.nextDueDate || record.boosterSlot !== list[idx]?.boosterSlot || record.veterinarianName !== list[idx]?.veterinarianName)) {
      checkBooking(record.nextDueDate, record.boosterSlot, 'clinic', [record.patient.petId], config, loadFromStorage(KEYS.reservations, []),
        [...this.appointmentRecords(), ...this.boosterSlots(record.id)], record.veterinarianName);
    }
    if (committed && (record.inventoryItemId !== list[idx].inventoryItemId || record.inventoryQuantity !== list[idx].inventoryQuantity)) throw new Error('Pemakaian stok vaksin sudah tercatat.');
    const committing = !committed && record.status !== "Dibatalkan" && !!record.inventoryItemId;
    const value = { ...record, inventoryCommittedAt: committed ?? (committing ? new Date().toISOString() : undefined) };
    if (idx >= 0) list[idx] = value;
    else list.unshift(value);
    const reminders = loadFromStorage<ClinicalFollowUp[]>(KEYS.clinicalFollowUps, []);
    const id = `FU-VAC-${value.id}`;
    const previous = reminders.find((item) => item.id === id);
    let reminder: ClinicalFollowUp | undefined;
    if (value.nextDueDate && value.status !== 'Dibatalkan') {
      reminder = {
        ...previous, id, patient: value.patient, sourceType: 'Vaksinasi', sourceId: value.id,
        followUpDate: value.nextDueDate, staffInCharge: value.veterinarianName, contactChannel: 'WhatsApp',
        status: previous?.followUpDate === value.nextDueDate && previous.status !== 'Batal' ? previous.status : 'Pending',
        lastCondition: `Vaksin ${value.vaccineName} diberikan pada ${value.givenDate}.`,
        recommendedAction: `Booster ${value.vaccineName} ${value.boosterSlot ?? ''}`.trim(),
        createdAt: previous?.createdAt ?? value.createdAt, updatedAt: value.updatedAt,
      };
    } else if (previous) {
      reminder = { ...previous, status: previous.status === 'Selesai' ? 'Selesai' : 'Batal', updatedAt: value.updatedAt };
    }
    commitOperations({ ...(reminder ? { [KEYS.clinicalFollowUps]: [...reminders.filter((item) => item.id !== id), reminder] } : {}),
      [KEYS.vaccinations]: list, ...stockPatch([], committing ? [{ itemId: record.inventoryItemId, quantity: record.inventoryQuantity ?? 1 }] : [], record.id, 'Vaksinasi', record.veterinarianName) });
  }

  async deleteVaccination(id: string): Promise<void> {
    this.requireAction('delete');
    const list = loadFromStorage<VaccinationRecord[]>(KEYS.vaccinations, []);
    if (list.some((item) => item.id === id && item.inventoryCommittedAt)) throw new Error('Riwayat pemakaian stok wajib dipertahankan.');
    const reminders = loadFromStorage<ClinicalFollowUp[]>(KEYS.clinicalFollowUps, []);
    commitOperations({ [KEYS.vaccinations]: list.filter((item) => item.id !== id),
      [KEYS.clinicalFollowUps]: reminders.map((item) => item.id === `FU-VAC-${id}` && item.status !== 'Selesai' ? { ...item, status: 'Batal' } : item) });
  }

  // --- Follow-up klinis ---
  async getClinicalFollowUps(): Promise<ClinicalFollowUp[]> {
    this.ensureSeeded();
    const appointments = this.appointmentRecords();
    return loadFromStorage<ClinicalFollowUp[]>(KEYS.clinicalFollowUps, []).map((item) => ({
      ...item, patient: clinicalIdentity(item.patient, item.sourceId ?? item.id, appointments),
    }));
  }

  async saveClinicalFollowUp(followUp: ClinicalFollowUp): Promise<void> {
    const list = loadFromStorage<ClinicalFollowUp[]>(KEYS.clinicalFollowUps, []);
    const idx = list.findIndex((item) => item.id === followUp.id);
    this.requireAction(idx < 0 ? 'create' : 'edit');
    if (idx >= 0) list[idx] = followUp;
    else list.unshift(followUp);
    saveToStorage(KEYS.clinicalFollowUps, list);
  }

  async deleteClinicalFollowUp(id: string): Promise<void> {
    this.requireAction('delete');
    const list = loadFromStorage<ClinicalFollowUp[]>(KEYS.clinicalFollowUps, []);
    saveToStorage(KEYS.clinicalFollowUps, list.filter((item) => item.id !== id));
  }

  // --- Log notifikasi ---
  async getNotificationLogs(): Promise<NotificationLog[]> {
    this.ensureSeeded();
    return loadFromStorage<NotificationLog[]>(KEYS.logs, []);
  }

  async saveNotificationLog(log: NotificationLog): Promise<void> {
    const list = loadFromStorage<NotificationLog[]>(KEYS.logs, []);
    const idx = list.findIndex((l) => l.id === log.id);
    if (idx >= 0) list[idx] = log;
    else list.unshift(log);
    saveToStorage(KEYS.logs, list);
  }

  async clearNotificationLogs(): Promise<void> {
    this.requireAction('delete');
    saveToStorage(KEYS.logs, []);
  }

  // --- Inventaris ---
  async getInventory(): Promise<InventoryItem[]> {
    this.ensureSeeded();
    return loadFromStorage<InventoryItem[]>(KEYS.inventory, []);
  }

  async getStockMovements(): Promise<StockMovement[]> {
    return readStorage<Record<string, StockMovement[]>>(OPERATIONS_KEY, {})[MOVEMENTS] ?? [];
  }

  async saveInventoryItem(item: InventoryItem, pic = 'Inventaris', expectedStock?: number): Promise<void> {
    const list = loadFromStorage<InventoryItem[]>(KEYS.inventory, []);
    const idx = list.findIndex((entry) => entry.id === item.id);
    this.requireAction(idx < 0 ? 'create' : 'edit');
    const oldStock = list[idx]?.stock ?? 0;
    if (expectedStock !== undefined && oldStock !== expectedStock) {
      throw new Error('Stok telah berubah. Periksa saldo terbaru lalu coba lagi.');
    }
    if (item.stock < reservedQuantity(loadFromStorage<ShopOrder[]>(KEYS.shopOrders, []), item.id)) throw new Error('Sebagian stok sedang dipesan melalui Pet Shop.');
    if (!Number.isFinite(item.stock) || item.stock < 0) throw new Error('Stok tidak boleh negatif.');
    if (idx >= 0) list[idx] = item;
    else list.unshift(item);
    const [movement] = applyStockDelta(
      [{ ...item, stock: oldStock }],
      new Map([[item.id, item.stock - oldStock]]),
      { sourceId: item.id, reason: idx >= 0 ? 'Penyesuaian stok' : 'Saldo awal', pic },
    ).movements;
    const ledger = readStorage<Record<string, StockMovement[]>>(OPERATIONS_KEY, {})[MOVEMENTS] ?? [];
    commitOperations({ [KEYS.inventory]: list, ...(movement ? { [MOVEMENTS]: [...ledger, movement] } : {}) });
  }

  async deleteInventoryItem(id: string): Promise<void> {
    this.requireAction('delete');
    const list = loadFromStorage<InventoryItem[]>(KEYS.inventory, []);
    if (list.some((item) => item.id === id && item.stock > 0)) throw new Error('Sesuaikan stok menjadi nol sebelum menghapus barang.');
    saveToStorage(
      KEYS.inventory,
      list.filter((i) => i.id !== id)
    );
  }

  // --- Log aktivitas ---
  async getActivityLogs(): Promise<StaffActivityLog[]> {
    this.ensureSeeded();
    return loadFromStorage<StaffActivityLog[]>(KEYS.activityLogs, []);
  }

  async saveActivityLog(log: StaffActivityLog): Promise<void> {
    const list = loadFromStorage<StaffActivityLog[]>(KEYS.activityLogs, []);
    list.unshift(log);
    saveToStorage(KEYS.activityLogs, list);
  }

  async clearActivityLogs(): Promise<void> {
    this.requireAction('delete');
    saveToStorage(KEYS.activityLogs, []);
  }

  // --- POS ---
  async getPosTransactions(): Promise<POSGroomingTransaction[]> {
    this.ensureSeeded();
    return loadFromStorage<POSGroomingTransaction[]>(KEYS.posTransactions, []);
  }

  async recordPayment(id: string, entry: PaymentEntry): Promise<void> {
    const list = loadFromStorage<POSGroomingTransaction[]>(KEYS.posTransactions, []);
    const tx = list.find((item) => item.id === id);
    if (!tx) throw new Error('Transaksi tidak ditemukan.');
    const session = readStorage<{ state?: { session?: { username: string; role: string } } }>('jpc_app_state', {}).state?.session;
    const config = await this.getAppConfig();
    const account = config.roleAccounts.find((item) => item.username === session?.username && item.role === session.role);
    const admin = session?.role === 'Administrator' && (session.username === 'admin' || !!account);
    if (!session || (!admin && !account?.allowedTabs?.includes('pos'))) throw new Error('Akses kasir diperlukan.');
    if (entry.kind !== 'payment' && (!admin || !entry.reason.trim())) throw new Error('Koreksi memerlukan administrator dan alasan.');
    this.requireAction(entry.kind === 'payment' ? 'finalize' : entry.kind);
    const current = loadFromStorage<POSGroomingTransaction[]>(KEYS.posTransactions, []);
    const latest = current.find((item) => item.id === id);
    if (!latest) throw new Error('Transaksi tidak ditemukan.');
    const history = paymentHistory(latest);
    if (history.some((item) => item.id === entry.id)) return;
    const balance = paymentBalance(latest);
    if (balance.voided) throw new Error('Transaksi sudah dibatalkan.');
    const amount = entry.kind === 'void' ? balance.net : entry.amount;
    if (!Number.isSafeInteger(amount) || amount < 0 || (entry.kind !== 'void' && amount === 0) ||
        amount > (entry.kind === 'payment' ? balance.due : balance.net)) throw new Error('Nominal melebihi saldo yang tersedia.');
    const updated = { ...latest, payments: [...history, { ...entry, actor: session.username, amount }] };
    const after = paymentBalance(updated);
    const patch: Record<string, unknown> = {};
    const sources = latest.sources ?? (latest.source ? [latest.source] : []);
    const orders = loadFromStorage<ShopOrder[]>(KEYS.shopOrders, []);
    const affected = orders.filter((order) => sources.some((source) => source.kind === 'shop' && source.id === order.id));
    if (entry.kind === 'void') {
      if (affected.some((order) => order.status === 'Diserahkan')) throw new Error('Pesanan telah diserahkan. Gunakan refund untuk koreksi pembayaran.');
      if (affected.length) Object.assign(patch, stockPatch(affected.flatMap((order) => order.items), [], latest.id, 'Void pesanan Shop', session.username));
      const hotels = loadFromStorage<HotelStay[]>(KEYS.hotelStays, []);
      if (hotels.some((stay) => stay.status === 'Checked Out' && sources.some((source) => source.kind === 'hotel' && source.id === stay.id))) throw new Error('Hewan telah diserahkan. Gunakan refund untuk koreksi pembayaran.');
    }
    if (affected.length) {
      for (const order of affected) {
        if (order.status !== 'Diserahkan') order.status = after.voided ? 'Dikonfirmasi' : after.due ? 'Ditagih' : 'Siap Diambil';
      }
      patch[KEYS.shopOrders] = orders;
    }
    const clinicIds = (latest.sources ?? (latest.source ? [latest.source] : [])).filter((source) => source.kind === 'clinic').map((source) => source.id);
    if (clinicIds.length) {
      patch[KEYS.appointments] = this.appointmentRecords().map((item) => clinicIds.includes(item.id)
        ? { ...item, billClosed: !after.voided && after.due === 0, payment: { method: entry.method, amountPaid: after.net, paidAt: entry.timestamp } }
        : item);
    }
    commitOperations({ ...patch, [KEYS.posTransactions]: current.map((item) => item.id === id ? updated : item) });
  }

  async savePosTransaction(tx: POSGroomingTransaction): Promise<void> {
    const config = await this.getAppConfig();
    this.requireAction('finalize');
    const list = loadFromStorage<POSGroomingTransaction[]>(KEYS.posTransactions, []);
    const existing = list.find((item) => item.id === tx.id);
    if (existing) {
      if (existing.source || existing.cashier) throw new Error('Pembayaran ini sudah tercatat.');
      throw new Error('ID transaksi sudah digunakan.');
    }
    const sources = tx.sources ?? (tx.source ? [tx.source] : []);
    const key = (source: typeof sources[number]) => `${source.kind}:${source.id}`;
    const seen = new Set(list.filter((item) => !paymentBalance(item).voided).flatMap((item) => (item.sources ?? (item.source ? [item.source] : [])).map(key)));
    const patch: Record<string, unknown> = {};
    let usage = tx.items.filter((item) => item.itemType === 'pembelian');
    if (sources.length) {
      const hotels = loadFromStorage<HotelStay[]>(KEYS.hotelStays, []);
      const orders = loadFromStorage<ShopOrder[]>(KEYS.shopOrders, []);
      const appointments = this.appointmentRecords();
      const reservations = loadFromStorage<Reservation[]>(KEYS.reservations, []).map(reservationIdentity);
      const expected: typeof tx.items = [];
      usage = [];
      for (const source of sources) {
        if (seen.has(key(source))) throw new Error('Layanan ini sudah masuk POS.');
        seen.add(key(source));
        if (source.kind === 'grooming') {
          const record = reservations.find((item) => item.id === source.id);
          if (record?.status !== 'Completed' || (tx.customerId && record.customerId !== tx.customerId)) throw new Error('Tagihan grooming tidak tersedia.');
          expected.push(...groomingBill(record));
        } else if (source.kind === 'hotel') {
          const stay = hotels.find((item) => item.id === source.id);
          if (stay?.status !== 'Siap Serah Terima' || stay.customerId !== tx.customerId) throw new Error('Tagihan Hotel tidak tersedia.');
          expected.push(...hotelBill(stay));
        } else if (source.kind === 'shop') {
          const order = orders.find((item) => item.id === source.id);
          if (order?.status !== 'Dikonfirmasi' || order.customerId !== tx.customerId) throw new Error('Pesanan Shop tidak tersedia.');
          expected.push(...order.items);
          usage.push(...order.items);
          order.status = (tx.amountPaid ?? 0) >= tx.totalTransaction ? 'Siap Diambil' : 'Ditagih';
          patch[KEYS.shopOrders] = orders;
        } else if (source.kind === 'clinic') {
          const record = appointments.find((item) => item.id === source.id);
          if (record?.status !== 'Completed' || record.billClosed || (tx.customerId && record.customerId !== tx.customerId)) throw new Error('Tagihan klinik tidak tersedia.');
          const items = clinicBill(record);
          expected.push(...items);
          if (!record.inventoryCommittedAt) usage.push(...items);
          record.billClosed = (tx.amountPaid ?? 0) >= tx.totalTransaction;
          record.payment = { method: tx.paymentMethod, amountPaid: Math.min(tx.amountPaid ?? 0, tx.totalTransaction), paidAt: tx.timestamp };
          record.inventoryCommittedAt ??= tx.timestamp;
          patch[KEYS.appointments] = appointments;
        } else {
          const charge = this.otherClinicalCharges(config).find((entry) => entry.kind === source.kind && entry.item.id === source.id);
          if (!charge || charge.item.customerId !== tx.customerId) throw new Error('Tagihan layanan klinis tidak tersedia.');
          expected.push(...charge.bill);
        }
      }
      this.validateBill(tx, expected);
    }
    const total = tx.items.reduce((sum, item) => sum + item.subtotal, 0);
    if (!tx.items.length || !Number.isFinite(total) || total < 0 || total !== tx.totalTransaction ||
        tx.items.some((item) => !Number.isFinite(item.price) || item.price < 0 || !Number.isFinite(item.quantity) ||
          item.quantity <= 0 || item.subtotal !== item.price * item.quantity) ||
        !Number.isFinite(tx.amountPaid) || (tx.amountPaid ?? 0) < 0) {
      throw new Error('Rincian tagihan atau pembayaran tidak valid.');
    }
    if (tx.paymentMethod === 'Split Bill') {
      const parts = Object.values(tx.splitDetails ?? {});
      if (parts.some((amount) => !Number.isFinite(amount) || amount < 0) || parts.reduce((sum, amount) => sum + amount, 0) !== total) {
        throw new Error('Rincian split payment tidak sesuai tagihan.');
      }
    }
    commitOperations({
      ...patch,
      ...stockPatch([], usage, tx.id, 'Pembayaran POS', tx.cashier || 'Kasir', sources.filter((source) => source.kind === 'shop').map((source) => source.id)),
      [KEYS.posTransactions]: [{ ...tx, payments: [{ id: tx.id, kind: 'payment', amount: Math.min(total, tx.amountPaid ?? 0), method: tx.paymentMethod, reason: '', actor: tx.cashier ?? 'Kasir', timestamp: tx.timestamp }] }, ...list],
    });
  }

  private validateBill(tx: POSGroomingTransaction, expected: POSGroomingTransaction['items']) {
    if (JSON.stringify(tx.items) !== JSON.stringify(expected)) {
      throw new Error('Tagihan layanan berubah. Pilih kembali layanan di POS.');
    }
  }

  async deletePosTransaction(id: string): Promise<void> {
    this.requireAction('delete');
    const list = loadFromStorage<POSGroomingTransaction[]>(KEYS.posTransactions, []);
    if (list.some((item) => item.id === id && item.cashier)) {
      throw new Error('Transaksi baru tidak dapat dihapus. Koreksi pembayaran memerlukan alur refund atau void.');
    }
    saveToStorage(KEYS.posTransactions, list.filter((item) => item.id !== id));
  }

  // --- Konfigurasi ---
  async getAppConfig(): Promise<AppConfig> {
    this.ensureSeeded();
    const saved = loadFromStorage<Partial<AppConfig> | null>(KEYS.config, null);
    if (saved) {
      const merged: AppConfig = { ...DEFAULT_APP_CONFIG, ...saved };
      // Migrasi: backfill field yang kosong dengan nilai default (cth. config lama
      // sebelum PJ/staf diisi di demo seed)
      if (!merged.staffOptions || merged.staffOptions.length === 0) {
        merged.staffOptions = DEFAULT_APP_CONFIG.staffOptions;
      }
      const pjEmpty = !merged.stepPJPresets?.length || merged.stepPJPresets.every((p) => !p.defaultPic);
      if (pjEmpty) {
        merged.stepPJPresets = DEFAULT_APP_CONFIG.stepPJPresets;
      }
      return merged;
    }
    // Migrasi dari key lama aplikasi sebelumnya (jika ada)
    const legacy = {
      packages: loadFromStorage('jeje_cached_packages', DEFAULT_APP_CONFIG.packages),
      addons: loadFromStorage('jeje_cached_addons', DEFAULT_APP_CONFIG.addons),
      transportPresets: loadFromStorage('jeje_cached_transportPresets', DEFAULT_APP_CONFIG.transportPresets),
      stepPJPresets: loadFromStorage('jeje_cached_stepPJPresets', DEFAULT_APP_CONFIG.stepPJPresets),
      vaccinePresets: loadFromStorage('jeje_cached_vaccinePresets', DEFAULT_APP_CONFIG.vaccinePresets),
      staffOptions: loadFromStorage('jeje_cached_staffOptions', DEFAULT_APP_CONFIG.staffOptions),
      sessionQuotas: loadFromStorage('jeje_cached_sessionQuotas', DEFAULT_APP_CONFIG.sessionQuotas),
      weeklyHolidays: loadFromStorage('jeje_cached_weeklyHolidays', DEFAULT_APP_CONFIG.weeklyHolidays),
      specialHolidays: loadFromStorage('jeje_cached_specialHolidays', DEFAULT_APP_CONFIG.specialHolidays),
      inventoryCategories: loadFromStorage('jeje_cached_inventoryCategories', DEFAULT_APP_CONFIG.inventoryCategories),
      loyalty: {
        minSpend: loadFromStorage('jeje_cached_loyaltyMinSpend', DEFAULT_APP_CONFIG.loyalty.minSpend),
        pointValue: loadFromStorage('jeje_cached_loyaltyPointValue', DEFAULT_APP_CONFIG.loyalty.pointValue),
        minRedeem: loadFromStorage('jeje_cached_loyaltyMinRedeem', DEFAULT_APP_CONFIG.loyalty.minRedeem),
      },
      activeTheme: localStorage.getItem('pet_grooming_branding_theme') || DEFAULT_APP_CONFIG.activeTheme,
      roleAccounts: loadFromStorage('jeje_cached_roleAccounts', DEFAULT_APP_CONFIG.roleAccounts),
    };
    return { ...DEFAULT_APP_CONFIG, ...legacy };
  }

  async saveAppConfig(patch: Partial<AppConfig>): Promise<void> {
    const session = this.requireAction('edit');
    const current = await this.getAppConfig();
    if (Object.values(patch.clinicalRates ?? {}).some((rate) => !Number.isSafeInteger(rate) || rate < 0)) throw new Error('Tarif layanan harus dalam rupiah tanpa pecahan dan minimal nol.');
    for (const key of ['adminPassword','roleAccounts','ownerUsername','ownerAccessCode'] as const) {
      if (session?.role !== 'Administrator' && key in patch && JSON.stringify(patch[key]) !== JSON.stringify(current[key])) throw new Error('Perubahan akses memerlukan Administrator.');
    }
    saveToStorage(KEYS.config, { ...current, ...patch });
  }

  // --- Template WhatsApp ---
  async getWhatsAppTemplates(): Promise<WhatsAppTemplate[]> {
    this.ensureSeeded();
    const saved = loadFromStorage<WhatsAppTemplate[] | null>(KEYS.waTemplates, null);
    return saved && saved.length > 0 ? saved : DEFAULT_WA_TEMPLATES;
  }

  async saveWhatsAppTemplates(templates: WhatsAppTemplate[]): Promise<void> {
    this.requireAction('edit');
    saveToStorage(KEYS.waTemplates, templates);
  }

  // --- Import menyeluruh ---
  async importSystemData(data: { reservations?: Reservation[]; config?: Partial<AppConfig> }): Promise<void> {
    this.requireAction('edit');
    if (data.reservations) {
      const existing = loadFromStorage<Reservation[]>(KEYS.reservations, []);
      const merged = [...data.reservations];
      existing.forEach((r) => {
        if (!merged.some((m) => m.id === r.id)) merged.push(r);
      });
      saveToStorage(KEYS.reservations, merged);
    }
    if (data.config) {
      const current = await this.getAppConfig();
      saveToStorage(KEYS.config, { ...current, ...data.config });
    }
  }
}
