import { formatAll, merge, scale } from "./quantity.js";
import { load, save } from "./store.js";

const recipes = JSON.parse(document.querySelector("#recipes").textContent);
const chosen = document.querySelector("#chosen");
const items = document.querySelector("#items");
const clear = document.querySelector("#clear");

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function update(change) {
  const list = load();
  change(list);
  save(list);
}

function renderItems() {
  const { recipes: wanted, checked } = load();
  const ingredients = Object.entries(wanted)
    .filter(([path]) => recipes[path])
    .flatMap(([path, servings]) =>
      recipes[path].ingredients.map((i) => ({
        name: i.name,
        quantities: i.quantities.map((q) => ({
          ...scale(q, servings / recipes[path].base),
          fixed: false,
        })),
      })),
    );
  items.replaceChildren(
    ...merge(ingredients).map(({ name, quantities }) => {
      // The amount is part of the key, so an item is unchecked when more is needed.
      const amount = formatAll(quantities);
      const text = [name, amount].filter(Boolean).join(" : ");
      const box = el("input", { type: "checkbox", checked: checked.includes(text) });
      box.addEventListener("change", () =>
        update((list) => {
          list.checked = list.checked.filter((t) => t !== text);
          if (box.checked) list.checked.push(text);
        }),
      );
      return el("li", {},
        el("label", {}, box, el("span", {}, name), " ", el("span", { className: "amount" }, amount)),
      );
    }),
  );
}

function render() {
  const wanted = Object.entries(load().recipes).filter(([path]) => recipes[path]);
  document.querySelector("#empty").hidden = wanted.length > 0;
  clear.hidden = wanted.length === 0;
  chosen.replaceChildren(
    ...wanted.map(([path, servings]) => {
      const { title, label } = recipes[path];
      const input = el("input", { type: "number", min: 1, required: true, value: servings });
      input.addEventListener("input", () => {
        if (!input.validity.valid) return;
        update((list) => (list.recipes[path] = Number(input.value)));
        renderItems();
      });
      const remove = el("button", { type: "button", textContent: "Retirer" });
      remove.setAttribute("aria-label", `Retirer ${title}`);
      remove.addEventListener("click", () => {
        update((list) => delete list.recipes[path]);
        render();
      });
      return el("li", {},
        el("a", { href: encodeURI(path), textContent: title }),
        el("label", {}, `${label} `, input),
        remove,
      );
    }),
  );
  renderItems();
}

clear.addEventListener("click", () => {
  if (!confirm("Vider la liste de courses ?")) return;
  save({ recipes: {}, checked: [] });
  render();
});
window.addEventListener("pageshow", render);
