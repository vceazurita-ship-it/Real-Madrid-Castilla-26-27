/**
 * ¿Deja leer BeSoccer? (24/12/2026)
 *
 *   node scripts/besoccer-abierto.cjs     0 = abierto · 3 = antirrobots · 4 = no contesta
 *
 * Desde el 02/12/2026 BeSoccer contesta 200 con una página «Client Challenge»
 * (antirrobots con JavaScript): el código HTTP no basta para saber si se puede
 * leer. La pasada de la noche (jornada-nocturna.cmd) lo pregunta una vez y, si
 * está cerrado, se salta los pasos que sólo viven de BeSoccer (informe con
 * BeSoccer, nuestra plantilla, cotejo de plantillas) y usa los de Opta, sin
 * marcarlos como fallo. Si BeSoccer vuelve, todo vuelve solo a su camino.
 */
const { execFileSync } = require("node:child_process");

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

let html = "";

try {
  html = execFileSync("curl", ["-s", "--compressed", "--max-time", "30", "-H", `User-Agent: ${UA}`, "-H", "Accept: text/html,application/xhtml+xml", "-H", "Accept-Language: es-ES,es;q=0.9", "https://es.besoccer.com/equipo/plantilla/rm-castilla"], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
} catch {
  html = "";
}

if (!html) {
  console.log("BeSoccer: no contesta");
  process.exit(4);
}

if (/<title>Client Challenge<\/title>/i.test(html) || !html.includes('class="row-body"')) {
  console.log("BeSoccer: página antirrobots (sigue cerrado): sus pasos los cubre Opta");
  process.exit(3);
}

console.log("BeSoccer: abierto");
process.exit(0);
