import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Strips Unicode emojis, pictographs, and variation selectors from display text
 * so legacy stored records also render cleanly without emojis.
 */
export function stripEmojis(text: string | undefined | null): string {
  if (!text) return '';
  return text
    .replace(/[\p{Extended_Pictographic}\u2600-\u27BF]/gu, '')
    .replace(/\uFE0F/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
