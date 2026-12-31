// Usage: node build.mjs <recipes dir> <output dir>
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, globSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, sep } from "node:path";
import { formatAll, merge } from "./static/quantity.js";

// Link previews and structured data need absolute URLs.
const SITE_URL = "https://cook.nonames.dev/";
const BASE_UNITS = { kg: ["g", 1000], cl: ["ml", 10], dl: ["ml", 100], l: ["ml", 1000], degres: ["°C", 1], degrés: ["°C", 1] };

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const json = (data) => JSON.stringify(data).replaceAll("<", "\\u003c");

// "a, b" or [a, b] -> ["a", "b"]
const toList = (value) =>
  [value ?? []].flat().flatMap((v) => String(v).split(",")).map((v) => v.trim().toLowerCase()).filter(Boolean);

// "25 minutes", "1 heure 30", "1h30" -> minutes. Undefined when not understood.
export function toMinutes(text) {
  const match = /^(?:(\d+)\s*h[a-z]*\s*)?(?:(\d+)\s*(?:m[a-z]*\.?)?)?$/i.exec(String(text ?? "").trim());
  return match ? Number(match[1] ?? 0) * 60 + Number(match[2] ?? 0) || undefined : undefined;
}

const toNumber = ({ type, value }) =>
  type === "fraction" ? value.whole + value.num / value.den : value;

function parseQuantity(quantity) {
  if (!quantity) return [];
  const { value: { type, value }, unit } = quantity;
  let min, max;
  if (type === "number") min = max = toNumber(value);
  else if (type === "range") [min, max] = [toNumber(value.start), toNumber(value.end)];
  else {
    // CookCLI returns "2-3" as text, and never scales it.
    const range = /^(\d+(?:[.,]\d+)?)\s*[-–]\s*(\d+(?:[.,]\d+)?)$/.exec(value);
    if (!range) return [{ text: value, unit }];
    [min, max] = range.slice(1).map((n) => Number(n.replace(",", ".")));
  }
  const [base, ratio] = BASE_UNITS[unit] ?? [unit, 1];
  return [{ min: min * ratio, max: max * ratio, unit: base }];
}

// Undefined for amounts that cannot be counted down ("une nuit"). A range counts its minimum.
function toSeconds([q]) {
  const unit = q?.unit?.toLowerCase() ?? "";
  const ratio = /^s(ec|$)/.test(unit) ? 1 : /^m(in|$)/.test(unit) ? 60 : /^h/.test(unit) ? 3600 : 0;
  return Math.round(q?.min * ratio) || undefined;
}

const cook = (file, factor) =>
  JSON.parse(
    execFileSync("cook", ["recipe", "-f", "json", "-s", String(factor), file], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", factor === 1 ? "inherit" : "ignore"],
    }),
  );

export function readRecipe(root, file) {
  const recipe = cook(join(root, file), 1);
  const doubled = cook(join(root, file), 2);
  const meta = recipe.metadata.map;
  const servings = parseInt(meta.servings, 10);
  const prep = toMinutes(meta["prep time"]);
  const cooking = toMinutes(meta["cook time"]);
  // CookCLI restarts step numbers in each section.
  recipe.sections.flatMap((s) => s.content).filter((c) => c.type === "step")
    .forEach((c, i) => { c.value.number = i + 1; });
  return {
    ...recipe,
    meta,
    title: meta.title ?? basename(file, ".cook"),
    folder: dirname(file).replace(/^\.$/, ""),
    // No accents: live-server does not decode URLs.
    path: file.normalize("NFD").replace(/\p{M}/gu, "").replace(/\.cook$/, ".html").split(sep).join("/"),
    base: servings > 0 ? servings : 1,
    label: servings > 0 ? "Portions" : "Multiplier par",
    prep,
    cooking,
    minutes: (prep ?? 0) + (cooking ?? 0) || undefined,
    tags: toList(meta.tags),
    diet: toList(meta.diet),
    ingredients: recipe.ingredients.map(({ name, note, quantity }, i) => {
      const quantities = parseQuantity(quantity);
      // CookCLI's `scalable` is false for every known unit, so detect the `=` lock by scaling.
      // shortcut: a locked range (`=2-3`) still scales, fix when CookCLI exposes the lock.
      if (quantity?.value.type === "number") {
        const [twice] = parseQuantity(doubled.ingredients[i].quantity);
        if (twice.min === quantities[0].min) quantities[0].fixed = true;
      }
      return { name, note, quantities };
    }),
  };
}

const page = (title, root, body, head = "") => `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${head}<link rel="icon" href="${root}static/icon.png">
<link rel="apple-touch-icon" href="${root}static/icon.png">
<link rel="manifest" href="${root}static/manifest.webmanifest">
<link rel="stylesheet" href="${root}static/style.css">
<script src="${root}static/theme.js"></script>
</head>
<body>
<nav><a href="${root}index.html">Recettes</a><a href="${root}liste.html">Liste de courses</a><button id="theme" type="button"></button></nav>
<main>
${body}
</main>
</body>
</html>
`;

const quantitySpan = (quantities) =>
  `<span data-q="${esc(JSON.stringify(quantities))}">${esc(formatAll(quantities))}</span>`;

const imageUrl = ({ meta }, root) =>
  !meta.image || /^https?:/.test(meta.image) ? meta.image : root + encodeURI(meta.image);

const image = (recipe, root, alt, attributes = "") => {
  const src = imageUrl(recipe, root);
  return src ? `<img src="${esc(src)}" alt="${esc(alt)}"${attributes}>` : "";
};

const social = ({ title, description, path, type, image }) =>
  (description ? `<meta name="description" content="${esc(description)}">\n` : "") +
  Object.entries({ title, description, type, url: SITE_URL + encodeURI(path), image })
    .filter(([, value]) => value)
    .map(([key, value]) => `<meta property="og:${key}" content="${esc(value)}">\n`)
    .join("") +
  (image ? '<meta name="twitter:card" content="summary_large_image">\n' : "");

// " (160 °C)". Not scaled with the servings.
const cookwareAmount = ({ quantity }) =>
  quantity ? ` (${formatAll(parseQuantity(quantity))})` : "";

function stepText(recipe, { type, value, index }) {
  if (type === "text") return value;
  if (type === "ingredient") return recipe.ingredients[index].name;
  if (type === "cookware") return recipe.cookware[index].name + cookwareAmount(recipe.cookware[index]);
  const { name, quantity } = recipe.timers[index];
  return formatAll(parseQuantity(quantity)) || name;
}

// https://schema.org/Recipe. JSON.stringify drops the undefined fields.
const structuredData = (recipe) => {
  const { meta, title, prep, cooking, minutes, tags } = recipe;
  const duration = (m) => m && `PT${m}M`;
  return {
    "@context": "https://schema.org",
    "@type": "Recipe",
    name: title,
    description: meta.description,
    image: imageUrl(recipe, SITE_URL),
    prepTime: duration(prep),
    cookTime: duration(cooking),
    totalTime: duration(minutes),
    recipeYield: meta.servings && String(meta.servings),
    recipeCuisine: meta.cuisine,
    keywords: tags.join(", ") || undefined,
    recipeIngredient: merge(recipe.ingredients).map(({ name, note, quantities }) =>
      [formatAll(quantities), name, note && `(${note})`].filter(Boolean).join(" ")),
    recipeInstructions: recipe.sections.flatMap(({ name, content }) =>
      content.filter((c) => c.type === "step").map(({ value }) => ({
        "@type": "HowToStep",
        name: name ?? undefined,
        text: value.items.map((i) => stepText(recipe, i)).join(""),
      }))),
  };
};

function stepItem(recipe, item) {
  if (item.type === "text") return esc(item.value);
  if (item.type === "ingredient") {
    const { name, quantities } = recipe.ingredients[item.index];
    return `<b class="ingredient">${esc(name)}</b>${quantities.length ? ` (${quantitySpan(quantities)})` : ""}`;
  }
  if (item.type === "cookware") {
    const cookware = recipe.cookware[item.index];
    return `<b class="cookware">${esc(cookware.name)}</b>${esc(cookwareAmount(cookware))}`;
  }
  if (item.type === "timer") {
    const { name, quantity } = recipe.timers[item.index];
    const quantities = parseQuantity(quantity);
    const seconds = toSeconds(quantities);
    const data = seconds ? ` data-seconds="${seconds}" data-name="${esc(name ?? "")}"` : "";
    return `<b class="timer"${data}>${esc(formatAll(quantities) || name)}</b>`;
  }
  throw new Error(`${recipe.path}: unsupported step item "${item.type}"`);
}

// One line per sentence.
// shortcut: an abbreviation followed by a capital ("env. Dix") also splits, reword the recipe if it happens.
function stepLines(recipe, items) {
  const lines = [""];
  for (const item of items) {
    const [first, ...rest] = item.type === "text"
      ? item.value.split(/(?<=[.!?])\s+(?=\p{Lu}|$)/u).map(esc)
      : [stepItem(recipe, item)];
    lines[lines.length - 1] += first;
    lines.push(...rest);
  }
  const filled = lines.filter(Boolean);
  // Spans, not a nested list: cooking mode takes every li in .steps as a step.
  return filled.length > 1 ? filled.map((line) => `<span class="substep">${line}</span>`).join(" ") : filled.join("");
}

function section(recipe, { name, content }) {
  let html = name ? `<section><h3>${esc(name)}</h3>` : "<section>";
  for (const { type, value } of content) {
    html += type === "text"
      ? `<p class="note">${esc(value)}</p>`
      : `<ol class="steps" start="${value.number}"><li>${stepLines(recipe, value.items)}</li></ol>`;
  }
  return `${html}</section>`;
}

export function recipePage(recipe) {
  const { meta, title, path, base, label } = recipe;
  const root = "../".repeat(path.split("/").length - 1);
  const facts = [
    ["Préparation", meta["prep time"] && esc(meta["prep time"])],
    ["Cuisson", meta["cook time"] && esc(meta["cook time"])],
    ["Cuisine", meta.cuisine && `<a href="${root}index.html?q=${esc(encodeURIComponent(meta.cuisine))}">${esc(meta.cuisine)}</a>`],
  ].filter(([, html]) => html);
  // Amounts are listed, not summed: an oven used at 160 °C then 200 °C is not at 360 °C.
  const cookware = Object.entries(Object.groupBy(recipe.cookware, (c) => c.name)).map(([name, uses]) =>
    [name, [...new Set(uses.map((c) => formatAll(parseQuantity(c.quantity))).filter(Boolean))].join(", ")]);
  return page(title, root, `<article data-path="${esc(path)}" data-base="${base}">
<h1>${esc(title)}</h1>
${image(recipe, root, title)}
${meta.description ? `<p>${esc(meta.description)}</p>` : ""}
<ul class="meta">${facts.map(([k, html]) => `<li>${k} : ${html}</li>`).join("")}</ul>
<div class="controls">
<label>${label} <input id="servings" type="number" min="1" required value="${base}"></label>
<button id="add" type="button">Ajouter à la liste de courses</button>
<button id="cook" type="button">Cuisiner</button>
</div>
<div class="columns">
<aside>
<h2>Ingrédients</h2>
<ul class="ingredients">${merge(recipe.ingredients).map((i) =>
    `<li data-name="${esc(i.name.toLowerCase())}"><span>${esc(i.name)}${i.note ? ` <small>${esc(i.note)}</small>` : ""}</span>${i.quantities.length ? ` ${quantitySpan(i.quantities)}` : ""}</li>`).join("\n")}</ul>
${cookware.length ? `<h2>Ustensiles</h2>\n<ul class="cookware">${cookware.map(([name, amounts]) => `<li><span>${esc(name)}</span>${amounts ? ` <span>${esc(amounts)}</span>` : ""}</li>`).join("\n")}</ul>` : ""}
</aside>
<div>
<h2>Préparation</h2>
${recipe.sections.map((s) => section(recipe, s)).join("\n")}
${/^https?:/.test(meta.source) ? `<p><a href="${esc(meta.source)}">Recette d'origine</a></p>` : ""}
</div>
</div>
</article>
<dialog id="cooking" aria-label="Mode cuisine">
<header><span id="progress"></span><button id="close" type="button">Fermer</button></header>
<div id="cooking-body">
<div id="step" aria-live="polite"></div>
<ul id="step-ingredients" class="ingredients" aria-label="Ingrédients"></ul>
</div>
<footer><button id="previous" type="button">Précédent</button><button id="next" type="button" autofocus>Suivant</button></footer>
</dialog>
<ul id="timers" aria-label="Minuteurs"></ul>
<script type="module" src="${root}static/recipe.js"></script>`,
  social({ title, description: meta.description, path, type: "article", image: imageUrl(recipe, SITE_URL) }) +
    `<script type="application/ld+json">${json(structuredData(recipe))}</script>\n`);
}

export function suggestions(recipes) {
  const terms = recipes.flatMap((r) => [r.meta.cuisine ?? [], r.tags, r.diet, r.ingredients.map((i) => i.name)].flat());
  return [...new Set([...recipes.map((r) => r.title), ...terms.map((term) => term.toLowerCase())])];
}

function indexPage(recipes) {
  // Breakfast then drinks go after the other folders, and recipes without a folder go last.
  const last = ["petit-déjeuner", "boissons"];
  const groups = Object.entries(Object.groupBy(recipes, (r) => r.folder))
    .sort(([a], [b]) => !a - !b || last.indexOf(a) - last.indexOf(b) || a.localeCompare(b, "fr"));
  const card = (r) => {
    const text = [r.title, r.meta.cuisine, r.folder, ...r.tags, ...r.diet, ...r.ingredients.map((i) => i.name)];
    return `<li data-search="${esc(text.filter(Boolean).join(" "))}" data-minutes="${r.minutes ?? ""}" data-diet="${esc(JSON.stringify(r.diet))}"><a href="${esc(encodeURI(r.path))}">${image(r, "", "", ' loading="lazy"')}${esc(r.title)}</a></li>`;
  };
  // A filter no recipe can match is left out.
  const times = recipes.some((r) => r.minutes)
    ? [["", "Tous"], [5, "<5mn"], [30, "<30mn"], [60, "<1h"]]
    : [];
  const diets = [...new Set(recipes.flatMap((r) => r.diet))].sort((a, b) => a.localeCompare(b, "fr"));
  return page("Recettes", "", `<h1>Recettes</h1>
<div class="search">
<input id="search" type="search" role="combobox" aria-autocomplete="list" aria-controls="suggestions" aria-expanded="false" autocomplete="off" placeholder="Rechercher une recette ou un ingrédient" aria-label="Rechercher une recette ou un ingrédient">
<ul id="suggestions" role="listbox" aria-label="Suggestions" hidden>${suggestions(recipes).map((s, i) => `<li id="suggestion-${i}" role="option" aria-selected="false">${esc(s)}</li>`).join("")}</ul>
</div>
<div class="controls">
${times.length ? `<fieldset><legend>Temps total</legend>${times.map(([value, text]) => `<label><input type="radio" name="minutes" value="${value}"${value ? "" : " checked"}>${esc(text)}</label>`).join("")}</fieldset>` : ""}
${diets.length ? `<label>Régime <select id="diet"><option value="">Tous</option>${diets.map((d) => `<option>${esc(d)}</option>`).join("")}</select></label>` : ""}
</div>
<p id="none" role="status"></p>
<div id="groups">
${groups.map(([dir, group]) => `<section><h2>${esc(dir || "Autres")}</h2>
<ul class="cards">${group.map(card).join("\n")}</ul></section>`).join("\n")}
</div>
<script type="module" src="static/search.js"></script>`,
  social({ title: "Recettes", description: "Recettes de cuisine, avec mode cuisine et liste de courses.", path: "", type: "website" }));
}

function listPage(recipes) {
  const data = Object.fromEntries(
    recipes.map(({ path, title, base, label, ingredients }) => [path, { title, base, label, ingredients }]),
  );
  return page("Liste de courses", "", `<h1>Liste de courses</h1>
<p id="empty">Aucune recette. Ajoutez-en depuis une page de recette.</p>
<ul id="chosen"></ul>
<ul id="items"></ul>
<button id="clear" type="button" hidden>Vider la liste</button>
<script id="recipes" type="application/json">${json(data)}</script>
<script type="module" src="static/list.js"></script>`);
}

// GitHub Pages serves it for a missing URL at any depth, so its links cannot be relative.
const notFoundPage = () => {
  const root = new URL(SITE_URL).pathname;
  return page("Page introuvable", root, `<h1>Page introuvable</h1>
<p>Cette page n'existe pas ou a été déplacée. <a href="${root}">Voir les recettes</a></p>`);
};

// The cache name changes with the content, so each new version replaces the cached site.
// shortcut: visitors download every page and image, cache images on view once they weigh several MB.
function serviceWorker(out) {
  const files = globSync("**/*.*", { cwd: out }).filter((f) => f !== "sw.js").sort();
  const source = readFileSync(join(import.meta.dirname, "sw.js"), "utf8");
  const hash = createHash("sha256").update(source);
  for (const file of files) hash.update(file).update(readFileSync(join(out, file)));
  const urls = ["./", ...files.map((f) => encodeURI(f.split(sep).join("/")))];
  return `const CACHE = "cookbook-${hash.digest("hex").slice(0, 16)}";
const FILES = ${JSON.stringify(urls)};
${source}`;
}

if (import.meta.main) {
  const [root, out] = process.argv.slice(2);
  if (!root || !out) throw new Error("usage: node build.mjs <recipes dir> <output dir>");
  const files = globSync("**/*.cook", { cwd: root }).sort();
  if (!files.length) throw new Error(`no .cook files in ${root}`);
  const recipes = files.map((file) => readRecipe(root, file));

  const write = (path, html) => {
    mkdirSync(dirname(join(out, path)), { recursive: true });
    writeFileSync(join(out, path), html);
  };
  write("index.html", indexPage(recipes));
  write("liste.html", listPage(recipes));
  write("404.html", notFoundPage());
  for (const recipe of recipes) write(recipe.path, recipePage(recipe));
  cpSync(join(import.meta.dirname, "static"), join(out, "static"), { recursive: true });
  if (existsSync(join(root, "images"))) {
    cpSync(join(root, "images"), join(out, "images"), { recursive: true });
  }
  write("sw.js", serviceWorker(out));
  console.log(`${recipes.length} recipes written to ${out}`);
}
