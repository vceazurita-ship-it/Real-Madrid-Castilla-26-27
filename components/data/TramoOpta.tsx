"use client";

/**
 * EL PARTIDO DE OPTA POR TRAMOS, PIEZAS COMPARTIDAS (07/12/2026).
 *
 * Lo que usan «El partido» (`PanelPostPartido`) y «Nuestro equipo → Partido en
 * el campo» (`PanelCampograma`, con Wyscout) para el minuto a minuto:
 *
 *  - `useConDirecto`: el último partido sale ya del directo de Opta aunque la
 *    descarga de la temporada aún no lo traiga.
 *  - `useDocDirecto`: `opta:directo:<partido>`, una sola bajada.
 *  - `useTramo`: el tramo DESDE → HASTA, con ?desde= y ?min= (o ?hasta=) en la
 *    dirección; otro partido vuelve al partido completo.
 *  - `useDatosDelTramo`: las filas de Opta cortadas en el tramo (diferido).
 *  - `TramoOptaDelPartido`: el deslizador y el campo de Opta de un partido de
 *    Wyscout, casado con Opta como en «El partido» (`emparejaPartidos`).
 *
 * Las cuentas, en `lib/data-analisis/minuto-a-minuto.ts`.
 */

import { useCallback, useDeferredValue, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Timer } from "lucide-react";

import { CampoOpta } from "@/components/data/CampoOpta";
import { MinutoPartido, nombreTramo, tramoEnFrase, type Tramo } from "@/components/data/MinutoPartido";
import { nombreDe } from "@/app/opta/_piezas/eventos";
import { useOpta, type DatosOpta } from "@/app/opta/_piezas/useOpta";
import { BASE_TRAMO, filasDelTramo, marcadorEntre, minutajeDe, normalizaTramo, type Minutaje } from "@/lib/data-analisis/minuto-a-minuto";
import type { FilaPartido } from "@/lib/data-analisis/leer";
import { CASTILLA_OPTA, DOCS_OPTA, aObjetos, traeOpta, type TablaOpta } from "@/lib/opta";
import { chipInk } from "@/lib/theme";
import { NOMBRE_CASTILLA } from "@/lib/opta-analisis";
import { nombreCorto } from "@/lib/partido-frases";
import { emparejaPartidos } from "@/lib/post-partido";
import { relojDeT, type DocPartido } from "@/lib/sala/modelo";
import { useVideoPartes, type SegmentoTramo, type VideoPartes } from "@/components/data/VideoTramo";

/*
| OPTA DEL ÚLTIMO PARTIDO, SIN ESPERAR A LA DESCARGA (07/12/2026).
|
| El analista: «todo lo de Opta del último partido nuestro debería aparecer
| ya». Los documentos de la temporada (opta:partidos…) se bajan la mañana
| siguiente (o el lunes); el directo (opta:directo:<partido>) lo tiene en cuanto
| acaba, con las mismas claves de equipo y la mitad de las cifras. Si un
| partido del Castilla acabado está en el directo y no en la temporada, sus
| dos filas (equipo × partido) se añaden con lo que traiga: el cara a cara, el
| marcador y las claves salen ya; lo que no trae (remates, acción a acción) no
| se pinta hasta la descarga. Cuando la temporada lo trae, manda la temporada.
*/
export function useConDirecto(datos: DatosOpta | null): DatosOpta | null {
  const [extra, setExtra] = useState<Record<string, unknown>[]>([]);
  const ultimaTemporada = useMemo(() => {
    let u = "";
    for (const f of datos?.partidos ?? []) if (f.teamId === CASTILLA_OPTA && String(f.fecha ?? "") > u) u = String(f.fecha ?? "");
    return u.slice(0, 10);
  }, [datos]);
  useEffect(() => {
    if (!datos || !ultimaTemporada) return;
    let vivo = true;
    void (async () => {
      const archivo = await traeOpta<{ partidos?: { partido: string; fecha: string; equipos?: string[]; estado?: string }[] }>("opta:directo:archivo");
      const nuevos = (archivo?.partidos ?? [])
        .filter((p) => (p.equipos ?? []).includes(NOMBRE_CASTILLA_DIRECTO) && /played|full/i.test(String(p.estado ?? "")) && String(p.fecha).slice(0, 10) > ultimaTemporada)
        .slice(0, 3);
      const filas: Record<string, unknown>[] = [];
      for (const p of nuevos) {
        const doc = await traeOpta<{ fecha?: string; equipos?: TablaOpta }>(DOCS_OPTA.directo(p.partido));
        const dos = aObjetos(doc?.equipos);
        if (dos.length !== 2) continue;
        const fecha = String(doc?.fecha ?? p.fecha);
        dos.forEach((f, i) => {
          const o = dos[1 - i];
          const contra = (k: string) => (typeof o[k] === "number" ? o[k] : null);
          filas.push({ ...f, fecha, deDirecto: true, GA: contra("Goal"), ExpGAg: contra("ExpG"), ShotsAg: contra("Shot"), SOGAg: contra("SOG") });
        });
      }
      if (vivo) setExtra(filas);
    })();
    return () => {
      vivo = false;
    };
  }, [datos, ultimaTemporada]);
  return useMemo(() => {
    if (!datos || !extra.length) return datos;
    const ya = new Set(datos.partidos.map((f) => String(f.partido ?? "")));
    const nuevas = extra.filter((f) => !ya.has(String(f.partido ?? "")));
    return nuevas.length ? { ...datos, partidos: [...datos.partidos, ...(nuevas as DatosOpta["partidos"])] } : datos;
  }, [datos, extra]);
}

const NOMBRE_CASTILLA_DIRECTO = "Real Madrid II";

export type DocDirecto = { eventos?: TablaOpta; equipos?: TablaOpta } & Record<string, unknown>;

/*
| EL DIRECTO DEL PARTIDO, UNA SOLA BAJADA (07/12/2026): lo leen el relieve y el
| deslizador de minuto. `undefined` mientras llega (o si es de otro partido),
| null si no está. `recargar` lo vuelve a pedir (el relieve, tras pedirlo a Opta).
*/
export function useDocDirecto(partido: string | null): { doc: DocDirecto | null | undefined; recargar: () => void } {
  const [leido, setLeido] = useState<{ clave: string; vuelta: number; doc: DocDirecto | null } | null>(null);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    if (!partido) return;
    let vivo = true;
    void traeOpta<DocDirecto>(DOCS_OPTA.directo(partido)).then((d) => {
      if (vivo) setLeido({ clave: partido, vuelta, doc: d });
    });
    return () => {
      vivo = false;
    };
  }, [partido, vuelta]);
  const recargar = useCallback(() => setVuelta((n) => n + 1), []);
  return { doc: partido && leido?.clave === partido ? leido.doc : undefined, recargar };
}

/* El tramo de la dirección (?desde= y ?min=, o ?hasta=): «desde|hasta», se lee sin suscripción (lo que se mueve después lo lleva el estado). */
const suscribeUrl = () => () => {};
const leeTramoDeUrl = () => {
  const q = new URLSearchParams(window.location.search);
  return `${q.get("desde") ?? ""}|${q.get("min") ?? q.get("hasta") ?? ""}`;
};
const sinTramo = () => "|";
export function escribeTramoEnUrl(desde: number | null, hasta: number | null) {
  const url = new URL(window.location.href);
  url.searchParams.delete("hasta");
  if (desde == null) url.searchParams.delete("desde");
  else url.searchParams.set("desde", String(desde));
  if (hasta == null) url.searchParams.delete("min");
  else url.searchParams.set("min", String(hasta));
  window.history.replaceState(window.history.state, "", url.toString());
}

/**
 * EL TRAMO ELEGIDO: lo de la dirección (?desde=, ?min= o ?hasta=) hasta que se
 * mueve algo; lo movido manda. Al pasar a otro partido, el partido completo.
 * null es el partido completo.
 */
export function useTramo(clave: string | null, minutaje: Minutaje | null): { tramo: Tramo | null; alTramo: (t: Tramo) => void } {
  const deUrl = useSyncExternalStore(suscribeUrl, leeTramoDeUrl, sinTramo);
  const [movido, setMovido] = useState<{ clave: string; tramo: Tramo | null } | null>(null);
  /* Otro partido (no la primera carga): vuelve al partido completo. Ajuste en el render, como pide React, sin efecto. */
  const [visto, setVisto] = useState(clave);
  if (visto !== clave) {
    setVisto(clave);
    if (visto && clave) setMovido({ clave, tramo: null });
  }
  let desdeCrudo: number | null = null;
  let hastaCrudo: number | null = null;
  let hay = false;
  if (movido) {
    if (movido.clave === clave && movido.tramo) {
      hay = true;
      desdeCrudo = movido.tramo.desde;
      hastaCrudo = movido.tramo.hasta;
    }
  } else if (deUrl !== "|") {
    const [d, h] = deUrl.split("|");
    hay = true;
    desdeCrudo = d === "" ? null : Number(d);
    hastaCrudo = h === "" ? null : Number(h);
  }
  const tramo = useMemo(() => {
    if (!minutaje || !hay) return null;
    const t = normalizaTramo(minutaje, desdeCrudo, hastaCrudo);
    return t.completo ? null : { desde: t.desde, hasta: t.hasta };
  }, [minutaje, hay, desdeCrudo, hastaCrudo]);
  const alTramo = useCallback(
    (t: Tramo) => {
      if (!clave || !minutaje) return;
      const n = normalizaTramo(minutaje, t.desde, t.hasta);
      setMovido({ clave, tramo: n.completo ? null : { desde: n.desde, hasta: n.hasta } });
      escribeTramoEnUrl(n.completo || n.desde <= 0 ? null : n.desde, n.completo || n.hasta >= minutaje.fin ? null : n.hasta);
    },
    [clave, minutaje],
  );
  return { tramo, alTramo };
}

/**
 * Las filas de Opta con el partido cortado en el tramo (las del partido, sólo
 * esos minutos; las de los otros, la media en proporción). Diferido para que
 * arrastrar no se trabe. Sin tramo, los datos tal cual.
 */
export function useDatosDelTramo(datos: DatosOpta | null, partido: string | null, minutaje: Minutaje | null, tramo: Tramo | null) {
  const tramoDiferido = useDeferredValue(tramo);
  const datosTramo = useMemo(
    () => (datos && partido && minutaje && tramoDiferido ? { ...datos, partidos: filasDelTramo(datos.partidos, partido, minutaje, tramoDiferido.desde, tramoDiferido.hasta) } : datos),
    [datos, partido, minutaje, tramoDiferido],
  );
  return { datosTramo, tramoDiferido };
}

/** El nombre corto de cada lado para la cabecera del deslizador («Castilla», «Jaén»). */
export function nombresDelMinutaje(m: Minutaje): { L: string; V: string } {
  return {
    L: m.p.nuestro === "L" ? "Castilla" : nombreCorto(m.p.local.nombre),
    V: m.p.nuestro === "V" ? "Castilla" : nombreCorto(m.p.visitante.nombre),
  };
}

/** El marcador del campo de Opta, el nuestro primero: el del tramo o, sin tramo, el del partido. */
export function marcadorDelCampo(m: Minutaje | null, tramo: Tramo | null, gf: number | null, gc: number | null): string | undefined {
  if (m && tramo) {
    const g = marcadorEntre(m, tramo.desde, tramo.hasta);
    const nos = m.p.nuestro ?? "L";
    return `${g[nos]}-${g[nos === "L" ? "V" : "L"]}`;
  }
  return gf != null && gc != null ? `${gf}-${gc}` : undefined;
}

/*
| LA LECTURA DEL TRAMO EN UNA FRASE (07/12/2026, jueces): en el sitio del
| párrafo de método, «Del 60′ al 75′: 31 % de balón; 3 remates nuestros y 2
| suyos; xG 0,10-0,06». Sale de las filas del partido ya cortadas en el tramo
| (las mismas del cara a cara y del campo). Lo que no tiene dato no se nombra.
*/
export type LecturaTramo = { texto: string; tendencia: boolean; remates: number | null };

export function lecturaDelTramo(datos: DatosOpta | null, partido: string, m: Minutaje, tramo: Tramo | null): LecturaTramo | undefined {
  if (!datos || !tramo) return undefined;
  const filas = datos.partidos.filter((f) => String(f.partido ?? "") === partido);
  const nos = filas.find((f) => f.teamId === CASTILLA_OPTA);
  const ellos = filas.find((f) => f.teamId !== CASTILLA_OPTA);
  if (!nos || !ellos) return undefined;
  const num = (f: Record<string, unknown>, k: string) => (typeof f[k] === "number" && Number.isFinite(f[k]) ? (f[k] as number) : null);
  const coma = (v: number) => v.toFixed(2).replace(".", ",");
  const trozos: string[] = [];
  const pos = num(nos, "Poss%");
  if (pos != null) trozos.push(`${Math.round(pos <= 1 ? pos * 100 : pos)} % de balón`);
  const r1 = num(nos, "ShtIncBl");
  const r2 = num(ellos, "ShtIncBl");
  if (r1 != null && r2 != null) trozos.push(`${r1} ${r1 === 1 ? "remate nuestro" : "remates nuestros"} y ${r2} ${r2 === 1 ? "suyo" : "suyos"}`);
  const x1 = num(nos, "ExpG");
  const x2 = num(ellos, "ExpG");
  if (x1 != null && x2 != null) trozos.push(`xG ${coma(x1)}-${coma(x2)}`);
  if (!trozos.length) return undefined;
  /* 07/12/2026 (2.ª ronda, análisis): con pocos remates entre los dos, la frase también es «tendencia». */
  const remates = r1 != null && r2 != null ? r1 + r2 : null;
  return { texto: `${nombreTramo(m, tramo.desde, tramo.hasta)}: ${trozos.join("; ")}.`, tendencia: remates != null && remates < BASE_TRAMO, remates };
}

/*
| VER ESTOS MINUTOS EN VÍDEO (07/12/2026, jueces, 2.ª ronda). Ni Coding ni el
| enlace de Hudl aceptan un minuto en la dirección; Opta ProVision sí: su Event
| Log se abre filtrado por reloj y parte, con el vídeo de la primera fila
| abierto, y cada fila lleva el suyo (el mismo formato que «▶ Vídeo en Opta»
| de cada evento, lib/opta-video.ts, probado en el Chrome del club el
| 16/11/2026, pero con el reloj DESDE → HASTA del tramo). Hace falta la sesión
| de Opta abierta en ese navegador.
*/
const SITIO_OPTA = "https://realmadrid.opta.trumediasports.com";

export type EnlaceOpta = { etiqueta: string; url: string };

/* Dónde empieza el reloj de Opta en cada parte (la 2.ª, en el 45:00). */
const ARRANQUE_PARTE: Record<number, number> = { 1: 0, 2: 45, 3: 90, 4: 105 };
const minutoLegible = (reloj: number, parte: number) => {
  const fin = { 1: 45, 2: 90, 3: 105, 4: 120 }[parte] ?? 90;
  return reloj > fin + 0.01 ? `${fin}+${Math.ceil(reloj - fin - 0.01)}′` : `${Math.floor(reloj)}′`;
};

/*
| 09/12/2026 (el analista: «el enlace a Opta del minuto a minuto, que funcione
| bien moviendo el principio o el final o ambos; que se vea en Opta ese
| fragmento»). El Event Log de Opta sólo admite UN rango de reloj para todas
| las partes: con un tramo que cruza el descanso (del 40′ de la 1.ª al 52′ de
| la 2.ª), un solo enlace perdía el añadido de la 1.ª o los primeros minutos
| de la 2.ª. Ahora, un enlace exacto por parte; dentro de una parte, uno.
| Comprobado en el Chrome de Opta del club (J15, del 60′ al final: abre en el
| 60:20 de la 2.ª con el vídeo de cada acción).
*/
export function urlsTramoEnOpta(m: Minutaje, tramo: Tramo | null, partidoOpta: string, fecha: string): EnlaceOpta[] {
  if (!tramo || !partidoOpta || !/^\d{4}-\d{2}-\d{2}/.test(fecha)) return [];
  const d = relojDeT(m.p, tramo.desde);
  const alFinal = tramo.hasta >= m.fin;
  const h = alFinal ? { reloj: 200, parte: relojDeT(m.p, m.fin).parte } : relojDeT(m.p, tramo.hasta);
  const json = (v: unknown) => encodeURIComponent(JSON.stringify(v));
  const e = { clonePbpTable: "tableGameEventLog", selectedRowIndex: 0, selectedTab: "panelEventQuery", videos: { panelName: "panelEventQuery" } };
  const pc = { sgeipp: "touches", ske: "no" };
  const t = { orderBy: { 0: { orderCols: "event.gameEventIndex", sortOrder: "ASC" } }, customReport: { selectedReportName: "Event Log", selectedReportId: 223 } };
  const url = (parte: number, desde: number, hasta: number) => {
    const f = { fsocgc: [Math.max(0, desde).toFixed(3), hasta.toFixed(3)], sper: [String(parte)] };
    return `${SITIO_OPTA}/soccer/match-event-log-in-possession/partido/${fecha.slice(0, 10)}/${encodeURIComponent(partidoOpta)}?e=${json(e)}&f=${json(f)}&pc=${json(pc)}&t=${json(t)}`;
  };
  if (d.parte === h.parte) return [{ etiqueta: "Ver estos minutos en vídeo (Opta)", url: url(d.parte, d.reloj, h.reloj) }];
  const out: EnlaceOpta[] = [];
  for (let k = d.parte; k <= h.parte; k++) {
    if (!m.p.eventos.some((x) => x.parte === k)) continue;
    const desde = k === d.parte ? d.reloj : (ARRANQUE_PARTE[k] ?? 0);
    const hasta = k === h.parte ? h.reloj : 200;
    const tramoTxt = k === d.parte ? `desde el ${minutoLegible(desde, k)}` : k === h.parte ? (alFinal ? "entera" : `hasta el ${minutoLegible(hasta, k)}`) : "entera";
    out.push({ etiqueta: `Vídeo en Opta · ${k}.ª parte, ${tramoTxt}`, url: url(k, desde, hasta) });
  }
  return out;
}

/**
 * Los trozos de vídeo seguido del tramo (09/12/2026): uno por parte, en
 * segundos dentro del vídeo de esa parte (`opta:video-partes`, que empieza en
 * el 0:00 o el 45:00). Si falta el vídeo de alguna de sus partes, ninguno.
 */
export function segmentosTramo(m: Minutaje, tramo: Tramo | null, partidoOpta: string, doc: VideoPartes | null): SegmentoTramo[] {
  const partes = doc?.partidos?.[partidoOpta]?.partes;
  if (!tramo || !partes) return [];
  const d = relojDeT(m.p, tramo.desde);
  const alFinal = tramo.hasta >= m.fin;
  const h = alFinal ? { reloj: Infinity, parte: relojDeT(m.p, m.fin).parte } : relojDeT(m.p, tramo.hasta);
  const out: SegmentoTramo[] = [];
  for (let k = d.parte; k <= h.parte; k++) {
    const v = partes[String(k)];
    if (!v?.url) return [];
    const inicio = k === d.parte ? d.reloj * 60 - v.desde : 0;
    /* Una parte que no es la última del tramo acaba en su pitido (su último evento de Opta), no al final del vídeo: sin descanso entre medias. */
    const pitido = Math.max(-Infinity, ...m.p.eventos.filter((e) => e.parte === k).map((e) => e.reloj));
    const fin = k === h.parte && Number.isFinite(h.reloj) ? h.reloj * 60 - v.desde + 2 : Number.isFinite(pitido) ? pitido * 60 - v.desde + 5 : v.duracion;
    out.push({ parte: k, url: v.url, inicio: Math.max(0, inicio - 3), fin: Math.min(v.duracion, fin), caduca: v.caduca, etiqueta: `${k}.ª parte` });
  }
  return out;
}

/** El primer enlace del tramo (compatibilidad con quien quiere uno solo). */
export function urlTramoEnOpta(m: Minutaje, tramo: Tramo | null, partidoOpta: string, fecha: string): string | null {
  return urlsTramoEnOpta(m, tramo, partidoOpta, fecha)[0]?.url ?? null;
}

/** «Opta · tramo del 60′ al 75′» o «Opta · partido completo»: la fuente y el tramo en el título del bloque. */
export function rotuloOptaTramo(m: Minutaje, tramo: Tramo | null): string {
  if (!tramo) return "Opta · partido completo";
  const n = nombreTramo(m, tramo.desde, tramo.hasta);
  return `Opta · tramo ${n.charAt(0).toLowerCase()}${n.slice(1)}`;
}

/**
 * LA ETIQUETA «PARTIDO ENTERO» (07/12/2026, jueces): con un tramo elegido, en
 * todo lo que sigue siendo del partido entero (las claves, la lectura de
 * arriba, los remates del rival por zonas, el 3D), para que no se lea como
 * del tramo.
 */
export function SelloPartidoEntero({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 align-middle text-[10.5px] font-semibold uppercase tracking-[0.12em] ${className}`}
      style={{ color: chipInk("#E3A008"), background: "#E3A00822", border: "1px solid #E3A00855" }}
      title="Esto no sigue al tramo elegido: es del partido entero"
    >
      Partido entero
    </span>
  );
}

/** La etiqueta del tramo («Del 60′ al 75′», «1.ª parte»), en oro: lo que sí sigue al tramo elegido (07/12/2026, 2.ª ronda). */
export function SelloTramo({ texto, className = "" }: { texto: string; className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 align-middle text-[10.5px] font-semibold uppercase tracking-[0.12em] ${className}`}
      style={{ color: chipInk("#C8A96B"), background: "#C8A96B22", border: "1px solid #C8A96B66" }}
      title="Sigue al tramo elegido arriba"
    >
      {texto}
    </span>
  );
}

/** «Wyscout: partido completo (no da minutos); lo de Opta, del 60′ al 75′.» */
export function AvisoWyscoutTramo({ m, tramo, className = "" }: { m: Minutaje; tramo: Tramo; className?: string }) {
  return (
    <p className={`flex min-w-0 items-start gap-1.5 rounded-lg border border-amber-400/25 bg-amber-400/[0.06] px-3 py-1.5 text-[12px] leading-snug text-amber-200/90 ${className}`} role="note">
      <Timer size={13} className="mt-0.5 shrink-0 text-amber-300" aria-hidden />
      <span className="min-w-0">Wyscout: partido completo (no da minutos); lo de Opta, {tramoEnFrase(m, tramo.desde, tramo.hasta)}.</span>
    </p>
  );
}

/*
| NUESTRO EQUIPO → PARTIDO EN EL CAMPO, CON UN PARTIDO ELEGIDO (07/12/2026, el
| analista: el minuto a minuto también aquí). Wyscout no da minutos: encima del
| campograma de Wyscout, el deslizador de tramo y el campo de Opta de ese mismo
| partido, casado Wyscout↔Opta como en «El partido». Con el partido completo, el
| campo de Opta con sus cifras oficiales; con un tramo, sólo esos minutos, y una
| línea dice que lo de Wyscout es del partido entero. Si Opta no tiene el
| partido (o el directo aún no trae su evento a evento), no sale nada.
*/
export function TramoOptaDelPartido({
  partido,
  wyscout,
  temporada,
  momento,
}: {
  partido: FilaPartido;
  wyscout: FilaPartido[];
  temporada: string;
  /** 07/12/2026 (2.ª ronda): el «Con balón / Sin balón» del bloque de arriba manda también aquí. */
  momento?: "con" | "sin";
}) {
  const { datos: datosTemporada } = useOpta();
  const datos = useConDirecto(datosTemporada);
  const videoPartes = useVideoPartes();
  const post = useMemo(() => {
    if (!datos) return null;
    const lista = emparejaPartidos(datos.partidos, datos.equipos, wyscout, temporada);
    return lista.find((p) => p.opta && p.wyscout && p.wyscout.fecha === partido.fecha && p.wyscout.rival === partido.rival) ?? null;
  }, [datos, wyscout, temporada, partido.fecha, partido.rival]);
  const clave = post?.clave ?? null;
  const directo = useDocDirecto(clave);
  const minutaje = useMemo(() => minutajeDe(directo.doc as DocPartido | null | undefined), [directo.doc]);
  const { tramo, alTramo } = useTramo(clave, minutaje);
  const { datosTramo, tramoDiferido } = useDatosDelTramo(datos, clave, minutaje, tramo);
  if (!datosTramo || !post?.opta || !clave || !minutaje) return null;
  const rival = nombreDe(post.opta.rivalId, post.opta.rival);
  return (
    <section className="mt-5 min-w-0 rounded-2xl border border-white/10 bg-white/[0.02] p-4 sm:p-5" aria-label="El partido en Opta, por tramos">
      {/* 07/12/2026 (jueces): la línea del post, encima de los dos campos (este de Opta y el de Wyscout de abajo). */}
      <p className="mb-3 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[12px] leading-snug text-white/75" role="note">
        <b className="font-semibold text-white">Opta y Wyscout cuentan distinto: no se mezclan las cifras.</b> Este campo es de Opta y se compara con nuestra media en Opta; el de abajo, de Wyscout, con la nuestra en Wyscout. Por eso posesión, xG o pases no coinciden.
      </p>
      {/* 07/12/2026 (jueces, análisis): la fuente y el tramo, en el título. */}
      <h3 className="text-[12px] font-semibold uppercase tracking-[0.18em] text-white/60">{rotuloOptaTramo(minutaje, tramo)}</h3>
      <p className="mt-1 text-[13px] leading-snug text-white/70">
        Wyscout da sólo el partido entero; Opta, evento a evento. Elige un tramo y el campo de Opta de este partido ({NOMBRE_CASTILLA} - {rival}) cuenta sólo esos minutos.
      </p>
      <MinutoPartido
        m={minutaje}
        desde={tramo?.desde ?? 0}
        hasta={tramo?.hasta ?? minutaje.fin}
        alCambiar={alTramo}
        nombres={nombresDelMinutaje(minutaje)}
        lectura={lecturaDelTramo(datosTramo, clave, minutaje, tramoDiferido)}
        videos={urlsTramoEnOpta(minutaje, tramo, clave, post.fecha)}
        seguido={segmentosTramo(minutaje, tramo, clave, videoPartes)}
      />
      <div className="mx-auto mt-3 min-w-0 max-w-3xl">
        <CampoOpta
          datos={datosTramo}
          partido={clave}
          rival={rival}
          marcador={marcadorDelCampo(minutaje, tramoDiferido, post.gf, post.gc)}
          fecha={post.fecha}
          tramo={tramoDiferido ? tramoEnFrase(minutaje, tramoDiferido.desde, tramoDiferido.hasta) : undefined}
          momento={momento}
        />
      </div>
      {tramo && <AvisoWyscoutTramo m={minutaje} tramo={tramo} className="mt-3" />}
    </section>
  );
}
