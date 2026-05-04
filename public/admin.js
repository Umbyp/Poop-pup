const state = {
  password: localStorage.getItem("adminPassword") || "",
  products: [],
  orders: [],
  settings: null
};

const $ = (selector) => document.querySelector(selector);
const money = (amount) => `฿${Number(amount || 0).toLocaleString("th-TH")}`;

$("#password").value = state.password;
$("#reportDate").value = new Date().toISOString().slice(0, 10);
syncPreview();

$("#savePassword").addEventListener("click", () => {
  state.password = $("#password").value;
  localStorage.setItem("adminPassword", state.password);
  loadAll();
});

$("#saveSettings").addEventListener("click", saveSettings);
$("#resetForm").addEventListener("click", resetForm);
$("#refresh").addEventListener("click", loadAll);
$("#reportDate").addEventListener("change", loadReport);
$("#imageUrl").addEventListener("input", syncPreview);
$("#imageFile").addEventListener("change", uploadImage);

$("#productForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = {
    id: $("#productId").value || undefined,
    name: $("#name").value,
    description: $("#description").value,
    price: Number($("#price").value),
    imageUrl: $("#imageUrl").value,
    active: $("#active").checked
  };

  await api("/api/products", {
    method: "POST",
    body: JSON.stringify(payload)
  });
  resetForm();
  await loadAll();
});

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "content-type": "application/json",
      "x-admin-password": state.password,
      ...(options.headers || {})
    }
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || "Request failed");
  }
  return response.json();
}

async function uploadImage() {
  const file = $("#imageFile").files[0];
  if (!file) return;
  $("#uploadStatus").textContent = "กำลังอัปโหลดรูป...";

  const response = await fetch("/api/uploads/product-image", {
    method: "POST",
    headers: {
      "content-type": "application/octet-stream",
      "x-admin-password": state.password,
      "x-file-type": file.type
    },
    body: file
  });

  if (!response.ok) {
    $("#uploadStatus").textContent = "อัปโหลดไม่สำเร็จ";
    alert("อัปโหลดรูปไม่สำเร็จ ตรวจสอบรหัสหลังบ้านหรือ Supabase Storage");
    return;
  }

  const data = await response.json();
  $("#imageUrl").value = data.imageUrl;
  $("#uploadStatus").textContent = "อัปโหลดสำเร็จ";
  syncPreview();
}

async function loadAll() {
  try {
    const [products, orders, settings] = await Promise.all([api("/api/products"), api("/api/orders"), api("/api/settings")]);
    state.products = products;
    state.orders = orders;
    state.settings = settings;
    renderSettings();
    renderProducts();
    renderOrders(orders.slice(0, 12));
    await loadReport();
  } catch (error) {
    alert("เข้าสู่ระบบไม่สำเร็จ หรือตั้งค่า ADMIN_PASSWORD ยังไม่ถูกต้อง");
  }
}

async function saveSettings() {
  $("#settingsStatus").textContent = "กำลังบันทึก...";
  try {
    const settings = await api("/api/settings", {
      method: "POST",
      body: JSON.stringify({
        shopName: $("#shopName").value,
        promptpayId: $("#promptpayId").value
      })
    });
    state.settings = settings;
    renderSettings();
    $("#settingsStatus").textContent = "บันทึกแล้ว";
  } catch (error) {
    $("#settingsStatus").textContent = "บันทึกไม่สำเร็จ";
    alert(error.message);
  }
}

function renderSettings() {
  $("#shopName").value = state.settings?.shopName || "";
  $("#promptpayId").value = state.settings?.promptpayId || "";
  refreshPromptpayPreview();
}

function refreshPromptpayPreview() {
  $("#promptpayPreview").src = `/api/qr?amount=1&v=${Date.now()}`;
}

async function loadReport() {
  const report = await api(`/api/reports/daily?date=${$("#reportDate").value}`);
  $("#todayRevenue").textContent = money(report.revenue);
  $("#todayOrders").textContent = report.orderCount;
  renderOrders(report.orders.length ? report.orders : state.orders.slice(0, 12));
}

function renderProducts() {
  $("#productCount").textContent = state.products.length;
  const wrap = $("#products");
  wrap.innerHTML = "";
  const template = $("#productTemplate");

  state.products.forEach((product) => {
    const node = template.content.cloneNode(true);
    const article = node.querySelector(".productCard");
    article.querySelector("img").src = product.imageUrl || "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=900&q=80";
    article.querySelector("strong").textContent = product.name;
    article.querySelector("p").textContent = product.description || "ไม่มีรายละเอียด";
    article.querySelector("span").textContent = money(product.price);
    article.querySelector("small").textContent = product.active ? "เปิดขาย" : "ปิดขาย";
    article.querySelector("small").className = product.active ? "statusOn" : "statusOff";
    article.querySelector(".edit").addEventListener("click", () => editProduct(product));
    article.querySelector(".delete").addEventListener("click", async () => {
      if (!confirm(`ลบ ${product.name}?`)) return;
      await api(`/api/products/${product.id}`, { method: "DELETE" });
      await loadAll();
    });
    wrap.appendChild(node);
  });
}

function renderOrders(orders) {
  const wrap = $("#orders");
  wrap.innerHTML = "";
  if (!orders.length) {
    wrap.innerHTML = '<p class="empty">ยังไม่มีออเดอร์ในวันที่เลือก</p>';
    return;
  }

  orders.forEach((order) => {
    const article = document.createElement("article");
    article.className = "order";
    const items = order.items.map((item) => `${item.name} x${item.quantity}`).join(", ");
    article.innerHTML = `
      <div>
        <strong>${order.id}</strong>
        <p>${order.displayName || "LINE customer"} · ${items}</p>
        <small>${new Date(order.createdAt).toLocaleString("th-TH")}</small>
      </div>
      <span>${money(order.total)}</span>
    `;
    wrap.appendChild(article);
  });
}

function editProduct(product) {
  $("#productId").value = product.id;
  $("#name").value = product.name;
  $("#description").value = product.description || "";
  $("#price").value = product.price;
  $("#imageUrl").value = product.imageUrl || "";
  $("#active").checked = product.active !== false;
  $("#uploadStatus").textContent = "";
  syncPreview();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function resetForm() {
  $("#productForm").reset();
  $("#productId").value = "";
  $("#imageUrl").value = "";
  $("#active").checked = true;
  $("#uploadStatus").textContent = "";
  syncPreview();
}

function syncPreview() {
  const url = $("#imageUrl").value;
  $("#imagePreview").src = url || "";
  $("#imagePreview").hidden = !url;
  $("#previewEmpty").hidden = Boolean(url);
}

if (state.password) loadAll();
