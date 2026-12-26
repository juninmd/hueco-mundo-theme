#!/usr/bin/env node
// Testes dos próprios scripts: a porta do servidor de demonstração e o que o contraste diz quando falta uma cor.
import { spawn, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "./lib/static-server.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
let failed = 0;
const check = (name, ok, extra = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `  (${String(extra).trim().slice(0, 200)})`}`);
};

// ── servidor
const run = (PORT) => spawnSync(process.execPath, [join(root, "scripts/serve.mjs")], { env: { ...process.env, PORT }, encoding: "utf8", timeout: 5000 });
for (const bad of ["abc", "70000", "-1", "80.5"]) {
  const r = run(bad);
  check(`PORT=${bad} é recusada com uma frase`, r.status === 2 && r.stderr.trim() === `PORT inválida: ${bad}. Use um número de 0 a 65535.`, r.stderr || r.stdout);
}
const busy = await serve();
const taken = new URL(busy.url).port;
const r = run(taken);
check("porta em uso: diz qual e sugere outra", r.status === 1 && r.stderr.startsWith(`A porta ${taken} já está em uso.`) && !r.stderr.includes("at "), r.stderr);
await busy.close();
const free = spawn(process.execPath, [join(root, "scripts/serve.mjs")], { env: { ...process.env, PORT: "0" } });
const said = await new Promise((ok) => free.stdout.once("data", (d) => ok(String(d))));
free.kill();
check("PORT=0 escolhe uma porta livre", /127\.0\.0\.1:\d+/.test(said) && !said.includes(":8080"), said);

// ── contraste, numa cópia com uma cor trocada por vez
const dir = mkdtempSync(join(tmpdir(), "contrast-"));
for (const p of ["scripts/contrast.mjs", "theme/tokens.css", "vscode/theme/themes", "package.json"]) cpSync(join(root, p), join(dir, p), { recursive: true });
const TOKENS = "theme/tokens.css";
const VSCODE = "vscode/theme/themes/hueco-mundo-color-theme.json";
function contrast(file, from, to) {
  const before = readFileSync(join(dir, file), "utf8");
  const after = before.replace(from, to);
  if (from && after === before) throw new Error(`nada para trocar: ${from}`);
  writeFileSync(join(dir, file), after);
  const out = spawnSync(process.execPath, [join(dir, "scripts/contrast.mjs")], { encoding: "utf8" });
  writeFileSync(join(dir, file), before);
  return { code: out.status, text: out.stdout + out.stderr };
}
const cases = [
  ["o tema como está passa", TOKENS, "", "", 0, "pares passam"],
  ["bloco renomeado: diz o que não achou", TOKENS, /\.hueco-mundo \{/g, ".hm {", 1, "Não encontrei o bloco"],
  ["cor apagada do tema do VS Code: diz qual par ficou sem cor", VSCODE, '"terminal.ansiRed"', '"terminal.outra"', 1, "terminal Red  (cor do texto não definida)"],
  ["texto quase transparente é reprovado", VSCODE, /"editor.foreground": "#[0-9a-f]{6}"/i, '"editor.foreground": "#ede9e020"', 1, "editor.foreground"],
  ["cor curta (#fff) é lida", TOKENS, /(\.hueco-mundo \{[\s\S]*?--hm-on-cero:\s*)#ffffff/, "$1#fff", 0, "on-cero sobre cero  #fff"],
];
for (const [name, file, from, to, code, want] of cases) {
  const c = contrast(file, from, to);
  check(`contraste: ${name}`, c.code === code && c.text.includes(want), c.text.slice(-200));
}
rmSync(dir, { recursive: true, force: true });

console.log(failed ? `\n${failed} verificação(ões) falharam.` : "\nTudo certo.");
process.exit(failed ? 1 : 0);
