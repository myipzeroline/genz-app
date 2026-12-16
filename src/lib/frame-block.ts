/**
 * Tells when the site's own Content-Security-Policy refuses to load an address in a frame. The policy is
 * set in front of the app (web server or CDN), so a game window can be refused where nothing in this
 * code says so; the browser only shows a broken frame and fires `securitypolicyviolation`.
 * Calls `onBlocked` once, for this address's origin only. Returns the function that stops watching.
 */
const FRAME_DIRECTIVES = new Set(["frame-src", "child-src", "default-src"]);

export function watchFrameBlocked(url: string, onBlocked: () => void, target: EventTarget = document): () => void {
  const originOf = (value: string) => {
    try {
      return new URL(value).origin;
    } catch {
      return null;
    }
  };
  const origin = originOf(url);
  const stop = () => target.removeEventListener("securitypolicyviolation", onViolation);
  function onViolation(event: Event) {
    const v = event as SecurityPolicyViolationEvent;
    if (v.disposition !== "enforce" || !FRAME_DIRECTIVES.has(v.effectiveDirective)) return;
    if (origin === null || originOf(v.blockedURI) !== origin) return;
    stop();
    onBlocked();
  }
  target.addEventListener("securitypolicyviolation", onViolation);
  return stop;
}
