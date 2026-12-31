// Runs in <head> before the first paint: everything moves from the start on every page load, also when the computer has
// animations off (mohammed's choice). Pause on Home lasts until the next load, so nothing is stored (see lib/motion.ts).
// Its own file: the layout is a server component and can't read values from a client file.
// It also marks TVs and consoles, which show everything bigger (globals.css, data-tv).
const TV = String.raw`/smart-?tv|smarttv|web0s|webos\.tv|netcast|hbbtv|bravia|googletv|android tv|\baft[a-z0-9]+\b|crkey|vidaa|roku|appletv|playstation|xbox/i`;
export const motionScript = `document.documentElement.dataset.motion="on";if(${TV}.test(navigator.userAgent))document.documentElement.dataset.tv=""`;
