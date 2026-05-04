function money(amount) {
  return `฿${Number(amount || 0).toLocaleString("th-TH")}`;
}

function productBubble(product) {
  return {
    type: "bubble",
    size: "kilo",
    hero: {
      type: "image",
      url: product.imageUrl || "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=900&q=80",
      size: "full",
      aspectRatio: "4:3",
      aspectMode: "cover"
    },
    body: {
      type: "box",
      layout: "vertical",
      spacing: "sm",
      contents: [
        { type: "text", text: product.name, weight: "bold", size: "lg", wrap: true },
        { type: "text", text: product.description || "สินค้าพร้อมสั่ง", color: "#667085", size: "sm", wrap: true },
        { type: "text", text: money(product.price), weight: "bold", size: "xl", color: "#0F766E" }
      ]
    },
    footer: {
      type: "box",
      layout: "vertical",
      spacing: "sm",
      contents: [
        {
          type: "button",
          style: "primary",
          color: "#0F766E",
          action: {
            type: "postback",
            label: "เพิ่มลงตะกร้า",
            data: `action=add&productId=${product.id}`,
            displayText: `เพิ่ม ${product.name}`
          }
        }
      ]
    }
  };
}

function productsFlex(products) {
  if (products.length === 0) {
    return { type: "text", text: "ตอนนี้ยังไม่มีสินค้าในร้านนะครับ" };
  }
  return {
    type: "flex",
    altText: "รายการสินค้า",
    contents: {
      type: "carousel",
      contents: products.slice(0, 10).map(productBubble)
    }
  };
}

function cartText(cart) {
  if (cart.items.length === 0) {
    return "ตะกร้ายังว่างอยู่ครับ พิมพ์ “ดูสินค้า” เพื่อเลือกสินค้าได้เลย";
  }
  const lines = cart.items.map((item) => `- ${item.name} x${item.quantity} = ${money(item.subtotal)}`);
  return ["ตะกร้าของคุณ", ...lines, `รวมทั้งหมด ${money(cart.total)}`, "", "พิมพ์ “สั่งซื้อ” เพื่อรับสรุปบิลและ QR PromptPay"].join("\n");
}

function orderSummaryText(order) {
  const lines = order.items.map((item) => `- ${item.name} x${item.quantity} = ${money(item.subtotal)}`);
  return [`บิลคำสั่งซื้อ ${order.id}`, ...lines, `รวมชำระ ${money(order.total)}`, "", "สแกน QR PromptPay ในข้อความถัดไป แล้วส่งสลิปกลับมาในแชทนี้ได้เลยครับ"].join("\n");
}

function helpText(shopName) {
  return [
    `ยินดีต้อนรับสู่ ${shopName}`,
    "",
    "พิมพ์หรือกดคำสั่งเหล่านี้ได้เลย:",
    "- ดูสินค้า / เมนู",
    "- ตะกร้า",
    "- สั่งซื้อ",
    "- ล้างตะกร้า",
    "",
    "หลังเลือกสินค้าแล้ว กด “เพิ่มลงตะกร้า” จากการ์ดสินค้าได้ทันทีครับ"
  ].join("\n");
}

module.exports = { cartText, helpText, money, orderSummaryText, productsFlex };
