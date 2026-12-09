/// <reference lib="esnext" />
// For tests only (no app file imports it): happy-dom loads no frame page in a test (no network), and it reports every
// refusal with its stack through console.error, so a green CI log carried dozens of lines that look like failures and a
// real one was hard to spot (review OPS7). This drops exactly those reports while a test file runs; anything else still
// goes to console.error. Returns the function that puts console.error back
const REFUSAL_START = 'Failed to load iframe page ';
const REFUSAL_END = 'Iframe page loading is disabled.';

/** a happy-dom frame refusal (a DOMException passed alone to console.error) */
export function isFrameRefusal(args: readonly unknown[]): boolean {
  const message = args.length === 1 && args[0] instanceof Error ? args[0].message : '';
  return message.indexOf(REFUSAL_START) === 0 && message.slice(-REFUSAL_END.length) === REFUSAL_END;
}

export function quietFrameRefusals(): () => void {
  const was = console.error;
  console.error = (...args: unknown[]): void => { if (!isFrameRefusal(args)) was.apply(console, args); };
  return () => { console.error = was; };
}
