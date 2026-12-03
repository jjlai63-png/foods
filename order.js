"use strict";

const search = document.querySelector("#search");
const priceSort = document.querySelector("#price-sort");
const categories = document.querySelector("#categories");
const dishes = document.querySelector("#dishes");
const orderLines = document.querySelector("#order-lines");
const clearButton = document.querySelector("#clear");
const priceText = (price) => `NT$${price.toLocaleString("zh-TW")}`;
const storageKey = "foods-fule-order-v1";
const options = new Map();
const familyView = new URLSearchParams(location.search).get("order") === "family";
const familyData = document.querySelector("#family-data");
const familyStatus = document.querySelector("#family-status");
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

function validateOrder(data) {
  return new Map([...new Map(data)].filter(([key, quantity]) =>
    options.has(key) && Number.isSafeInteger(quantity) && quantity > 0));
}

if (!familyView) {
  try {
    quantities = validateOrder(JSON.parse(localStorage.getItem(storageKey) || "[]"));
  } catch {
    // Ordering still works when browser storage is unavailable.
  }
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
    row.append(detail);
    if (!familyView) row.append(stepper);
    row.append(element("span", "", priceText(subtotal)));
    rows.push(row);
  }
  orderLines.replaceChildren(...rows);
  const empty = document.querySelector("#empty");
  if (!familyView) empty.hidden = quantities.size > 0;
  clearButton.disabled = quantities.size === 0;
  document.querySelector("#total").textContent = priceText(total);
  document.querySelector("#mobile-total").textContent = priceText(total);
  if (familyView) return;
  familyData.value = JSON.stringify([...quantities], null, 2);
  document.querySelector("#copy-status").textContent = "";
  try {
    localStorage.setItem(storageKey, JSON.stringify([...quantities]));
  } catch {
    // The current order remains available in this tab.
  }
}

function renderDishes() {
  const query = search.value.trim().toLowerCase();
  const entries = selectedCategory === "全部" ? Object.values(menu).flat() : menu[selectedCategory];
  const matching = entries.filter(([name]) => name.toLowerCase().includes(query)).map(([name, prices, note]) => {
    const variants = typeof prices === "number" ? [["", prices]] : Object.entries(prices);
    const portionPrices = variants.filter(([size]) => !size.startsWith("加")).map(([, price]) => price);
    return { name, note, variants, startingPrice: Math.min(...portionPrices) };
  });
  const direction = priceSort.value === "descending" ? -1 : 1;
  matching.sort((first, second) => direction * (first.startingPrice - second.startingPrice));

  if (!matching.length) {
    dishes.replaceChildren(element("p", "", "找不到符合的菜色。"));
    return;
  }

  const section = element("section", "menu-group");
  section.append(element("h2", "", selectedCategory === "全部" ? "全部菜色" : selectedCategory));
  for (const { name, note, variants } of matching) {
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
    for (const [size, price] of variants) {
      const key = JSON.stringify([name, size]);
      const priceLabel = size ? `${size} ${priceText(price)}` : priceText(price);
      choices.append(button(`＋ ${priceLabel}`, () => changeQuantity(key, 1), `加入${name} ${priceLabel}`));
    }
    dish.append(description, choices);
    section.append(dish);
  }
  dishes.replaceChildren(section);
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
priceSort.addEventListener("change", renderDishes);
clearButton.addEventListener("click", () => {
  quantities.clear();
  renderOrder();
  document.querySelector("#order-title").focus();
});
async function loadFamilyOrder() {
  document.body.classList.add("family-view");
  document.querySelector("#menu-panel").hidden = true;
  document.querySelector("#publish-family").hidden = true;
  document.querySelector("#family-view-link").hidden = true;
  document.querySelector("#personal-view-link").hidden = false;
  document.querySelector("#order-title").textContent = "家庭點餐明細";
  document.querySelector("#empty").hidden = true;
  familyStatus.hidden = false;
  familyStatus.textContent = "正在讀取家庭點餐…";
  try {
    const response = await fetch("./family-order.json", { cache: "no-cache" });
    if (!response.ok) throw new Error("Unable to load family order");
    quantities = validateOrder(await response.json());
    renderOrder();
    familyStatus.hidden = quantities.size > 0;
    familyStatus.textContent = quantities.size ? "" : "目前沒有已儲存的家庭點餐。";
  } catch {
    familyStatus.textContent = "讀取失敗，請重新整理再試一次。";
  }
}

document.querySelector("#copy-family").addEventListener("click", async () => {
  const status = document.querySelector("#copy-status");
  try {
    await navigator.clipboard.writeText(familyData.value);
    status.textContent = "已複製，請到 GitHub 貼上並提交。";
  } catch {
    familyData.select();
    status.textContent = "請手動複製選取的點餐資料。";
  }
});

if (familyView) {
  loadFamilyOrder();
} else {
  renderDishes();
  renderOrder();
}


// Move the same order panel into the mobile dialog so quantities and focus stay in sync.
const orderPanel = document.querySelector("#order");
const orderDialog = document.querySelector("#order-dialog");
const orderLink = document.querySelector(".mobile-order");
const mobileLayout = matchMedia("(max-width: 760px)");
const orderParent = orderPanel.parentElement;

if (!familyView && typeof orderDialog.showModal === "function") {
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
