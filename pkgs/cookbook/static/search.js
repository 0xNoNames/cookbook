import { matches } from "./match.js";

const input = document.querySelector("#search");
const sort = document.querySelector("#sort");
const filters = [...document.querySelectorAll("[data-filter]")];
const cards = [...document.querySelectorAll("[data-search]")];
const none = document.querySelector("#none");
const suggestions = document.querySelector("#suggestions");
const options = [...suggestions.children];
let active;

function group() {
  const groups = [...Map.groupBy(cards, (card) => card.dataset[sort.value])];
  // Recipes without a value go last.
  groups.sort(([a], [b]) => !a - !b || a.localeCompare(b, "fr"));
  document.querySelector("#groups").replaceChildren(
    ...groups.map(([name, members]) => {
      const section = document.createElement("section");
      const heading = document.createElement("h2");
      const list = document.createElement("ul");
      heading.textContent = name || "Autres";
      list.className = "cards";
      list.append(...members);
      section.append(heading, list);
      return section;
    }),
  );
  filter();
}

function passes(card, { value, dataset: { filter } }) {
  if (!value) return true;
  // An unknown time never passes.
  if (filter === "minutes") return card.dataset.minutes !== "" && Number(card.dataset.minutes) <= Number(value);
  return JSON.parse(card.dataset[filter]).includes(value);
}

function filter() {
  for (const card of cards) {
    card.hidden =
      !matches(card.dataset.search, input.value) || !filters.every((select) => passes(card, select));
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
sort.addEventListener("change", group);
for (const select of filters) select.addEventListener("change", filter);
window.addEventListener("pageshow", group);
