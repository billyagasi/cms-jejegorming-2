import { generateId, toWAPhone } from '../lib/format';
import type { PetType } from '../types';
import { loadFromStorage, saveToStorage } from './storage';

export interface CustomerPet {
  id: string;
  name: string;
  species: PetType;
  breed: string;
  birthday: string;
  color?: string;
  gender?: string;
  photo?: string;
  microchip: string;
  allergy: string;
  sterile: boolean;
  weights: { date: string; kg: number }[];
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  emergency: string;
  pets: CustomerPet[];
}

export const customerKey = 'jpc_customer_profiles_v1';
export function customers() {
  return loadFromStorage<Customer[]>(customerKey, []);
}

export function currentCustomer() {
  return customers().find((customer) => customer.id === sessionStorage.getItem('jpc_customer_session'));
}

export function customerByContact(contact: string) {
  return customers().find((item) => contact.includes('@')
    ? item.email.toLowerCase() === contact.trim().toLowerCase()
    : toWAPhone(item.phone) === toWAPhone(contact));
}

export function saveCustomer(customer: Customer) {
  const list = customers();
  if (list.some((item) => item.id !== customer.id && (toWAPhone(item.phone) === toWAPhone(customer.phone) ||
    item.email.toLowerCase() === customer.email.trim().toLowerCase()))) throw new Error('Nomor atau email sudah digunakan.');
  saveToStorage(customerKey, [...list.filter((item) => item.id !== customer.id), customer]);
}

export function newPet(): CustomerPet {
  return { id: generateId('PET'), name: '', species: 'Kucing', breed: '', birthday: '', microchip: '', allergy: '', sterile: false, weights: [] };
}
