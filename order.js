"use strict";

const search = document.querySelector("#search");
const categories = document.querySelector("#categories");
const dishes = document.querySelector("#dishes");
const orderLines = document.querySelector("#order-lines");
const clearButton = document.querySelector("#clear");
const priceText = (price) => `NT$${price.toLocaleString("zh-TW")}`;
const storageKey = "foods-fule-order-v1";
const options = new Map();
let selectedCategory = "全部";
let quantities = new Map();

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label, action, accessibleLabel) {
  const node = element("button", "", label);
  node.type = "button";
  if (accessibleLabel) node.setAttribute("aria-label", accessibleLabel);
  node.addEventListener("click", action);
  return node;
}

for (const entries of Object.values(menu)) {
  for (const [name, prices] of entries) {
    const variants = typeof prices === "number" ? [["", prices]] : Object.entries(prices);
    for (const [size, price] of variants) {
      options.set(JSON.stringify([name, size]), { name, size, price });
    }
  }
}

try {
  const saved = new Map(JSON.parse(localStorage.getItem(storageKey) || "[]"));
  quantities = new Map([...saved].filter(([key, quantity]) =>
    options.has(key) && Number.isSafeInteger(quantity) && quantity > 0));
} catch {
  // Ordering still works when browser storage is unavailable.
}

function changeQuantity(key, delta, focusAction) {
  const quantity = (quantities.get(key) || 0) + delta;
  if (quantity > 0) quantities.set(key, quantity);
  else quantities.delete(key);
  renderOrder();
  if (focusAction) {
    const controls = [...orderLines.querySelectorAll("button")];
    const next = controls.find((control) =>
      control.dataset.key === key && control.dataset.action === focusAction);
    (next || controls[0] || document.querySelector("#order-title")).focus();
  }
}

function renderOrder() {
  const rows = [];
  let total = 0;
  for (const [key, quantity] of quantities) {
    const { name, size, price } = options.get(key);
    const label = size ? `${name}（${size}）` : name;
    const subtotal = price * quantity;
    total += subtotal;
    const row = element("li", "order-row");
    const detail = element("div");
    detail.append(element("strong", "", label),
      element("span", "row-detail", `${priceText(price)} × ${quantity}`));
    const stepper = element("div", "stepper");
    for (const [symbol, delta, action] of [["−", -1, "減少"], ["＋", 1, "增加"]]) {
      const control = button(symbol, () => changeQuantity(key, delta, action), `${action}${label}數量`);
      control.dataset.key = key;
      control.dataset.action = action;
      stepper.append(control);
    }
    row.append(detail, stepper, element("span", "", priceText(subtotal)));
    rows.push(row);
  }
  orderLines.replaceChildren(...rows);
  document.querySelector("#empty").hidden = quantities.size > 0;
  clearButton.disabled = quantities.size === 0;
  document.querySelector("#total").textContent = priceText(total);
  document.querySelector("#mobile-total").textContent = priceText(total);
  try {
    localStorage.setItem(storageKey, JSON.stringify([...quantities]));
  } catch {
    // The current order remains available in this tab.
  }
}

function renderDishes() {
  const query = search.value.trim().toLowerCase();
  const sections = [];
  for (const [category, entries] of Object.entries(menu)) {
    if (selectedCategory !== "全部" && category !== selectedCategory) continue;
    const section = element("section", "menu-group");
    section.append(element("h2", "", category));
    for (const [name, prices, note] of entries) {
      if (!name.toLowerCase().includes(query)) continue;
      const dish = element("article", "dish");
      const description = element("div");
      const title = element("h3", "", name);
      const notes = note ? note.split("・") : [];
      if (notes.includes("辣味")) {
        const pepper = element("span", "spicy-icon", "🌶️");
        pepper.setAttribute("role", "img");
        pepper.setAttribute("aria-label", "辣味");
        title.append(pepper);
      }
      description.append(title);
      const otherNotes = notes.filter((label) => label !== "辣味").join("・");
      if (otherNotes) description.append(element("p", "note", otherNotes));
      const choices = element("div", "choices");
      const variants = typeof prices === "number" ? [["", prices]] : Object.entries(prices);
      for (const [size, price] of variants) {
        const key = JSON.stringify([name, size]);
        const priceLabel = size ? `${size} ${priceText(price)}` : priceText(price);
        choices.append(button(`＋ ${priceLabel}`, () => changeQuantity(key, 1), `加入${name} ${priceLabel}`));
      }
      dish.append(description, choices);
      section.append(dish);
    }
    if (section.childElementCount > 1) sections.push(section);
  }
  dishes.replaceChildren(...(sections.length ? sections : [element("p", "", "找不到符合的菜色。")]));
}

for (const category of ["全部", ...Object.keys(menu)]) {
  const tab = button(category, () => {
    selectedCategory = category;
    for (const control of categories.children) {
      control.setAttribute("aria-pressed", String(control === tab));
    }
    renderDishes();
  });
  tab.setAttribute("aria-pressed", String(category === selectedCategory));
  categories.append(tab);
}

search.addEventListener("input", renderDishes);
clearButton.addEventListener("click", () => {
  quantities.clear();
  renderOrder();
  document.querySelector("#order-title").focus();
});
renderDishes();
renderOrder();


// Move the same order panel into the mobile dialog so quantities and focus stay in sync.
const orderPanel = document.querySelector("#order");
const orderDialog = document.querySelector("#order-dialog");
const orderLink = document.querySelector(".mobile-order");
const mobileLayout = matchMedia("(max-width: 760px)");
const orderParent = orderPanel.parentElement;

if (typeof orderDialog.showModal === "function") {
  orderLink.setAttribute("aria-haspopup", "dialog");
  orderLink.addEventListener("click", (event) => {
    event.preventDefault();
    orderDialog.append(orderPanel);
    orderDialog.showModal();
  });
  document.querySelector("#close-order").addEventListener("click", () => orderDialog.close());
  orderDialog.addEventListener("close", () => {
    orderParent.append(orderPanel);
    if (mobileLayout.matches) orderLink.focus({ preventScroll: true });
  });
  mobileLayout.addEventListener("change", () => {
    if (!mobileLayout.matches && orderDialog.open) orderDialog.close();
  });
}
