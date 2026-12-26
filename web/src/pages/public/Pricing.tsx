import React from 'react';
import {
  CheckCircle2,
  ShieldCheck,
  QrCode,
  DollarSign,
  ArrowRight,
  HelpCircle,
  AlertCircle
} from 'lucide-react';
import { SplitPricingCalculator } from '../../components/common/SplitPricingCalculator';

interface PricingProps {
  onNavigate: (path: string) => void;
}

export const Pricing: React.FC<PricingProps> = ({ onNavigate }) => {
  return (
    <div className="w-full py-12 md:py-16">
      <div className="max-w-content mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
        {/* Header */}
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <span className="text-xs font-bold text-brand-indigo dark:text-brand-indigo-darkmode uppercase tracking-wider">
            Transparent Campus Fees
          </span>
          <h1 className="font-heading font-extrabold text-3xl sm:text-5xl text-neutral-ink dark:text-neutral-dark-text tracking-tight">
            Fair, Transparent Pricing
          </h1>
          <p className="text-sm sm:text-base text-neutral-secondary dark:text-neutral-dark-secondary">
            No surge multipliers. You pay the approved item cost plus a helper fee you choose before payment.
          </p>
        </div>

        {/* 1. How Pricing Works Visual Equation */}
        <div className="max-w-3xl mx-auto p-6 sm:p-10 rounded-panel bg-white dark:bg-neutral-dark-card border border-neutral-border dark:border-neutral-dark-border shadow-e2">
          <h2 className="font-heading font-bold text-xl text-neutral-ink dark:text-neutral-dark-text text-center mb-8">
            The Two-Part Payment Formula
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center text-center">
            {/* Box 1: Retail Item Cost */}
            <div className="p-5 rounded-card bg-neutral-surface-alt dark:bg-slate-800/60 border border-neutral-border dark:border-slate-700">
              <span className="text-xs font-semibold uppercase text-neutral-secondary block mb-1">Part 1</span>
              <h3 className="font-heading font-bold text-lg text-neutral-ink dark:text-neutral-dark-text">
                Actual Retail Item Cost
              </h3>
              <p className="text-xs text-neutral-secondary mt-1">
                Actual approved item price, included in the direct UPI payment to the helper.
              </p>
            </div>

            {/* Plus sign */}
            <div className="text-2xl font-black text-brand-indigo dark:text-brand-indigo-darkmode">
              +
            </div>

            {/* Box 2: Helper Fee */}
            <div className="p-5 rounded-card bg-brand-teal-light/50 dark:bg-brand-teal/15 border border-brand-teal/30">
              <span className="text-xs font-semibold uppercase text-brand-teal block mb-1">Part 2</span>
              <h3 className="font-heading font-bold text-lg text-neutral-ink dark:text-neutral-dark-text">
                Helper Delivery Fee
              </h3>
              <p className="text-xs text-neutral-secondary mt-1">
                Pilot range: <strong className="text-brand-teal font-mono">₹20 – ₹50</strong>. Goes 100% to the student helper.
              </p>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-neutral-border dark:border-slate-800 text-center">
            <span className="text-xs text-neutral-secondary">Resulting in</span>
            <div className="font-heading font-extrabold text-3xl sm:text-4xl text-brand-indigo dark:text-brand-indigo-darkmode font-mono mt-1">
              Exact Total Cost
            </div>
            <p className="text-xs text-neutral-secondary mt-2">
              The customer chooses a whole-rupee helper fee from ₹20–₹50. Item cost plus fee cannot exceed the ₹50 pilot payment cap.
            </p>
          </div>
        </div>

        {/* 2. Fee selection and pilot payment limit */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
          <div className="space-y-4">
            <span className="text-xs font-bold text-brand-indigo dark:text-brand-indigo-darkmode uppercase tracking-wider">
              Pilot Structure
            </span>
            <h2 className="font-heading font-bold text-2xl sm:text-3xl text-neutral-ink dark:text-neutral-dark-text">
              Choose the helper fee
            </h2>
            <p className="text-sm text-neutral-secondary dark:text-neutral-dark-secondary leading-relaxed">
              The customer selects a whole-rupee helper fee from ₹20 to ₹50 when preparing payment. Need It does not calculate the fee from distance, package size, or time.
            </p>

            <div className="space-y-3 pt-2">
              <div className="p-3.5 rounded-card bg-white dark:bg-neutral-dark-card border border-neutral-border dark:border-slate-800 flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-brand-indigo-light text-brand-indigo flex items-center justify-center font-bold text-sm shrink-0">
                  ₹20–₹50
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-neutral-ink dark:text-neutral-dark-text">Customer-selected fee</h4>
                  <p className="text-xs text-neutral-secondary">
                    The selected fee goes directly to the helper. Need It takes 0% commission on direct UPI payments.
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-card bg-white dark:bg-neutral-dark-card border border-neutral-border dark:border-slate-800 flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-brand-teal-light text-brand-teal flex items-center justify-center font-bold text-sm shrink-0">
                  ₹50 max
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-neutral-ink dark:text-neutral-dark-text">Total payment cap</h4>
                  <p className="text-xs text-neutral-secondary">
                    Approved item cost plus helper fee must stay at or below ₹50. The fee choices depend on the remaining amount.
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-card bg-white dark:bg-neutral-dark-card border border-neutral-border dark:border-slate-800 flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center font-bold text-sm shrink-0">
                  ₹30 max
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-neutral-ink dark:text-neutral-dark-text">Room for item cost</h4>
                  <p className="text-xs text-neutral-secondary">
                    Example only: with a ₹20 fee, approved items can total up to ₹30. Higher fees leave less room for items.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Worked Example: Section 10.3 Animated Split Pricing Calculator */}
          <div className="space-y-2">
            <SplitPricingCalculator initialItemCost={20} initialHelperFee={20} allowCustomization={true} />
          </div>
        </div>

        {/* 3. Guarantees & Protections */}
        <div className="bg-emerald-50/50 dark:bg-emerald-950/20 rounded-panel border border-emerald-200 dark:border-emerald-800/50 p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-400 font-heading font-bold text-lg">
            <ShieldCheck className="w-5 h-5" />
            <span>Our Campus Student Guarantees</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm text-emerald-950 dark:text-emerald-200 leading-relaxed">
            <div className="p-4 rounded-card bg-white/80 dark:bg-slate-900/60 border border-emerald-200/60 dark:border-emerald-900/50 space-y-1">
              <strong>1. No purchase without price approval:</strong> If a store price changes unexpectedly, the helper is prohibited from purchasing until you tap "Approve" in chat.
            </div>
            <div className="p-4 rounded-card bg-white/80 dark:bg-slate-900/60 border border-emerald-200/60 dark:border-emerald-900/50 space-y-1">
              <strong>2. Direct-transfer limits:</strong> Need It does not collect or reverse UPI payments. If you already sent money before an item issue or cancellation, any refund must be handled directly.
            </div>
          </div>
        </div>

        {/* 3. Direct payment disclosure */}
        <div className="p-6 sm:p-8 rounded-panel bg-brand-teal-light/30 dark:bg-brand-teal/10 border border-brand-teal/30 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-2 text-center md:text-left">
            <span className="text-xs font-bold text-brand-teal uppercase tracking-wider flex items-center justify-center md:justify-start gap-1.5">
              <ShieldCheck className="w-4 h-4" /> Direct UPI Payment
            </span>
            <h3 className="font-heading font-bold text-xl text-neutral-ink dark:text-neutral-dark-text">
              Payment goes to the helper
            </h3>
            <p className="text-xs sm:text-sm text-neutral-secondary max-w-xl">
              After price approval, the customer pays the helper directly by UPI before purchase. Need It does not hold or verify the transfer, and does not automatically refund it. The customer-remedy process is not yet defined; do not use real money in this pilot.
            </p>
          </div>
          <div className="shrink-0 p-3 rounded-card bg-white dark:bg-slate-800 border border-brand-teal/20 text-center space-y-1 shadow-sm">
            <span className="text-[10px] text-neutral-secondary uppercase font-semibold block">Payment status</span>
            <span className="text-xs font-bold text-brand-teal font-mono block">Party attestations only</span>
            <span className="text-[10px] text-neutral-placeholder block">No platform custody or refund rail</span>
          </div>
        </div>

        {/* CTA */}
        <div className="text-center pt-4 space-y-4">
          <div className="flex items-center justify-center gap-4">
            <button
              onClick={() => onNavigate('/register')}
              className="h-12 px-7 rounded-btn bg-brand-indigo hover:bg-brand-indigo-dark text-white font-medium shadow-sm transition-colors"
            >
              Sign Up to Place a Request
            </button>
            <button
              onClick={() => onNavigate('/faq')}
              className="h-12 px-6 rounded-btn border border-neutral-border dark:border-slate-700 text-neutral-ink dark:text-neutral-dark-text font-medium hover:bg-neutral-surface-alt transition-colors"
            >
              Read Pricing FAQ
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
