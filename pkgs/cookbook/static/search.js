import { matches } from "./match.js";

const input = document.querySelector("#search");
const diet = document.querySelector("#diet");
const cards = [...document.querySelectorAll("[data-search]")];
const none = document.querySelector("#none");
const suggestions = document.querySelector("#suggestions");
const options = [...suggestions.children];
let active;

function filter() {
  const max = document.querySelector("[name=minutes]:checked")?.value;
  for (const card of cards) {
    const { search, minutes, diet: diets } = card.dataset;
    // An unknown time never passes.
    card.hidden =
      !matches(search, input.value) ||
      (max && (!minutes || Number(minutes) >= Number(max))) ||
      (diet?.value && !JSON.parse(diets).includes(diet.value));
  }
  for (const section of document.querySelectorAll("section")) {
    section.hidden = !section.querySelector("[data-search]:not([hidden])");
  }
  none.textContent = document.querySelector("section:not([hidden])") ? "" : "Aucune recette trouvée.";
}

function activate(option) {
  active?.setAttribute("aria-selected", "false");
  active = option;
  active?.setAttribute("aria-selected", "true");
  active?.scrollIntoView({ block: "nearest" });
  input.setAttribute("aria-activedescendant", active?.id ?? "");
}

function suggest(open) {
  activate();
  for (const option of options) option.hidden = !matches(option.textContent, input.value);
  suggestions.hidden = !open || !input.value.trim() || options.every((option) => option.hidden);
  input.setAttribute("aria-expanded", String(!suggestions.hidden));
}

function choose(option) {
  input.value = option.textContent;
  suggest(false);
  filter();
}

// Recipe pages link here with ?q=<cuisine>.
const query = new URLSearchParams(location.search).get("q");
if (query) input.value = query;

input.addEventListener("input", () => {
  filter();
  suggest(true);
});
input.addEventListener("blur", () => suggest(false));
input.addEventListener("keydown", (event) => {
  if (event.isComposing) return;
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    if (suggestions.hidden) suggest(true);
    if (suggestions.hidden) return;
    event.preventDefault();
    const shown = options.filter((option) => !option.hidden);
    const index = shown.indexOf(active);
    activate(event.key === "ArrowDown" ? shown[index + 1] ?? shown[0] : shown[index - 1] ?? shown.at(-1));
  } else if (event.key === "Enter" && active) {
    choose(active);
  } else if (event.key === "Escape" && !suggestions.hidden) {
    // The browser would also clear the search.
    event.preventDefault();
    suggest(false);
  }
});
// Keeps the focus in the input, so the list is still open on click.
suggestions.addEventListener("mousedown", (event) => event.preventDefault());
suggestions.addEventListener("click", (event) => {
  const option = event.target.closest("[role=option]");
  if (option) choose(option);
});
document.querySelector(".controls").addEventListener("change", filter);
window.addEventListener("pageshow", filter);
