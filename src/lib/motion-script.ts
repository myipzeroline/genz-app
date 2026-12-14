export const MOTION_STORAGE_KEY = "pk-motion";
export const MOTION_EVENT = "pk-motion-change";

/** Runs before paint so a saved "reduce motion" choice applies without a flash. */
export const MOTION_INIT_SCRIPT = `try{if(localStorage.getItem("${MOTION_STORAGE_KEY}")==="reduced")document.documentElement.dataset.motion="reduced"}catch(e){}`;
