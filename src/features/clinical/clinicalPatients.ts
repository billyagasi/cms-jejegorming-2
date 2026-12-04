import { reservationIdentity, appointmentIdentity, inpatientIdentity } from '../../data-layer/patientIdentity';
import type { Appointment, ClinicalPatientSnapshot, Inpatient, Reservation } from '../../types';

export interface ClinicalPatientOption extends ClinicalPatientSnapshot {
  key: string;
  label: string;
}

export function buildClinicalPatients(
  appointments: Appointment[],
  reservations: Reservation[],
  inpatients: Inpatient[] = []
): ClinicalPatientOption[] {
  const map = new Map<string, ClinicalPatientOption>();

  const add = (patient: ClinicalPatientSnapshot) => {
    const key = clinicalPatientKey(patient);
    const current = map.get(key);
    const merged = { ...current, ...patient } as ClinicalPatientSnapshot;
    map.set(key, {
      ...merged,
      key,
      label: `${merged.petName} — ${merged.ownerName} (${merged.ownerPhone}) · ${key}`,
    });
  };

  appointments.map(appointmentIdentity).forEach((appointment) => {
    appointment.pets.forEach((pet, index) => add({
      customerId: appointment.customerId,
      petId: pet.petId,
      petName: pet.petName,
      petType: pet.petType,
      petBreed: pet.petBreed,
      ownerName: appointment.ownerName,
      ownerPhone: appointment.ownerPhone,
      appointmentId: appointment.id,
      appointmentPetIndex: index,
    }));
  });

  reservations.map(reservationIdentity).forEach((reservation) => add({
    customerId: reservation.customerId,
      petId: reservation.petId,
      petName: reservation.petName,
    petType: reservation.petType,
    petBreed: reservation.petBreed,
    ownerName: reservation.ownerName,
    ownerPhone: reservation.ownerPhone,
  }));

  inpatients.map((patient) => inpatientIdentity(patient, appointments.map(appointmentIdentity))).forEach((patient) => add({
    customerId: patient.customerId,
    petId: patient.petId,
    petName: patient.petName,
    petType: patient.petType,
    petBreed: patient.petBreed,
    ownerName: patient.ownerName,
    ownerPhone: patient.ownerPhone,
    appointmentId: patient.appointmentId,
    appointmentPetIndex: patient.appointmentPetIndex,
  }));

  return Array.from(map.values()).sort((a, b) => a.petName.localeCompare(b.petName, 'id'));
}

export function clinicalPatientKey(patient: ClinicalPatientSnapshot): string {
  return patient.petId ?? `PET-appt-${patient.appointmentId ?? ''}-${patient.appointmentPetIndex ?? 0}`;
}
