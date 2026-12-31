import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { readRecipe, recipePage, suggestions, toMinutes } from "./build.mjs";
import { matches } from "./static/match.js";
import { formatAll, merge } from "./static/quantity.js";

test("parses, merges and scales a recipe", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "cookbook-"));
  t.after(() => rmSync(dir, { recursive: true }));
  writeFileSync(join(dir, "a.cook"), `---
title: <b>Test</b>
servings: 2
source: javascript:alert(1)
prep time: 10 minutes
cook time: 1h30
tags: [Soupe, épicé]
diet: végétarien, sans gluten
---
Mix @farine{600%g}, @eau{=40%cl}, @ail{2-3%gousses}, @sel{} and @lait{1 1/2%c. à soupe} for ~{1-2%min}, ~repos{1 1/2%h} and ~{une nuit}.

= Finish

Add @Farine{0.2%kg}, @sel{un peu} and @beurre{1}. Bake in the #four{160%degres} on a #plaque{}, then in the #four{200%degres}.
`);
  const recipe = readRecipe(dir, "a.cook");
  const amounts = (factor) =>
    Object.fromEntries(merge(recipe.ingredients).map((i) => [i.name, formatAll(i.quantities, factor)]));

  assert.equal(recipe.base, 2);
  assert.deepEqual(amounts(1), {
    ail: "2-3 gousses", beurre: "1", eau: "400 ml", farine: "800 g", lait: "1,5 c. à soupe", sel: "un peu",
  });
  assert.deepEqual(amounts(2), {
    ail: "4-6 gousses", beurre: "2", eau: "400 ml", farine: "1,6 kg", lait: "3 c. à soupe", sel: "un peu",
  });

  const html = recipePage(recipe);
  assert.ok(!html.includes("<b>Test"));
  assert.ok(html.includes('<h3>Finish</h3><ol class="steps" start="2">'));
  assert.ok(!html.includes("javascript:"));
  assert.ok(html.includes('<b class="timer" data-seconds="60" data-name="">1-2 min</b>'));
  assert.ok(html.includes('<b class="timer" data-seconds="5400" data-name="repos">1,5 h</b>'));
  assert.ok(html.includes('<b class="timer">une nuit</b>'));

  assert.ok(html.includes('<b class="cookware">four</b> (160 °C) on a <b class="cookware">plaque</b>,'));
  assert.ok(html.includes("<li><span>four</span> <span>160 °C, 200 °C</span></li>\n<li><span>plaque</span></li>"));

  assert.equal(recipe.minutes, 100);
  assert.deepEqual(recipe.tags, ["soupe", "épicé"]);
  assert.deepEqual(recipe.diet, ["végétarien", "sans gluten"]);
  const data = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/.exec(html)[1]);
  assert.equal(data.name, "<b>Test</b>");
  assert.equal(data.totalTime, "PT100M");
  assert.ok(data.recipeIngredient.includes("800 g farine"));
  assert.equal(data.recipeInstructions[1].name, "Finish");
  assert.equal(data.recipeInstructions[1].text, "Add Farine, sel and beurre. Bake in the four (160 °C) on a plaque, then in the four (200 °C).");
});

test("drops accents from the page path only", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "cookbook-"));
  t.after(() => rmSync(dir, { recursive: true }));
  mkdirSync(join(dir, "goûter"));
  writeFileSync(join(dir, "goûter", "crêpe.cook"), "Servir.\n");
  const { path, folder } = readRecipe(dir, join("goûter", "crêpe.cook"));
  assert.deepEqual([path, folder], ["gouter/crepe.html", "goûter"]);
});

test("puts each sentence of a step on its own line", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "cookbook-"));
  t.after(() => rmSync(dir, { recursive: true }));
  writeFileSync(join(dir, "a.cook"), "Cuire 1.5 h avec le @sel{}. @Ail{} haché, ajouter. Servir.\n\nManger.\n");
  const html = recipePage(readRecipe(dir, "a.cook"));
  assert.ok(html.includes('<li><span class="substep">Cuire 1.5 h avec le <b class="ingredient">sel</b>.</span> <span class="substep"><b class="ingredient">Ail</b> haché, ajouter.</span> <span class="substep">Servir.</span></li>'));
  assert.ok(html.includes("<li>Manger.</li>"));
});

test("suggests each term once", () => {
  const recipe = (title, cuisine, tags, ...names) =>
    ({ title, meta: { cuisine }, tags, diet: [], ingredients: names.map((name) => ({ name })) });
  assert.deepEqual(
    suggestions([recipe("Velouté", "Française", ["soupe"], "Sel", "ail"), recipe("Ramen", undefined, ["soupe"], "sel")]),
    ["Velouté", "Ramen", "française", "soupe", "sel", "ail"],
  );
});

test("matches without case, accents or word order", () => {
  assert.ok(matches("crème fraîche", "FRAI creme "));
  assert.ok(matches("œufs", "oeu"));
  assert.ok(!matches("crème fraîche", "creme soja"));
});

test("reads durations", () => {
  const cases = { "25 minutes": 25, "45 min": 45, "1 heure 30": 90, "1h30": 90, "2 heures": 120, "1 h 5 min": 65, 20: 20 };
  for (const [text, minutes] of Object.entries(cases)) assert.equal(toMinutes(text), minutes, text);
  for (const text of [undefined, "", "2 jours", "une nuit"]) assert.equal(toMinutes(text), undefined);
});
