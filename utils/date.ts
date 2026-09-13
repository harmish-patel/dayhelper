export function formatDate(
  value: string,
  options: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric', year: 'numeric' },
): string {
  return new Date(value).toLocaleDateString('en-US', options);
}

export function formatDateTime(value: string): string {
  const datePart = formatDate(value, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const timePart = new Date(value).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${datePart}\n${timePart}`;
}