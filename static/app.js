const form = document.getElementById("searchForm");
const queryInput = document.getElementById("query");
const searchBtn = document.getElementById("searchBtn");
const resultsEl = document.getElementById("results");
const metaEl = document.getElementById("meta");
const summaryEl = document.getElementById("summary");

function money(value) {
  if (typeof value !== "number") return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(value);
}

function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

const pager = document.getElementById("pagination");
const PAGE_SIZE = 30;
let currentData = null;
function render(data, page = 1) {
  currentData = data;
  pager.replaceChildren();
  pager.classList.add("hidden");
  if (!data.ok) {
    resultsEl.innerHTML = `<div class="error">${esc(data.error || "Live search failed.")}</div>`;
    metaEl.classList.add("hidden");
    summaryEl.classList.add("hidden");
    return;
  }

  const items = (data.results || []).slice(0, 150);
  const pageCount = Math.ceil(items.length / PAGE_SIZE);
  page = Math.max(1, Math.min(page, pageCount || 1));
  const offset = (page - 1) * PAGE_SIZE;
  metaEl.classList.remove("hidden");
  metaEl.textContent = `${items.length} live offers found • ${data.provider} • checked ${new Date(data.checked_at).toLocaleString()}${data.warning ? " • " + data.warning : ""}`;

  if (!items.length) {
    summaryEl.classList.add("hidden");
    resultsEl.innerHTML = `<div class="empty">No offers match this search and budget. Try a different product or wider budget.</div>`;
    return;
  }

  const best = items[0];
  summaryEl.classList.remove("hidden");
  summaryEl.innerHTML = `
    <div><small>LOWEST LIVE PRICE</small><strong>${money(best.price)}</strong></div>
    <div><small>SELLER</small><strong>${esc(best.merchant)}</strong></div>
    <div><small>RESULTS</small><strong>${items.length}</strong></div>
  `;

  resultsEl.innerHTML = items.slice(offset, offset + PAGE_SIZE).map((item, i) => { const index = offset + i; return `
    <article data-offer-index="${index}" class="card ${index === 0 ? "best" : ""}">
      <div class="rank">${index + 1}</div>
      <div class="image">
        ${item.thumbnail ? `<img src="${esc(item.thumbnail)}" alt="">` : `<span>SHOP</span>`}
      </div>
      <div class="details">
        <h3>${esc(item.title)}</h3>
        <p class="merchant">${esc(item.merchant)}</p>
        ${item.rating ? `<p class="rating">★ ${esc(item.rating)} ${item.reviews ? `(${esc(item.reviews)})` : ""}</p>` : ""}
        ${item.delivery ? `<p class="delivery">${esc(item.delivery)}</p>` : ""}
      </div>
      <div class="price">
        <strong>${money(item.price)}</strong>
        ${item.old_price ? `<del>${money(item.old_price)}</del>` : ""}
        ${item.link ? `<a href="${esc(item.link)}" target="_blank" rel="noopener">View offer ↗</a>` : ""}
      </div>
    </article>
  `; }).join("");
  pager.classList.remove("hidden");
  const info = document.createElement("p");
  info.textContent = `Showing ${offset + 1}–${Math.min(offset + PAGE_SIZE, items.length)} of ${items.length} offers`;
  pager.append(info);
  const buttons = document.createElement("div");
  buttons.className = "page-buttons";
  function addButton(label, target, disabled, active = false) {
    const btn = document.createElement("button");
    btn.type = "button"; btn.textContent = label; btn.disabled = disabled;
    if (active) btn.setAttribute("aria-current", "page");
    btn.onclick = () => { render(currentData, target); resultsEl.scrollIntoView({behavior: "smooth", block: "start"}); };
    buttons.append(btn);
  }
  addButton("Previous", page - 1, page === 1);
  for (let n = 1; n <= 5; n++) addButton(String(n), n, n > pageCount || n === page, n === page);
  addButton("Next", page + 1, page >= pageCount);
  pager.append(buttons);
}

let searchMode = "text";
const minPrice = document.getElementById("minPrice");
const maxPrice = document.getElementById("maxPrice");
const toolStatus = document.getElementById("toolStatus");
async function searchLive(q) {
  if (!minPrice.checkValidity() || !maxPrice.checkValidity() || (maxPrice.value !== "" && Number(maxPrice.value) < Number(minPrice.value))) {
    toolStatus.textContent = "Enter a valid minimum and maximum budget.";
    return;
  }
  trackShop({type:"search", name:q.trim().toLowerCase(), mode:searchMode});
  const params = new URLSearchParams({q, min: minPrice.value, max: maxPrice.value, mode: searchMode});
  metaEl.classList.add("hidden"); summaryEl.classList.add("hidden");
  pager.classList.add("hidden");
  searchBtn.disabled = true;
  searchBtn.textContent = "Fetching live prices...";
  resultsEl.innerHTML = `<div class="loading">Checking live shopping results…</div>`;

  try {
    const response = await fetch(`/api/search?${params}`, { cache: "no-store" });
    const data = await response.json();
    render(data);
  } catch (error) {
    resultsEl.innerHTML = `<div class="error">Could not connect to the Smart-Shop server.</div>`;
  } finally {
    searchBtn.disabled = false;
    searchBtn.textContent = "Search Live Prices";
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const q = queryInput.value.trim();
  if (q.length >= 2) searchLive(q);
});

queryInput.addEventListener("input", () => { searchMode = "text"; });
document.getElementById("resetBudget").onclick = () => { minPrice.value = ""; maxPrice.value = ""; if (queryInput.value.trim().length >= 2) form.requestSubmit(); };
const Voice = window.SpeechRecognition || window.webkitSpeechRecognition;
document.getElementById("voiceBtn").onclick = () => {
  if (!Voice) { toolStatus.textContent = "Voice recognition is unavailable. Try Chrome or Edge, or type your search."; return; }
  const recognition = new Voice();
  recognition.lang = "en-IN";
  recognition.onstart = () => toolStatus.textContent = "Listening… say a product name.";
  recognition.onresult = event => { queryInput.value = event.results[0][0].transcript; searchMode = "voice"; toolStatus.textContent = "Voice recognized."; form.requestSubmit(); };
  recognition.onerror = () => toolStatus.textContent = "Voice recognition failed. Check microphone permissions or type your search.";
  recognition.onend = () => { if (toolStatus.textContent.startsWith("Listening")) toolStatus.textContent = "Listening ended. Try again."; };
  try { recognition.start(); } catch { toolStatus.textContent = "Could not start voice recognition."; }
};
const imageFile = document.getElementById("imageFile");
const preview = document.getElementById("preview");
const labels = document.getElementById("imageLabels");
const imageBtn = document.getElementById("imageBtn");
let detected = [];
let visualMode = "image";
const boxes = document.getElementById("boxes");
const choices = document.getElementById("productChoices");
function selectProduct(i) {
  const p = detected[i]; if (!p) return;
  labels.selectedIndex = i; queryInput.value = p.query; searchMode = visualMode;
  [...boxes.children].forEach((b) => b.classList.toggle("selected", Number(b.dataset.index) === i));
  [...choices.children].forEach((b,j) => b.setAttribute("aria-pressed", String(i===j)));
}
imageBtn.onclick = () => imageFile.click();
labels.onchange = () => selectProduct(labels.selectedIndex);
document.getElementById("searchDetected").onclick = () => { if (detected.length) form.requestSubmit(); };
const cameraBtn = document.getElementById("cameraBtn");
const cameraPanel = document.getElementById("cameraPanel");
const cameraVideo = document.getElementById("cameraVideo");
const scanBtn = document.getElementById("scanBtn");
let cameraStream = null, cameraRequest = 0, imageBusy = false;
function stopCamera() {
  cameraRequest++;
  if (cameraStream) cameraStream.getTracks().forEach(track => track.stop());
  cameraStream = null;
  cameraVideo.srcObject = null;
  cameraPanel.classList.add("hidden");
  scanBtn.disabled = true;
  cameraBtn.disabled = imageBusy;
}
document.getElementById("closeCamera").onclick = stopCamera;
window.addEventListener("pagehide", stopCamera);
cameraBtn.onclick = async () => {
  if (imageBusy) return;
  if (!navigator.mediaDevices?.getUserMedia) {
    toolStatus.textContent = "Camera needs HTTPS or localhost and a supported browser. You can still upload an image."; return;
  }
  stopCamera();
  const request = cameraRequest;
  cameraPanel.classList.remove("hidden");
  cameraBtn.disabled = true;
  toolStatus.textContent = "Allow camera access to scan a product.";
  try {
    const stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: {ideal: "environment"}}, audio: false});
    if (request !== cameraRequest) { stream.getTracks().forEach(track => track.stop()); return; }
    cameraStream = stream;
    cameraVideo.srcObject = stream;
    await cameraVideo.play();
    if (request !== cameraRequest) return;
    scanBtn.disabled = false;
    toolStatus.textContent = "Camera ready. Aim at a product and tap Scan product.";
  } catch (error) {
    if (request !== cameraRequest) return;
    stopCamera();
    toolStatus.textContent = "Camera unavailable. Check camera permissions or upload a photo instead.";
  }
};
async function classifyImage(url, mode = "image") {
  visualMode = mode;
  imageBusy = true; imageBtn.disabled = true; cameraBtn.disabled = true; searchBtn.disabled = true;
  document.getElementById("imagePanel").classList.add("hidden");
  detected = []; boxes.replaceChildren(); choices.replaceChildren(); labels.replaceChildren();
  try {
    toolStatus.textContent = "Detecting products locally… First run may download AI models.";
    const img = new Image(); img.src = url; await img.decode();
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    canvas.width = Math.max(1, Math.round(img.naturalWidth*scale)); canvas.height = Math.max(1, Math.round(img.naturalHeight*scale));
    canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
    preview.src = canvas.toDataURL("image/jpeg",0.85); await preview.decode();
    const { detectProducts } = await import('./browser-vision.js?v=2');
    detected = await detectProducts(preview.src, canvas.width, canvas.height, message => { toolStatus.textContent = message; });
    if (!detected.length) { toolStatus.textContent = "No clear shopping products detected. Try a close-up or type a product name."; return; }
    detected.forEach((p,i) => {
      const option = document.createElement("option"); option.value = p.query; option.textContent = p.name + (p.attributes ? " — " + p.attributes : ""); labels.append(option);
      const button = document.createElement("button"); button.type="button"; button.textContent = option.textContent; button.onclick=()=>selectProduct(i); choices.append(button);
      if (p.box) { const [y,x,y2,x2]=p.box; const b=document.createElement("button"); b.type="button"; b.className="object-box"; b.dataset.index=i; b.setAttribute("aria-label",p.name); b.title=p.name; b.style.cssText=`top:${y/10}%;left:${x/10}%;width:${(x2-x)/10}%;height:${(y2-y)/10}%`; b.onclick=()=>selectProduct(i); const tag=document.createElement("span"); tag.textContent=p.name; b.append(tag); boxes.append(b); }
    });
    document.getElementById("imagePanel").classList.remove("hidden"); selectProduct(0);
    toolStatus.textContent = `${detected.length} product(s) detected. Choose a product and search similar offers. Exact matches are not guaranteed.`;
  } catch(error) { toolStatus.textContent = error.message || "Image recognition failed."; }
  finally { imageBusy=false; imageBtn.disabled=false; cameraBtn.disabled=false; searchBtn.disabled=false; imageFile.value=""; }
}
scanBtn.onclick = async () => {
  if (!cameraStream || !cameraVideo.videoWidth || imageBusy) return;
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1024 / Math.max(cameraVideo.videoWidth, cameraVideo.videoHeight));
  canvas.width = Math.round(cameraVideo.videoWidth * scale);
  canvas.height = Math.round(cameraVideo.videoHeight * scale);
  canvas.getContext("2d").drawImage(cameraVideo, 0, 0, canvas.width, canvas.height);
  stopCamera();
  await classifyImage(canvas.toDataURL("image/jpeg", 0.9), "camera");
};
imageFile.onchange = async () => {
  const file = imageFile.files[0]; if (!file || imageBusy) return;
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 10*1024*1024) { toolStatus.textContent = "Choose a JPG, PNG or WebP image under 10 MB."; return; }
  stopCamera();
  const url = URL.createObjectURL(file);
  try { await classifyImage(url); } finally { URL.revokeObjectURL(url); }
};

document.getElementById("applyBudget").onclick = () => { if (queryInput.value.trim().length >= 2) form.requestSubmit(); else { toolStatus.textContent = "Enter a product name first."; queryInput.focus(); } };

// Browser-only analytics: no images, audio or user identifiers retained.
function trackShop(event) {
  try {
    const old = JSON.parse(localStorage.getItem("shopAnalyticsV2") || "[]");
    const rows = Array.isArray(old) ? old : [];
    rows.push({...event, date: new Date().toISOString()});
    localStorage.setItem("shopAnalyticsV2", JSON.stringify(rows.slice(-5000)));
  } catch (err) { console.warn("Local analytics unavailable"); }
}
resultsEl.addEventListener("click", event => {
  const link = event.target.closest("a");
  const card = link?.closest("[data-offer-index]");
  if (!card) return;
  const item = currentData?.results?.[Number(card.dataset.offerIndex)];
  if (!item) return;
  trackShop({type:"click", name:(currentData.query || item.title || "Unknown").toLowerCase(), product:item.title, platform:item.merchant || "Unknown"});
});
