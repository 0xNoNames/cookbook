const input = document.querySelector("#search");
const sort = document.querySelector("#sort");
const filters = [...document.querySelectorAll("[data-filter]")];
const cards = [...document.querySelectorAll("[data-search]")];
const none = document.querySelector("#none");

const normalize = (text) =>
  text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("œ", "oe");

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
  const words = normalize(input.value).split(/\s+/);
  for (const card of cards) {
    const text = normalize(card.dataset.search);
    card.hidden =
      !words.every((word) => text.includes(word)) || !filters.every((select) => passes(card, select));
  }
  for (const section of document.querySelectorAll("section")) {
    section.hidden = !section.querySelector("[data-search]:not([hidden])");
  }
  none.textContent = document.querySelector("section:not([hidden])") ? "" : "Aucune recette trouvée.";
}

// Recipe pages link here with ?q=<cuisine>.
const query = new URLSearchParams(location.search).get("q");
if (query) input.value = query;

input.addEventListener("input", filter);
sort.addEventListener("change", group);
for (const select of filters) select.addEventListener("change", filter);
window.addEventListener("pageshow", group);
