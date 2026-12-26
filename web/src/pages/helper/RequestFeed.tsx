import React, { useState } from 'react';
import {
  Compass,
  Filter,
  Zap,
  Clock,
  MapPin,
  Calendar,
  ChevronRight
} from 'lucide-react';
import { StatusChip } from '../../components/common/StatusChip';
import { useWebApp } from '../../context/WebAppContext';

interface RequestFeedProps {
  onNavigate: (path: string) => void;
}

export const RequestFeed: React.FC<RequestFeedProps> = ({ onNavigate }) => {
  const { orders } = useWebApp();
  const [urgentOnly, setUrgentOnly] = useState(false);
  // Filter only OPEN requests (locked and completed are hidden per Section 7.1)
  const openRequests = orders.filter((o) => o.status === 'open');

  const filteredRequests = openRequests.filter((req) => {
    if (urgentOnly && !req.isUrgent) return false;
    return true;
  });

  return (
    <div className="w-full max-w-content mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header with Availability Shortcut */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-heading font-extrabold text-2xl sm:text-3xl text-neutral-ink dark:text-neutral-dark-text">
              Live Campus Request Feed
            </h1>
            <span className="w-2.5 h-2.5 rounded-full bg-brand-teal animate-pulse" />
          </div>
          <p className="text-xs sm:text-sm text-neutral-secondary">
            Open student requests waiting for a peer heading to local shops.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => onNavigate('/app/helper/availability')}
            className="h-10 px-4 rounded-btn bg-brand-teal-light text-brand-teal dark:bg-brand-teal/20 dark:text-emerald-300 border border-brand-teal/30 text-xs font-semibold flex items-center gap-2 hover:bg-brand-teal/15 transition-colors"
          >
            <Calendar className="w-4 h-4" />
            <span>I'm Going Out</span>
          </button>
        </div>
      </div>

      {/* Filter available server-backed fields only. */}
      <div className="p-3.5 rounded-card bg-white dark:bg-neutral-dark-card border border-neutral-border dark:border-slate-800 shadow-sm flex flex-wrap items-center gap-2 text-xs">
        <span className="font-bold text-neutral-secondary flex items-center gap-1.5 mr-2">
          <Filter className="w-3.5 h-3.5" /> Filters:
        </span>
        {/* Urgent Only Filter */}
        <button
          onClick={() => setUrgentOnly(!urgentOnly)}
          className={`px-3 py-1.5 rounded-full transition-colors font-medium flex items-center gap-1 ${
            urgentOnly
              ? 'bg-semantic-danger text-white font-semibold'
              : 'bg-neutral-surface-alt dark:bg-slate-800 text-neutral-body dark:text-slate-300 hover:bg-neutral-border'
          }`}
        >
          <Zap className="w-3.5 h-3.5" />
          <span>Urgent Only</span>
        </button>
      </div>

      {/* Request cards */}
      <div className="space-y-8">
        {filteredRequests.length === 0 ? (
          <div className="p-12 text-center rounded-panel bg-white dark:bg-neutral-dark-card border border-neutral-border dark:border-slate-800 space-y-3">
            <Compass className="w-10 h-10 text-neutral-placeholder mx-auto" />
            <h3 className="font-heading font-semibold text-neutral-ink dark:text-neutral-dark-text text-base">
              {urgentOnly ? 'No urgent requests are open' : 'No open requests'}
            </h3>
            <p className="text-xs text-neutral-secondary max-w-sm mx-auto">
              Check back later. Saved availability is private and does not broadcast your route.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredRequests.map((req) => (
              <div
                key={req.id}
                onClick={() => onNavigate(`/app/helper/feed/${req.id}`)}
                className="p-5 rounded-card bg-white dark:bg-neutral-dark-card border border-neutral-border dark:border-slate-800 shadow-e1 hover:shadow-e2 transition-all cursor-pointer space-y-3 group"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-neutral-placeholder">
                      #{req.id}
                    </span>
                    {req.isUrgent && <StatusChip status="urgent" size="sm" />}
                    {req.isWaitingLong && <StatusChip status="waiting_long" size="sm" />}
                  </div>

                  <span className="text-[11px] font-semibold text-neutral-secondary">
                    Fee selected at payment
                  </span>
                </div>

                <div>
                  <h4 className="font-heading font-semibold text-base text-neutral-ink dark:text-neutral-dark-text group-hover:text-brand-teal transition-colors">
                    {req.items.map((it) => `${it.quantity}x ${it.name}`).join(', ')}
                  </h4>
                  <p className="text-xs text-neutral-secondary flex items-center gap-1.5 mt-1">
                    <MapPin className="w-3.5 h-3.5 text-brand-indigo" />
                    <span>Deliver to: {req.pickupPoint || 'Pickup point not provided'}</span>
                  </p>
                </div>

                <div className="pt-2 border-t border-neutral-border/60 dark:border-slate-800/60 flex items-center justify-between text-xs text-neutral-secondary">
                  <div className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Needed: {req.neededBy}</span>
                  </div>

                  <span className="font-semibold text-brand-teal flex items-center gap-1">
                    Review request <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
