// Shared by the build and the browser.
// Quantity: { min, max, unit, fixed? } or { text, unit }

const number = (n) => n.toLocaleString("fr-FR", { maximumFractionDigits: 2 });

export const scale = (q, factor) =>
  "text" in q || q.fixed ? q : { ...q, min: q.min * factor, max: q.max * factor };

function format(q) {
  let { min, max, unit } = q;
  if ("text" in q) return [q.text, unit].filter(Boolean).join(" ");
  if (min >= 1000 && (unit === "g" || unit === "ml")) {
    [min, max, unit] = [min / 1000, max / 1000, unit === "g" ? "kg" : "l"];
  }
  const amount = min === max ? number(min) : `${number(min)}-${number(max)}`;
  return [amount, unit].filter(Boolean).join(" ");
}

export const formatAll = (quantities, factor = 1) =>
  quantities.map((q) => format(scale(q, factor))).join(" + ");

// Groups ingredients by name, summing the quantities that share a unit.
export function merge(ingredients) {
  const byName = new Map();
  for (const { name, note, quantities } of ingredients) {
    const key = name.toLowerCase();
    if (!byName.has(key)) byName.set(key, { name, notes: new Set(), quantities: [] });
    const entry = byName.get(key);
    if (note) entry.notes.add(note);
    for (const q of quantities) {
      const same = entry.quantities.find(
        (o) => !("text" in o) && !("text" in q) && o.unit === q.unit && !o.fixed === !q.fixed,
      );
      if (same) {
        same.min += q.min;
        same.max += q.max;
      } else entry.quantities.push({ ...q });
    }
  }
  return [...byName.values()]
    .map(({ notes, ...entry }) => ({ ...entry, note: [...notes].join(", ") }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));
}
