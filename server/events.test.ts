import assert from "node:assert/strict";
import { test } from "node:test";
import { eventTypes } from "../shared/live";
import { normalize, simulate } from "./events";

test("usa content do conector atual, aceita comment legado e ignora mensagens vazias", () => {
  assert.equal(normalize("chat", { content: "  Oi, tudo bem?  ", comment: "legado" })?.message, "Oi, tudo bem?");
  assert.equal(normalize("chat", { content: "", comment: "Oi!" })?.message, "Oi!");
  assert.equal(normalize("chat", { content: "   " }), null);
  assert.equal(normalize("chat", {}), null);
});

test("o simulador cria eventos identificados para os cinco botões", () => {
  for (const type of eventTypes) {
    const event = simulate(type);
    assert.equal(event.type, type);
    assert.equal(event.source, "simulator");
    assert.ok(event.message);
    assert.ok(Number.isFinite(Date.parse(event.receivedAt)));
    assert.notEqual(event.id, simulate(type).id);
  }
});

test("captura apenas o total de um combo finalizado", () => {
  const payload = {
    common: { msgId: "1234567890123456789" },
    user: { id: "1234567890123456788", uniqueId: "luna.gg" },
    gift: { name: "Rosa", type: 1, diamondCount: 2 },
    repeatCount: 3,
  };
  assert.equal(normalize("gift", { ...payload, repeatEnd: 0 }), null);
  const event = normalize("gift", { ...payload, repeatEnd: 1 });
  assert.equal(event?.diamonds, 6);
  assert.equal(event?.quantity, 3);
  assert.equal(event?.platformId, payload.common.msgId);
  assert.equal(event?.userId, payload.user.id);
});

test("curtidas usam apenas o incremento recebido e preservam valores ausentes", () => {
  assert.equal(normalize("like", { count: 25, total: "1000", user: { displayId: "luna.gg" } })?.quantity, 25);
  assert.equal(normalize("like", { total: "1000" })?.quantity, undefined);
  assert.equal(normalize("gift", { repeatCount: 2 })?.diamonds, undefined);
});
