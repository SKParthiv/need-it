import React, { useCallback, useEffect, useState } from 'react';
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
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSavingQr, setIsSavingQr] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [qrRetry, setQrRetry] = useState(0);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(async () => {
    setError('');
    setIsRefreshing(true);
    try {
      const [nextRegistration, nextDeposits] = await Promise.all([
        api.getHelperRegistration(),
        api.getHelperDeposits(),
      ]);
      setRegistration(nextRegistration);
      setDeposits(nextDeposits);
    } catch (loadError: any) {
      setError(loadError?.message || 'Could not load helper registration.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRefresh = async () => {
    setQrRetry((value) => value + 1);
    await load();
    try {
      await refreshCurrentUser();
    } catch (refreshError: any) {
      setError(refreshError?.message || 'Could not refresh your account status.');
    }
  };

  useEffect(() => {
    let active = true;
    if (!registration?.depositQrAvailable) {
      setDepositQrUrl(null);
      return () => { active = false; };
    }
    setDepositQrUrl(null);
    api.getCollateralDepositQr()
      .then((image) => {
        if (active) setDepositQrUrl(URL.createObjectURL(image));
      })
      .catch((loadError: any) => {
        if (active) setError(loadError?.message || 'Could not load the collateral deposit QR.');
      });
    return () => { active = false; };
  }, [registration?.depositQrAvailable, qrRetry]);

  useEffect(() => () => {
    if (depositQrUrl) URL.revokeObjectURL(depositQrUrl);
  }, [depositQrUrl]);

  useEffect(() => () => {
    if (helperQrPreview) URL.revokeObjectURL(helperQrPreview);
  }, [helperQrPreview]);

  const chooseHelperQr = (file?: File) => {
    if (helperQrPreview) URL.revokeObjectURL(helperQrPreview);
    if (file && file.size > 2 * 1024 * 1024) {
      setHelperQrFile(null);
      setHelperQrPreview(null);
      setError('QR image must be 2 MiB or smaller.');
      setSuccess('');
      return;
    }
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
      setRegistration((current) => current ? { ...current, hasHelperQr: true } : current);
      setSuccess('Customer payment QR saved.');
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

      {error && (
        <div role="alert" className="p-3 rounded-card bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 text-sm flex flex-wrap items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={isRefreshing}
            className="font-semibold underline disabled:opacity-50"
          >
            Reload status and QR
          </button>
        </div>
      )}
      {success && <p role="status" className="p-3 rounded-card bg-emerald-50 text-emerald-800 text-sm">{success}</p>}

      <section className="rounded-card border border-neutral-border bg-white p-5 space-y-2">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BadgeCheck className="w-5 h-5 text-brand-teal" />
            <h2 className="font-bold">Status: {registration?.status?.replaceAll('_', ' ') || 'Unavailable'}</h2>
          </div>
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={isRefreshing}
            className="text-xs font-semibold text-brand-indigo hover:underline disabled:opacity-50"
          >
            {isRefreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
        <p className="text-sm text-neutral-secondary">
          Verified collateral: ₹{registration?.verifiedCollateralBalance ?? 0}. Minimum required to accept requests: ₹100.
        </p>
        {registration?.message && <p className="text-sm">{registration.message}</p>}
      </section>

      <section className="rounded-card border border-neutral-border bg-white p-5 space-y-3">
        <h2 className="font-bold">Your customer payment QR</h2>
        <p className="text-xs text-neutral-secondary">
          Customers see this after prices are approved. Payment is direct UPI; item cost plus the selected ₹20–₹50 fee cannot exceed ₹50.
        </p>
        <p className="text-[11px] text-neutral-secondary">Maximum file size: 2 MiB.</p>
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
              onChange={(event) => {
                chooseHelperQr(event.target.files?.[0]);
                event.currentTarget.value = '';
              }}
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
        {!registration?.hasHelperQr && (
          <p className="text-xs text-amber-800" role="status">
            Save your customer payment QR before submitting collateral.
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
              className="mt-1 w-full h-10 px-3 rounded-input bg-white dark:bg-slate-800 border border-neutral-border dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-indigo"
            />
          </label>
          <label className="block text-xs font-semibold">
            Transfer reference
            <input
              maxLength={80}
              required
              value={transferReference}
              onChange={(event) => setTransferReference(event.target.value)}
              className="mt-1 w-full h-10 px-3 rounded-input bg-white dark:bg-slate-800 border border-neutral-border dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-indigo"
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
