import { createHmac, timingSafeEqual } from "node:crypto";

export const cloud = process.env.RENDER === "true";
const password = process.env.APP_PASSWORD ?? "";
export const protectedAccess = cloud || Boolean(password);

function equal(value: unknown, expected: string) {
  if (typeof value !== "string" || !expected) return false;
  const left = Buffer.from(value);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export const adminAccess = (token: unknown) => !protectedAccess || equal(token, password);
export const overlayKey = () => password ? createHmac("sha256", password).update("erlmatador-overlay-v1").digest("hex") : "";
export const overlayAccess = (token: unknown) => !protectedAccess || equal(token, overlayKey());
