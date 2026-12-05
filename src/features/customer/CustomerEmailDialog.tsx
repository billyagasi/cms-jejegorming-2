import { useState, type FormEvent } from 'react';
import Button from '../../components/ui/Button';
import { Field, Input } from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import { normalizeEmail } from '../../data-layer/customers';

function createChallenge() {
  const code = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  const now = Date.now();
  return { code: String(code).padStart(6, '0'), expiresAt: now + 5 * 60_000, resendAt: now + 30_000, attempts: 0 };
}

export default function CustomerEmailDialog({ bookingEmail, initialEmail = '', onVerified, onClose, onEditEmail }: {
  bookingEmail?: string;
  initialEmail?: string;
  onVerified: (email: string) => void;
  onClose: () => void;
  onEditEmail?: () => void;
}) {
  const [email, setEmail] = useState(bookingEmail ?? initialEmail);
  const [challenge, setChallenge] = useState(() => bookingEmail ? createChallenge() : null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  function requestCode() {
    setEmail(normalizeEmail(email));
    setChallenge(createChallenge());
    setCode('');
    setError('');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!challenge) return requestCode();
    if (Date.now() >= challenge.expiresAt) return setError('Kode kedaluwarsa. Minta kode baru.');
    if (challenge.attempts >= 5) return setError('Batas percobaan tercapai. Minta kode baru.');
    if (code !== challenge.code) {
      setChallenge({ ...challenge, attempts: challenge.attempts + 1 });
      return setError(challenge.attempts === 4 ? 'Batas percobaan tercapai. Minta kode baru.' : 'Kode salah. Periksa enam digitnya.');
    }
    setChallenge(null);
    setCode('');
    try { onVerified(email); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Gagal masuk. Coba lagi.'); }
  }

  return <Modal isOpen onClose={onClose} size="sm" title={bookingEmail ? 'Verifikasi email' : 'Masuk ke dashboard'}>
    <form className="grid gap-4" onSubmit={submit}>
      {challenge ? <>
        <p className="break-words text-sm">Masukkan kode untuk <strong>{email}</strong>. Kode berlaku 5 menit.</p>
        <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-800 dark:bg-slate-800 dark:text-slate-100">
          Kode email simulasi <strong className="tabular-nums">{challenge.code}</strong>. MVP ini tidak mengirim email.
        </p>
        <Field label="Kode verifikasi" error={error || undefined}>
          <Input required autoFocus inputMode="numeric" autoComplete="one-time-code" value={code} maxLength={6}
            pattern="[0-9]{6}" onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} />
        </Field>
        <Button type="submit">{bookingEmail ? 'Verifikasi dan lanjutkan' : 'Masuk'}</Button>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={() => {
            if (Date.now() < challenge.resendAt) return setError('Tunggu 30 detik sejak kode terakhir sebelum mengirim ulang.');
            requestCode();
          }}>Kirim ulang kode</Button>
          <Button type="button" variant="secondary" onClick={() => {
            if (bookingEmail) onEditEmail?.();
            else { setChallenge(null); setCode(''); setError(''); }
          }}>Ubah email</Button>
        </div>
      </> : <>
        <Field label="Email reservasi" error={error || undefined}>
          <Input required autoFocus type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
        </Field>
        <Button type="submit">Kirim kode</Button>
      </>}
    </form>
  </Modal>;
}
