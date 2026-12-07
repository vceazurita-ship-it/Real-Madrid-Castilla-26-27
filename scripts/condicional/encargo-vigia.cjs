/**
 * EL ENCARGO «PROCESAR AHORA» DEL CONDICIONAL (07/12/2026).
 *
 * El botón de /condicional (components/condicional/ProcesarAhora.tsx →
 * /api/condicional/procesar) deja `pedidoEn` en el documento
 * `condicional:encargo`. Esto lo mira cada minuto desde el vigía (lo carga
 * scripts/opta-directo-vigia.cjs, que se recarga en cada pasada: entra sin
 * reiniciar el vigía) y lanza `scripts/condicional/al-dia.mjs` (con
 * `--rehacer` si se pidió). Al acabar deja hechoEn, ok y la línea RESUMEN.
 * Sólo se lee el sello (unos bytes) salvo que haya cambiado.
 */

const { execFile } = require("node:child_process");
const path = require("path");

const RAIZ = path.join(__dirname, "..", "..");
const CLAVE = "condicional:encargo";
const ESTADO = Symbol.for("rmcf.condicionalEncargo");

const ms = (v) => (v ? Date.parse(v) || 0 : 0);

async function escribe(supabase, cambio) {
  const { data } = await supabase.from("app_documents").select("data").eq("key", CLAVE).maybeSingle();
  const doc = { ...(data?.data ?? {}), ...cambio };
  await supabase.from("app_documents").upsert({ key: CLAVE, kind: "condicional", data: doc, updated_at: new Date().toISOString() }, { onConflict: "key" });
}

async function miraEncargoCondicional({ supabase, apunta }) {
  const yo = (globalThis[ESTADO] ??= { sello: null, enMarcha: false });
  if (yo.enMarcha) return;
  const { data: s } = await supabase.from("app_documents").select("updated_at").eq("key", CLAVE).maybeSingle();
  if (!s?.updated_at || s.updated_at === yo.sello) return;
  yo.sello = s.updated_at;
  const { data } = await supabase.from("app_documents").select("data").eq("key", CLAVE).maybeSingle();
  const e = data?.data ?? {};
  const pedido = ms(e.pedidoEn);
  if (!pedido || pedido <= ms(e.hechoEn) || pedido <= ms(e.empezadoEn)) return;

  yo.enMarcha = true;
  await escribe(supabase, { empezadoEn: new Date().toISOString() });
  apunta(`Condicional: «Procesar ahora» desde la app${e.rehacer ? " (rehacer)" : ""}…`);
  const args = [path.join(RAIZ, "scripts", "condicional", "al-dia.mjs")];
  if (e.rehacer) args.push("--rehacer");
  execFile(process.execPath, args, { cwd: RAIZ, timeout: 40 * 60_000, windowsHide: true, maxBuffer: 64 * 1024 * 1024 }, async (fallo, salida) => {
    const texto = String(salida ?? "");
    const dice = (texto.match(/^RESUMEN: (.*)$/m) || [])[1] || (fallo ? String(fallo.message ?? fallo).slice(0, 200) : "hecho");
    const ok = !fallo && !/fall[oó]|SIN CERTEZA|no se ha podido/i.test(dice);
    try {
      await escribe(supabase, { hechoEn: new Date().toISOString(), ok, resultado: dice.slice(0, 600) });
      /* Que la propia escritura no se tome por un pedido nuevo. */
      const { data: s2 } = await supabase.from("app_documents").select("updated_at").eq("key", CLAVE).maybeSingle();
      yo.sello = s2?.updated_at ?? yo.sello;
    } catch {
      /* se reintenta escribir en la próxima pasada no hace falta: el pedido ya quedó atrás */
    }
    yo.enMarcha = false;
    apunta(`Condicional: ${ok ? "hecho" : "FALLO"} · ${dice.slice(0, 200)}`);
  });
}

module.exports = { miraEncargoCondicional };
