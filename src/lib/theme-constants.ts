export const THEME_STORAGE_KEY = "color-scheme";
export const LIGHT_THEME_COLOR = "#ebe8f5";
export const DARK_THEME_COLOR = "#0c0b10";

/** Tiny inline head script to apply persisted color-scheme before first paint (zero FOUC). */
export const THEME_INIT_SCRIPT = `(function(){try{var v=localStorage.getItem("${THEME_STORAGE_KEY}");var m=document.querySelector('meta[name="color-scheme"]');if(m&&(v==="light"||v==="dark")){m.content=v;}var dark=v==="dark"||(v!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);var tc=document.querySelector('meta[name="theme-color"]');if(tc)tc.content=dark?"${DARK_THEME_COLOR}":"${LIGHT_THEME_COLOR}";}catch(e){}})();`;
