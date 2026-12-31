// Shopping list: { recipes: { [path]: servings }, checked: [item text] }
const KEY = "cookbook-shopping-list";

export const load = () =>
  JSON.parse(localStorage.getItem(KEY)) ?? { recipes: {}, checked: [] };
export const save = (list) => localStorage.setItem(KEY, JSON.stringify(list));
