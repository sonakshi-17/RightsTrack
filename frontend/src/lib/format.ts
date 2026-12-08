const integer = new Intl.NumberFormat('en-US');
export const capitalize = (value: string) =>
  value.charAt(0).toUpperCase() + value.slice(1);

export function money(value: string | undefined, currency: string | undefined) {
  if (value === undefined || !currency) return '';
  const [whole = '0', fraction = ''] = value.split('.');
  return `${currency} ${integer.format(BigInt(whole))}.${fraction.padEnd(2, '0')}`;
}

export function monthLabel(date: string) {
  return new Intl.DateTimeFormat('en', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(date));
}
