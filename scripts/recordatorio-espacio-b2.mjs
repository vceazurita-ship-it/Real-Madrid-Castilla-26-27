/*
| RECORDATORIO DIARIO DEL ESPACIO DE BACKBLAZE (03/12/2026).
|
| El analista: «déjalo pendiente y revisamos qué hacer con el espacio;
| insísteme cada día hasta que lo resolvamos». Cada mañana mide el bucket y
| manda un correo con lo que ocupa y la propuesta pendiente. Lo lanza la tarea
| de Windows «RMCF recordatorio espacio B2»; cuando se decida, se borra la
| tarea (schtasks /Delete /TN "RMCF recordatorio espacio B2" /F) y este fichero.
*/
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { entorno } = require("./supabase-local.cjs");
for (const [k, v] of Object.entries(entorno() ?? {})) process.env[k] ??= v;
const b2 = require("./b2.cjs");

const PARA = "v.ceazurita@gmail.com";
let medida = "no se ha podido medir hoy";
try {
  const usado = await b2.ocupacion({ fresca: true });
  medida = `${(usado / 1e9).toFixed(2).replace(".", ",")} GB de 10 GB (las subidas se paran solas en 9 GB)`;
} catch (e) {
  medida = `no se ha podido medir hoy (${e.message})`;
}

const texto = [
  `Pendiente: decidir qué hacemos con el espacio de Backblaze. Hoy ocupa ${medida}.`,
  "Cada jugador se guarda dos veces: los clips sueltos y el vídeo completo, que son los mismos clips seguidos. Cada partido nuevo suma ~1 GB.",
  "Propuesta: 1) no guardar el vídeo completo: en la página se ven los clips seguidos y, para descargarlo, el ordenador del club lo monta en 1-2 min y se borra a las 48 h (ahorra la mitad de los clips, ~1,2 GB hoy). 2) Tope propio de 3 GB para los clips: si un partido nuevo no cabe, se borra antes el más viejo. 3) Como último recurso, bajar un poco la calidad (-25 %).",
  "Contesta en Claude Code qué hacemos y quito este recordatorio.",
].join("\n");

const r = spawnSync(process.execPath, ["scripts/aviso-correo.mjs", PARA, "Pendiente: espacio de Backblaze", texto], { stdio: "inherit" });
process.exit(r.status ?? 1);
