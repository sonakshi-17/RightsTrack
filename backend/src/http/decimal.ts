import { z } from 'zod';

function decimal(maxIntegerDigits: number) {
  const pattern = new RegExp(`^\\d{1,${maxIntegerDigits}}(?:\\.\\d{1,2})?$`);
  return z
    .union([z.number().finite(), z.string().trim()])
    .transform(String)
    .refine(
      (value) => pattern.test(value),
      'Enter a non-negative value with up to two decimal places.',
    );
}

export const percentSchema = decimal(3).refine(
  (value) => Number(value) <= 100,
  'Use a value between 0 and 100.',
);
export const moneySchema = decimal(10);

export function hundredths(value: string): bigint {
  const [whole = '0', fraction = ''] = value.split('.');
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
}

export function decimalString(value: bigint) {
  return `${value / 100n}.${String(value % 100n).padStart(2, '0')}`;
}
