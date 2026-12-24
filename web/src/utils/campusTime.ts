const INDIA_OFFSET_MS = 330 * 60 * 1000;

export function campusDateTimeInputAfter(hours: number): string {
  return new Date(Date.now() + hours * 60 * 60 * 1000 + INDIA_OFFSET_MS)
    .toISOString()
    .slice(0, 16);
}

export function campusInputToIso(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    throw new Error('Choose a valid date and time.');
  }
  const date = new Date(`${value}:00+05:30`);
  if (Number.isNaN(date.getTime())) throw new Error('Choose a valid date and time.');
  return date.toISOString();
}

export function isoToCampusInput(value?: string): string {
  if (!value) return '';
  return new Date(new Date(value).getTime() + INDIA_OFFSET_MS).toISOString().slice(0, 16);
}

export function formatCampusDateTime(value?: string): string {
  if (!value) return 'Not set';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

export function formatCampusInput(value: string): string {
  try {
    return formatCampusDateTime(campusInputToIso(value));
  } catch {
    return 'Choose a valid date and time';
  }
}
