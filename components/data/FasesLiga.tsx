"use client";

/**
 * ACCIONES POR FASE Y EN QUÉ TERMINAN, EQUIPO A EQUIPO (14/12/2026).
 *
 * El analista: «… un conteo de cantidad de acciones por fase del juego y en qué
 * terminan … en análisis de datos de todos los equipos de la liga también».
 * Análisis de datos → Rival y categoría → «Acciones por fase» (`?area=fasesLiga`).
 *
 * Dato: `opta:fases-liga`, que deja scripts/opta-fases-liga.mjs con la sesión de
 * Opta (una consulta por partido, agrupada por secuencia de Opta; ~20 KB). Aquí
 * sólo se lee ese documento: nada de evento a evento en el navegador.
 * Acción = una secuencia de Opta (una tira de acciones de un equipo que Opta corta
 * cuando el rival actúa, se para el juego o hay un remate). Cifras por partido
 * para que se puedan comparar; % sobre las acciones de esa fase.
 */

import { Fragment, useEffect, useMemo, useState } from "react";

import { Botonera, Panel } from "@/app/opta/_piezas/comun";
import { ORO } from "@/components/data/graficas";
import { SelloDeFechas } from "@/components/data/SelloJornada";
import { EtiquetaEquipo, SelectorModoEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { useProximoRival } from "@/hooks/useAbpLigas";
import { traeOpta } from "@/lib/opta";
import { mismoClub } from "@/lib/rivals/mismoClub";

const DOC = "opta:fases-liga";
const FASES = ["contra", "arriba", "elaborado", "juego", "puerta", "banda", "corner", "falta"] as const;
const FINES = ["gol", "tiro", "falta", "saca", "rechace", "fuera", "faltaOtro", "pierde", "fin"] as const;
type Fase = (typeof FASES)[number];
type Fin = (typeof FINES)[number];

type EquipoFases = { teamId: string; nombre: string; grupo: number; castilla: boolean; partidos: number; ultima: string; favor: number[][]; contra: number[][] };
type DocFases = { actualizado: string; version: number; temporada?: string; fases: string[]; fines: string[]; partidos: number; hasta: string; fechasCastilla: string[]; equipos: EquipoFases[] };

const NOMBRE_FASE: Record<Fase, string> = {
  contra: "Contraataque",
  arriba: "Arranca arriba",
  elaborado: "Ataque elaborado (10+ pases)",
  juego: "Resto del juego abierto",
  puerta: "Saque de puerta",
  banda: "Saque de banda",
  corner: "Córner",
  falta: "Falta",
};
const QUE_ES_FASE: Record<Fase, string> = {
  contra: "contraataque según Opta",
  arriba: "empieza en juego a 40 m o menos de la portería rival: robo alto, rechace o segunda jugada",
  elaborado: "10 pases o más en juego",
  juego: "el resto de lo que empieza en juego",
  puerta: "empieza con un saque de puerta",
  banda: "empieza con un saque de banda",
  corner: "empieza con un córner",
  falta: "empieza con una falta (u otra reanudación)",
};
/* Con balón: lo que hace el equipo. Sin balón: lo que hacen sus rivales contra él (el texto, desde el equipo). */
const FIN_CON: Record<Fin, [string, string]> = {
  gol: ["Gol", "Gol"],
  tiro: ["Remate", "Remate (sin gol)"],
  falta: ["Falta a favor", "Le hacen falta y saca él"],
  saca: ["Saca él", "Se para y saca él (banda, puerta o córner)"],
  rechace: ["Rechace", "Toca el rival y la recupera en juego"],
  fuera: ["Saca el rival", "Se para y saca el rival (banda, puerta o córner)"],
  faltaOtro: ["Falta / FJ", "Comete falta o cae en fuera de juego"],
  pierde: ["Pérdida", "Pérdida en juego"],
  fin: ["Fin", "Final de la parte"],
};
const FIN_SIN: Record<Fin, [string, string]> = {
  gol: ["Gol en c.", "Gol en contra"],
  tiro: ["Remate en c.", "Remate en contra (sin gol)"],
  falta: ["Falta suya", "Comete falta y saca el rival"],
  saca: ["Saca el rival", "Se para y saca el rival (banda, puerta o córner)"],
  rechace: ["Rechace", "La toca y el rival la recupera en juego"],
  fuera: ["Saca él", "Se para y saca él (banda, puerta o córner)"],
  faltaOtro: ["Falta / FJ rival", "Le hacen falta o el rival cae en fuera de juego"],
  pierde: ["Robo", "Robo en juego"],
  fin: ["Fin", "Final de la parte"],
};
/* El color dice si es bueno o malo para el equipo de la fila. */
const COLOR_CON: Record<Fin, string> = { gol: "#1B9E77", tiro: "#5DBB8A", falta: "#4F8FE8", saca: "#9DB4D8", rechace: "#C8A96B", fuera: "#AEB4BD", faltaOtro: "#E8A33D", pierde: "#E5484D", fin: "#6B7280" };
const COLOR_SIN: Record<Fin, string> = { gol: "#B91C1C", tiro: "#E5484D", falta: "#E8A33D", saca: "#AEB4BD", rechace: "#C8A96B", fuera: "#9DB4D8", faltaOtro: "#4F8FE8", pierde: "#1B9E77", fin: "#6B7280" };

type Lado = "favor" | "contra";
type Orden = "n" | Fin;
const fmt = (v: number, d = 1) => v.toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0);
const fechaCorta = (iso: string) => (iso ? iso.slice(0, 10).split("-").reverse().slice(0, 2).join("/") : "");

/** Las acciones (por fase elegida o todas) y su reparto por final. */
function cifras(e: EquipoFases, lado: Lado, fase: Fase | "todas") {
  const m = e[lado];
  const filas = fase === "todas" ? FASES.map((_, i) => i) : [FASES.indexOf(fase)];
  const porFin = FINES.map((_, j) => filas.reduce((s, i) => s + (m[i]?.[j] ?? 0), 0));
  const total = porFin.reduce((a, b) => a + b, 0);
  return { total, porPartido: e.partidos ? total / e.partidos : 0, porFin };
}

export function FasesLiga() {
  const proximo = useProximoRival();
  const [doc, setDoc] = useState<DocFases | null | undefined>(undefined);
  const [grupo, setGrupo] = useState<"1" | "2" | "todos">("1");
  const [lado, setLado] = useState<Lado>("favor");
  const [fase, setFase] = useState<Fase | "todas">("todas");
  const [orden, setOrden] = useState<{ k: Orden; desc: boolean }>({ k: "n", desc: true });

  useEffect(() => {
    let vivo = true;
    void traeOpta<DocFases>(DOC).then((d) => vivo && setDoc(d));
    return () => {
      vivo = false;
    };
  }, []);

  const filas = useMemo(() => {
    if (!doc?.equipos?.length) return [];
    return doc.equipos
      .filter((e) => e.partidos > 0 && (grupo === "todos" || String(e.grupo) === grupo))
      .map((e) => ({ e, c: cifras(e, lado, fase) }));
  }, [doc, grupo, lado, fase]);

  const ordenadas = useMemo(() => {
    const valor = (x: (typeof filas)[number]) => (orden.k === "n" ? x.c.porPartido : x.c.total ? x.c.porFin[FINES.indexOf(orden.k)] / x.c.total : -1);
    return [...filas].sort((a, b) => (orden.desc ? valor(b) - valor(a) : valor(a) - valor(b)));
  }, [filas, orden]);

  if (doc === undefined) return <p className="mt-6 text-sm text-white/55">Cargando las acciones por fase de la liga…</p>;
  if (!doc || !filas.length) {
    return (
      <p className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-white/60">
        Las acciones por fase de toda la liga salen de Opta, partido a partido, y todavía no se han calculado (scripts/opta-fases-liga.mjs, con la sesión de Opta del ordenador del club).
      </p>
    );
  }

  const NOMBRES = lado === "favor" ? FIN_CON : FIN_SIN;
  const COLORES = lado === "favor" ? COLOR_CON : COLOR_SIN;
  /* Sólo las columnas de finales que existen en lo que se ve. */
  const finesVistos = FINES.filter((_, j) => filas.some((x) => x.c.porFin[j] > 0));
  const media = (f: (x: (typeof filas)[number]) => number) => filas.reduce((s, x) => s + f(x), 0) / filas.length;
  const cas = filas.find((x) => x.e.castilla) ?? null;
  const riv = proximo ? (filas.find((x) => !x.e.castilla && mismoClub(x.e.nombre, proximo)) ?? null) : null;
  const queFase = fase === "todas" ? "en total" : `en ${NOMBRE_FASE[fase].toLowerCase()}`;
  const remateDe = (x: (typeof filas)[number]) => (x.c.total ? (x.c.porFin[0] + x.c.porFin[1]) / x.c.total : 0);
  const pierdeDe = (x: (typeof filas)[number]) => (x.c.total ? x.c.porFin[FINES.indexOf("pierde")] / x.c.total : 0);
  const puesto = (x: (typeof filas)[number], f: (y: (typeof filas)[number]) => number) => [...filas].sort((a, b) => f(b) - f(a)).indexOf(x) + 1;
  const quien = grupo === "todos" ? "de la categoría" : grupo === "1" ? "del grupo" : "del otro grupo";

  /* La conclusión de arriba, con el dato del Castilla (si está en lo que se ve) o la del equipo que más remata. */
  const titular = cas
    ? lado === "favor"
      ? `Castilla ${queFase}: ${fmt(cas.c.porPartido)} acciones por partido; el ${Math.round(remateDe(cas) * 100)} % acaba en remate (${puesto(cas, remateDe)}.º ${quien}; media ${Math.round(media(remateDe) * 100)} %) y el ${Math.round(pierdeDe(cas) * 100)} % en pérdida en juego.`
      : `Contra el Castilla ${queFase}: ${fmt(cas.c.porPartido)} acciones del rival por partido; el ${Math.round(remateDe(cas) * 100)} % acaba en remate (${puesto(cas, remateDe)}.º ${quien} que más concede; media ${Math.round(media(remateDe) * 100)} %) y le roba en juego el ${Math.round(pierdeDe(cas) * 100)} %.`
    : (() => {
        const top = [...filas].sort((a, b) => remateDe(b) - remateDe(a))[0];
        return `${lado === "favor" ? "Quien más remata" : "A quien más le rematan"} ${queFase}: ${top.e.nombre}, el ${Math.round(remateDe(top) * 100)} % de las acciones (media ${Math.round(media(remateDe) * 100)} %).`;
      })();

  const cabecera = (k: Orden, texto: string, titulo: string) => (
    <th scope="col" className="px-1.5 py-2 text-right font-semibold" aria-sort={orden.k === k ? (orden.desc ? "descending" : "ascending") : "none"}>
      <button type="button" title={`${titulo} · ordenar`} onClick={() => setOrden((o) => ({ k, desc: o.k === k ? !o.desc : true }))} className={`whitespace-nowrap hover:text-white ${orden.k === k ? "text-white" : ""}`}>
        {texto}
        {orden.k === k ? (orden.desc ? " ↓" : " ↑") : ""}
      </button>
    </th>
  );

  return (
    <Panel
      className="mt-6"
      titulo={titular}
      subtitulo={`${doc.partidos} partidos de Opta, hasta el ${fechaCorta(doc.hasta)} · ${filas.length} equipos · cifras por partido; % sobre las acciones ${fase === "todas" ? "de todas las fases" : "de esa fase"}`}
      derecha={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <SelectorModoEquipo />
          <Botonera
            etiqueta="Grupo"
            valor={grupo}
            opciones={[
              { clave: "1", nombre: "Grupo del Castilla" },
              { clave: "2", nombre: "El otro grupo" },
              { clave: "todos", nombre: "Toda la categoría" },
            ]}
            alCambiar={setGrupo}
          />
        </div>
      }
    >
      <SelloDeFechas fuente="Opta" fechas={doc.fechasCastilla} queEs="partidos" compacto className="!mt-0 mb-3" />

      <div className="flex flex-wrap items-center gap-2">
        <Botonera
          etiqueta="Con o sin balón"
          valor={lado}
          opciones={[
            { clave: "favor", nombre: "Con balón: lo que hace" },
            { clave: "contra", nombre: "Sin balón: lo que le hacen" },
          ]}
          alCambiar={setLado}
        />
      </div>
      <div className="-mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible" role="group" aria-label="Fase del juego">
        {(["todas", ...FASES] as const).map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={fase === f}
            onClick={() => setFase(f)}
            title={f === "todas" ? "Todas las fases juntas" : QUE_ES_FASE[f]}
            className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs ${fase === f ? "border-[#C8A96B] bg-[#C8A96B]/15 text-[#C8A96B]" : "border-white/15 text-white/70 hover:text-white"}`}
          >
            {f === "todas" ? "Todas las fases" : NOMBRE_FASE[f]}
          </button>
        ))}
      </div>
      {fase !== "todas" && <p className="mt-1.5 text-xs text-white/55">{NOMBRE_FASE[fase]}: {QUE_ES_FASE[fase]}.</p>}

      {/* Leyenda: el color de cada final (bueno o malo para el equipo de la fila). */}
      <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-white/60">
        {finesVistos.map((k) => (
          <span key={k} className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full" style={{ background: COLORES[k] }} aria-hidden />
            {NOMBRES[k][1]}
          </span>
        ))}
      </p>

      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <caption className="sr-only">Acciones por partido y en qué terminan, por equipo</caption>
          <thead className="text-[11px] uppercase tracking-wider text-white/50">
            <tr>
              <th scope="col" className="sticky left-0 z-10 bg-[var(--background,#0B0F14)] px-1.5 py-2 text-left font-semibold">Equipo</th>
              <th scope="col" className="px-1.5 py-2 text-right font-semibold" title="Partidos con dato">PJ</th>
              {cabecera("n", "Acc./partido", lado === "favor" ? "Acciones suyas por partido" : "Acciones del rival por partido")}
              <th scope="col" className="min-w-[140px] px-1.5 py-2 text-left font-semibold">Cómo terminan</th>
              {finesVistos.map((k) => (
                <Fragment key={k}>{cabecera(k, NOMBRES[k][0], NOMBRES[k][1])}</Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {ordenadas.map((x, i) => {
              const marca = x.e.castilla ? "castilla" : riv && x.e.teamId === riv.e.teamId ? "rival" : null;
              return (
                <tr key={x.e.teamId} className="border-t border-white/10" style={marca === "castilla" ? { background: "rgba(200,169,107,0.10)" } : undefined}>
                  <th scope="row" className="sticky left-0 z-10 max-w-[11rem] bg-[var(--background,#0B0F14)] px-1.5 py-1.5 text-left font-medium" style={marca === "castilla" ? { boxShadow: `inset 3px 0 0 ${ORO}` } : marca === "rival" ? { boxShadow: "inset 3px 0 0 var(--foreground)" } : undefined}>
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="w-5 shrink-0 text-right text-[11px] tabular-nums text-white/45">{i + 1}</span>
                      <EtiquetaEquipo nombre={x.e.castilla ? "Real Madrid Castilla" : x.e.nombre} color={x.e.castilla ? ORO : undefined} corto enlace={grupo !== "2" && x.e.grupo === 1 ? "grupo" : "fuera"} />
                      {marca === "rival" && <span className="shrink-0 rounded-full border border-white/25 px-1 text-[10px] text-white/70">próximo</span>}
                    </span>
                  </th>
                  <td className="px-1.5 py-1.5 text-right tabular-nums text-white/60">{x.e.partidos}</td>
                  <td className="px-1.5 py-1.5 text-right font-semibold tabular-nums">{fmt(x.c.porPartido)}</td>
                  <td className="px-1.5 py-1.5">
                    <span className="flex h-3 w-full min-w-[120px] overflow-hidden rounded-full bg-white/10" role="img" aria-label={finesVistos.map((k) => `${NOMBRES[k][1]} ${pct(x.c.porFin[FINES.indexOf(k)], x.c.total)} %`).join(", ")}>
                      {finesVistos.map((k) => {
                        const v = x.c.porFin[FINES.indexOf(k)];
                        return v ? <span key={k} className="h-full" style={{ width: `${(100 * v) / (x.c.total || 1)}%`, background: COLORES[k] }} title={`${NOMBRES[k][1]}: ${fmt(v / x.e.partidos)} por partido (${pct(v, x.c.total)} %)`} /> : null;
                      })}
                    </span>
                  </td>
                  {finesVistos.map((k) => {
                    const v = x.c.porFin[FINES.indexOf(k)];
                    return (
                      <td key={k} className={`px-1.5 py-1.5 text-right tabular-nums ${orden.k === k ? "font-semibold text-white" : "text-white/80"}`} title={`${fmt(v / x.e.partidos)} por partido · ${v} en ${x.e.partidos} partidos`}>
                        {pct(v, x.c.total)} %
                      </td>
                    );
                  })}
                </tr>
              );
            })}
            <tr className="border-t-2 border-white/20 text-white/70">
              <th scope="row" className="sticky left-0 z-10 bg-[var(--background,#0B0F14)] px-1.5 py-1.5 text-left font-semibold">Media {quien}</th>
              <td />
              <td className="px-1.5 py-1.5 text-right tabular-nums">{fmt(media((x) => x.c.porPartido))}</td>
              <td />
              {finesVistos.map((k) => (
                <td key={k} className="px-1.5 py-1.5 text-right tabular-nums">
                  {Math.round(media((x) => (x.c.total ? x.c.porFin[FINES.indexOf(k)] / x.c.total : 0)) * 100)} %
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      <details className="mt-3 text-xs text-white/50">
        <summary className="cursor-pointer text-white/60 hover:text-white/80">Cómo se cuenta</summary>
        Acción = una secuencia de Opta: una tira de acciones de un equipo que se corta cuando el rival actúa, se para el juego o hay un remate. La fase es cómo empieza, con las marcas de Opta (por este orden): saque de puerta, de banda, córner, falta u otra reanudación; y, en juego, contraataque (el de Opta), «arranca arriba» (empieza en juego a 40 m o menos de la portería rival, por el metraje de inicio de la secuencia de Opta: robo alto, rechace o segunda jugada; Opta no deja separar el robo), ataque elaborado (10 pases o más) o el resto. El final: gol o remate (Opta); fuera de juego; y si no, lo dice la secuencia siguiente: si es del rival en juego, pérdida; si el rival saca de banda, puerta o córner, «saca el rival»; si saca una falta, falta cometida; si es del mismo equipo, falta a favor, «saca él» o rechace. «Sin balón»: las secuencias de sus rivales en sus partidos, contadas desde él. Cifras por partido; los % son sobre las acciones de lo elegido. Pasa el ratón (o toca) por un % para ver la cifra por partido.
      </details>
    </Panel>
  );
}
