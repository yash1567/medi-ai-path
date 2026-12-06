import { parseAndValidateQRPayload } from "../src/lib/navigation/qr-resolver.ts";

console.log("=== Testing QR Anchor Resolver ===");

// 1. Direct codes
const t1 = parseAndValidateQRPayload("G-ATR-014");
console.log("Direct G-ATR-014:", t1.valid, t1.location?.location, t1.location?.floor);

const t2 = parseAndValidateQRPayload("1-COR-108");
console.log("Direct 1-COR-108:", t2.valid, t2.location?.location, t2.location?.floor);

const t3 = parseAndValidateQRPayload("B1-IMG-001");
console.log("Direct B1-IMG-001:", t3.valid, t3.location?.location, t3.location?.floor);

// 2. URLs
const t4 = parseAndValidateQRPayload("https://medinav.ai?anchor=G-ATR-014");
console.log("URL param anchor:", t4.valid, t4.location?.location);

const t5 = parseAndValidateQRPayload("https://medinav.ai/scan?code=1-COR-108");
console.log("URL param code:", t5.valid, t5.location?.location);

const t6 = parseAndValidateQRPayload("https://medinav.ai/anchors/B1-IMG-001");
console.log("URL path anchor:", t6.valid, t6.location?.location);

// 3. JSON
const t7 = parseAndValidateQRPayload('{"anchorId":"G-ATR-014"}');
console.log("JSON payload:", t7.valid, t7.location?.location);

// 4. Invalid
const t8 = parseAndValidateQRPayload("UNKNOWN-999");
console.log("Unknown anchor:", t8.valid, t8.error);

const t9 = parseAndValidateQRPayload("https://google.com");
console.log("Invalid URL:", t9.valid, t9.error);

const t10 = parseAndValidateQRPayload("");
console.log("Empty string:", t10.valid, t10.error);

