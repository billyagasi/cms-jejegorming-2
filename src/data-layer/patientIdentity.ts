import type { Appointment, ClinicalPatientSnapshot, Inpatient, Reservation } from '../types';

export function reservationIdentity(item: Reservation): Reservation {
  return { ...item, bookingId: item.bookingId ?? `BKG-${item.id}`, registrationId: item.registrationId ?? `REG-${item.id}`, visitId: item.visitId ?? `VIS-${item.id}`, customerId: item.customerId ?? `CUS-res-${item.id}`, petId: item.petId ?? `PET-res-${item.id}` };
}

export function appointmentIdentity(item: Appointment): Appointment {
  return {
    ...item, bookingId: item.bookingId ?? `BKG-${item.id}`, registrationId: item.registrationId ?? `REG-${item.id}`,
    customerId: item.customerId ?? `CUS-appt-${item.id}`,
    pets: item.pets.map((pet, index) => ({ ...pet, visitId: pet.visitId ?? `VIS-${item.id}-${index}`, petId: pet.petId ?? `PET-appt-${item.id}-${index}` })),
  };
}

export function inpatientIdentity(item: Inpatient, appointments: Appointment[]): Inpatient {
  const source = appointments.find((appointment) => appointment.id === item.appointmentId);
  return {
    ...item,
    customerId: item.customerId ?? source?.customerId ?? `CUS-inp-${item.id}`,
    petId: item.petId ?? source?.pets[item.appointmentPetIndex ?? 0]?.petId ?? `PET-inp-${item.id}`,
  };
}

export function clinicalIdentity(patient: ClinicalPatientSnapshot, sourceId: string, appointments: Appointment[]): ClinicalPatientSnapshot {
  const source = appointments.find((item) => item.id === patient.appointmentId);
  return {
    ...patient,
    customerId: patient.customerId ?? source?.customerId ?? `CUS-clinical-${sourceId}`,
    petId: patient.petId ?? source?.pets[patient.appointmentPetIndex ?? 0]?.petId ?? `PET-clinical-${sourceId}`,
  };
}
