// Runs in <head> before the first paint, so the visitor's choice of play or pause holds from the start (see lib/motion.ts).
// Its own file: the layout is a server component and can't read values from a client file.
export const MOTION_KEY = "oz.motion";
export const motionScript = `try{var v=localStorage.getItem("${MOTION_KEY}"),r=document.documentElement;if(v)r.dataset.motion="on";if(v==="paused")r.setAttribute("data-paused","")}catch{}`;
