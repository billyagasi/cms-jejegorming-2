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
  grooming?: { age: string; vaccine: string; healthNotes: string; preferences: string };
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
const sessionKey = 'jpc_customer_session';
const sessionEvent = 'jpc-customer-session';
export function customers() {
  return loadFromStorage<Customer[]>(customerKey, []);
}

export function currentCustomer() {
  const id = customerSessionId();
  return id ? customers().find((customer) => customer.id === id) : undefined;
}

export function customerSessionId() {
  return sessionStorage.getItem(sessionKey);
}

export function setCustomerSession(id: string | null) {
  if (id) sessionStorage.setItem(sessionKey, id);
  else sessionStorage.removeItem(sessionKey);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(sessionEvent));
}

export function subscribeCustomerSession(listener: () => void) {
  window.addEventListener(sessionEvent, listener);
  return () => window.removeEventListener(sessionEvent, listener);
}

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function customerByEmail(email: string) {
  const value = normalizeEmail(email);
  return value ? customers().find((item) => normalizeEmail(item.email) === value) : undefined;
}

export function customerByContact(contact: string) {
  return contact.includes('@') ? customerByEmail(contact)
    : customers().find((item) => toWAPhone(item.phone) === toWAPhone(contact));
}

export function saveCustomer(customer: Customer) {
  const list = customers();
  if (list.some((item) => item.id !== customer.id && (toWAPhone(item.phone) === toWAPhone(customer.phone) ||
    normalizeEmail(item.email) === normalizeEmail(customer.email)))) throw new Error('Nomor atau email sudah digunakan.');
  saveToStorage(customerKey, [...list.filter((item) => item.id !== customer.id), customer]);
}

export function newPet(): CustomerPet {
  return { id: generateId('PET'), name: '', species: 'Kucing', breed: '', birthday: '', microchip: '', allergy: '', sterile: false, weights: [] };
}
