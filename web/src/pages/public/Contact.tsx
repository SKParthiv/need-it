import React from 'react';
import { AlertCircle, ArrowRight, ShieldAlert } from 'lucide-react';

interface ContactProps {
  onNavigate: (path: string) => void;
}

export const Contact: React.FC<ContactProps> = ({ onNavigate }) => (
  <div className="w-full py-12 md:py-16">
    <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
      <header className="space-y-3 text-center">
        <h1 className="font-heading font-extrabold text-3xl sm:text-5xl text-neutral-ink dark:text-neutral-dark-text tracking-tight">
          Contact & Report a Problem
        </h1>
        <p className="text-sm sm:text-base text-neutral-secondary dark:text-neutral-dark-secondary">
          Public support email, WhatsApp channel, and anonymous ticket form are not configured.
        </p>
      </header>

      <section className="p-6 sm:p-8 rounded-panel bg-white dark:bg-neutral-dark-card border border-neutral-border dark:border-neutral-dark-border shadow-e1 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-semantic-danger-tint text-semantic-danger flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div className="space-y-2">
            <h2 className="font-heading font-bold text-lg text-neutral-ink dark:text-neutral-dark-text">
              Report an order issue
            </h2>
            <p className="text-sm text-neutral-secondary dark:text-neutral-dark-secondary">
              Sign in, open an accepted or completed order, and choose <strong>Report issue</strong>. The report is saved for staff review. There is no published response time or automatic refund.
            </p>
          </div>
        </div>

        <div className="p-3.5 rounded-input bg-brand-indigo-light/50 dark:bg-brand-indigo/10 border border-brand-indigo/20 text-xs text-brand-indigo dark:text-brand-indigo-darkmode flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>Do not enter personal or order details on this public page; it does not submit reports.</p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('/login')}
          className="w-full h-11 rounded-btn bg-brand-indigo hover:bg-brand-indigo-dark text-white font-semibold text-sm flex items-center justify-center gap-2"
        >
          <span>Sign in to report an issue</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </section>
    </div>
  </div>
);
