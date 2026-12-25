#!/usr/bin/env node
// Abre a página de demonstração em http://127.0.0.1:8080 (PORT muda a porta; PORT=0 escolhe uma livre).
import { serve } from "./lib/static-server.mjs";

const raw = process.env.PORT || "8080";
const port = Number(raw);
if (!/^\d+$/.test(raw) || port > 65535) {
  console.error(`PORT inválida: ${raw}. Use um número de 0 a 65535.`);
  process.exit(2);
}
try {
  const { url } = await serve({ port });
  console.log(`Hueco Mundo em ${url}  (Ctrl+C para sair)`);
} catch (e) {
  if (e.code !== "EADDRINUSE") throw e;
  console.error(`A porta ${port} já está em uso. Tente PORT=${port + 1} npm run serve, ou PORT=0 para uma livre.`);
  process.exit(1);
}
