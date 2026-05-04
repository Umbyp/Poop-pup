function tlv(id, value) {
  const text = String(value);
  return `${id}${String(text.length).padStart(2, "0")}${text}`;
}

function crc16ccitt(payload) {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function normalizePromptPayTarget(id) {
  const digits = String(id || "").replace(/\D/g, "");
  if (digits.length === 10 && digits.startsWith("0")) {
    return {
      type: "01",
      value: `0066${digits.slice(1)}`
    };
  }
  if (digits.length === 13) {
    return {
      type: "02",
      value: digits
    };
  }
  throw new Error("SHOP_PROMPTPAY_ID must be a 10-digit phone number or 13-digit citizen/tax id.");
}

function createPromptPayPayload(promptPayId, amount) {
  const target = normalizePromptPayTarget(promptPayId);
  const merchantInfo = tlv("00", "A000000677010111") + tlv(target.type, target.value);
  const amountText = Number(amount || 0).toFixed(2);

  const payloadWithoutCrc =
    tlv("00", "01") +
    tlv("01", "12") +
    tlv("29", merchantInfo) +
    tlv("53", "764") +
    tlv("54", amountText) +
    tlv("58", "TH") +
    "6304";

  return `${payloadWithoutCrc}${crc16ccitt(payloadWithoutCrc)}`;
}

module.exports = { createPromptPayPayload };
