import assert from "node:assert/strict";
import { test } from "node:test";
import { getClientIp } from "./request";

const ipOf = (headers: Record<string, string>) => getClientIp(new Request("http://localhost/", { headers }));

test("the visitor's IP is the one nginx saw", () => {
  assert.equal(ipOf({ "x-real-ip": "203.0.113.7", "x-forwarded-for": "203.0.113.7" }), "203.0.113.7");
});

test("a faked X-Forwarded-For changes nothing", () => {
  assert.equal(ipOf({ "x-real-ip": "203.0.113.7", "x-forwarded-for": "1.2.3.4, 203.0.113.7" }), "203.0.113.7");
  assert.equal(ipOf({ "x-forwarded-for": "1.2.3.4" }), "unknown");
});

test("without nginx (local work) every visitor counts as one", () => {
  assert.equal(ipOf({}), "unknown");
});
