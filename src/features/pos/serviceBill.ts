import type { Appointment, POSItem, Reservation } from '../../types';

export function clinicBill(appointment: Appointment): POSItem[] {
  const base = appointment.service ? [{
    visitIds: appointment.pets.flatMap((pet) => pet.visitId ? [pet.visitId] : []),
    petIds: appointment.pets.flatMap((pet) => pet.petId ? [pet.petId] : []),
    groomerName: appointment.doctorName,
    itemName: appointment.service.name,
    itemType: 'jasa',
    price: appointment.service.price,
    quantity: 1,
    subtotal: appointment.service.price,
  }] : [];
  return [...base, ...appointment.pets.flatMap((pet) => [
    ...pet.treatments.map((item) => ({
      itemId: item.itemId,
      itemName: item.name,
      itemType: 'jasa',
      price: item.price,
      quantity: item.quantity,
      subtotal: item.price * item.quantity,
      visitId: pet.visitId, groomerName: appointment.doctorName,
      petId: pet.petId,
      notes: pet.petName,
    })),
  ])];
}

export function groomingBill(reservation: Reservation): POSItem[] {
  return [{
    itemName: reservation.packageType,
    itemType: 'jasa',
    price: reservation.price,
    quantity: 1,
    subtotal: reservation.price,
    visitId: reservation.visitId, groomerName: reservation.steps.at(-1)?.pic,
    petId: reservation.petId,
    notes: reservation.petName,
  }];
}
