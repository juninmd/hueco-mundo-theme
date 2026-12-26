#!/usr/bin/env node
// Testes da ligação com o depurador, com um VS Code de mentira: a ordem dos avisos quando o adaptador demora a responder.
import Module, { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const listeners = {};
const on = (name) => (fn) => ((listeners[name] = fn), { dispose() {} });
const fakeVscode = {
  Uri: { file: (path) => ({ path }) },
  debug: {
    onDidStartDebugSession: on("start"),
    onDidTerminateDebugSession: on("end"),
    onDidChangeBreakpoints: on("breakpoints"),
    registerDebugAdapterTrackerFactory: (_type, factory) => ((listeners.factory = factory), { dispose() {} }),
  },
};
const load = Module._load;
Module._load = (request, ...rest) => (request === "vscode" ? fakeVscode : load(request, ...rest));
const { attachDebug } = require("../vscode/pet/lib/debug.js");

let failed = 0;
const check = (name, ok, extra) => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `  (veio ${extra})`}`);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Roda uma sessão em que a pilha leva 40 ms para chegar e devolve o que o pet ouviu. */
async function session(steps) {
  const heard = [];
  const debug = attachDebug({
    subs: [],
    cfg: () => ({ reactToDebug: true }),
    emit: (m) => heard.push(m.state + (m.located ? " na linha" : "")),
    onException: (where) => heard.push(`alvo linha ${where.line + 1}`),
  });
  const other = listeners.factory.createDebugAdapterTracker({ id: "outra" });
  const s = { id: "s", customRequest: async () => (await wait(40), { stackFrames: [{ line: 7, source: { path: "/a.js" } }] }) };
  const tracker = listeners.factory.createDebugAdapterTracker(s);
  const event = (name, body) => tracker.onDidSendMessage({ type: "event", event: name, body });
  listeners.start(s);
  await steps({ exception: () => event("stopped", { reason: "exception", threadId: 1 }), step: () => event("stopped", { reason: "step" }), go: () => event("continued"), ask: (command) => tracker.onWillReceiveMessage?.({ type: "request", command }), otherGo: () => other.onDidSendMessage({ type: "event", event: "continued" }), end: () => listeners.end(s) });
  await wait(60);
  return { heard: heard.join(" > "), state: debug.state };
}
const same = (name, got, heard, state) => check(name, got.heard === heard && got.state === state, `${got.heard} | ${got.state}`);

same("exceção parada: o pet sabe a linha e se assusta", await session(({ exception }) => exception()), "start > alvo linha 7 > exception na linha", "paused");
same("seguir antes de a pilha chegar cancela o susto", await session(async ({ exception, go }) => { exception(); await wait(10); go(); }), "start > continued", "running");
same("pedir para seguir basta, mesmo que o adaptador não avise", await session(async ({ exception, ask }) => { exception(); await wait(10); ask("continue"); }), "start", "paused");
same("olhar uma variável não cancela o susto", await session(async ({ exception, ask }) => { exception(); await wait(10); ask("variables"); }), "start > alvo linha 7 > exception na linha", "paused");
same("o fim da sessão também cancela", await session(async ({ exception, end }) => { exception(); await wait(10); end(); }), "start > end", null);
same("um passo depois da exceção não traz a exceção velha de volta", await session(async ({ exception, go, step }) => { exception(); go(); step(); }), "start > continued > step", "paused");
same("duas exceções seguidas: só a segunda avisa", await session(async ({ exception, go }) => { exception(); await wait(10); go(); exception(); }), "start > continued > alvo linha 7 > exception na linha", "paused");
same("outra sessão que segue não esconde a exceção desta", await session(async ({ exception, otherGo }) => { exception(); await wait(10); otherGo(); }), "start > continued > alvo linha 7 > exception na linha", "running");

console.log(failed ? `\n${failed} verificação(ões) falharam.` : "\nTudo certo.");
process.exit(failed ? 1 : 0);
