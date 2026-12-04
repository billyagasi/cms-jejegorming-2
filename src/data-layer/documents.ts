import type { Appointment, Inpatient, POSGroomingTransaction, Reservation, Surgery, VaccinationRecord } from '../types';
import { paymentBalance, paymentHistory } from './payments';
import type { HotelStay } from './services';
import { formatRupiah } from '../lib/format';

export interface ServiceRecord {
  id: string;
  kind: string;
  title: string;
  customerId?: string;
  petIds: string[];
  date: string;
  status: string;
  final: boolean;
  rows: [string, string][];
  photos?: string[];
}
export interface IssuedDocument extends ServiceRecord {
  number: string;
  version: number;
  issuedAt: string;
  reason?: string;
}

export function invoiceRecord(tx: POSGroomingTransaction): ServiceRecord {
  const balance = paymentBalance(tx);
  return {
    id: `invoice:${tx.id}`, title: 'Invoice POS', kind: 'Invoice', customerId: tx.customerId,
    petIds: [...new Set(tx.items.flatMap((line) => line.petIds ?? (line.petId ? [line.petId] : [])))],
    date: tx.timestamp, final: true, status: balance.voided ? 'Void' : balance.due ? 'Belum lunas' : 'Lunas',
    rows: [
      ['Transaksi', tx.id], ['Pelanggan', tx.ownerName], ['Hewan', tx.petName],
      ...tx.items.map((item): [string, string] => [item.itemName, `${item.quantity} × ${formatRupiah(item.price)} = ${formatRupiah(item.subtotal)}`]),
      ['Total', formatRupiah(tx.totalTransaction)], ['Pembayaran bersih', formatRupiah(balance.net)], ['Sisa', formatRupiah(balance.due)],
      ['Metode awal', tx.paymentMethod], ['Kasir', tx.cashier ?? '—'],
      ...paymentHistory(tx).map((entry): [string, string] => [
        entry.kind === 'payment' ? 'Pembayaran' : entry.kind === 'refund' ? 'Refund' : 'Void',
        [entry.timestamp, entry.method, formatRupiah(entry.amount), entry.actor, entry.reason].filter(Boolean).join(' · '),
      ]),
    ],
  };
}

export function serviceRecords(data: {
  clinic: Appointment[]; grooming: Reservation[]; stays: Inpatient[];
  operations: Surgery[]; vaccines: VaccinationRecord[]; hotel: HotelStay[]; invoices: POSGroomingTransaction[];
}): ServiceRecord[] {
  return [
    ...data.clinic.flatMap((item) => item.pets.map((pet): ServiceRecord => ({
      id: `clinic:${item.id}:${pet.visitId}`, kind: 'Klinik', title: 'Resume rawat jalan', final: item.status === 'Completed',
      petIds: pet.petId ? [pet.petId] : [], customerId: item.customerId, date: item.date, status: item.status,
      rows: [['Hewan', pet.petName], ['Pemilik', item.ownerName], ['Dokter', item.doctorName ?? '—'],
        ['Keluhan', pet.conditionStory], ['Diagnosis', pet.diagnosis ?? '—'],
        ['Diagnosis banding', pet.differentialDiagnosis ?? '—'], ['Rencana terapi', pet.treatmentPlan ?? '—'],
        ['Tindakan dan obat', pet.treatments.map((treatment) => `${treatment.name} ×${treatment.quantity} ${treatment.dosage ?? ''}`).join(', ')],
        ...((item.amendments ?? []).filter((entry) => entry.petId === pet.petId).map((entry): [string, string] => [
          'Koreksi rekam medis', `${entry.timestamp} · ${entry.actor} · ${entry.reason} · ${entry.note}`,
        ])),
      ],
    }))),
    ...data.grooming.map((item): ServiceRecord => ({
      id: `grooming:${item.id}`, kind: 'Grooming', title: 'Resume grooming', final: item.status === 'Completed' && !!item.resume,
      petIds: item.petId ? [item.petId] : [], customerId: item.customerId, date: item.date, status: item.status,
      rows: [['Hewan', item.petName], ['Pemilik', item.ownerName], ['Paket', item.packageType],
        ['Temuan', item.resume?.groomingNotes ?? '—'], ['Rekomendasi', item.resume?.recommendations ?? '—'],
        ['Pemeriksa QC', item.resume?.inspector ?? '—'],
        ...item.steps.map((step): [string, string] => [step.name, step.pic || '—']),
      ],
      photos: [item.resume?.beforePhoto, item.resume?.afterPhoto].filter((entry): entry is string => !!entry),
    })),
    ...data.stays.map((item): ServiceRecord => ({
      id: `inpatient:${item.id}`, kind: 'Rawat inap', title: 'Resume rawat inap', final: item.status === 'Sudah Pulang',
      petIds: item.petId ? [item.petId] : [], customerId: item.customerId, date: item.admissionDate, status: item.status,
      rows: [['Hewan', item.petName], ['Pemilik', item.ownerName], ['Diagnosis', item.diagnosis], ['Dokter', item.doctorName],
        ['Rencana', item.admissionPlan ?? '—'], ['Pulang', item.dischargeDate ?? '—'], ['Persetujuan', item.dischargeApproval?.actor ?? '—'],
        ...item.dailyNotes.map((note): [string, string] => [`${note.date} · ${note.time} · ${note.checkedBy}`,
          [note.condition, note.treatment].filter(Boolean).join(' · ')]),
      ],
    })),
    ...data.operations.map((item): ServiceRecord => ({
      id: `surgery:${item.id}`, kind: 'Operasi', title: 'Resume operasi', final: ['Selesai', 'Masa Pemulihan'].includes(item.status),
      petIds: item.patient.petId ? [item.patient.petId] : [], customerId: item.patient.customerId, date: item.date, status: item.status,
      rows: [['Hewan', item.patient.petName], ['Pemilik', item.patient.ownerName], ['Dokter', item.surgeonName], ['Prosedur', item.procedureName],
        ['Anestesi', item.anesthesiaNotes ?? '—'], ['Tindakan', item.procedureNotes ?? '—'], ['Pemulihan', item.recoveryNotes ?? '—'],
      ],
    })),
    ...data.vaccines.map((item): ServiceRecord => ({
      id: `vaccine:${item.id}`, kind: 'Vaksinasi', title: 'Catatan vaksinasi', final: item.status !== 'Dibatalkan',
      petIds: item.patient.petId ? [item.patient.petId] : [], customerId: item.patient.customerId, date: item.givenDate, status: item.status,
      rows: [['Hewan', item.patient.petName], ['Vaksin', item.vaccineName], ['Dokter', item.veterinarianName],
        ['Batch', item.batchNumber ?? '—'], ['Kedaluwarsa', item.expiresOn ?? '—'], ['Booster', item.nextDueDate ?? '—']],
      photos: item.proof ? [item.proof] : [],
    })),
    ...data.hotel.map((item): ServiceRecord => ({
      id: `hotel:${item.id}`, kind: 'Hotel', title: 'Resume penitipan', final: ['Siap Serah Terima', 'Checked Out'].includes(item.status),
      petIds: [item.petId], customerId: item.customerId, date: item.date, status: item.status,
      rows: [['Hewan', item.petName], ['Pemilik', item.ownerName], ['Kandang', item.room.name], ['Jadwal', `${item.date} hingga ${item.departure}`],
        ['Kondisi awal', item.arrival?.condition ?? '—'], ['Kondisi akhir', item.departureNotes ?? '—'], ['Penerima', item.handover?.recipient ?? '—'],
        ...item.reports.map((note): [string, string] => [`${note.day} · ${note.period} · ${note.actor}`,
          [note.condition, note.meal, note.water, note.elimination, note.activity, note.medication].filter(Boolean).join(' · ')]),
      ],
      photos: [item.arrival?.photo, ...item.reports.map((note) => note.photo)].filter((entry): entry is string => !!entry),
    })),
    ...data.invoices.map(invoiceRecord),
  ].sort((a, b) => b.date.localeCompare(a.date));
}
