/**
 * «VOLVER A MONTAR» DEL LABORATORIO (29/11/2026): el encargo `clips-video`.
 *
 * Lo lanza el vigía (scripts/vigia.cjs) cuando el analista pulsa «Volver a
 * montar» en /laboratorio/jugadores-rival o en /laboratorio/clips-propios.
 * Monta lo editado a mano en las dos secciones, una detrás de otra:
 *   PASO 2/3  scripts/opta-clips-jugador.mjs --edicion   (jugadores rivales)
 *   PASO 3/3  scripts/opta-clips-castilla-edicion.mjs   (los nuestros)
 * Cada uno sólo hace lo pendiente (pedido después de su último montaje), así
 * que pedir dos veces no monta dos veces.
 *
 *   node scripts/clips-montaje.mjs [--ver] [--mide-lupa]
 *
 * Termina con «RESUMEN: …» y, para el aviso, «ENLACE: /laboratorio/…».
 * Códigos: 0 bien · 8 hacía falta Opta y no estaba (queda pendiente) · 1 fallo.
 */
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const extra = process.argv.slice(2).filter((a) => a === "--ver" || a === "--mide-lupa");

function corre(script, args) {
  return new Promise((ok) => {
    const p = spawn(process.execPath, [path.join(AQUI, script), ...args], { cwd: path.join(AQUI, ".."), windowsHide: true });
    let salida = "";
    const pasa = (d) => {
      salida += d;
      process.stdout.write(d);
    };
    p.stdout.on("data", pasa);
    p.stderr.on("data", pasa);
    p.on("close", (codigo) => ok({ codigo: codigo ?? 1, resumen: salida.match(/^RESUMEN: (.*)$/m)?.[1] ?? "" }));
  });
}

console.log("PASO: 1/3 · qué vídeos hay que montar");
console.log("PASO: 2/3 · jugadores rivales");
const rival = await corre("opta-clips-jugador.mjs", ["--edicion", ...extra]);
console.log("PASO: 3/3 · clips de los nuestros");
const nuestros = await corre("opta-clips-castilla-edicion.mjs", extra);

const nada = (r) => /^ningún vídeo/.test(r.resumen);
const codigos = [rival.codigo, nuestros.codigo];
const codigo = codigos.includes(1) ? 1 : codigos.includes(8) ? 8 : 0;
const partes = [rival, nuestros].filter((r) => !nada(r)).map((r) => r.resumen).filter(Boolean);
if (!nada(rival)) console.log("ENLACE: /laboratorio/jugadores-rival");
else if (!nada(nuestros)) console.log("ENLACE: /laboratorio/clips-propios");
console.log(`RESUMEN: ${partes.join(" · ") || "no había nada pendiente de montar"}`);
process.exitCode = codigo;
