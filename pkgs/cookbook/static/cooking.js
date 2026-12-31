import { startTimer, stopTimers } from "./timers.js";

const dialog = document.querySelector("#cooking");
const previous = document.querySelector("#previous");
const next = document.querySelector("#next");
const steps = [...document.querySelectorAll(".steps li, .note")];
const timers = document.querySelector("#timers");
const ingredients = document.querySelector("#step-ingredients");

// Ingredient name -> amounts these steps use.
function amountsIn(steps) {
  const amounts = new Map();
  for (const el of steps.flatMap((step) => [...step.querySelectorAll(".ingredient")])) {
    const name = el.textContent.toLowerCase();
    if (!amounts.has(name)) amounts.set(name, []);
    const amount = el.nextElementSibling;
    if (amount?.matches("[data-q]")) amounts.get(name).push(amount.textContent);
  }
  return amounts;
}

let current = 0;
let wakeLock;

function show(index) {
  current = index;
  const step = steps[index];
  const section = step.closest("section").querySelector("h3")?.textContent;
  document.querySelector("#progress").textContent =
    [section, `${index + 1} / ${steps.length}`].filter(Boolean).join(" · ");
  document.querySelector("#step").replaceChildren(...step.cloneNode(true).childNodes);
  document.querySelectorAll("#step [data-seconds]").forEach((timer, i) => {
    const button = document.createElement("button");
    const duration = timer.textContent;
    button.type = "button";
    button.className = "timer";
    button.textContent = `▶ ${duration}`;
    button.setAttribute("aria-label", `Lancer le minuteur : ${duration}`);
    const label = `${timer.dataset.name || `Étape ${index + 1}`} · ${duration}`;
    button.addEventListener("click", () =>
      startTimer(`${index}-${i}`, label, Number(timer.dataset.seconds)),
    );
    timer.replaceWith(button);
  });
  const now = amountsIn([step]);
  const later = amountsIn(steps.slice(index + 1));
  for (const item of ingredients.children) {
    const { name } = item.dataset;
    const amounts = now.get(name) ?? later.get(name);
    item.classList.toggle("used", now.has(name));
    item.hidden = !amounts;
    const amount = item.querySelector("[data-q]");
    if (amount && amounts) amount.textContent = amounts.join(" + ");
  }
  previous.disabled = index === 0;
  next.textContent = index === steps.length - 1 ? "Terminer" : "Suivant";
}

const back = () => current > 0 && show(current - 1);
const forward = () => current < steps.length - 1 && show(current + 1);

// A locked phone suspends the page, so a running timer would not ring.
const needsScreen = () => dialog.open || timers.children.length > 0;

async function keepAwake() {
  if (!needsScreen() || document.hidden || wakeLock?.released === false) return;
  // Unsupported or refused (low battery): cooking mode still works.
  const lock = await navigator.wakeLock?.request("screen").catch(() => {});
  if (needsScreen()) wakeLock = lock;
  else lock?.release();
}

function allowSleep() {
  if (!needsScreen()) wakeLock?.release();
}

const start = document.querySelector("#cook");
start.hidden = steps.length === 0;
start.addEventListener("click", () => {
  ingredients.replaceChildren(
    ...document.querySelector("aside .ingredients").cloneNode(true).children,
  );
  show(current);
  dialog.querySelector("footer").before(timers);
  dialog.showModal();
  keepAwake();
});
previous.addEventListener("click", back);
next.addEventListener("click", () => {
  if (current < steps.length - 1) return forward();
  // Only finishing stops the timers: closing may be accidental.
  stopTimers();
  current = 0;
  dialog.close();
});
document.querySelector("#close").addEventListener("click", () => dialog.close());
// On the document: focus leaves the dialog when a focused timer button is removed.
document.addEventListener("keydown", (event) => {
  if (!dialog.open) return;
  if (event.key === "ArrowLeft") back();
  if (event.key === "ArrowRight") forward();
});
dialog.addEventListener("close", () => {
  // Timers keep running, so they stay visible on the page.
  dialog.after(timers);
  allowSleep();
});
// Runs after the timer's own stop button has removed it.
timers.addEventListener("click", allowSleep);
// The browser drops the lock whenever the page is hidden.
document.addEventListener("visibilitychange", keepAwake);
