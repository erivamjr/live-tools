import assert from "node:assert/strict";
import { test } from "node:test";
import { simulate } from "../../server/events";
import { announce, defaults, followText, speechText } from "./filters";

test("personaliza boas-vindas sem misturar com o formato ou filtros do chat", () => {
  const follow = { ...simulate("follow"), user: "$& {nome}" };
  const settings = { ...defaults, readUser: true, maxLength: 30, blockedWords: "lenda", followAnnouncement: "Bem-vindo, {usuario}! {nome}" };
  assert.equal(speechText(follow, settings), "Bem-vindo, $& {nome}! $& {nome}");
  assert.equal(speechText(follow, { ...settings, followEnabled: false }), null);
  assert.equal(speechText(follow, { ...settings, blockedUsers: follow.user }), null);
  assert.equal(followText("Ana", " "), defaults.followAnnouncement.replace("{usuario}", "Ana"));
  assert.equal(followText("Ana", "Bem-vinda à tropa!"), "Bem-vinda à tropa!");
  assert.equal(followText("Ana", "a".repeat(700)).length, 650);
});

test("personaliza a frase e usa o padrão quando fica vazia", () => {
  const chat = simulate("chat");
  assert.equal(speechText(chat, { ...defaults, readUser: true, announcement: "{nome} fala" }), `${chat.user} fala: ${chat.message}`);
  assert.equal(announce("Fulano", "Oi", "  "), "Fulano disse: Oi");
  assert.equal(announce("$&", "Oi", "De {nome} para o chat"), "De $& para o chat: Oi");
  assert.equal(announce("Fulano", "Oi", "{mensagem}. Quem falou foi {nome}!"), "Oi. Quem falou foi Fulano!");
  assert.equal(announce("Fulano", "{nome}", "{mensagem}"), "{nome}");
});

test("lê apenas chat e inclui o nome quando solicitado", () => {
  assert.equal(speechText(simulate("gift"), defaults), null);
  const message = simulate("chat");
  assert.equal(speechText(message, defaults), message.message);
  assert.equal(speechText(message, { ...defaults, readUser: true }), `${message.user} disse: ${message.message}`);
});

test("ignora links, mensagens sem texto e mensagens longas", () => {
  const chat = simulate("chat");
  assert.equal(speechText({ ...chat, message: "veja exemplo.com" }, defaults), null);
  assert.equal(speechText({ ...chat, message: "veja exemplo.com" }, { ...defaults, blockLinks: false }), "veja exemplo.com");
  assert.equal(speechText({ ...chat, message: "🎮" }, defaults), null);
  assert.equal(speechText({ ...chat, message: "a".repeat(181) }, defaults), null);
});

test("bloqueia termos sem distinguir acentos e usuários com ou sem arroba", () => {
  const chat = simulate("chat");
  assert.equal(speechText(chat, { ...defaults, blockedWords: "spam, VITORIA" }), null);
  assert.equal(speechText(chat, { ...defaults, blockedUsers: "@PIXEL_RAFA" }), null);
  assert.equal(speechText(chat, { ...defaults, blockedUsers: "@pixel" }), chat.message);
});
