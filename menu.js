// Die Karte, wie sie auf dem Bestellzettel steht.
// id:   Schlüssel in der Datenbank (nur a-z und _), nachträglich nicht ändern
// full: ausgeschriebener Name für Übersicht und WhatsApp, falls abweichend
// milk: true = zusätzlich mit Hafer- oder Kokosmilch bestellbar
// iced: true = heiß oder kalt bestellbar
const categories = [
  { title: "Egg", items: [
    { id: "fried_egg", name: "Fried Egg" },
    { id: "scrambled_egg", name: "Scrambled Egg" },
    { id: "poached_egg", name: "Poached Egg" },
    { id: "boiled_egg", name: "Boiled Egg" },
    { id: "omelette_egg", name: "Omelette Egg" },
  ] },
  { title: "Side Dish", items: [
    { id: "bacon", name: "Bacon" },
    { id: "sausage", name: "Sausage" },
    { id: "hummus_classic", name: "Hummus Classic" },
    { id: "avocado", name: "Avocado" },
    { id: "smoked_salmon", name: "Smoked Salmon" },
  ] },
  { title: "Salad", items: [
    { id: "morning_salad", name: "Morning Salad" },
    { id: "israeli_salad", name: "Israeli Salad" },
    { id: "fruit_platter", name: "Fruit Platter" },
  ] },
  { title: "Fresh Dish", items: [
    { id: "banana_pancake", name: "Banana Pancake" },
    { id: "chia_pudding", name: "Chia Pudding" },
    { id: "kupu_kupu_trifle", name: "Kupu Kupu Trifle" },
  ] },
  { title: "Baker’s Favorite", items: [
    { id: "crepes_nutella", name: "Crêpes with Nutella" },
    { id: "crepes_sugar", name: "Crêpes with Sugar" },
    { id: "croissant", name: "Croissant" },
    { id: "chocolate_croissant", name: "Chocolate Croissant" },
    { id: "muffin", name: "Muffin" },
    { id: "brownie", name: "Brownie" },
    { id: "cookie", name: "Cookie" },
    { id: "white_bread", name: "White Bread" },
    { id: "sourdough_bread", name: "Sourdough Bread" },
    { id: "brioche", name: "Brioche" },
  ] },
  { title: "Smoothie", items: [
    { id: "smoothie_banana", name: "Banana", full: "Banana Smoothie" },
    { id: "smoothie_strawberry", name: "Strawberry", full: "Strawberry Smoothie" },
    { id: "smoothie_mango", name: "Mango", full: "Mango Smoothie" },
  ] },
  { title: "Coffee", items: [
    { id: "black_coffee", name: "Black Coffee", iced: true },
    { id: "cappuccino", name: "Cappuccino", iced: true, milk: true },
    { id: "latte", name: "Latte", iced: true, milk: true },
    { id: "espresso", name: "Espresso", iced: true },
    { id: "mocha", name: "Mocha", iced: true, milk: true },
    { id: "french_vanilla", name: "French Vanilla", iced: true, milk: true },
    { id: "hot_chocolate", name: "Hot Chocolate", milk: true },
  ] },
  { title: "Tea", items: [
    { id: "english_breakfast_tea", name: "English Breakfast Tea" },
    { id: "earl_grey", name: "Earl Grey" },
    { id: "jasmine_green_tea", name: "Jasmine Green Tea" },
    { id: "pure_chamomile", name: "Pure Chamomile" },
    { id: "pure_peppermint", name: "Pure Peppermint" },
    { id: "fresh_ginger", name: "Fresh Ginger", full: "Fresh Ginger Tea" },
    { id: "fresh_herbal_tea", name: "Fresh Herbal Tea" },
    { id: "mint_tea", name: "Mint Tea" },
    { id: "iced_thai_tea", name: "Iced Thai Tea", milk: true },
    { id: "iced_tea_honey_lemon", name: "Iced Tea Honey Lemon" },
  ] },
];

const milks = [
  { suffix: "oat", name: "Oat milk" },
  { suffix: "coconut", name: "Coconut milk" },
];

const temperatures = [
  { suffix: "", name: "Hot" },
  { suffix: "_iced", name: "Iced" },
];

// Eine Zeile je Ausführung. Heiß behält den Schlüssel ohne Zusatz, damit ältere
// Bestellungen gültig bleiben.
function rowsOf(item, milk) {
  const full = item.full ?? item.name;
  const milkId = milk ? `_${milk.suffix}` : "";
  const milkText = milk ? ` (${milk.name.toLowerCase()})` : "";
  if (!item.iced) return [{ id: item.id + milkId, name: milk?.name ?? item.name, full: full + milkText }];
  return temperatures.map((t) => ({
    id: item.id + milkId + t.suffix,
    name: milk ? `${t.name}, ${milk.name.toLowerCase()}` : t.name,
    full: `${t.name} ${full}${milkText}`,
  }));
}

// rows sind immer sichtbar, milkRows erst auf Wunsch.
// grouped: Der Name steht als Zwischenzeile über den Ausführungen.
export const menu = categories.map(({ title, items }) => ({
  title,
  items: items.map((item) => ({
    id: item.id,
    name: item.name,
    grouped: Boolean(item.iced),
    rows: rowsOf(item),
    milkRows: item.milk ? milks.flatMap((milk) => rowsOf(item, milk)) : [],
  })),
}));

// Flache Liste je Kategorie für Übersicht und WhatsApp.
export const lines = menu.map(({ title, items }) => ({
  title,
  items: items.flatMap((item) => [...item.rows, ...item.milkRows]),
}));
