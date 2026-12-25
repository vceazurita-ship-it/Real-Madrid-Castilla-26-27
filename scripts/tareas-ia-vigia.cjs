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
|
| CADA CUÁNTO SE MIRA (25/12/2026). Mirar la cola cada 3 s todo el día eran
| 28.800 consultas diarias para un botón que se usa unos minutos. Ahora:
|   - RÁPIDO (cada 3 s) mientras la pantalla está abierta —su GET de cada
|     minuto deja `tareas-ia:pagina` con la hora, y se mira su `updated_at`
|     en la misma consulta que la cola—, durante 15 min tras cada pedido y
|     mientras haya un Opus en marcha o pedidos esperando hueco.
|   - LENTO (cada 30 s) el resto del tiempo.
|   Así el respaldo de Gemini (la web espera 20 s a que el PC lo recoja) sigue
|   valiendo: con la pantalla abierta se mira cada 3 s. Mientras la web
|   publicada no deje esa señal (no existe `tareas-ia:pagina`), se sigue
|   mirando cada 3 s, como antes.
|   El vigía llama aquí cada 3 s; el ritmo lo decide este módulo.
*/

const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const COLA = "tareas-ia:cola";
const LATIDO = "tareas-ia:vigia";
/** La pantalla abierta (la deja el GET de app/api/laboratorio/tareas-ia cada minuto). */
const PAGINA = "tareas-ia:pagina";
const RAPIDO_MS = 3_000;
const LENTO_MS = 30_000;
/** Tras un pedido, se mira rápido este rato (el «cambiar» va detrás del «proponer»). */
const RAPIDO_TRAS_PEDIDO_MS = 15 * 60_000;
/** La pantalla avisa cada minuto: si en dos y medio no ha dicho nada, está cerrada. */
const PAGINA_VIVA_MS = 150_000;
const A_LA_VEZ = 3;
const LATIDO_MS = 60_000;
/** Un pedido más viejo que esto ya lo ha contestado Gemini en la web. */
const CADUCA_MS = 10 * 60_000;

/* El estado vive fuera del módulo: el vigía lo recarga cuando cambia el fichero. */
const estado = (globalThis.__rmcfTareasIa ??= { sello: null, lanzados: new Map(), mirando: false, latidoEn: 0, pendientes: false });
/* Lo nuevo del 25/12/2026, también si el estado viene de una versión anterior del módulo. */
estado.proximaEn ??= 0;
estado.pedidoEn ??= 0;
estado.rapido ??= true;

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

/** ¿Hay un Opus en marcha? (el vigía no recarga el módulo mientras tanto) */
const opusEnMarcha = () => [...estado.lanzados.values()].some((l) => l.vivo);
const ocupado = () => estado.mirando || opusEnMarcha();

/** Cada cuánto toca mirar ahora mismo. */
function ritmo(paginaEn) {
  const ahora = Date.now();
  const rapido =
    paginaEn === null /* la web publicada aún no deja la señal: como antes */ ||
    ahora - paginaEn < PAGINA_VIVA_MS ||
    ahora - estado.pedidoEn < RAPIDO_TRAS_PEDIDO_MS ||
    estado.pendientes ||
    opusEnMarcha();
  return rapido ? RAPIDO_MS : LENTO_MS;
}

async function miraTareasIa({ supabase, apunta, RAIZ }) {
  if (estado.mirando) return;
  /* El latido va aparte del ritmo: la web cuenta con él cada minuto. */
  if (Date.now() < estado.proximaEn) {
    if (Date.now() - estado.latidoEn >= LATIDO_MS) await late(supabase).catch(() => {});
    return;
  }
  estado.mirando = true;
  try {
    await late(supabase).catch(() => {});

    /* Lo lanzado hace más de una hora ya no hace falta recordarlo. */
    for (const [id, l] of estado.lanzados) if (!l.vivo && Date.now() - l.en > 3_600_000) estado.lanzados.delete(id);

    /* Una consulta para los dos sellos (unos bytes). */
    const { data: sellos, error } = await supabase.from("app_documents").select("key, updated_at").in("key", [COLA, PAGINA]);
    if (error) {
      estado.proximaEn = Date.now() + RAPIDO_MS;
      return;
    }
    const sello = (sellos ?? []).find((x) => x.key === COLA) ?? null;
    const pagina = (sellos ?? []).find((x) => x.key === PAGINA);
    const paginaEn = pagina ? Date.parse(pagina.updated_at) || 0 : null;

    const antes = estado.rapido;
    estado.proximaEn = Date.now() + ritmo(paginaEn);
    estado.rapido = estado.proximaEn - Date.now() <= RAPIDO_MS;
    if (antes !== estado.rapido) apunta(`Creador de tareas: ${estado.rapido ? "pantalla abierta o pedido reciente, se mira cada 3 s" : "nadie en la pantalla, se mira cada 30 s"}.`);

    if (!sello) return;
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
      estado.pedidoEn = Date.now();
      estado.proximaEn = Date.now() + RAPIDO_MS;
      estado.rapido = true;
      apunta(`Creador de tareas: pedido ${id} (${p.accion ?? "proponer"}), se lanza Opus.`);
      lanza(id, { RAIZ, apunta });
    }
  } finally {
    estado.mirando = false;
  }
}

module.exports = { miraTareasIa, ocupado };
