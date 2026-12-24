import React, { useEffect, useState } from 'react';
import { CheckCircle2, ShieldCheck, Upload, Wallet } from 'lucide-react';
import { api } from '../../services/api';
import { useWebApp } from '../../context/WebAppContext';
import { formatCampusDateTime } from '../../utils/campusTime';

export const AdminPortal: React.FC = () => {
  const { currentUser } = useWebApp();
  const [overview, setOverview] = useState<any>(null);
  const [reports, setReports] = useState<any[]>([]);
  const [deposits, setDeposits] = useState<any[]>([]);
  const [reimbursements, setReimbursements] = useState<any[]>([]);
  const [depositQrConfigured, setDepositQrConfigured] = useState(false);
  const [depositNotes, setDepositNotes] = useState<Record<number, string>>({});
  const [caseNotes, setCaseNotes] = useState<Record<number, string>>({});
  const [caseReferences, setCaseReferences] = useState<Record<number, string>>({});
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUser.isStaff) return;
    const load = async () => {
      try {
        const [nextOverview, nextReports, nextDeposits, nextReimbursements, qrStatus] =
          await Promise.all([
            api.getAdminOverview(),
            api.getAdminReports(),
            api.getAdminCollateralDeposits(),
            api.getAdminReimbursements(),
            api.getAdminCollateralQrStatus(),
          ]);
        setOverview(nextOverview);
        setReports(nextReports.reports || []);
        setDeposits(nextDeposits);
        setReimbursements(nextReimbursements);
        setDepositQrConfigured(qrStatus.configured);
      } catch (err: any) {
        setError(err?.message || 'Could not load staff data.');
      }
    };
    void load();
  }, [currentUser.isStaff]);

  if (!currentUser.isStaff) {
    return <div className="max-w-2xl mx-auto p-8 text-center">Staff access required.</div>;
  }

  const resolveReport = async (id: number) => {
    try {
      await api.resolveAdminReport(id, 'dismissed');
      setReports((items) => items.map((item) => item.id === id ? { ...item, status: 'dismissed' } : item));
    } catch (err: any) {
      setError(err?.message || 'Could not update the report.');
    }
  };

  const uploadDepositQr = async (file?: File) => {
    if (!file) return;
    setError(null);
    setBusyAction('deposit-qr');
    try {
      await api.uploadAdminCollateralQr(file);
      setDepositQrConfigured(true);
    } catch (err: any) {
      setError(err?.message || 'Could not upload the helper deposit QR.');
    } finally {
      setBusyAction(null);
    }
  };

  const decideDeposit = async (id: number, decision: 'approve' | 'decline') => {
    const note = (depositNotes[id] || '').trim();
    if (!note) {
      setError('Enter an explanation before reviewing a deposit.');
      return;
    }
    setBusyAction(`deposit-${id}`);
    setError(null);
    try {
      await api.decideAdminCollateralDeposit(id, decision, note);
      setDeposits((items) => items.filter((item) => item.id !== id));
    } catch (err: any) {
      setError(err?.message || 'Could not review the deposit.');
    } finally {
      setBusyAction(null);
    }
  };

  const decideReimbursement = async (
    id: number,
    decision: 'reimburse' | 'awaiting_funds' | 'dismiss',
  ) => {
    const note = (caseNotes[id] || '').trim();
    const reference = (caseReferences[id] || '').trim();
    if (!note) {
      setError('Enter an explanation before reviewing a reimbursement case.');
      return;
    }
    if (decision === 'reimburse' && !reference) {
      setError('Enter the refund transfer reference after making the full reimbursement.');
      return;
    }
    setBusyAction(`case-${id}`);
    setError(null);
    try {
      await api.decideAdminReimbursement(id, decision, note, reference);
      setReimbursements((items) => items.filter((item) => item.id !== id));
    } catch (err: any) {
      setError(err?.message || 'Could not update the reimbursement case.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="max-w-content mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-purple-700" />
          <h1 className="font-heading font-extrabold text-2xl">Staff portal</h1>
        </div>
        <p className="text-sm text-neutral-secondary mt-1">Authenticated staff operations only.</p>
      </div>
      {error && <div role="alert" className="p-3 rounded-card bg-rose-50 text-rose-800 text-sm">{error}</div>}
      <div className="grid sm:grid-cols-4 gap-3">
        {[
          ['Open orders', overview?.openOrders],
          ['Active orders', overview?.activeOrders],
          ['Users', overview?.totalUsers],
          ['Open reports', overview?.pendingReports],
        ].map(([label, value]) => (
          <div key={label} className="rounded-card border border-neutral-border bg-white p-4">
            <p className="text-xs text-neutral-secondary">{label}</p>
            <p className="text-2xl font-bold mt-1">{value ?? '—'}</p>
          </div>
        ))}
      </div>
      <section className="rounded-card border border-neutral-border bg-white p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Upload className="w-4 h-4 text-brand-indigo" />
          <h2 className="font-bold">Helper collateral deposit QR</h2>
        </div>
        <p className="text-sm text-neutral-secondary">
          Helpers transfer deposits to the configured private account. Staff must verify each transfer before approving collateral.
        </p>
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <span className="text-xs font-semibold">{depositQrConfigured ? 'QR configured' : 'QR not configured'}</span>
          <label className="h-10 px-4 rounded-btn border border-neutral-border text-xs font-semibold flex items-center justify-center cursor-pointer">
            {busyAction === 'deposit-qr' ? 'Uploading…' : 'Upload / replace QR'}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              disabled={busyAction === 'deposit-qr'}
              onChange={(event) => {
                void uploadDepositQr(event.target.files?.[0]);
                event.currentTarget.value = '';
              }}
            />
          </label>
        </div>
      </section>
      <section className="rounded-card border border-neutral-border bg-white p-5 space-y-4">
        <h2 className="font-bold">Helper deposit review ({deposits.length})</h2>
        {deposits.length === 0 ? (
          <p className="text-sm text-neutral-secondary">No deposits are awaiting review.</p>
        ) : deposits.map((deposit) => (
          <div key={deposit.id} className="border-t border-neutral-border pt-4 space-y-2">
            <p className="text-sm font-semibold">
              {deposit.helperName} · ₹{deposit.amount} · {deposit.kind === 'registration' ? 'Registration' : 'Top-up'}
            </p>
            <p className="text-xs text-neutral-secondary">
              Transfer reference: <span className="font-mono">{deposit.transferReference}</span> · Submitted {new Date(deposit.submittedAt).toLocaleString()}
            </p>
            <textarea
              value={depositNotes[deposit.id] || ''}
              onChange={(event) => setDepositNotes((notes) => ({ ...notes, [deposit.id]: event.target.value }))}
              maxLength={300}
              placeholder="Required explanation for approval or decline"
              className="w-full min-h-16 p-2 rounded-input border border-neutral-border text-xs"
            />
            <div className="flex gap-2">
              <button
                onClick={() => void decideDeposit(deposit.id, 'approve')}
                disabled={busyAction === `deposit-${deposit.id}`}
                className="px-3 py-2 rounded-btn bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                Approve verified deposit
              </button>
              <button
                onClick={() => void decideDeposit(deposit.id, 'decline')}
                disabled={busyAction === `deposit-${deposit.id}`}
                className="px-3 py-2 rounded-btn border border-semantic-danger text-semantic-danger text-xs font-semibold disabled:opacity-50"
              >
                Decline
              </button>
            </div>
          </div>
        ))}
      </section>
      <section className="rounded-card border border-neutral-border bg-white p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Wallet className="w-4 h-4 text-brand-indigo" />
          <h2 className="font-bold">Overdue reimbursement queue ({reimbursements.length})</h2>
        </div>
        <p className="text-xs text-neutral-secondary">
          Cases are created when staff opens this queue for an overdue accepted or purchased order with a pending/held payment. Those app states do not prove a transfer happened; verify directly before recording a full reimbursement.
        </p>
        {reimbursements.length === 0 ? (
          <p className="text-sm text-neutral-secondary">No overdue cases require review.</p>
        ) : reimbursements.map((item) => (
          <div key={item.id} className="border-t border-neutral-border pt-4 space-y-2">
            <p className="text-sm font-semibold">
              Order #{item.orderId} · {item.helperName} · ₹{item.amount} · {item.status}
            </p>
            <p className="text-xs text-neutral-secondary">
              Customer: {item.customerName} · Deadline (IST): {formatCampusDateTime(item.deadline)}
            </p>
            <textarea
              value={caseNotes[item.id] || ''}
              onChange={(event) => setCaseNotes((notes) => ({ ...notes, [item.id]: event.target.value }))}
              maxLength={300}
              placeholder="Required review or resolution explanation"
              className="w-full min-h-16 p-2 rounded-input border border-neutral-border text-xs"
            />
            <input
              value={caseReferences[item.id] || ''}
              onChange={(event) => setCaseReferences((refs) => ({ ...refs, [item.id]: event.target.value }))}
              maxLength={80}
              placeholder="Refund transfer reference (required to mark reimbursed)"
              className="w-full h-10 px-2 rounded-input border border-neutral-border text-xs"
            />
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => void decideReimbursement(item.id, 'reimburse')}
                disabled={busyAction === `case-${item.id}`}
                className="px-3 py-2 rounded-btn bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                Mark full refund sent
              </button>
              <button
                onClick={() => void decideReimbursement(item.id, 'awaiting_funds')}
                disabled={busyAction === `case-${item.id}`}
                className="px-3 py-2 rounded-btn border border-amber-600 text-amber-800 text-xs font-semibold disabled:opacity-50"
              >
                Await helper funds
              </button>
              <button
                onClick={() => void decideReimbursement(item.id, 'dismiss')}
                disabled={busyAction === `case-${item.id}`}
                className="px-3 py-2 rounded-btn border border-neutral-border text-xs font-semibold disabled:opacity-50"
              >
                Dismiss with explanation
              </button>
            </div>
          </div>
        ))}
      </section>
      <section className="rounded-card border border-neutral-border bg-white p-5">
        <h2 className="font-bold mb-4">Report review</h2>
        {reports.length === 0 ? (
          <p className="text-sm text-neutral-secondary">No reports to review.</p>
        ) : reports.map((report) => (
          <div key={report.id} className="border-b border-neutral-border pb-3 mb-3 last:border-0">
            <div className="flex justify-between gap-3">
              <div>
                <p className="font-semibold">{report.issueType}</p>
                <p className="text-sm text-neutral-secondary">{report.details}</p>
              </div>
              {report.status === 'open' ? (
                <button className="text-sm text-brand-indigo" onClick={() => resolveReport(report.id)}>
                  Mark dismissed
                </button>
              ) : <CheckCircle2 className="w-5 h-5 text-semantic-success" />}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
};
