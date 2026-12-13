import assert from "node:assert/strict";
import { test } from "node:test";
import { speechRecovery } from "./recovery";

test("cloud Gemini failures use the browser voice when server Windows is unavailable", () => {
  assert.deepEqual(speechRecovery(502, 60, false, true), { delay: 30, nextQuotaDelay: 60, fallback: "browser" });
  assert.equal(speechRecovery(0, 60, true, true).fallback, "windows");
  assert.equal(speechRecovery(503, 60, false, false).fallback, "retry");
});

test("quota failures back off up to fifteen minutes and temporary failures retry after thirty seconds", () => {
  let quota = 60;
  for (const expected of [60, 120, 240, 480, 900, 900]) {
    const result = speechRecovery(429, quota, false, false);
    assert.equal(result.delay, expected);
    assert.equal(result.fallback, "retry");
    quota = result.nextQuotaDelay;
  }
  assert.equal(speechRecovery(502, quota, false, false).delay, 30);
});
