require("dotenv").config();

const express = require("express");
const line = require("@line/bot-sdk");
const path = require("path");
const QRCode = require("qrcode");
const {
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
} = require("./db");
const { createPromptPayPayload } = require("./promptpay");
const { cartText, helpText, money, orderSummaryText, productsFlex } = require("./lineMessages");

const app = express();
const port = Number(process.env.PORT || 3000);
const shopName = process.env.SHOP_NAME || "ร้านของฉัน";

const lineConfig = {
  channelAccessToken: process.env.LINE_CHANNEL_ACCESS_TOKEN || "",
  channelSecret: process.env.LINE_CHANNEL_SECRET || ""
};
const client = new line.messagingApi.MessagingApiClient({
  channelAccessToken: lineConfig.channelAccessToken
});

app.use("/admin", express.static("public"));

app.get(["/admin", "/admin/"], (req, res) => {
  res.sendFile(path.join(__dirname, "..", "public", "admin.html"));
});

app.get("/", (req, res) => {
  res.redirect("/admin");
});

app.get("/health", (req, res) => {
  res.json({ ok: true, shopName });
});

app.post("/webhook", line.middleware(lineConfig), async (req, res) => {
  try {
    await Promise.all(req.body.events.map(handleEvent));
    res.status(200).end();
  } catch (error) {
    console.error("Webhook error:", error);
    res.status(200).end();
  }
});

app.use(express.json());

function requireAdmin(req, res, next) {
  const password = req.header("x-admin-password");
  if (!process.env.ADMIN_PASSWORD || password !== process.env.ADMIN_PASSWORD) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
}

app.get("/api/products", requireAdmin, async (req, res) => {
  res.json(await getProducts(true));
});

app.post("/api/products", requireAdmin, async (req, res) => {
  try {
    res.json(await upsertProduct(req.body));
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.post("/api/uploads/product-image", requireAdmin, express.raw({ type: "application/octet-stream", limit: "5mb" }), async (req, res) => {
  try {
    res.json(await uploadProductImage({
      buffer: req.body,
      mimetype: req.header("x-file-type")
    }));
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.get("/api/settings", requireAdmin, async (req, res) => {
  res.json(await getShopSettings());
});

app.post("/api/settings", requireAdmin, async (req, res) => {
  try {
    res.json(await updateShopSettings(req.body));
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.delete("/api/products/:id", requireAdmin, async (req, res) => {
  await removeProduct(req.params.id);
  res.json({ ok: true });
});

app.get("/api/orders", requireAdmin, async (req, res) => {
  res.json(await getOrders());
});

app.get("/api/reports/daily", requireAdmin, async (req, res) => {
  res.json(await getDailySales(req.query.date));
});

app.get("/api/qr", async (req, res) => {
  try {
    const amount = Number(req.query.amount || 0);
    const settings = await getShopSettings();
    const payload = createPromptPayPayload(settings.promptpayId || process.env.SHOP_PROMPTPAY_ID, amount);
    const png = await QRCode.toBuffer(payload, { type: "png", width: 720, margin: 2 });
    res.type("png").send(png);
  } catch (error) {
    res.status(400).send(error.message);
  }
});

async function handleEvent(event) {
  if (event.type === "follow") {
    return handleFollow(event);
  }
  if (event.type === "message" && event.message.type === "text") {
    return handleText(event);
  }
  if (event.type === "postback") {
    return handlePostback(event);
  }
  return null;
}

async function handleFollow(event) {
  const products = await getProducts();
  const settings = await getShopSettings();
  return client.replyMessage({
    replyToken: event.replyToken,
    messages: [{ type: "text", text: helpText(settings.shopName || shopName) }, productsFlex(products)]
  });
}

async function handleText(event) {
  const text = event.message.text.trim().toLowerCase();
  const userId = event.source.userId;

  if (["ดูสินค้า", "สินค้า", "เมนู", "menu", "shop"].includes(text)) {
    return client.replyMessage({
      replyToken: event.replyToken,
      messages: [productsFlex(await getProducts())]
    });
  }

  if (["วิธีสั่ง", "รายละเอียด", "help"].includes(text)) {
    const settings = await getShopSettings();
    return replyText(event.replyToken, helpText(settings.shopName || shopName));
  }

  if (["ตะกร้า", "cart"].includes(text)) {
    const cart = await getCart(userId);
    return replyText(event.replyToken, cartText(cart));
  }

  if (["ล้างตะกร้า", "clear"].includes(text)) {
    await clearCart(userId);
    return replyText(event.replyToken, "ล้างตะกร้าเรียบร้อยครับ");
  }

  if (["สั่งซื้อ", "checkout", "order"].includes(text)) {
    return checkout(event);
  }

  if (["รายงานวันนี้"].includes(text)) {
    const report = await getDailySales();
    return replyText(event.replyToken, `รายงานวันนี้\nออเดอร์ ${report.orderCount} รายการ\nยอดขาย ${money(report.revenue)}`);
  }

  const settings = await getShopSettings();
  return replyText(event.replyToken, helpText(settings.shopName || shopName));
}

async function handlePostback(event) {
  const params = new URLSearchParams(event.postback.data);
  const action = params.get("action");
  if (action !== "add") return null;

  const cart = await addToCart(event.source.userId, params.get("productId"));
  return replyText(event.replyToken, `${cartText(cart)}\n\nเพิ่มสินค้าแล้วครับ`);
}

async function checkout(event) {
  try {
    const profile = await safeGetProfile(event.source.userId);
    const order = await createOrder(event.source.userId, profile.displayName);
    const qrUrl = `${publicBaseUrl()}/api/qr?amount=${encodeURIComponent(order.total)}`;
    await notifyShop(order);
    return client.replyMessage({
      replyToken: event.replyToken,
      messages: [
        { type: "text", text: orderSummaryText(order) },
        {
          type: "image",
          originalContentUrl: qrUrl,
          previewImageUrl: qrUrl
        }
      ]
    });
  } catch (error) {
    const emptyMessage = "ตะกร้ายังว่างอยู่ครับ พิมพ์ “ดูสินค้า” เพื่อเลือกสินค้าได้เลย";
    return replyText(event.replyToken, error.message === "Cart is empty." ? emptyMessage : `ทำรายการไม่สำเร็จ: ${error.message}`);
  }
}

async function safeGetProfile(userId) {
  try {
    return await client.getProfile(userId);
  } catch {
    return { displayName: "LINE customer" };
  }
}

async function notifyShop(order) {
  const notifyUserId = process.env.SHOP_NOTIFY_USER_ID;
  if (!notifyUserId) return;

  const lines = order.items.map((item) => `${item.name} x${item.quantity}`);
  await client.pushMessage({
    to: notifyUserId,
    messages: [
      {
        type: "text",
        text: [`มีออเดอร์ใหม่ ${order.id}`, `ลูกค้า: ${order.displayName}`, ...lines, `ยอดรวม ${money(order.total)}`].join("\n")
      }
    ]
  });
}

function publicBaseUrl() {
  return String(process.env.BASE_URL || `http://localhost:${port}`).replace(/\/$/, "");
}

function replyText(replyToken, text) {
  return client.replyMessage({
    replyToken,
    messages: [{ type: "text", text }]
  });
}

app.listen(port, () => {
  console.log(`LINE Mini Order System is running on http://localhost:${port}`);
});
