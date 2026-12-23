/// <reference types="bun" />
/// <reference lib="esnext" />
// Preload of `bun test` (bunfig.toml): no test reaches the network. A request to another host is answered 404 here and
// its URL is kept in `globalThis.blockedRequests`. A test that stubs fetch itself still gets its own stub
import { GlobalRegistrator } from '@happy-dom/global-registrator';

const blocked: string[] = [];
(globalThis as { blockedRequests?: string[] }).blockedRequests = blocked;

const LOCAL = /^(?!https?:\/\/)|^https?:\/\/(localhost|127\.0\.0\.1)([:/]|$)/i;

function guard(): void {
  const real = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    if (LOCAL.test(url)) return real(input, init);
    blocked.push(url);
    return new Response('', { status: 404 });
  }) as typeof fetch;
}

guard();
// register() puts happy-dom's own fetch on the globals, so it is guarded again; unregister() brings the first guard back
const register = GlobalRegistrator.register.bind(GlobalRegistrator);
GlobalRegistrator.register = (...args: Parameters<typeof register>): void => {
  register(...args);
  guard();
};
