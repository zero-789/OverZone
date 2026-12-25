// Runs in <head> before the first paint: everything moves from the start on every page load, also when the computer has
// animations off (mohammed's choice). Pause on Home lasts until the next load, so nothing is stored (see lib/motion.ts).
// Its own file: the layout is a server component and can't read values from a client file.
export const motionScript = `document.documentElement.dataset.motion="on"`;
