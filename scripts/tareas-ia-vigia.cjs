/*
| EL VIGÍA DEL CREADOR DE TAREAS (24/12/2026).
|
| La pantalla /laboratorio/tareas-ia deja su id en `tareas-ia:cola` y espera
| que el PC del club lo recoja en segundos. El vigía (scripts/vigia.cjs)
| llama aquí cada 3 s:
|
| - Pregunta SÓLO `updated_at` de la cola (unos bytes: la regla del egress de
|   Supabase, ver egress-supabase) y baja la cola sólo si ha cambiado.
| - Por cada pedido nuevo lanza `scripts/tareas-ia-opus.mjs --id <id>` (como
|   mucho tres a la vez), que es quien se queda el pedido, llama a Opus y
|   escribe el resultado. Aquí sólo se lanza: si este módulo cambia, el vigía
|   lo vuelve a cargar solo (mira la fecha del fichero).
| - Cada minuto deja un latido en `tareas-ia:vigia`: la web sabe así si hay
|   alguien que atienda (si no, contesta Gemini al momento, sin esperar).
*/

const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const COLA = "tareas-ia:cola";
const LATIDO = "tareas-ia:vigia";
const A_LA_VEZ = 3;
const LATIDO_MS = 60_000;
/** Un pedido más viejo que esto ya lo ha contestado Gemini en la web. */
const CADUCA_MS = 10 * 60_000;

/* El estado vive fuera del módulo: el vigía lo recarga cuando cambia el fichero. */
const estado = (globalThis.__rmcfTareasIa ??= { sello: null, lanzados: new Map(), mirando: false, latidoEn: 0, pendientes: false });

function lanza(id, { RAIZ, apunta }) {
  const registro = path.join(RAIZ, ".cache", "tareas-ia");
  fs.mkdirSync(registro, { recursive: true });
  const salida = fs.createWriteStream(path.join(registro, "vigia.log"), { flags: "a" });
  salida.write(`\n=== ${new Date().toISOString()} · ${id}\n`);

  const hijo = spawn(process.execPath, [path.join(RAIZ, "scripts", "tareas-ia-opus.mjs"), "--id", id], { cwd: RAIZ, windowsHide: true, env: process.env, stdio: ["ignore", "pipe", "pipe"] });
  estado.lanzados.set(id, { en: Date.now(), vivo: true });
  let ultima = "";
  const recoge = (trozo) => {
    salida.write(trozo);
    const r = trozo.toString().match(/RESUMEN: (.+)/);
    if (r) ultima = r[1].trim();
  };
  hijo.stdout.on("data", recoge);
  hijo.stderr.on("data", recoge);
  hijo.on("close", (codigo) => {
    salida.end();
    estado.lanzados.set(id, { en: Date.now(), vivo: false });
    apunta(`Creador de tareas: ${ultima || `terminado (código ${codigo})`}`);
  });
  hijo.on("error", (e) => {
    estado.lanzados.set(id, { en: Date.now(), vivo: false });
    apunta(`Creador de tareas: no arranca (${e.message}).`);
  });
}

async function late(supabase) {
  if (Date.now() - estado.latidoEn < LATIDO_MS) return;
  estado.latidoEn = Date.now();
  const ahora = new Date().toISOString();
  await supabase.from("app_documents").upsert({ key: LATIDO, kind: "tareas-ia", data: { vistoEn: ahora, equipo: os.hostname() }, updated_at: ahora }, { onConflict: "key" });
}

async function miraTareasIa({ supabase, apunta, RAIZ }) {
  if (estado.mirando) return;
  estado.mirando = true;
  try {
    await late(supabase).catch(() => {});

    /* Lo lanzado hace más de una hora ya no hace falta recordarlo. */
    for (const [id, l] of estado.lanzados) if (!l.vivo && Date.now() - l.en > 3_600_000) estado.lanzados.delete(id);

    const { data: sello, error } = await supabase.from("app_documents").select("updated_at").eq("key", COLA).maybeSingle();
    if (error || !sello) return;
    if (sello.updated_at === estado.sello && !estado.pendientes) return;

    const { data: fila, error: e2 } = await supabase.from("app_documents").select("data, updated_at").eq("key", COLA).maybeSingle();
    if (e2 || !fila) return;
    estado.sello = fila.updated_at;

    const pedidos = Array.isArray(fila.data?.pedidos) ? fila.data.pedidos : [];
    const vivos = [...estado.lanzados.values()].filter((l) => l.vivo).length;
    let hueco = A_LA_VEZ - vivos;
    estado.pendientes = false;
    for (const p of pedidos) {
      const id = typeof p?.id === "string" ? p.id : "";
      if (!/^[a-z0-9-]{6,40}$/i.test(id) || estado.lanzados.has(id)) continue;
      if (Date.now() - Date.parse(p.pedidoEn ?? "") > CADUCA_MS) continue;
      if (hueco <= 0) {
        /* Queda alguno: se vuelve a mirar en la próxima pasada aunque la cola no cambie. */
        estado.pendientes = true;
        break;
      }
      hueco -= 1;
      apunta(`Creador de tareas: pedido ${id} (${p.accion ?? "proponer"}), se lanza Opus.`);
      lanza(id, { RAIZ, apunta });
    }
  } finally {
    estado.mirando = false;
  }
}

module.exports = { miraTareasIa };
