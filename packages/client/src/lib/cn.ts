import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Joins class names and lets a caller's utility win over a component's default. */
export function cn(...values: ClassValue[]): string {
  return twMerge(clsx(values));
}
