// Leitor mínimo de ZIP (sem dependências): devolve { nome: Buffer } dos arquivos pedidos.
import { inflateRawSync } from "node:zlib";

export function lerZip(buf, querNome = () => true) {
  let fim = buf.length - 22;
  while (fim >= 0 && buf.readUInt32LE(fim) !== 0x06054b50) fim--;
  if (fim < 0) throw new Error("ZIP inválido");
  const total = buf.readUInt16LE(fim + 10);
  let p = buf.readUInt32LE(fim + 16);
  const saida = {};
  for (let i = 0; i < total; i++) {
    const metodo = buf.readUInt16LE(p + 10);
    const tamanho = buf.readUInt32LE(p + 20);
    const nNome = buf.readUInt16LE(p + 28);
    const nExtra = buf.readUInt16LE(p + 30);
    const nComent = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const nome = buf.toString("latin1", p + 46, p + 46 + nNome);
    if (querNome(nome)) {
      const ini = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const dados = buf.subarray(ini, ini + tamanho);
      saida[nome] = metodo === 0 ? dados : inflateRawSync(dados);
    }
    p += 46 + nNome + nExtra + nComent;
  }
  return saida;
}
