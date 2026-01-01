// token.js
import crypto from "crypto";

const SECRET = process.env.LINK_SECRET;

// Base64URL helpers
function base64urlEncode(buffer) {
  return buffer
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64urlDecode(str) {
  const pad = 4 - (str.length % 4);
  const padded = str + (pad < 4 ? "=".repeat(pad) : "");
  return Buffer.from(
    padded.replace(/-/g, "+").replace(/_/g, "/"),
    "base64"
  );
}

/**
 * Create a signed token from arbitrary JSON-serializable data.
 */
export function createToken(data) {
  if (!SECRET) {
    throw new Error("LINK_SECRET is not set");
  }

  const payloadJson = JSON.stringify(data);
  const payload = base64urlEncode(Buffer.from(payloadJson, "utf8"));

  const signature = crypto
    .createHmac("sha256", SECRET)
    .update(payload)
    .digest();

  const sigEncoded = base64urlEncode(signature);

  return `${payload}.${sigEncoded}`;
}

/**
 * Verify and decode token. Returns parsed data or null if invalid.
 */
export function verifyAndDecodeToken(token) {
  if (!SECRET) {
    throw new Error("LINK_SECRET is not set");
  }

  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [payload, sig] = parts;

  const expectedSig = crypto
    .createHmac("sha256", SECRET)
    .update(payload)
    .digest();

  const expectedSigEncoded = base64urlEncode(expectedSig);

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSigEncoded);

  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const jsonStr = base64urlDecode(payload).toString("utf8");
    const data = JSON.parse(jsonStr);
    return data;
  } catch {
    return null;
  }
}
