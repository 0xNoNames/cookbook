import { formatAll } from "./quantity.js";
import "./cooking.js";
import { load, save } from "./store.js";

const { path, base } = document.querySelector("article").dataset;
const input = document.querySelector("#servings");
const button = document.querySelector("#add");
const saved = () => load().recipes[path];

function render() {
  if (!input.validity.valid || !input.value) return;
  for (const el of document.querySelectorAll("[data-q]")) {
    el.textContent = formatAll(JSON.parse(el.dataset.q), input.value / base);
  }
  button.classList.toggle("selected", saved() === Number(input.value));
  button.textContent =
    saved() === undefined ? "Ajouter à la liste de courses"
    : saved() === Number(input.value) ? "Retirer de la liste de courses"
    : "Mettre à jour la liste de courses";
}

input.value = saved() ?? base;
input.addEventListener("input", render);
button.addEventListener("click", () => {
  if (!input.value || !input.reportValidity()) return;
  const list = load();
  if (list.recipes[path] === Number(input.value)) delete list.recipes[path];
  else list.recipes[path] = Number(input.value);
  save(list);
  render();
});
window.addEventListener("pageshow", render);
render();
