import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Calendar, Clock, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { api } from '../../services/api';
import { AvailabilityWindow } from '../../types';

interface AvailabilityProps {
  onNavigate: (path: string) => void;
}

const localDateInput = () => {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
};

const formatDate = (date: string) =>
  new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(
    new Date(`${date}T00:00:00`)
  );

export const Availability: React.FC<AvailabilityProps> = ({ onNavigate }) => {
  const [windows, setWindows] = useState<AvailabilityWindow[]>([]);
  const [selectedDate, setSelectedDate] = useState(localDateInput);
  const [startTime, setStartTime] = useState('18:30');
  const [endTime, setEndTime] = useState('20:30');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadWindows = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const result = await api.listAvailability();
      setWindows(result.windows);
    } catch (loadError: any) {
      setError(loadError?.message || 'Could not load your saved availability.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWindows();
  }, [loadWindows]);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');

    if (selectedDate < localDateInput()) {
      setError('Choose today or a future date.');
      return;
    }
    if (!startTime || !endTime || startTime >= endTime) {
      setError('Choose an end time later than the start time.');
      return;
    }

    setIsSaving(true);
    try {
      const saved = await api.addAvailability(
        selectedDate,
        `${startTime}–${endTime}`
      );
      setWindows((current) => [saved, ...current]);
      setNotice('Private availability saved to your account.');
    } catch (saveError: any) {
      setError(saveError?.message || 'Could not save your availability.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    setError('');
    setNotice('');
    try {
      await api.deleteAvailability(id);
      setWindows((current) => current.filter((window) => window.id !== id));
      setNotice('Availability removed.');
    } catch (deleteError: any) {
      setError(deleteError?.message || 'Could not remove this availability.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <button
        onClick={() => onNavigate('/app/helper/feed')}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-secondary hover:text-neutral-ink dark:hover:text-neutral-dark-text"
      >
        <ArrowLeft className="w-4 h-4" /> Helper feed
      </button>

      <header className="space-y-2">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-teal-light text-brand-teal text-xs font-semibold">
          <Calendar className="w-3.5 h-3.5" />
          <span>Private schedule</span>
        </div>
        <h1 className="font-heading font-extrabold text-2xl sm:text-3xl text-neutral-ink dark:text-neutral-dark-text">
          Going-out availability
        </h1>
        <p className="text-sm text-neutral-secondary dark:text-neutral-dark-secondary">
          Saved windows are visible only to you. They are not shared with other students and do not send alerts.
        </p>
      </header>

      {error && (
        <div role="alert" className="p-3 rounded-card bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 text-sm flex flex-wrap items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadWindows()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 font-semibold underline disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Retry
          </button>
        </div>
      )}
      {notice && (
        <p role="status" className="p-3 rounded-card bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200 text-sm">
          {notice}
        </p>
      )}

      <form
        onSubmit={handleSave}
        className="rounded-panel border border-neutral-border dark:border-neutral-dark-border bg-white dark:bg-neutral-dark-card p-5 sm:p-7 space-y-5"
      >
        <h2 className="font-heading font-bold text-base text-neutral-ink dark:text-neutral-dark-text">
          Save a time window
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <label className="text-xs font-semibold text-neutral-ink dark:text-neutral-dark-text">
            Date
            <input
              type="date"
              min={localDateInput()}
              required
              value={selectedDate}
              onChange={(event) => setSelectedDate(event.target.value)}
              className="mt-1 w-full h-11 px-3 rounded-input bg-white dark:bg-slate-800 border border-neutral-border dark:border-slate-700 text-sm"
            />
          </label>
          <label className="text-xs font-semibold text-neutral-ink dark:text-neutral-dark-text">
            Start time
            <input
              type="time"
              required
              value={startTime}
              onChange={(event) => setStartTime(event.target.value)}
              className="mt-1 w-full h-11 px-3 rounded-input bg-white dark:bg-slate-800 border border-neutral-border dark:border-slate-700 text-sm"
            />
          </label>
          <label className="text-xs font-semibold text-neutral-ink dark:text-neutral-dark-text">
            End time
            <input
              type="time"
              required
              value={endTime}
              onChange={(event) => setEndTime(event.target.value)}
              className="mt-1 w-full h-11 px-3 rounded-input bg-white dark:bg-slate-800 border border-neutral-border dark:border-slate-700 text-sm"
            />
          </label>
        </div>
        <button
          type="submit"
          disabled={isSaving}
          className="h-11 px-5 rounded-btn bg-brand-teal hover:bg-brand-teal-dark disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          {isSaving ? 'Saving…' : 'Save private window'}
        </button>
      </form>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-heading font-bold text-base text-neutral-ink dark:text-neutral-dark-text">
            Saved windows
          </h2>
          <button
            type="button"
            onClick={() => void loadWindows()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-secondary hover:text-neutral-ink dark:hover:text-neutral-dark-text disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {isLoading ? (
          <p role="status" className="p-5 rounded-card bg-neutral-surface-alt dark:bg-slate-800 text-sm text-neutral-secondary">
            Loading saved windows…
          </p>
        ) : windows.length === 0 ? (
          <p className="p-5 rounded-card bg-neutral-surface-alt dark:bg-slate-800 text-sm text-neutral-secondary">
            No saved windows.
          </p>
        ) : (
          <ul className="space-y-2">
            {windows.map((window) => (
              <li
                key={window.id}
                className="p-4 rounded-card bg-white dark:bg-neutral-dark-card border border-neutral-border dark:border-neutral-dark-border flex items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-1">
                  <p className="font-semibold text-sm text-neutral-ink dark:text-neutral-dark-text">
                    {formatDate(window.date)}
                  </p>
                  <p className="text-xs text-neutral-secondary flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-brand-teal shrink-0" />
                    <span>{window.timeWindow}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDelete(window.id)}
                  disabled={deletingId === window.id}
                  aria-label={`Remove availability for ${formatDate(window.date)}`}
                  className="p-2 text-neutral-secondary hover:text-semantic-danger rounded-lg hover:bg-neutral-surface-alt dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
