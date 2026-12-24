import React, { useEffect, useState } from 'react';
import { ArrowLeft, BadgeCheck, Upload } from 'lucide-react';
import { api } from '../../services/api';
import { useWebApp } from '../../context/WebAppContext';

interface HelperRegistrationProps {
  onNavigate: (path: string) => void;
}

export const HelperRegistration: React.FC<HelperRegistrationProps> = ({ onNavigate }) => {
  const { refreshCurrentUser } = useWebApp();
  const [registration, setRegistration] = useState<any>(null);
  const [deposits, setDeposits] = useState<any[]>([]);
  const [depositQrUrl, setDepositQrUrl] = useState<string | null>(null);
  const [helperQrPreview, setHelperQrPreview] = useState<string | null>(null);
  const [helperQrFile, setHelperQrFile] = useState<File | null>(null);
  const [amount, setAmount] = useState('100');
  const [transferReference, setTransferReference] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingQr, setIsSavingQr] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = async () => {
    setError('');
    try {
      const [nextRegistration, nextDeposits] = await Promise.all([
        api.getHelperRegistration(),
        api.getHelperDeposits(),
      ]);
      setRegistration(nextRegistration);
      setDeposits(nextDeposits);
      await refreshCurrentUser();
    } catch (loadError: any) {
      setError(loadError?.message || 'Could not load helper registration.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (!document.hidden) void load();
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    if (!registration?.depositQrAvailable) {
      setDepositQrUrl(null);
      return () => { active = false; };
    }
    api.getCollateralDepositQr()
      .then((image) => {
        if (active) setDepositQrUrl(URL.createObjectURL(image));
      })
      .catch((loadError: any) => {
        if (active) setError(loadError?.message || 'Could not load the collateral deposit QR.');
      });
    return () => { active = false; };
  }, [registration?.depositQrAvailable]);

  useEffect(() => () => {
    if (depositQrUrl) URL.revokeObjectURL(depositQrUrl);
  }, [depositQrUrl]);

  useEffect(() => () => {
    if (helperQrPreview) URL.revokeObjectURL(helperQrPreview);
  }, [helperQrPreview]);

  const chooseHelperQr = (file?: File) => {
    if (helperQrPreview) URL.revokeObjectURL(helperQrPreview);
    setHelperQrFile(file || null);
    setHelperQrPreview(file ? URL.createObjectURL(file) : null);
    setError('');
    setSuccess('');
  };

  const saveHelperQr = async () => {
    if (!helperQrFile) {
      setError('Choose a PNG, JPEG, or WebP QR image first.');
      return;
    }
    setIsSavingQr(true);
    setError('');
    setSuccess('');
    try {
      await api.uploadHelperQr(helperQrFile);
      setHelperQrFile(null);
      setSuccess('Customer payment QR saved.');
      await load();
    } catch (uploadError: any) {
      setError(uploadError?.message || 'Could not save your payment QR.');
    } finally {
      setIsSavingQr(false);
    }
  };

  const submitDeposit = async (event: React.FormEvent) => {
    event.preventDefault();
    const depositAmount = Number(amount);
    if (!Number.isInteger(depositAmount) || depositAmount < 100) {
      setError('Enter a whole-rupee deposit of at least ₹100.');
      return;
    }
    setIsSubmitting(true);
    setError('');
    setSuccess('');
    try {
      await api.submitCollateralDeposit(depositAmount, transferReference.trim());
      setTransferReference('');
      setSuccess('Deposit submitted. Helper access stays pending until staff verifies the transfer.');
      await load();
    } catch (submitError: any) {
      setError(submitError?.message || 'Could not submit the deposit.');
    } finally {
      setIsSubmitting(false);
    }
  };
  const depositPending = registration?.latestDeposit?.status === 'pending';

  if (isLoading) {
    return <div className="max-w-3xl mx-auto p-8 text-sm text-neutral-secondary">Loading helper registration…</div>;
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-5">
      <button
        onClick={() => onNavigate('/app/helper/feed')}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-secondary"
      >
        <ArrowLeft className="w-4 h-4" /> Helper feed
      </button>
      <header>
        <h1 className="font-heading font-extrabold text-2xl">Helper registration & collateral</h1>
        <p className="text-sm text-neutral-secondary mt-1">
          Staff manually verifies your deposit before you can accept orders.
        </p>
      </header>

      {error && <p role="alert" className="p-3 rounded-card bg-rose-50 text-rose-800 text-sm">{error}</p>}
      {success && <p role="status" className="p-3 rounded-card bg-emerald-50 text-emerald-800 text-sm">{success}</p>}

      <section className="rounded-card border border-neutral-border bg-white p-5 space-y-2">
        <div className="flex items-center gap-2">
          <BadgeCheck className="w-5 h-5 text-brand-teal" />
          <h2 className="font-bold">Status: {registration?.status?.replaceAll('_', ' ')}</h2>
        </div>
        <p className="text-sm text-neutral-secondary">
          Verified collateral: ₹{registration?.verifiedCollateralBalance ?? 0}. Minimum required to accept requests: ₹100.
        </p>
        {registration?.message && <p className="text-sm">{registration.message}</p>}
      </section>

      <section className="rounded-card border border-neutral-border bg-white p-5 space-y-3">
        <h2 className="font-bold">Your customer payment QR</h2>
        <p className="text-xs text-neutral-secondary">
          Customers see this only after prices are approved and the total is within the ₹50 demo limit.
        </p>
        {helperQrPreview && (
          <img src={helperQrPreview} alt="Selected customer payment QR preview" className="w-40 h-40 object-contain bg-white border rounded-lg p-2" />
        )}
        {registration?.hasHelperQr && !helperQrPreview && (
          <p className="text-xs text-emerald-700">A customer payment QR is saved.</p>
        )}
        <div className="flex flex-wrap gap-2">
          <label className="h-10 px-4 rounded-btn border border-neutral-border text-xs font-semibold flex items-center gap-2 cursor-pointer">
            <Upload className="w-4 h-4" /> Choose QR image
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(event) => chooseHelperQr(event.target.files?.[0])}
            />
          </label>
          <button
            onClick={() => void saveHelperQr()}
            disabled={!helperQrFile || isSavingQr}
            className="h-10 px-4 rounded-btn bg-brand-teal text-white text-xs font-semibold disabled:opacity-50"
          >
            {isSavingQr ? 'Saving…' : 'Save customer QR'}
          </button>
        </div>
      </section>

      <section className="rounded-card border border-neutral-border bg-white p-5 space-y-3">
        <h2 className="font-bold">Submit helper collateral</h2>
        {depositQrUrl ? (
          <img src={depositQrUrl} alt="Private account QR for helper collateral deposit" className="w-48 h-48 object-contain bg-white border rounded-lg p-2" />
        ) : (
          <p className="text-sm text-amber-800">Staff has not configured the deposit QR yet.</p>
        )}
        <p className="text-xs text-neutral-secondary">
          Deposit at least ₹100, then enter the transfer reference. Do not submit a deposit until you have completed the UPI transfer.
        </p>
        {depositPending && (
          <p className="text-xs text-amber-800" role="status">
            Your latest deposit is awaiting staff review; wait for its decision before submitting another.
          </p>
        )}
        <form onSubmit={submitDeposit} className="space-y-3">
          <label className="block text-xs font-semibold">
            Deposit amount (₹)
            <input
              type="number"
              min={100}
              step={1}
              required
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              className="mt-1 w-full h-10 px-3 rounded-input border border-neutral-border"
            />
          </label>
          <label className="block text-xs font-semibold">
            Transfer reference
            <input
              maxLength={80}
              required
              value={transferReference}
              onChange={(event) => setTransferReference(event.target.value)}
              className="mt-1 w-full h-10 px-3 rounded-input border border-neutral-border"
            />
          </label>
          <button
            type="submit"
            disabled={!depositQrUrl || !registration?.hasHelperQr || depositPending || isSubmitting}
            className="h-10 px-4 rounded-btn bg-brand-indigo text-white text-xs font-semibold disabled:opacity-50"
          >
            {isSubmitting ? 'Submitting…' : 'Submit deposit for review'}
          </button>
        </form>
      </section>

      <section className="rounded-card border border-neutral-border bg-white p-5 space-y-3">
        <h2 className="font-bold">Deposit history</h2>
        {deposits.length === 0 ? (
          <p className="text-sm text-neutral-secondary">No deposits submitted.</p>
        ) : deposits.map((deposit) => (
          <div key={deposit.id} className="border-t border-neutral-border pt-3 text-xs">
            <p className="font-semibold">₹{deposit.amount} · {deposit.status} · {deposit.kind}</p>
            <p className="text-neutral-secondary mt-1">
              Reference {deposit.transferReference}{deposit.decisionNote ? ` · ${deposit.decisionNote}` : ''}
            </p>
          </div>
        ))}
      </section>
    </div>
  );
};
