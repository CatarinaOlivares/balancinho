// Servidor local simples para ver o site: npm run servir
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = fileURLToPath(new URL("../site/", import.meta.url));
const tipos = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };
const porta = process.env.PORT ?? 4173;
createServer((req, res) => {
  const p = join(raiz, normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)));
  const arq = p.endsWith("\\") || p.endsWith("/") ? join(p, "index.html") : p;
  if (!arq.startsWith(raiz) || !existsSync(arq) || !statSync(arq).isFile()) return res.writeHead(404).end("Não encontrado");
  res.writeHead(200, { "Content-Type": `${tipos[extname(arq)] ?? "application/octet-stream"}; charset=utf-8` });
  createReadStream(arq).pipe(res);
}).listen(porta, "127.0.0.1", () => console.log(`http://localhost:${porta}`));
