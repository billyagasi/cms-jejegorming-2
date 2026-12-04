import type { ReactNode } from 'react';
import Button from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';

export function FormField({ label, name, type = 'text', required = true, value, min }: {
  label: string; name: string; type?: string; required?: boolean; value?: string | number; min?: number;
}) {
  return <label className="grid min-w-0 gap-1 text-sm">{label}
    <Input name={name} type={type} required={required} defaultValue={value} min={min} />
  </label>;
}

export function ServiceForm({ children, label, disabled, onSubmit }: {
  children: ReactNode; label: string; disabled?: boolean; onSubmit: (data: FormData) => void;
}) {
  return <form className="grid gap-3" onSubmit={(event) => {
    event.preventDefault();
    onSubmit(new FormData(event.currentTarget));
  }}>{children}<Button className="justify-self-start" type="submit" disabled={disabled}>{label}</Button></form>;
}

export function field(data: FormData, key: string) {
  return String(data.get(key) ?? '').trim();
}

export function photo(data: FormData) {
  return attachment(data, 'photo', ['image/jpeg', 'image/png', 'image/webp']);
}

export async function attachment(data: FormData, name: string, formats: string[]) {
  const file = data.get(name);
  if (!(file instanceof File) || !file.size) return undefined;
  if (!formats.includes(file.type)) throw new Error(`Format lampiran tidak sesuai. Pilih ${formats.join(', ')}.`);
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Lampiran gagal dibaca.'));
    reader.readAsDataURL(file);
  });
}
