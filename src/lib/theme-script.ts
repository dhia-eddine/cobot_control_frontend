export const THEME_KEY = "theme";
export const DARK_QUERY = "(prefers-color-scheme: dark)";

/** Runs in the page's head, before anything is painted. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}")||"system";if(t==="dark"||(t==="system"&&matchMedia("${DARK_QUERY}").matches))document.documentElement.classList.add("dark")}catch(e){}`;
