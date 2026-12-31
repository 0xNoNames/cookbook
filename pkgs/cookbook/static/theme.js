// Loaded in <head> without defer, so the saved theme applies before the first paint.
const systemDark = matchMedia("(prefers-color-scheme: dark)");
const theme = () => localStorage.getItem("cookbook-theme") ?? (systemDark.matches ? "dark" : "light");

const icon = (shape) =>
  `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shape}</svg>`;
const sun = icon('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>');
const moon = icon('<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>');

function applyTheme() {
  document.documentElement.style.colorScheme = theme();
  const button = document.querySelector("#theme");
  if (!button) return;
  const dark = theme() === "dark";
  button.innerHTML = dark ? sun : moon;
  button.title = dark ? "Mode jour" : "Mode nuit";
  button.setAttribute("aria-label", button.title);
}

applyTheme();
document.addEventListener("DOMContentLoaded", () => {
  applyTheme();
  document.querySelector("#theme").addEventListener("click", () => {
    localStorage.setItem("cookbook-theme", theme() === "dark" ? "light" : "dark");
    applyTheme();
  });
});
systemDark.addEventListener("change", applyTheme);
// Another page may have changed it before a "back" navigation.
window.addEventListener("pageshow", applyTheme);

// Offline support. Not available on plain http, except on localhost.
navigator.serviceWorker?.register(new URL("../sw.js", document.currentScript.src));
