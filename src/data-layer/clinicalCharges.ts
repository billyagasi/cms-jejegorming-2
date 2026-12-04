import type { AppConfig, Inpatient, POSItem, Surgery, VaccinationRecord } from '../types';
import { nights } from './services';

export interface ClinicalRates {
  inpatient?: number;
  surgery?: number;
  vaccination?: number;
}

export function clinicalCharges(stays: Inpatient[], surgeries: Surgery[], vaccines: VaccinationRecord[], config: AppConfig) {
  const rates = config.clinicalRates ?? {};
  const room = typeof rates.inpatient === 'number' ? stays.filter((item) => item.status === 'Sudah Pulang' && item.dischargeDate).map((item) => {
    const quantity = Math.max(1, nights(item.admissionDate, item.dischargeDate!));
    return {
      kind: 'inpatient' as const, item: { id: item.id, date: item.admissionDate, ownerName: item.ownerName, ownerPhone: item.ownerPhone, customerId: item.customerId }, pet: item.petName,
      bill: [
        line('Rawat inap', rates.inpatient!, quantity, item.petId, item.id, item.doctorName),
        ...item.dailyNotes.flatMap((note) => note.inventoryItems.map((usage) => line(usage.name, usage.price, usage.quantity, item.petId, item.id, note.checkedBy))),
      ],
    };
  }) : [];
  const operation = typeof rates.surgery === 'number' ? surgeries.filter((item) => item.status === 'Selesai' || item.status === 'Masa Pemulihan').map((item) => ({
    kind: 'surgery' as const, item: { id: item.id, date: item.date, ownerName: item.patient.ownerName, ownerPhone: item.patient.ownerPhone, customerId: item.patient.customerId }, pet: item.patient.petName,
    bill: [
      line(item.procedureName, rates.surgery!, 1, item.patient.petId, item.id, item.surgeonName),
      ...item.resourceItems.map((resource) => line(resource.name, resource.price, resource.quantity, item.patient.petId, item.id, item.surgeonName)),
    ],
  })) : [];
  const vaccine = typeof rates.vaccination === 'number' ? vaccines.filter((item) => item.status !== 'Dibatalkan').map((item) => ({
    kind: 'vaccine' as const, item: { id: item.id, date: item.givenDate, ownerName: item.patient.ownerName, ownerPhone: item.patient.ownerPhone, customerId: item.patient.customerId }, pet: item.patient.petName,
    bill: [line(`Vaksinasi · ${item.vaccineName}`, rates.vaccination!, 1, item.patient.petId, item.id, item.veterinarianName)],
  })) : [];
  return [...room, ...operation, ...vaccine].filter((entry) => entry.bill.every((part) => Number.isFinite(part.subtotal)));
}

function line(itemName: string, price: number, quantity: number, petId: string | undefined, id: string, groomerName: string): POSItem {
  return { itemName, itemType: 'jasa', price, quantity, subtotal: price * quantity, petId, visitId: `VIS-${id}`, groomerName };
}
