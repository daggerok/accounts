/// <reference lib="esnext" />

/**
 * The rules of the number motion (owner 2026-12-18: "animation effect for text which values are going to change ... when new
 * data arrived from google sheets ... change number from one to another"): a text such as "+$3,652.32 (+4.86%)" that
 * becomes another text of the same shape counts from the old numbers to the new ones; a text of another shape (a unit
 * switch, "--" for a number, a date) is not counted. The DOM side is app/number-motion-dom.ts
 */

export const MOTION_MS = 550;

interface Num { value: number; decimals: number; commas: boolean; plus: boolean; minus: string }

// a number with its sign and its dollar sign in front: "+$1,234.50", "-12.5", "(−3.84"
const TOKEN = /([+\-−]?)(\$?)(\d[\d,]*(?:\.\d+)?)/g;
// "0.1.147", "1.2.3": a version, never counted
const VERSION = /\d+\.\d+\.\d+/;

function read(text: string): { shape: string; nums: Num[] } {
  const nums: Num[] = [];
  const shape = text.replace(TOKEN, (_all, sign: string, dollar: string, digits: string) => {
    const plain = digits.replace(/,/g, '');
    const dot = plain.indexOf('.');
    const abs = Number(plain);
    const minus = sign === '-' || sign === '−';
    nums.push({ value: minus ? -abs : abs, decimals: dot < 0 ? 0 : plain.length - dot - 1, commas: digits.includes(','), plus: sign === '+', minus: minus ? sign : '' });
    return dollar ? '$#' : '#';
  });
  return { shape, nums };
}

/** the text counts only when it looks like money, a percent, a beta or a decimal: a count or a date stays put */
function isMeasure(text: string, nums: Num[], count: boolean): boolean {
  return /[$%β]/.test(text) || nums.some((n) => n.decimals > 0) || (count && WHOLE.test(text));
}

// a text that is one whole number and nothing else ("1,250", "-3"): a share count in a number cell, never a date or a name
const WHOLE = /^\s*[+\-−]?\d[\d,]*\s*$/;

export interface Motion {
  /** the text at progress p (0 = the old text, 1 = the new one) */
  at: (p: number) => string;
  /** which way the first number went: the colour of the flash */
  dir: 'up' | 'down';
}

/**
 * The motion between two texts, or null when there is none: another shape (other words, other count of numbers, a
 * unit switched), no measure in it, a version, or no number changed
 */
export function motionOf(from: string, to: string, count = false): Motion | null {
  if (from === to || VERSION.test(to) || VERSION.test(from)) return null;
  const a = read(from);
  const b = read(to);
  if (a.nums.length === 0 || a.nums.length !== b.nums.length || a.shape !== b.shape || !isMeasure(to, b.nums, count)) return null;
  const first = b.nums.findIndex((n, i) => n.value !== a.nums[i]!.value);
  if (first < 0) return null;
  return {
    dir: b.nums[first]!.value > a.nums[first]!.value ? 'up' : 'down',
    at: (p) => {
      if (p >= 1) return to;
      if (p <= 0) return from;
      let i = 0;
      return to.replace(TOKEN, (_all, _sign: string, dollar: string) => {
        const x = a.nums[i]!;
        const y = b.nums[i]!;
        i += 1;
        return put(x.value + (y.value - x.value) * ease(p), y.decimals, x.commas || y.commas, x.plus || y.plus, y.minus || x.minus || '-', dollar);
      });
    },
  };
}

/** a number written as the text writes it: its sign, the dollar sign, the thousands commas and the decimals */
function put(value: number, decimals: number, commas: boolean, plus: boolean, minus: string, dollar: string): string {
  const abs = Math.abs(value).toFixed(decimals);
  const zero = Number(abs) === 0;
  const [int, frac] = abs.split('.') as [string, string | undefined];
  const grouped = commas ? int.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : int;
  const sign = value < 0 && !zero ? minus : plus ? '+' : '';
  return `${sign}${dollar}${grouped}${frac === undefined ? '' : `.${frac}`}`;
}

const ease = (p: number): number => 1 - (1 - p) ** 3;
