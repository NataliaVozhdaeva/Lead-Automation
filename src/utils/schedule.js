
export const FREQUENCY_OPTIONS = [
  { value: 'flexible', label: 'Flexible' },
  { value: 'once', label: 'One-time' },
  { value: 'recurring', label: 'Recurring' },
];

export const UNIT_OPTIONS = [
  { value: 'day', label: 'days' },
  { value: 'week', label: 'weeks' },
  { value: 'month', label: 'months' },
];

export function todayISO() {
  return new Date().toLocaleDateString('en-CA');
}

function formatDate(isoDate) {
  return new Date(`${isoDate}T00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatSchedule(schedule) {
  if (!schedule) return 'Flexible';

  if (schedule.type === 'once') {
    if (!schedule.dateTo || schedule.dateTo === schedule.dateFrom) return `Once, on ${formatDate(schedule.dateFrom)}`;
    return `Once, between ${formatDate(schedule.dateFrom)} and ${formatDate(schedule.dateTo)}`;
  }

  const unit = schedule.interval === 1 ? schedule.unit : `${schedule.interval} ${schedule.unit}s`;
  const until = schedule.endDate ? ` until ${formatDate(schedule.endDate)}` : '';
  return `Every ${unit}, from ${formatDate(schedule.startDate)}${until}`;
}
