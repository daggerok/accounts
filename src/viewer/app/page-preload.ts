// when the fundamentals window starts loading the ticker page behind its charts (owner 2026-12-08: "right after we loadded
// trading view chart we must start preload othrs"): once every chart on screen has shown (loaded, failed or timed out)
export function preloadPage(shown: readonly string[], done: ReadonlySet<string>): boolean {
  return shown.every((iv) => done.has(iv));
}
