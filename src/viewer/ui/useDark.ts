/// <reference lib="esnext" />
import { useEffect, useState } from 'react';

const isDark = (): boolean => typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

// The theme drawn now: the `dark` class of <html> (useTheme sets it), followed as it changes. For a chart that paints in
// colours CSS cannot switch by itself (ui/CandleChart.tsx: candleColors of app/tv-chart.ts differ per theme)
export function useDark(): boolean {
  const [dark, setDark] = useState(isDark);
  useEffect(() => {
    if (typeof MutationObserver === 'undefined') return undefined;
    const mo = new MutationObserver(() => setDark(isDark()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    setDark(isDark());
    return () => mo.disconnect();
  }, []);
  return dark;
}
