/* ═══════════════════════════════════════
   Larenea QR Menu — Admin Panel (Supabase)
═══════════════════════════════════════ */

// ── STATE ──
let categories = [];
let products = [];
let currentPage = "categories";
let drawerMode = null;
let editingId = null;
let photoFile = null;
let photoPreviewUrl = null;
let filterCatId = null;

const tagState = { ings: [], sizes: [], milk: [], extras: [], tags: [] };

// ── AUTH ──
document.addEventListener("DOMContentLoaded", async () => {
  const {
    data: { session },
  } = await db.auth.getSession();
  if (!session) {
    window.location.href = "login.html";
    return;
  }
  goToPage("categories");
  await loadCategories();
  await loadProducts();
  subscribeRealtime();
});

async function handleLogout() {
  await db.auth.signOut();
  window.location.href = "login.html";
}

// ── LOAD ──
async function loadCategories() {
  const { data, error } = await db
    .from("categories")
    .select("*")
    .order("order", { ascending: true });
  if (error) {
    showToast("Kategoriler yüklenemedi", "error");
    return;
  }
  categories = data;
  renderAll();
}

async function loadProducts() {
  const { data, error } = await db.from("products").select("*");
  if (error) {
    showToast("Ürünler yüklenemedi", "error");
    return;
  }
  products = data;
  renderAll();
}

// ── REALTIME ──
function subscribeRealtime() {
  db.channel("menu-changes")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "categories" },
      () => loadCategories(),
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "products" },
      () => loadProducts(),
    )
    .subscribe();
}

// ── CRUD — CATEGORIES ──
async function saveCategory(data) {
  const { error } = await db.from("categories").insert(data);
  if (error) throw error;
}
async function updateCategory(id, data) {
  const { error } = await db.from("categories").update(data).eq("id", id);
  if (error) throw error;
}
async function deleteCategory(id) {
  const { error } = await db.from("categories").delete().eq("id", id);
  if (error) throw error;
}

// ── CRUD — PRODUCTS ──
async function saveProduct(data) {
  const { error } = await db.from("products").insert(data);
  if (error) throw error;
}
async function updateProduct(id, data) {
  const { error } = await db.from("products").update(data).eq("id", id);
  if (error) throw error;
}
async function deleteProduct(id) {
  const { error } = await db.from("products").delete().eq("id", id);
  if (error) throw error;
}

// ── STORAGE ──
async function uploadPhoto(file) {
  const ext = file.name.split(".").pop();
  const path = `${Date.now()}.${ext}`;
  const { error } = await db.storage
    .from("product-images")
    .upload(path, file, { upsert: true });
  if (error) throw error;
  const { data } = db.storage.from("product-images").getPublicUrl(path);
  return data.publicUrl;
}

// ── DRAWER SAVE ──
async function saveDrawer() {
  if (drawerMode === "add-cat" || drawerMode === "edit-cat") {
    const name = document.getElementById("catName").value.trim();
    const order = parseInt(document.getElementById("catOrder").value) || 0;
    if (!name) {
      showToast("Kategori adı gerekli", "error");
      return;
    }
    setDrawerLoading(true);
    try {
      if (drawerMode === "add-cat") {
        await saveCategory({ name, order });
        showToast("Kategori eklendi ✓", "success");
      } else {
        await updateCategory(editingId, { name, order });
        showToast("Kategori güncellendi ✓", "success");
      }
      closeDrawer();
    } catch (e) {
      showToast("Hata: " + e.message, "error");
    }
    setDrawerLoading(false);
  } else if (drawerMode === "add-product" || drawerMode === "edit-product") {
    const name = document.getElementById("pName").value.trim();
    const price = document.getElementById("pPrice").value.trim();
    const desc = document.getElementById("pDesc").value.trim();
    const catId = document.getElementById("pCat").value;
    if (!name || !price || !catId) {
      showToast("Ad, fiyat ve kategori zorunlu", "error");
      return;
    }

    setDrawerLoading(true);
    try {
      let imgUrl = null;
      if (drawerMode === "edit-product") {
        const existing = products.find((p) => p.id === editingId);
        imgUrl = existing?.img || null;
      }
      if (photoFile) imgUrl = await uploadPhoto(photoFile);

      const data = {
        name,
        price,
        description: desc,
        category_id: catId,
        img: imgUrl,
        ings: [...tagState.ings],
        sizes: [...tagState.sizes],
        milk: [...tagState.milk],
        extras: [...tagState.extras],
        tags: [...tagState.tags],
        updated_at: new Date().toISOString(),
      };

      if (drawerMode === "add-product") {
        data.created_at = new Date().toISOString();
        await saveProduct(data);
        showToast("Ürün eklendi ✓", "success");
      } else {
        await updateProduct(editingId, data);
        showToast("Ürün güncellendi ✓", "success");
      }
      closeDrawer();
    } catch (e) {
      showToast("Hata: " + e.message, "error");
    }
    setDrawerLoading(false);
  }
}

// ── DELETE ──
function confirmDeleteCat(e, id) {
  e.stopPropagation();
  const cat = categories.find((c) => c.id === id);
  const count = products.filter((p) => p.category_id === id).length;
  const msg =
    count > 0
      ? `"${cat?.name}" kategorisini sil? İçindeki ${count} ürün de silinecek.`
      : `"${cat?.name}" kategorisini sil?`;
  if (!confirm(msg)) return;
  deleteCategory(id).then(() => showToast("Kategori silindi", "success"));
}

function confirmDeleteProduct(id) {
  const p = products.find((x) => x.id === id);
  if (!confirm(`"${p?.name}" ürününü sil?`)) return;
  deleteProduct(id).then(() => showToast("Ürün silindi", "success"));
}

// ── RENDER ──
function renderAll() {
  renderCategories();
  renderProductTable();
  updateTopbar();
}

function renderCategories() {
  const grid = document.getElementById("catGrid");
  if (!grid) return;
  if (categories.length === 0) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">
      <div class="empty-state-icon">☕</div>
      <div class="empty-state-text">Henüz kategori yok.<br>İlk kategoriyi ekle.</div>
    </div>`;
    return;
  }
  grid.innerHTML = categories
    .map((cat) => {
      const count = products.filter((p) => p.category_id === cat.id).length;
      return `
      <div class="cat-card" onclick="selectCat('${cat.id}')">
        <div class="cat-card-name">${esc(cat.name)}</div>
        <div class="cat-card-count">${count} ürün</div>
        <div class="cat-card-actions">
          <button class="btn btn-outline btn-sm" onclick="openEditCat(event,'${cat.id}')">Düzenle</button>
          <button class="btn btn-danger btn-sm"  onclick="confirmDeleteCat(event,'${cat.id}')">Sil</button>
        </div>
      </div>`;
    })
    .join("");
}

function renderProductTable() {
  const tbody = document.getElementById("productTbody");
  const filterLabel = document.getElementById("productsFilter");
  if (!tbody) return;

  let list = products;
  if (filterCatId) list = products.filter((p) => p.category_id === filterCatId);

  if (filterLabel) {
    const cat = categories.find((c) => c.id === filterCatId);
    filterLabel.textContent = cat ? `→ ${cat.name}` : "Tümü";
  }

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6">
      <div class="empty-state">
        <div class="empty-state-icon">🍃</div>
        <div class="empty-state-text">Bu kategoride ürün yok.</div>
      </div>
    </td></tr>`;
    return;
  }

  tbody.innerHTML = list
    .map((p) => {
      const cat = categories.find((c) => c.id === p.category_id);
      const imgEl = p.img
        ? `<img class="product-thumb" src="${p.img}" alt="${esc(p.name)}">`
        : `<div class="product-thumb-ph"><svg viewBox="0 0 24 24"><path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z"/></svg></div>`;
      return `
      <tr>
        <td>${imgEl}</td>
        <td><div class="product-name-cell">${esc(p.name)}</div></td>
        <td><div class="product-price-cell">${esc(p.price)} ₺</div></td>
        <td class="hide-mobile"><span class="tag">${cat ? esc(cat.name) : "—"}</span></td>
        <td class="hide-mobile"><span class="tag">${p.ings ? p.ings.length : 0} içerik</span></td>
        <td>
          <div class="product-actions">
            <button class="btn btn-outline btn-sm" onclick="openEditProduct('${p.id}')">Düzenle</button>
            <button class="btn btn-danger btn-sm"  onclick="confirmDeleteProduct('${p.id}')">Sil</button>
          </div>
        </td>
      </tr>`;
    })
    .join("");
}

// ── NAVIGATION ──
function goToPage(page) {
  closeSidebar();
  currentPage = page;
  document
    .querySelectorAll(".page")
    .forEach((p) => p.classList.remove("active"));
  document
    .querySelectorAll(".nav-item")
    .forEach((n) => n.classList.remove("active"));
  document.getElementById("page-" + page).classList.add("active");
  document.getElementById("nav-" + page).classList.add("active");
  updateTopbar();
}

function updateTopbar() {
  const titles = { categories: "Kategoriler", products: "Ürünler" };
  document.getElementById("topbarTitle").textContent =
    titles[currentPage] || "";
}

function selectCat(id) {
  filterCatId = filterCatId === id ? null : id;
  renderProductTable();
  document
    .querySelectorAll(".cat-card")
    .forEach((c) => c.classList.remove("selected"));
  if (filterCatId) {
    const idx = categories.findIndex((c) => c.id === id);
    const cards = document.querySelectorAll(".cat-card");
    if (cards[idx]) cards[idx].classList.add("selected");
  }
  goToPage("products");
}

// ── DRAWERS ──
function openDrawer(mode, id = null) {
  drawerMode = mode;
  editingId = id;
  photoFile = null;
  photoPreviewUrl = null;
  resetTags();
  const title = document.getElementById("drawerTitle");
  const body = document.getElementById("drawerBody");

  if (mode === "add-cat" || mode === "edit-cat") {
    title.textContent =
      mode === "add-cat" ? "Yeni Kategori" : "Kategoriyi Düzenle";
    const cat =
      mode === "edit-cat" ? categories.find((c) => c.id === id) : null;
    body.innerHTML = buildCatForm(cat);
  } else if (mode === "add-product" || mode === "edit-product") {
    title.textContent = mode === "add-product" ? "Yeni Ürün" : "Ürünü Düzenle";
    const p =
      mode === "edit-product" ? products.find((x) => x.id === id) : null;
    body.innerHTML = buildProductForm(p);
    if (p) populateTags(p);
    bindPhotoUpload();
    bindTagInputs();
  }

  document.getElementById("drawerOverlay").classList.add("open");
  document.getElementById("drawer").classList.add("open");
}

function closeDrawer() {
  document.getElementById("drawerOverlay").classList.remove("open");
  document.getElementById("drawer").classList.remove("open");
  drawerMode = null;
  editingId = null;
}

function openEditCat(e, id) {
  e.stopPropagation();
  openDrawer("edit-cat", id);
}
function openEditProduct(id) {
  openDrawer("edit-product", id);
}

// ── FORMS ──
function buildCatForm(cat) {
  return `
    <div class="form-group">
      <label class="form-label">Kategori Adı *</label>
      <input id="catName" class="form-input" type="text"
        placeholder="Kahveler, Soğuk İçecekler..." value="${cat ? esc(cat.name) : ""}">
    </div>
    <div class="form-group">
      <label class="form-label">Sıralama</label>
      <input id="catOrder" class="form-input" type="number"
        placeholder="0" value="${cat ? cat.order || 0 : categories.length}">
    </div>`;
}

function buildProductForm(p) {
  const catOptions = categories
    .map(
      (c) =>
        `<option value="${c.id}" ${p && p.category_id === c.id ? "selected" : ""}>${esc(c.name)}</option>`,
    )
    .join("");

  const photoSection = p?.img
    ? `<div class="photo-preview-wrap">
        <img class="photo-preview" id="photoPreviewImg" src="${p.img}" alt="">
        <button class="photo-preview-remove" onclick="removePhoto()">Kaldır</button>
       </div>`
    : `<div class="photo-upload-area" id="photoUploadArea">
        <input type="file" id="photoFileInput" accept="image/*">
        <div class="photo-upload-icon">📷</div>
        <div class="photo-upload-text">Fotoğraf seç veya sürükle bırak</div>
        <div class="photo-upload-sub">JPG, PNG, WEBP — max 5MB</div>
       </div>`;

  return `
    <div class="form-group">
      <label class="form-label">Fotoğraf</label>
      <div id="photoSection">${photoSection}</div>
    </div>
    <div class="form-row">
      <div class="form-group">
        <label class="form-label">Ürün Adı *</label>
        <input id="pName" class="form-input" type="text"
          placeholder="Cappuccino" value="${p ? esc(p.name) : ""}">
      </div>
      <div class="form-group">
        <label class="form-label">Fiyat (₺) *</label>
        <input id="pPrice" class="form-input" type="text"
          placeholder="85" value="${p ? esc(p.price) : ""}">
      </div>
    </div>
    <div class="form-group">
      <label class="form-label">Kategori *</label>
      <select id="pCat" class="form-select">
        <option value="">— Seç —</option>
        ${catOptions}
      </select>
    </div>
    <div class="form-group">
      <label class="form-label">Açıklama</label>
      <textarea id="pDesc" class="form-textarea"
        placeholder="Ürün hakkında kısa bir açıklama...">${p ? esc(p.description || "") : ""}</textarea>
    </div>
    <div class="form-group">
      <label class="form-label">İçindekiler</label>
      <div class="tag-input-wrap" id="wrap-ings">
        <input class="tag-input-field" id="input-ings" placeholder="Ekle → Enter">
      </div>
      <div class="tag-hint">Her malzemeyi girdikten sonra Enter'a bas</div>
    </div>
    <div class="form-group">
      <label class="form-label">Boyut Seçenekleri</label>
      <div class="tag-input-wrap" id="wrap-sizes">
        <input class="tag-input-field" id="input-sizes" placeholder="Küçük, Orta, Büyük...">
      </div>
    </div>
    <div class="form-group">
      <label class="form-label">Süt Seçenekleri</label>
      <div class="tag-input-wrap" id="wrap-milk">
        <input class="tag-input-field" id="input-milk" placeholder="Tam Yağlı, Oat, Badem...">
      </div>
    </div>
    <div class="form-group">
      <label class="form-label">Ekstralar</label>
      <div class="tag-input-wrap" id="wrap-extras">
        <input class="tag-input-field" id="input-extras" placeholder="Ekstra Shot, Karamel...">
      </div>
    </div>
    <div class="form-group">
      <label class="form-label">Etiketler</label>
      <div class="tag-input-wrap" id="wrap-tags">
        <input class="tag-input-field" id="input-tags" placeholder="Vegan, Glutensiz, Özel...">
      </div>
    </div>`;
}

// ── TAGS ──
function populateTags(p) {
  ["ings", "sizes", "milk", "extras", "tags"].forEach((key) => {
    tagState[key] = [...(p[key] || [])];
    renderTags(key);
  });
}
function resetTags() {
  ["ings", "sizes", "milk", "extras", "tags"].forEach((k) => {
    tagState[k] = [];
  });
}
function bindTagInputs() {
  ["ings", "sizes", "milk", "extras", "tags"].forEach((key) => {
    const input = document.getElementById("input-" + key);
    if (!input) return;
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === ",") {
        e.preventDefault();
        const val = input.value.trim().replace(/,$/, "");
        if (val && !tagState[key].includes(val)) {
          tagState[key].push(val);
          renderTags(key);
        }
        input.value = "";
      } else if (
        e.key === "Backspace" &&
        !input.value &&
        tagState[key].length
      ) {
        tagState[key].pop();
        renderTags(key);
      }
    });
    document
      .getElementById("wrap-" + key)
      .addEventListener("click", () => input.focus());
  });
}
function renderTags(key) {
  const wrap = document.getElementById("wrap-" + key);
  const input = document.getElementById("input-" + key);
  if (!wrap || !input) return;
  wrap.querySelectorAll(".tag-pill").forEach((el) => el.remove());
  tagState[key].forEach((val, i) => {
    const pill = document.createElement("span");
    pill.className = "tag-pill";
    pill.innerHTML = `${esc(val)}<button class="tag-pill-remove" onclick="removeTag('${key}',${i})">×</button>`;
    wrap.insertBefore(pill, input);
  });
}
function removeTag(key, i) {
  tagState[key].splice(i, 1);
  renderTags(key);
}

// ── PHOTO ──
function bindPhotoUpload() {
  const input = document.getElementById("photoFileInput");
  if (!input) return;
  input.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast("Max 5MB", "error");
      return;
    }
    photoFile = file;
    const url = URL.createObjectURL(file);
    photoPreviewUrl = url;
    document.getElementById("photoSection").innerHTML = `
      <div class="photo-preview-wrap">
        <img class="photo-preview" id="photoPreviewImg" src="${url}" alt="">
        <button class="photo-preview-remove" onclick="removePhoto()">Kaldır</button>
      </div>`;
  });
  const area = document.getElementById("photoUploadArea");
  if (!area) return;
  area.addEventListener("dragover", (e) => {
    e.preventDefault();
    area.classList.add("dragover");
  });
  area.addEventListener("dragleave", () => area.classList.remove("dragover"));
  area.addEventListener("drop", (e) => {
    e.preventDefault();
    area.classList.remove("dragover");
    const file = e.dataTransfer.files[0];
    if (file) {
      input.files = e.dataTransfer.files;
      input.dispatchEvent(new Event("change"));
    }
  });
}
function removePhoto() {
  photoFile = null;
  photoPreviewUrl = null;
  document.getElementById("photoSection").innerHTML = `
    <div class="photo-upload-area" id="photoUploadArea">
      <input type="file" id="photoFileInput" accept="image/*">
      <div class="photo-upload-icon">📷</div>
      <div class="photo-upload-text">Fotoğraf seç veya sürükle bırak</div>
      <div class="photo-upload-sub">JPG, PNG, WEBP — max 5MB</div>
    </div>`;
  bindPhotoUpload();
}

// ── SIDEBAR ──
function toggleSidebar() {
  const sidebar = document.getElementById("sidebar");
  const backdrop = document.getElementById("sidebarBackdrop");
  if (sidebar.classList.contains("open")) {
    closeSidebar();
  } else {
    sidebar.classList.add("open");
    backdrop.classList.add("show");
    document.body.style.overflow = "hidden";
  }
}
function closeSidebar() {
  document.getElementById("sidebar").classList.remove("open");
  document.getElementById("sidebarBackdrop").classList.remove("show");
  document.body.style.overflow = "";
}

// ── UTILS ──
function setDrawerLoading(on) {
  const btn = document.getElementById("saveBtn");
  if (btn) {
    btn.disabled = on;
    btn.textContent = on ? "Kaydediliyor…" : "Kaydet";
  }
}
function showToast(msg, type = "") {
  const wrap = document.getElementById("toastWrap");
  const t = document.createElement("div");
  t.className = "toast " + type;
  t.textContent = msg;
  wrap.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}
function esc(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
