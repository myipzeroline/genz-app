/*
 * Whether this device was signed in last time, remembered so the home page's first paint can keep the
 * wallet's place instead of flashing the sign-up form at a member while the server is asked who this is.
 * Only a hint: the page always follows the server's answer once it comes (lib/store).
 */
export const MEMBER_HINT_KEY = "gz-member";

/** Runs before paint: marks <html data-member> on a device that was signed in. */
export const MEMBER_INIT_SCRIPT = `try{if(localStorage.getItem("${MEMBER_HINT_KEY}")==="1")document.documentElement.dataset.member="1"}catch(e){}`;

/** Keep the hint in step with the server's answer. */
export function rememberMember(signedIn: boolean) {
  try {
    if (signedIn) {
      localStorage.setItem(MEMBER_HINT_KEY, "1");
      document.documentElement.dataset.member = "1";
    } else {
      localStorage.removeItem(MEMBER_HINT_KEY);
      delete document.documentElement.dataset.member;
    }
  } catch {
    // Private browsing without storage: the page simply waits for the server's answer.
  }
}
