/** localStorage: until when (ms) the add-to-home-screen bar stays hidden. */
export const INSTALL_HIDE_KEY = "pk-install-hide";

/** How long the bar stays away after the close button, and after the site is installed. */
export const INSTALL_DISMISS_MS = 7 * 24 * 60 * 60 * 1000;
export const INSTALL_DONE_MS = 10 * 365 * 24 * 60 * 60 * 1000;

/**
 * Runs before paint and marks <html data-install="show"> on phones that have not installed the site,
 * opened it from the home screen, or closed the bar lately. The bar is always in the page and CSS
 * shows it from this mark, so it never pushes the page down after it has drawn.
 */
export const INSTALL_INIT_SCRIPT = `try{var n=navigator,u=n.userAgent,d=document.documentElement;var phone=/iPhone|iPad|iPod|Android/.test(u)||(/Macintosh/.test(u)&&n.maxTouchPoints>1);var app=matchMedia("(display-mode: standalone)").matches||n.standalone===true;if(phone&&!app&&Date.now()>(+localStorage.getItem("${INSTALL_HIDE_KEY}")||0))d.dataset.install="show"}catch(e){}`;
