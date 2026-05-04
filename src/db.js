const crypto = require("crypto");
const { createClient } = require("@supabase/supabase-js");

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false }
});
const imageBucket = process.env.SUPABASE_IMAGE_BUCKET || "product-images";

function uid(prefix) {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}

function toProduct(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description || "",
    price: Number(row.price),
    imageUrl: row.image_url || "",
    active: row.active
  };
}

function toOrder(row) {
  return {
    id: row.id,
    userId: row.user_id,
    displayName: row.display_name,
    total: Number(row.total),
    status: row.status,
    createdAt: row.created_at,
    items: (row.order_items || []).map((item) => ({
      productId: item.product_id,
      name: item.name,
      price: Number(item.price),
      quantity: item.quantity,
      subtotal: Number(item.subtotal)
    }))
  };
}

function throwIfError(error) {
  if (error) throw new Error(error.message);
}

function defaultShopSettings() {
  return {
    id: "main",
    shopName: process.env.SHOP_NAME || "ร้านของฉัน",
    promptpayId: process.env.SHOP_PROMPTPAY_ID || ""
  };
}

function toShopSettings(row) {
  return {
    id: row.id,
    shopName: row.shop_name,
    promptpayId: row.promptpay_id || ""
  };
}

async function getShopSettings() {
  const { data, error } = await supabase.from("shop_settings").select("*").eq("id", "main").maybeSingle();
  if (error) {
    console.warn("Shop settings table is not ready, using environment fallback:", error.message);
    return defaultShopSettings();
  }
  return data ? toShopSettings(data) : defaultShopSettings();
}

async function updateShopSettings(settings) {
  const next = {
    id: "main",
    shop_name: String(settings.shopName || "").trim() || "ร้านของฉัน",
    promptpay_id: String(settings.promptpayId || "").replace(/\D/g, "")
  };

  if (!next.promptpay_id) {
    throw new Error("PromptPay ID is required.");
  }

  const { data, error } = await supabase.from("shop_settings").upsert(next).select().single();
  throwIfError(error);
  return toShopSettings(data);
}

async function ensureImageBucket() {
  const { data, error } = await supabase.storage.listBuckets();
  throwIfError(error);
  const exists = data.some((bucket) => bucket.name === imageBucket);
  if (exists) return;

  const created = await supabase.storage.createBucket(imageBucket, {
    public: true,
    fileSizeLimit: 5 * 1024 * 1024,
    allowedMimeTypes: ["image/jpeg", "image/png", "image/webp", "image/gif"]
  });
  throwIfError(created.error);
}

async function uploadProductImage(file) {
  if (!file) throw new Error("Image file is required.");
  await ensureImageBucket();

  const extensionByMime = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif"
  };
  const extension = extensionByMime[file.mimetype];
  if (!extension) throw new Error("Only JPG, PNG, WEBP, and GIF images are supported.");

  const fileName = `products/${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${extension}`;
  const { error } = await supabase.storage.from(imageBucket).upload(fileName, file.buffer, {
    contentType: file.mimetype,
    upsert: false
  });
  throwIfError(error);

  const { data } = supabase.storage.from(imageBucket).getPublicUrl(fileName);
  return { imageUrl: data.publicUrl };
}

async function getProducts(includeInactive = false) {
  let query = supabase.from("products").select("*").order("created_at", { ascending: false });
  if (!includeInactive) query = query.eq("active", true);
  const { data, error } = await query;
  throwIfError(error);
  return data.map(toProduct);
}

async function upsertProduct(product) {
  const id = product.id || uid("prd");
  const next = {
    id,
    name: String(product.name || "").trim(),
    description: String(product.description || "").trim(),
    price: Number(product.price || 0),
    image_url: String(product.imageUrl || "").trim(),
    active: product.active !== false
  };

  if (!next.name || next.price <= 0) {
    throw new Error("Product name and price are required.");
  }

  const { data, error } = await supabase.from("products").upsert(next).select().single();
  throwIfError(error);
  return toProduct(data);
}

async function removeProduct(productId) {
  const { error } = await supabase.from("products").delete().eq("id", productId);
  throwIfError(error);
}

async function findOrCreateCart(userId) {
  const existing = await supabase.from("carts").select("id").eq("user_id", userId).maybeSingle();
  throwIfError(existing.error);
  if (existing.data) return existing.data;

  const created = await supabase.from("carts").insert({ user_id: userId }).select("id").single();
  throwIfError(created.error);
  return created.data;
}

async function getCart(userId) {
  const { data: cart, error: cartError } = await supabase.from("carts").select("id").eq("user_id", userId).maybeSingle();
  throwIfError(cartError);
  if (!cart) return { items: [], total: 0 };

  const { data, error } = await supabase
    .from("cart_items")
    .select("product_id, quantity, products(id, name, price)")
    .eq("cart_id", cart.id);
  throwIfError(error);

  const items = data
    .filter((item) => item.products)
    .map((item) => ({
      productId: item.product_id,
      name: item.products.name,
      price: Number(item.products.price),
      quantity: item.quantity,
      subtotal: Number(item.products.price) * item.quantity
    }));

  return {
    items,
    total: items.reduce((sum, item) => sum + item.subtotal, 0)
  };
}

async function addToCart(userId, productId) {
  const productResult = await supabase.from("products").select("id").eq("id", productId).eq("active", true).maybeSingle();
  throwIfError(productResult.error);
  if (!productResult.data) throw new Error("Product not found.");

  const cart = await findOrCreateCart(userId);
  const current = await supabase
    .from("cart_items")
    .select("quantity")
    .eq("cart_id", cart.id)
    .eq("product_id", productId)
    .maybeSingle();
  throwIfError(current.error);

  const quantity = (current.data?.quantity || 0) + 1;
  const { error } = await supabase.from("cart_items").upsert({
    cart_id: cart.id,
    product_id: productId,
    quantity
  });
  throwIfError(error);

  return getCart(userId);
}

async function clearCart(userId) {
  const { data: cart, error: cartError } = await supabase.from("carts").select("id").eq("user_id", userId).maybeSingle();
  throwIfError(cartError);
  if (!cart) return;

  const { error } = await supabase.from("cart_items").delete().eq("cart_id", cart.id);
  throwIfError(error);
}

async function createOrder(userId, displayName = "LINE customer") {
  const cart = await getCart(userId);
  if (cart.items.length === 0) throw new Error("Cart is empty.");

  const order = {
    id: uid("ord"),
    user_id: userId,
    display_name: displayName,
    total: cart.total,
    status: "pending_payment"
  };

  const { data: createdOrder, error: orderError } = await supabase.from("orders").insert(order).select("*").single();
  throwIfError(orderError);

  const orderItems = cart.items.map((item) => ({
    order_id: createdOrder.id,
    product_id: item.productId,
    name: item.name,
    price: item.price,
    quantity: item.quantity,
    subtotal: item.subtotal
  }));

  const { error: itemsError } = await supabase.from("order_items").insert(orderItems);
  throwIfError(itemsError);
  await clearCart(userId);

  return {
    id: createdOrder.id,
    userId,
    displayName,
    items: cart.items,
    total: cart.total,
    status: createdOrder.status,
    createdAt: createdOrder.created_at
  };
}

async function getOrders() {
  const { data, error } = await supabase
    .from("orders")
    .select("*, order_items(*)")
    .order("created_at", { ascending: false })
    .limit(100);
  throwIfError(error);
  return data.map(toOrder);
}

async function getDailySales(dateText = new Date().toISOString().slice(0, 10)) {
  const from = new Date(`${dateText}T00:00:00.000+07:00`).toISOString();
  const to = new Date(`${dateText}T23:59:59.999+07:00`).toISOString();
  const { data, error } = await supabase
    .from("orders")
    .select("*, order_items(*)")
    .gte("created_at", from)
    .lte("created_at", to)
    .order("created_at", { ascending: false });
  throwIfError(error);

  const orders = data.map(toOrder);
  return {
    date: dateText,
    orderCount: orders.length,
    revenue: orders.reduce((sum, order) => sum + order.total, 0),
    orders
  };
}

module.exports = {
  addToCart,
  clearCart,
  createOrder,
  getCart,
  getDailySales,
  getOrders,
  getProducts,
  getShopSettings,
  removeProduct,
  updateShopSettings,
  uploadProductImage,
  upsertProduct
};
