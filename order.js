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
const familyTokenKey = "foods-family-connection-v1";
const familyEndpoint = "https://api.github.com/repos/jjlai63-png/foods-data/contents/family-order.json";
const familyForm = document.querySelector("#connect-family");
const scanButton = document.querySelector("#scan-family");
const scanPanel = document.querySelector("#family-scanner");
const cameraPreview = document.querySelector("#family-camera");
const tokenPattern = /^github_pat_[A-Za-z0-9_]+$/;
const setupPrefix = "#connect=";
let cameraScan = null;
const familySave = document.querySelector("#save-family");
const familyReload = document.querySelector("#reload-family");
const familyPair = document.querySelector("#pair-family");
const familyForget = document.querySelector("#forget-family");
const familyQR = document.querySelector("#family-qr");
const familyEditActions = document.querySelector("#family-edit-actions");
const familyDeviceActions = document.querySelector("#family-device-actions");
const familyPairStatus = document.querySelector("#pair-status");
let familyToken = "";
let familySha = "";
let savedOrder = "";
let syncBusy = false;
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
    row.append(stepper);
    row.append(element("span", "", priceText(subtotal)));
    rows.push(row);
  }
  orderLines.replaceChildren(...rows);
  const empty = document.querySelector("#empty");
  empty.hidden = quantities.size > 0;
  clearButton.disabled = quantities.size === 0;
  document.querySelector("#total").textContent = priceText(total);
  document.querySelector("#mobile-total").textContent = priceText(total);
  if (familyView) {
    updateFamilyControls();
    return;
  }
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
function orderJSON() {
  return JSON.stringify([...quantities]);
}

function updateFamilyControls() {
  const editable = Boolean(familySha) && !syncBusy;
  document.querySelector("#menu-panel").inert = !editable;
  document.querySelector("#order-lines").inert = !editable;
  clearButton.disabled = !editable || !quantities.size;
  familySave.disabled = !editable || orderJSON() === savedOrder;
  familyReload.disabled = !editable;
  familyPair.disabled = !editable;
  familyForget.disabled = syncBusy;
  familyForm.querySelector('button[type="submit"]').disabled = syncBusy;
  scanButton.disabled = syncBusy || Boolean(cameraScan);
}

async function familyRequest(token, method, data) {
  const response = await fetch(method === "GET" ? familyEndpoint + "?ref=main" : familyEndpoint, {
    method,
    cache: "no-store",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: "Bearer " + token,
      ...(data && { "Content-Type": "application/json" }),
    },
    body: data && JSON.stringify(data),
  });
  if (!response.ok) throw Object.assign(new Error("GitHub request failed"), { status: response.status });
  return response.json();
}

async function loadFamilyOrder(token, preserveDraft = false) {
  stopFamilyScan();
  syncBusy = true;
  updateFamilyControls();
  familyStatus.textContent = "正在讀取 GitHub 點餐…";
  try {
    const file = await familyRequest(token, "GET");
    const bytes = Uint8Array.from(atob(file.content), (character) => character.charCodeAt(0));
    const remoteOrder = validateOrder(JSON.parse(new TextDecoder().decode(bytes)));
    familyToken = token;
    try {
      localStorage.setItem(familyTokenKey, token);
    } catch {
      // The connection can still be used in the current tab.
    }
    if (!preserveDraft) {
      quantities = remoteOrder;
      familySha = file.sha;
      savedOrder = orderJSON();
    }
    familyForm.hidden = true;
    document.querySelector("#family-token").value = "";
    familyEditActions.hidden = false;
    familyDeviceActions.hidden = false;
    document.querySelector("#menu-panel").hidden = false;
    familyStatus.textContent = preserveDraft
      ? "已重新連線，未儲存的修改仍保留。"
      : "已讀取家庭點餐。修改後請儲存到 GitHub。";
    renderDishes();
    renderOrder();
  } catch (error) {
    familyStatus.textContent = [401, 403, 404].includes(error.status)
      ? "無法存取點餐資料，請確認權杖有效且有 foods-data 的 Contents 權限。"
      : "讀取失敗，請再試一次。";
    if (familySha && [401, 403, 404].includes(error.status)) familyForm.hidden = false;
  } finally {
    syncBusy = false;
    updateFamilyControls();
  }
}

function removeFamilyQR() {
  familyQR.querySelector("img")?.remove();
  familyQR.hidden = true;
  familyPair.setAttribute("aria-expanded", "false");
}

function initialFamilyToken() {
  if (location.hash.startsWith(setupPrefix)) {
    const token = location.hash.slice(setupPrefix.length);
    history.replaceState(history.state, "", location.pathname + location.search);
    if (tokenPattern.test(token)) return token;
    familyStatus.textContent = "連線 QR Code 無效，請重新掃描。";
    return "";
  }
  try {
    return localStorage.getItem(familyTokenKey) || "";
  } catch {
    return "";
  }
}

function tokenFromQR(text) {
  try {
    const url = new URL(text);
    const pagePath = (path) => path.replace(/index\.html$/, "").replace(/\/?$/, "/");
    if (url.origin !== location.origin || pagePath(url.pathname) !== pagePath(location.pathname) ||
        url.searchParams.get("order") !== "family" || !url.hash.startsWith(setupPrefix)) return "";
    const token = url.hash.slice(setupPrefix.length);
    return tokenPattern.test(token) ? token : "";
  } catch {
    return "";
  }
}

function stopFamilyScan() {
  if (!cameraScan) return;
  clearTimeout(cameraScan.timer);
  cameraScan.stream?.getTracks().forEach((track) => track.stop());
  cameraScan = null;
  cameraPreview.srcObject = null;
  scanPanel.hidden = true;
  scanButton.setAttribute("aria-expanded", "false");
  updateFamilyControls();
}

function connectWithToken(token) {
  if (!token || syncBusy) return;
  loadFamilyOrder(token, Boolean(familySha) && orderJSON() !== savedOrder);
}

async function startFamilyScan() {
  if (!navigator.mediaDevices?.getUserMedia) {
    familyStatus.textContent = "這個瀏覽器無法使用相機。請改用手機相機掃描配對碼，或手動輸入權杖。";
    return;
  }

  const scan = {};
  cameraScan = scan;
  updateFamilyControls();
  scanPanel.hidden = false;
  scanButton.setAttribute("aria-expanded", "true");
  familyStatus.textContent = "正在開啟相機…";
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "environment" } },
    });
    if (cameraScan !== scan) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    scan.stream = stream;
    cameraPreview.srcObject = stream;
    await cameraPreview.play();
    await import("./jsqr.js?v=1.4.0");
    if (cameraScan !== scan) return;

    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });
    familyStatus.textContent = "請將家庭點餐的 QR Code 對準相機。";

    function readFrame() {
      if (cameraScan !== scan) return;
      if (cameraPreview.videoWidth && cameraPreview.videoHeight) {
        const width = Math.min(480, cameraPreview.videoWidth);
        const height = Math.round(cameraPreview.videoHeight * width / cameraPreview.videoWidth);
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        context.drawImage(cameraPreview, 0, 0, canvas.width, canvas.height);
        const frame = context.getImageData(0, 0, canvas.width, canvas.height);
        const qr = globalThis.jsQR(frame.data, frame.width, frame.height, { inversionAttempts: "dontInvert" });
        if (qr) {
          const token = tokenFromQR(qr.data);
          if (token) {
            connectWithToken(token);
            return;
          }
          familyStatus.textContent = "這不是家庭點餐配對碼，請掃描另一台裝置顯示的 QR Code。";
        }
      }
      scan.timer = setTimeout(readFrame, 120);
    }

    readFrame();
  } catch (error) {
    if (cameraScan !== scan) return;
    stopFamilyScan();
    familyStatus.textContent = error.name === "NotAllowedError"
      ? "相機權限未開啟。請在瀏覽器允許相機，再試一次。"
      : "無法開啟掃描。請改用手機相機掃描配對碼，或手動輸入權杖。";
  }
}

if (familyView) {
  document.querySelector("#family-controls").hidden = false;
  document.querySelector("#menu-panel").hidden = true;
  document.querySelector("#empty").hidden = true;
  document.querySelector("#family-view-link").hidden = true;
  document.querySelector("#personal-view-link").hidden = false;
  document.querySelector("#order-title").textContent = "家庭點餐明細";

  familyForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const token = document.querySelector("#family-token").value.trim();
    connectWithToken(token);
  });
  scanButton.addEventListener("click", startFamilyScan);
  document.querySelector("#stop-family-scan").addEventListener("click", () => {
    stopFamilyScan();
    familyStatus.textContent = "已關閉相機。";
    scanButton.focus();
  });
  window.addEventListener("pagehide", stopFamilyScan);
  familyReload.addEventListener("click", () => {
    if (orderJSON() === savedOrder || confirm("要放棄本機未儲存的修改，讀取 GitHub 最新版嗎？")) {
      loadFamilyOrder(familyToken);
    }
  });
  familyPair.addEventListener("click", () => {
    familyPairStatus.textContent = "";
    if (!familyQR.hidden) {
      removeFamilyQR();
      return;
    }
    if (!tokenPattern.test(familyToken)) {
      familyPairStatus.textContent = "請使用只授權 foods-data 的 Fine-grained 權杖產生 QR Code。";
      return;
    }
    const url = new URL(location.pathname, location.origin);
    url.searchParams.set("order", "family");
    url.hash = setupPrefix + familyToken;
    const qr = qrcode(0, "M");
    qr.addData(url.href);
    qr.make();
    const image = element("img");
    image.src = qr.createDataURL(4, 16);
    image.alt = "家庭點餐手機連線 QR Code";
    familyQR.prepend(image);
    familyQR.hidden = false;
    familyPair.setAttribute("aria-expanded", "true");
  });
  familyForget.addEventListener("click", () => {
    if (orderJSON() !== savedOrder && !confirm("登出後會放棄未儲存的修改。要繼續嗎？")) return;
    try {
      localStorage.removeItem(familyTokenKey);
    } catch {
      familyPairStatus.textContent = "無法清除瀏覽器儲存的連線。";
      return;
    }
    familyToken = "";
    familySha = "";
    savedOrder = "";
    quantities.clear();
    removeFamilyQR();
    familyEditActions.hidden = true;
    familyDeviceActions.hidden = true;
    familyForm.hidden = false;
    document.querySelector("#menu-panel").hidden = true;
    renderOrder();
    document.querySelector("#empty").hidden = true;
    familyStatus.textContent = "已登出此裝置。";
  });
  familySave.addEventListener("click", async () => {
    if (familySave.disabled) return;
    const draft = orderJSON();
    syncBusy = true;
    updateFamilyControls();
    familyStatus.textContent = "正在儲存到 GitHub…";
    try {
      const bytes = new TextEncoder().encode(draft + "\n");
      const content = btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
      const result = await familyRequest(familyToken, "PUT", {
        message: "Update family dinner order",
        branch: "main",
        sha: familySha,
        content,
      });
      familySha = result.content.sha;
      savedOrder = draft;
      familyStatus.textContent = "已儲存。家人可按「讀取最新版」查看。";
    } catch (error) {
      if ([409, 422].includes(error.status)) {
        familyStatus.textContent = "GitHub 上的點餐可能已被更新。請確認目前的修改，再讀取最新版。";
      } else if ([401, 403, 404].includes(error.status)) {
        familyStatus.textContent = "儲存失敗，請確認權杖有 foods-data 的 Contents 寫入權限。";
        familyForm.hidden = false;
      } else {
        familyStatus.textContent = "儲存失敗，點餐修改還在，可再試一次。";
      }
    } finally {
      syncBusy = false;
      updateFamilyControls();
    }
  });
  updateFamilyControls();
  const token = initialFamilyToken();
  if (token) loadFamilyOrder(token);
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

if (typeof orderDialog.showModal === "function") {
  orderLink.setAttribute("aria-haspopup", "dialog");
  orderLink.addEventListener("click", (event) => {
    event.preventDefault();
    orderDialog.append(orderPanel);
    orderDialog.showModal();
  });
  document.querySelector("#close-order").addEventListener("click", () => orderDialog.close());
  orderDialog.addEventListener("close", () => {
    stopFamilyScan();
    orderParent.append(orderPanel);
    if (mobileLayout.matches) orderLink.focus({ preventScroll: true });
  });
  mobileLayout.addEventListener("change", () => {
    if (!mobileLayout.matches && orderDialog.open) orderDialog.close();
  });
}
