const normalize = (text) =>
  text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("œ", "oe");

// True when the text contains every word of the query, ignoring case and accents.
export function matches(text, query) {
  const normalized = normalize(text);
  return normalize(query).split(/\s+/).every((word) => normalized.includes(word));
}
