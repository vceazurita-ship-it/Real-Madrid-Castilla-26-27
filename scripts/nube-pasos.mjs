/**
 * QUÉ HA HECHO YA LA NUBE ESTA NOCHE (25/12/2026).
 *
 * El analista: «que todo lo que sea autónomo sin el PC mejor». Parte de la
 * jornada nocturna (lo que sólo necesita Opta, la base o la web pública) corre
 * en GitHub (.github/workflows/jornada-nocturna.yml) y apunta cada paso en el
 * documento `nube:jornada-nocturna`:
 *
 *   { dia: "AAAA-MM-DD" (Madrid), pasos: { <paso>: "ok" | "fallo" },
 *     donde: { <paso>: "nube" | "pc" }, en: { <paso>: ISO } }
 *
 * El ordenador del club (scripts/jornada-nocturna.cmd) pregunta antes de cada
 * uno de esos pasos y sólo lo hace si hoy no está «ok»; si lo hace él, también
 * lo apunta, y la nube ya no lo repite si llega tarde (GitHub retrasa los cron
 * horas a veces).
 *
 *   node scripts/nube-pasos.mjs hecho <paso>                 0 = ya está hoy · 1 = hay que hacerlo (siempre 1 con NUBE_FORZAR=1)
 *   node scripts/nube-pasos.mjs apunta <paso> ok|fallo [nube|pc]
 *   node scripts/nube-pasos.mjs resumen                      lo de hoy, una línea por paso
 *   node scripts/nube-pasos.mjs sello <clave> ok|fallo       sello del día en nube:<clave>
 *   node scripts/nube-pasos.mjs clips-local                  0 = los clips de Opta tocan en este PC · 1 = no
 *
 * `clips-local`: los clips de los nuestros los hace la nube (opta-clips.yml,
 * que deja el sello `nube:opta-clips`). Este PC sólo entra si la nube no ha
 * pasado bien hoy o si el último partido salió «sin marcador» en Opta
 * (`sinReloj`), que se corta del vídeo de Hudl y eso sólo puede hacerse aquí.
 *
 * Si la base no contesta, «hecho» y «clips-local» dicen que hay que hacerlo:
 * mejor repetir algo que dejarlo sin hacer.
 */
import { guardaDoc, leeDocs } from "./docs-base.mjs";

const CLAVE = "nube:jornada-nocturna";
const hoy = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
const [orden, a, b, c] = process.argv.slice(2);

function sal(codigo, texto) {
  if (texto) console.log(texto);
  process.exitCode = codigo;
  setTimeout(() => process.exit(codigo), 1500).unref();
}

async function lee(claves) {
  try {
    return await leeDocs(claves);
  } catch (e) {
    console.log(`  (nube-pasos: la base no contesta: ${String(e?.message ?? e).slice(0, 120)})`);
    return null;
  }
}

const delDia = (doc) => (doc && doc.dia === hoy ? doc : { dia: hoy, pasos: {}, donde: {}, en: {} });

try {
  if (orden === "hecho" && a && process.env.NUBE_FORZAR === "1") {
    /* jornada-nocturna.cmd --forzar o un encargo de Ajustes: se rehace aunque ya esté. */
    sal(1);
  } else if (orden === "hecho" && a) {
    const docs = await lee([CLAVE]);
    const doc = delDia(docs?.[CLAVE]);

    if (doc.pasos?.[a] === "ok") sal(0, `${a}: ya hecho hoy (${doc.donde?.[a] ?? "?"}, ${String(doc.en?.[a] ?? "").slice(11, 16)} UTC); se salta`);
    else sal(1);
  } else if (orden === "apunta" && a && /^(ok|fallo)$/.test(b ?? "")) {
    const docs = await lee([CLAVE]);
    const doc = delDia(docs?.[CLAVE]);

    doc.pasos = { ...doc.pasos, [a]: b };
    doc.donde = { ...doc.donde, [a]: c || (process.env.GITHUB_ACTIONS === "true" ? "nube" : "pc") };
    doc.en = { ...doc.en, [a]: new Date().toISOString() };
    await guardaDoc(CLAVE, "nube", doc);
    sal(0);
  } else if (orden === "resumen") {
    const docs = await lee([CLAVE]);
    const doc = delDia(docs?.[CLAVE]);
    const filas = Object.entries(doc.pasos ?? {});

    sal(0, filas.length ? filas.map(([p, e]) => `${p}: ${e} (${doc.donde?.[p] ?? "?"})`).join("\n") : `nada apuntado hoy (${hoy})`);
  } else if (orden === "sello" && a && /^(ok|fallo)$/.test(b ?? "")) {
    /*
    | 29/12/2026 (revisión de procesos): la nube pasa cada 2 h y un «fallo»
    | tardío pisaba el «ok» de la mañana, y el PC rehacía los clips ya hechos.
    | Un fallo no borra un ok de menos de 14 h: se apunta aparte.
    */
    const ahora = new Date().toISOString();
    const previo = b === "fallo" ? (await lee([`nube:${a}`]))?.[`nube:${a}`] : null;
    if (previo?.estado === "ok" && Date.now() - (Date.parse(previo.en ?? "") || 0) < 14 * 3_600_000) {
      await guardaDoc(`nube:${a}`, "nube", { ...previo, ultimoFallo: ahora });
      sal(0, `sello: se queda el ok de ${previo.en} (fallo apuntado aparte)`);
    } else {
      await guardaDoc(`nube:${a}`, "nube", { dia: hoy, estado: b, en: ahora });
      sal(0);
    }
  } else if (orden === "clips-local") {
    const docs = await lee(["nube:opta-clips", "opta:clips-castilla"]);
    const sello = docs?.["nube:opta-clips"];

    /* 29/12/2026: vale un «ok» de menos de 14 h, no sólo de hoy: la nube
       empieza a las 07:20 y la pasada de las 06:00 del PC los repetía siempre. */
    const reciente = sello && Date.now() - (Date.parse(sello.en ?? "") || 0) < 14 * 3_600_000;

    if (!docs || !sello || !(sello.dia === hoy || reciente) || sello.estado !== "ok") {
      sal(0, `Clips de Opta: la nube no ha pasado bien hoy (${sello ? `${sello.dia} ${sello.estado}` : "sin sello"}): se hacen aquí`);
    } else {
      const partidos = Object.values(docs["opta:clips-castilla"]?.partidos ?? {});
      const ultimo = partidos.sort((x, y) => String(y.fecha ?? "").localeCompare(String(x.fecha ?? "")))[0];

      if (ultimo?.sinReloj) sal(0, `Clips de Opta: vs ${ultimo.rival} sin marcador en Opta: se cortan de Hudl aquí`);
      else sal(1, `Clips de Opta: hechos en la nube (${String(sello.en).slice(11, 16)} UTC)${ultimo ? `; último partido vs ${ultimo.rival}` : ""}; aquí no se repiten`);
    }
  } else {
    sal(2, "uso: nube-pasos.mjs hecho <paso> | apunta <paso> ok|fallo [nube|pc] | resumen | sello <clave> ok|fallo | clips-local");
  }
} catch (e) {
  /* «apunta» o «sello» sin base: no para la pasada. */
  sal(orden === "hecho" ? 1 : 0, `  (nube-pasos: ${String(e?.message ?? e).slice(0, 160)})`);
}
