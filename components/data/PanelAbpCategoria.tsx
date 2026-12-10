"use client";

/**
 * ABP DE LA CATEGORÍA (04/11/2026) · cómo se marcan los goles a balón parado
 * en la Primera RFEF, acción a acción.
 *
 * El dato es `public/data/abp-acciones-todas.json` (lo arma
 * `scripts/abp-acciones.cjs` con los eventos de Wyscout): TODAS las acciones a
 * balón parado que acabaron en remate, con su saque, su caída, su remate, el
 * lanzador, el rematador y el xG. Aquí el tipo de cada gol es dato. (La
 * estimación de córner y falta salió de «Goles a balón parado» el 16/09; sólo
 * queda, con «≈», en Su balón parado del rival cuando no hay Opta.)
 *
 * 01/12/2026 (navegación, fase 4 «una cifra, una fuente»): para el Castilla,
 * la hoja de ABP cuenta cada gol a mano y no siempre casa con el evento de
 * Wyscout (J2 Torremolinos, 82′: córner en la hoja, jugada abierta en Wyscout
 * y en Opta). Se dice aquí y se manda al cruce hoja/Opta de ABP a favor.
 *
 * Sólo lectura: se baja una vez por pestaña con `useAbpTodas` (el mismo que
 * usa el laboratorio de ABP).
 *
 * Cada bolita del campo y cada gol de la lista llevan a su acción
 * (`MenuAccion`, 04/11/2026): el vídeo (nuestro corte de `abp:cortes` si es
 * un partido del Castilla; si no, el resumen de YouTube en su segundo) y,
 * para el administrador, la acción dibujada en el laboratorio.
 */

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { MarcoGrafico, useTipoGrafico } from "@/components/data/visual/MarcoGrafico";
import { AbpDefensivoEquipos, filasDefensa } from "@/components/data/AbpDefensivoEquipos";
import { EtiquetaEquipo, SelectorModoEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { Clock, Crosshair, Flag, ListOrdered, Shield, Users } from "lucide-react";

import { Button, Notice, Panel, Segmented } from "@/components/abp/ui";
import { COMPARADO, ORO, tinta } from "@/components/data/graficas";
import { Lectura } from "@/components/data/formas";
import { Explicativo } from "@/components/ui/textos-analisis";
import { BotonesAccion, irAFila, opcionesDeAccion, propsBolita, useMenuAccion, type OpcionMenuAccion } from "@/components/video/MenuAccion";
import { useAbpTodas } from "@/hooks/useAbpAcciones";
import { useAdmin } from "@/hooks/useAdmin";
import { cargaCalendario } from "@/hooks/useCalendario";
import { proximoPartido } from "@/lib/castilla/calendario";
import { aMetros, dibujable, enlaceAccionLab, tiempoVideo, videoDe, zonaDe, type Accion, type PuntoWy, type TipoAccion } from "@/lib/abp-lab/acciones";
import { DOC_CORTES_ABP, type DocCortesAbp, type EnlaceAccionAbp } from "@/lib/abp/cortes-abp";
import type { Zona } from "@/lib/abp-lab/modelo";
import { mismoClub } from "@/lib/rivals/mismoClub";

type Grupo = "g2" | "g1" | "ambos";

const SLUG: Record<Exclude<Grupo, "ambos">, string> = { g2: "primera-rfef-g2", g1: "primera-rfef-g1" };

type Remate = Omit<Accion, "p"> & { partido: string; jornada: string; grupo: string; videos?: Record<string, { v: string; c: string }> };

type FiltroTipo = TipoAccion | "todos";

const TIPOS: TipoAccion[] = ["corner", "falta", "directa", "banda", "penalti"];

const TIPO_TEXTO: Record<TipoAccion, string> = {
  corner: "Córner",
  falta: "Falta lateral",
  directa: "Falta directa",
  banda: "Saque de banda",
  penalti: "Penalti",
};

const ZONAS: { zona: Zona; texto: string }[] = [
  { zona: "primer-palo", texto: "Primer palo" },
  { zona: "centro", texto: "Centro del área pequeña" },
  { zona: "segundo-palo", texto: "Segundo palo" },
  { zona: "portero", texto: "Encima del portero" },
  { zona: "frontal", texto: "Frontal" },
  { zona: "corto", texto: "En corto" },
];

const FRANJAS = ["0-15'", "16-30'", "31-45+'", "46-60'", "61-75'", "76-90+'"];

const NOSOTROS = "Real Madrid Castilla";

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)} %` : "0 %");

const dec = (v: number, n = 2) => v.toFixed(n).replace(".", ",");

const conSigno = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${dec(Math.abs(v), 1)}`;

const franjaDe = (a: Remate) => (a.parte <= 1 ? (a.min <= 15 ? 0 : a.min <= 30 ? 1 : 2) : a.min <= 60 ? 3 : a.min <= 75 ? 4 : 5);

/** Los toques antes del remate (sin contar el del rematador si `pasos` lo trae). */
function toquesPrevios(a: Remate) {
  const pasos = a.pasos ?? [];

  const ultimo = pasos[pasos.length - 1];

  const esElRemate = ultimo && (ultimo[2] === a.rm || (a.remate && ultimo[0] === a.remate[0] && ultimo[1] === a.remate[1]));

  return esElRemate ? pasos.length - 1 : pasos.length;
}

/** Cómo llega el balón al rematador. Penalti y falta directa se rematan desde el saque. */
function jugadaDe(a: Remate): "primer" | "prolonga" | "segunda" | null {
  if (a.t === "penalti" || a.t === "directa") return null;

  const n = toquesPrevios(a);

  return n === 0 ? "primer" : n === 1 ? "prolonga" : "segunda";
}

const JUGADA_TEXTO = { primer: "Al primer toque", prolonga: "Tras una prolongación", segunda: "Segunda jugada (2 toques o más)" };

function zonaDeCaida(a: Remate): Zona | null {
  if (a.t === "penalti" || a.t === "directa" || !a.caida) return null;

  return zonaDe(aMetros(a.caida), a.saque ? aMetros(a.saque) : undefined);
}

const fechaCorta = (f: string) => (f.length >= 10 ? `${f.slice(8, 10)}/${f.slice(5, 7)}` : f);

const jCorta = (j: string) => j.replace(/^Jornada\s*/i, "J");

const TIPO_CORTE: Record<TipoAccion, RegExp | null> = { corner: /c[oó]rner/i, falta: /falta/i, directa: /falta/i, penalti: /penalti/i, banda: null };

/**
 * Nuestro corte de una acción del Castilla (`abp:cortes`): misma jornada,
 * mismo lado, mismo tipo y el minuto a ±2 (Wyscout y la hoja no cuentan
 * igual el descuento). El más cercano; sin corte, null.
 */
function corteDe(a: Remate, doc: DocCortesAbp | null): EnlaceAccionAbp | null {
  const lado = a.eq === NOSOTROS ? "favor" : a.rival === NOSOTROS ? "contra" : null;
  const tipo = TIPO_CORTE[a.t];
  const n = Number(a.jornada.replace(/\D/g, ""));

  if (!doc || !lado || !tipo || !n) return null;

  const partido = Object.values(doc.jornadas ?? {}).find((p) => p?.jornada === n && p.hudl);

  if (!partido) return null;

  const cerca = (partido.acciones ?? [])
    .filter((x) => x.lado === lado && tipo.test(x.accion) && Math.abs(x.minuto - a.min) <= 2)
    .sort((x, y) => Math.abs(x.minuto - a.min) - Math.abs(y.minuto - a.min))[0];

  return cerca ? { ...(cerca.video ? { video: cerca.video } : {}), hudl: { url: partido.hudl, seg: cerca.seg } } : null;
}

/** «Gol · Córner · Rachad Fettal (Real Madrid Castilla) · 43'». */
const tituloDe = (a: Remate) => `${a.r === "gol" ? "Gol" : "Remate"} · ${TIPO_TEXTO[a.t]}${a.rm ? ` · ${a.rm}` : ""}${a.eq ? ` (${a.eq})` : ""} · ${a.min}'`;

const claveDe = (a: Remate) => `${a.id}-${a.seg}`;

/* ------------------------------------------------------------------ */
/*  EL CAMPO: media parte, la portería arriba                          */
/* ------------------------------------------------------------------ */

const AN = 68;
const AL = 52.5;

/** De Wyscout (0-100, atacando hacia x = 100) a metros con la portería arriba. */
const enCampo = ([x, y]: PuntoWy) => ({ x: (y / 100) * AN, y: Math.min(AL - 0.5, ((100 - x) / 100) * 105) });

function MediaCampo({
  puntos,
  flechas,
  onPunto,
}: {
  puntos: { id: string; p: PuntoWy; color: string; tenue?: boolean; titulo: string }[];
  flechas: { id: string; de: PuntoWy; a: PuntoWy }[];
  /** Pinchar (o Intro en) una bolita: el menú de su acción. */
  onPunto?: (indice: number, origen: Parameters<Parameters<typeof propsBolita>[1]>[0]) => void;
}) {
  const linea = tinta(0.28);

  const arco = Math.sqrt(9.15 ** 2 - (16.5 - 11) ** 2);

  return (
    <svg viewBox={`-2 -3 ${AN + 4} ${AL + 5}`} className="grafico-cabe-alto block h-auto w-full" role="img" aria-label="Media parte del campo con la portería arriba">
      <rect x={0} y={0} width={AN} height={AL} fill={tinta(0.03)} stroke={linea} strokeWidth={0.25} />
      <rect x={30.34} y={-1.6} width={7.32} height={1.6} fill="none" stroke={linea} strokeWidth={0.25} />
      <rect x={13.84} y={0} width={40.32} height={16.5} fill="none" stroke={linea} strokeWidth={0.25} />
      <rect x={24.84} y={0} width={18.32} height={5.5} fill="none" stroke={linea} strokeWidth={0.25} />
      <circle cx={34} cy={11} r={0.3} fill={linea} />
      <path d={`M ${34 - arco} 16.5 A 9.15 9.15 0 0 0 ${34 + arco} 16.5`} fill="none" stroke={linea} strokeWidth={0.25} />
      <path d={`M ${34 - 9.15} ${AL} A 9.15 9.15 0 0 1 ${34 + 9.15} ${AL}`} fill="none" stroke={linea} strokeWidth={0.25} />

      {flechas.map((f) => {
        const a = enCampo(f.de);
        const b = enCampo(f.a);

        return <line key={f.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={ORO} strokeOpacity={0.22} strokeWidth={0.2} />;
      })}

      {puntos.map((p, i) => {
        const c = enCampo(p.p);

        /* El blanco del dedo es más grande que la bolita: a 390 px la bolita mide 4 px. */
        return (
          <g key={p.id} {...(onPunto ? propsBolita(`${p.titulo}. Abre la acción`, (o) => onPunto(i, o)) : {})}>
            <title>{p.titulo}</title>
            {onPunto && <circle cx={c.x} cy={c.y} r={1.9} fill="transparent" />}
            <circle cx={c.x} cy={c.y} r={p.tenue ? 0.55 : 0.9} fill={p.color} fillOpacity={p.tenue ? 0.35 : 0.9} stroke={p.tenue ? "none" : tinta(0.7)} strokeWidth={0.12} />
          </g>
        );
      })}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/*  PIEZAS                                                             */
/* ------------------------------------------------------------------ */

function Cifra({ valor, rotulo, nota }: { valor: string; rotulo: string; nota?: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
      <p className="text-lg font-semibold tabular-nums text-white">{valor}</p>
      <p className="text-[11px] leading-snug text-white/50">{rotulo}</p>
      {nota && <p className="mt-0.5 text-[11px] leading-snug text-white/35">{nota}</p>}
    </div>
  );
}

function Barra({ etiqueta, valor, max, detalle }: { etiqueta: string; valor: number; max: number; detalle?: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,9.5rem)_1fr_auto] items-center gap-2 text-[12px]">
      <span className="truncate text-white/70">{etiqueta}</span>
      <span className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
        <span className="block h-full rounded-full" style={{ width: `${max ? (valor / max) * 100 : 0}%`, background: ORO }} />
      </span>
      <span className="tabular-nums text-white/80">
        {valor}
        {detalle && <span className="ml-1 text-white/40">{detalle}</span>}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  EL PANEL                                                           */
/* ------------------------------------------------------------------ */

export function PanelAbpCategoria() {
  /* «Ver como» (06/11/2026): el campo o la lista de acciones. */
  const [tipoCampo, setTipoCampo] = useTipoGrafico("abp-categoria-campo", "campo", ["campo", "lista"] as const);
  const { datos, fallo } = useAbpTodas(true);

  const [grupo, setGrupo] = useState<Grupo>("g2");
  const [tipo, setTipo] = useState<FiltroTipo>("todos");
  const [equipo, setEquipo] = useState("");
  const [lado, setLado] = useState<"favor" | "contra">("favor");
  const [mapa, setMapa] = useState<"caida" | "remate">("caida");
  const [conRemates, setConRemates] = useState(false);
  const [orden, setOrden] = useState<"gf" | "gc" | "dif">("gf");
  const [todosGoles, setTodosGoles] = useState(false);
  /* ABP defensivo: el penalti no se defiende como un córner; se puede quitar. */
  const [defPenaltis, setDefPenaltis] = useState<"con" | "sin">("con");
  const [proximoBs, setProximoBs] = useState("");
  const [cortes, setCortes] = useState<DocCortesAbp | null>(null);

  const { admin } = useAdmin();
  const { abre, menu } = useMenuAccion();

  /* Nuestros cortes de ABP (sólo lectura), para los partidos del Castilla. */
  useEffect(() => {
    let vivo = true;

    fetch(`/api/docs?key=${encodeURIComponent(DOC_CORTES_ABP)}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ data?: DocCortesAbp | null }>) : null))
      .then((d) => {
        if (vivo) setCortes(d?.data ?? null);
      })
      .catch(() => undefined);

    return () => {
      vivo = false;
    };
  }, []);

  /* El próximo rival, del calendario de BeSoccer (mismo criterio que «Un equipo de un vistazo»). */
  useEffect(() => {
    let vivo = true;

    void cargaCalendario().then((partidos) => {
      /* 21/11/2026: la regla de la portada (`proximoPartido`: hora de Madrid y 2,5 h de gracia). */
      const sig = proximoPartido(partidos, Date.now());

      if (vivo && sig) setProximoBs(sig.rival);
    });

    return () => {
      vivo = false;
    };
  }, []);

  /* Las acciones del grupo elegido, ya con partido y jornada. */
  const delGrupo = useMemo<Remate[]>(() => {
    if (!datos) return [];

    const slugs = grupo === "ambos" ? Object.values(SLUG) : [SLUG[grupo]];

    return datos.competiciones
      .filter((c) => slugs.includes(c.slug))
      .flatMap((c) =>
        c.acciones.flatMap((a) => {
          const m = c.partidos[a.id];

          return m ? [{ ...a, fecha: m.f, partido: m.p, jornada: m.j, grupo: c.corto, videos: c.videos }] : [];
        }),
      );
  }, [datos, grupo]);

  const equipos = useMemo(() => [...new Set(delGrupo.flatMap((a) => [a.eq ?? "", a.rival ?? ""]))].filter(Boolean).sort((a, b) => a.localeCompare(b, "es")), [delGrupo]);

  const proximo = useMemo(() => (proximoBs ? (equipos.find((e) => mismoClub(e, proximoBs)) ?? "") : ""), [equipos, proximoBs]);

  const elEquipo = equipos.includes(equipo) ? equipo : "";

  /* Lo que se mira: el equipo elegido (a favor o en contra) y el tipo. */
  const vistos = useMemo(
    () =>
      delGrupo.filter(
        (a) => (!elEquipo || (lado === "favor" ? a.eq === elEquipo : a.rival === elEquipo)) && (tipo === "todos" || a.t === tipo),
      ),
    [delGrupo, elEquipo, lado, tipo],
  );

  const goles = useMemo(() => vistos.filter((a) => a.r === "gol").sort((a, b) => b.fecha.localeCompare(a.fecha) || b.min - a.min), [vistos]);

  /* Por tipo, sin el filtro de tipo (es la tabla que lo explica). */
  const porTipo = useMemo(() => {
    const base = delGrupo.filter((a) => !elEquipo || (lado === "favor" ? a.eq === elEquipo : a.rival === elEquipo));

    return TIPOS.map((t) => {
      const suyos = base.filter((a) => a.t === t);
      const g = suyos.filter((a) => a.r === "gol").length;
      const xg = suyos.reduce((s, a) => s + (a.xg ?? 0), 0);

      return { t, n: suyos.length, goles: g, xg };
    }).filter((f) => f.n > 0);
  }, [delGrupo, elEquipo, lado]);

  /* Todos los partidos del grupo (también los que no tuvieron un remate a balón parado). */
  const titulos = useMemo(() => {
    if (!datos) return [] as string[];

    const slugs = grupo === "ambos" ? Object.values(SLUG) : [SLUG[grupo]];

    return datos.competiciones.filter((c) => slugs.includes(c.slug)).flatMap((c) => Object.values(c.partidos).map((m) => m.p));
  }, [datos, grupo]);

  const partidos = titulos.length;

  /* ABP defensivo (10/12/2026): lo que encaja cada equipo del grupo, con el filtro de tipo (y sin penaltis si se pide). */
  const tiposDef = useMemo(() => (tipo === "todos" ? TIPOS : [tipo]).filter((t) => defPenaltis === "con" || t !== "penalti"), [tipo, defPenaltis]);
  const defensa = useMemo(() => filasDefensa(delGrupo, equipos, titulos, tiposDef), [delGrupo, equipos, titulos, tiposDef]);

  /* Los partidos del equipo elegido (o los del grupo), para el «por partido». */
  const partidosVistos = useMemo(
    () => (elEquipo ? titulos.filter((t) => t.startsWith(`${elEquipo} - `) || t.includes(` - ${elEquipo} `)).length : partidos),
    [titulos, elEquipo, partidos],
  );

  const hasta = useMemo(() => {
    const ns = delGrupo.map((a) => Number(a.jornada.replace(/\D/g, ""))).filter((n) => n > 0);

    return ns.length ? Math.max(...ns) : 0;
  }, [delGrupo]);

  /* Por equipo, siempre del grupo entero y con el filtro de tipo. */
  const ranking = useMemo(() => {
    const m = new Map<string, { gf: number; gc: number; rf: number; xgf: number }>();

    for (const e of equipos) m.set(e, { gf: 0, gc: 0, rf: 0, xgf: 0 });

    for (const a of delGrupo) {
      if (tipo !== "todos" && a.t !== tipo) continue;

      const f = a.eq ? m.get(a.eq) : undefined;
      const c = a.rival ? m.get(a.rival) : undefined;

      if (f) {
        f.rf++;
        f.xgf += a.xg ?? 0;

        if (a.r === "gol") f.gf++;
      }

      if (c && a.r === "gol") c.gc++;
    }

    const valor = (x: { gf: number; gc: number }) => (orden === "gf" ? x.gf : orden === "gc" ? -x.gc : x.gf - x.gc);

    return [...m.entries()].map(([e, x]) => ({ equipo: e, ...x })).sort((a, b) => valor(b) - valor(a) || b.gf - a.gf || a.equipo.localeCompare(b.equipo, "es"));
  }, [delGrupo, equipos, tipo, orden]);

  const zonas = useMemo(() => {
    const cuenta = new Map<Zona, number>();

    for (const a of goles) {
      const z = zonaDeCaida(a);

      if (z) cuenta.set(z, (cuenta.get(z) ?? 0) + 1);
    }

    return ZONAS.map((z) => ({ ...z, n: cuenta.get(z.zona) ?? 0 })).filter((z) => z.n > 0);
  }, [goles]);

  const jugadas = useMemo(() => {
    const base = vistos.filter((a) => jugadaDe(a));

    return (["primer", "prolonga", "segunda"] as const)
      .map((j) => {
        const suyos = base.filter((a) => jugadaDe(a) === j);

        return { j, n: suyos.length, goles: suyos.filter((a) => a.r === "gol").length };
      })
      .filter((x) => x.n > 0);
  }, [vistos]);

  const cabeza = useMemo(() => {
    const base = goles.filter((a) => a.t !== "penalti");

    return { cabeza: base.filter((a) => a.cabeza).length, pie: base.filter((a) => !a.cabeza).length };
  }, [goles]);

  const franjas = useMemo(() => {
    const v = FRANJAS.map(() => 0);

    for (const a of goles) v[franjaDe(a)]++;

    return v;
  }, [goles]);

  const top = (lista: { nombre: string; eq: string }[]) => {
    const m = new Map<string, { nombre: string; eq: string; n: number }>();

    for (const x of lista) {
      const k = `${x.nombre}|${x.eq}`;
      const f = m.get(k) ?? { ...x, n: 0 };

      f.n++;
      m.set(k, f);
    }

    return [...m.values()].filter((x) => x.n > 1).sort((a, b) => b.n - a.n || a.nombre.localeCompare(b.nombre, "es")).slice(0, 8);
  };

  const lanzadores = useMemo(
    () => top(goles.flatMap((a) => (a.t === "penalti" ? [] : a.lz ? [{ nombre: a.lz, eq: a.eq ?? "" }] : a.t === "directa" && a.rm ? [{ nombre: a.rm, eq: a.eq ?? "" }] : []))),
    [goles],
  );

  const rematadores = useMemo(() => top(goles.flatMap((a) => (a.rm && a.t !== "penalti" ? [{ nombre: a.rm, eq: a.eq ?? "" }] : []))), [goles]);

  if (fallo) {
    return (
      <Notice tone="warn" title="No han llegado las acciones de Wyscout">
        Vuelve a abrir la pestaña en un momento.
      </Notice>
    );
  }

  if (!datos) return <p className="px-1 py-6 text-sm text-white/50">Cargando las acciones de la categoría…</p>;

  const nGoles = goles.length;
  const xgTotal = vistos.reduce((s, a) => s + (a.xg ?? 0), 0);
  const xgGoles = goles.reduce((s, a) => s + (a.xg ?? 0), 0);

  const tipoMasGol = [...porTipo].sort((a, b) => b.goles - a.goles)[0];
  const mejorConversion = [...porTipo].filter((f) => f.t !== "penalti" && f.n >= 15).sort((a, b) => b.goles / b.n - a.goles / a.n)[0];

  const totalGolesTipo = porTipo.reduce((s, f) => s + f.goles, 0);

  const enMapa = (conRemates ? vistos : goles).filter((a) => a.t !== "penalti" && (mapa === "caida" ? a.caida && a.t !== "directa" : a.remate));

  const zonaTop = [...zonas].sort((a, b) => b.n - a.n)[0];
  const golesZona = zonas.reduce((s, z) => s + z.n, 0);

  const franjaTop = franjas.indexOf(Math.max(...franjas));

  const quien = elEquipo ? `${elEquipo} ${lado === "favor" ? "a favor" : "en contra"}` : grupo === "ambos" ? "Los dos grupos" : `El ${grupo === "g2" ? "grupo 2" : "grupo 1"}`;

  const golesVisibles = todosGoles ? goles : goles.slice(0, 20);

  /** Lo que tiene de verdad cada acción: su vídeo y, para el administrador, su dibujo. */
  const opcionesDe = (a: Remate, conFila: boolean): OpcionMenuAccion[] => {
    const corte = corteDe(a, cortes);
    const accion: Accion = { ...a, p: a.partido };
    const yt = corte?.video ? null : videoDe(accion, { videos: a.videos });
    const segundo = tiempoVideo(accion);
    const exacto = Boolean(yt && segundo);

    const opciones = opcionesDeAccion({
      video: corte?.video ?? yt?.url,
      videoEtiqueta: corte?.video || exacto ? "Ver el vídeo" : "Ver el resumen del partido",
      ...(yt ? { videoDetalle: exacto ? `YouTube · ${segundo}` : "YouTube" } : {}),
      hudl: corte?.hudl,
      grafico: admin && dibujable(accion) ? enlaceAccionLab(a) : null,
    });

    /* Su fila en «Los goles, uno a uno» (abre la lista entera si hace falta). */
    if (conFila && a.r === "gol") {
      const clave = claveDe(a);

      opciones.push({
        clave: "tabla",
        etiqueta: "Ver en la lista",
        icono: "tabla",
        hacer: () => {
          if (!golesVisibles.some((g) => claveDe(g) === clave)) setTodosGoles(true);

          window.setTimeout(() => irAFila(clave), 60);
        },
      });
    }

    return opciones;
  };

  const nuestro = ranking.find((r) => r.equipo === NOSOTROS);

  /* La lectura del ABP defensivo: el Castilla, el próximo rival y los que más encajan. */
  const defNuestra = defensa.find((d) => d.equipo === NOSOTROS);
  const defProximo = proximo && proximo !== NOSOTROS ? defensa.find((d) => d.equipo === proximo) : undefined;
  const puestoDef = (g: number) => 1 + defensa.filter((d) => d.goles < g).length;
  const medDef = (() => {
    const v = defensa.map((d) => d.goles).sort((a, b) => a - b);
    const m = Math.floor(v.length / 2);

    return v.length ? (v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2) : 0;
  })();
  const desglose = (d: (typeof defensa)[number]) =>
    TIPOS.filter((t) => d.porTipo[t] > 0)
      .map((t) => `${d.porTipo[t]} de ${TIPO_TEXTO[t].toLowerCase()}`)
      .join(", ");
  const masEncajan = [...defensa].reverse().slice(0, 2);
  const verEnContra = (e: string) => {
    setEquipo(e);
    setLado("contra");
    setTodosGoles(false);
    window.setTimeout(() => document.getElementById("abp-cat-campo")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };
  const posNuestra = nuestro ? ranking.indexOf(nuestro) + 1 : 0;

  return (
    <div className="space-y-4">
      {menu}

      {/* Los filtros */}
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          ariaLabel="Grupo"
          value={grupo}
          onChange={(g) => {
            setGrupo(g);
            setTodosGoles(false);
          }}
          options={[
            { key: "g2", label: "Grupo 2" },
            { key: "g1", label: "Grupo 1" },
            { key: "ambos", label: "Los dos" },
          ]}
        />

        <select
          aria-label="Tipo de balón parado"
          value={tipo}
          onChange={(e) => setTipo(e.target.value as FiltroTipo)}
          className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-white/80"
        >
          <option value="todos">Todos los tipos</option>
          {TIPOS.map((t) => (
            <option key={t} value={t}>
              {TIPO_TEXTO[t]}
            </option>
          ))}
        </select>

        <select
          aria-label="Equipo"
          value={elEquipo}
          onChange={(e) => setEquipo(e.target.value)}
          className="min-w-0 max-w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-white/80"
        >
          <option value="">Todos los equipos</option>
          {equipos.map((e) => (
            <option key={e} value={e}>
              {e}
              {e === proximo ? " · próximo rival" : ""}
            </option>
          ))}
        </select>

        {elEquipo && (
          <Segmented
            ariaLabel="A favor o en contra"
            value={lado}
            onChange={setLado}
            options={[
              { key: "favor", label: "A favor" },
              { key: "contra", label: "En contra" },
            ]}
          />
        )}

        <div className="flex flex-wrap gap-1.5">
          {equipos.includes(NOSOTROS) && elEquipo !== NOSOTROS && (
            <button type="button" onClick={() => setEquipo(NOSOTROS)} className="rounded-full border border-[#C8A96B]/40 px-2.5 py-1 text-[11px] text-[#C8A96B]">
              Castilla
            </button>
          )}
          {proximo && elEquipo !== proximo && (
            <button type="button" onClick={() => setEquipo(proximo)} className="rounded-full border border-white/15 px-2.5 py-1 text-[11px] text-white/70">
              Próximo rival: {proximo}
            </button>
          )}
          {elEquipo && (
            <button type="button" onClick={() => setEquipo("")} className="rounded-full border border-white/15 px-2.5 py-1 text-[11px] text-white/50">
              Quitar equipo
            </button>
          )}
        </div>
      </div>

      <Explicativo>
        <p className="text-[12px] leading-relaxed text-white/50">
          Cada gol sale de su evento en Wyscout: aquí el tipo de jugada es dato, no estimación. Entran todos los balones parados que acabaron en remate, {partidos} partidos
          {hasta ? ` hasta la jornada ${hasta}` : ""}.
        </p>
        <p className="mt-1 text-[12px] leading-relaxed text-white/50">
          Los goles del Castilla pueden no coincidir con nuestra hoja de ABP, que los cuenta a mano: un gol que la hoja da como córner, Wyscout y Opta pueden darlo como jugada abierta. El
          cruce gol a gol está en{" "}
          <Link prefetch={false} href="/setpieces" className="font-semibold text-[#C8A96B] underline-offset-2 hover:underline">
            ABP a favor
          </Link>{" "}
          y{" "}
          <Link prefetch={false} href="/setpieces_def" className="font-semibold text-[#C8A96B] underline-offset-2 hover:underline">
            ABP en contra
          </Link>
          .
        </p>
      </Explicativo>

      {/* Las cifras */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Cifra valor={String(nGoles)} rotulo="Goles a balón parado" nota={partidosVistos ? `${dec(nGoles / partidosVistos)} por partido` : undefined} />
        <Cifra valor={String(vistos.length)} rotulo="Remates a balón parado" />
        <Cifra valor={pct(nGoles, vistos.length)} rotulo="De remate a gol" />
        <Cifra valor={`${nGoles} / ${dec(xgTotal, 1)}`} rotulo="Goles / xG" nota={`${conSigno(nGoles - xgTotal)} sobre lo esperado`} />
      </div>

      {/* ABP defensivo (10/12/2026) */}
      {defensa.length > 1 && (
        <Panel
          title="ABP defensivo: los goles que encaja cada equipo"
          subtitle={`${grupo === "ambos" ? "Los dos grupos" : grupo === "g2" ? "Grupo 2" : "Grupo 1"} · ${tipo === "todos" ? "por tipo de saque" : `sólo ${TIPO_TEXTO[tipo].toLowerCase()}`} · de menos a más · pincha un equipo para ver dónde y cómo los encaja`}
          icon={Shield}
          action={
            <div className="flex flex-wrap items-center justify-end gap-2">
              <SelectorModoEquipo />
              {tipo === "todos" && (
                <Segmented
                  ariaLabel="Con o sin penaltis"
                  value={defPenaltis}
                  onChange={setDefPenaltis}
                  options={[
                    { key: "con", label: "Con penaltis" },
                    { key: "sin", label: "Sin penaltis" },
                  ]}
                />
              )}
            </div>
          }
          analisis={
            defNuestra && tiposDef.length ? (
              <div className="px-4 pb-4 sm:px-5">
                <Lectura>
                  {NOSOTROS} encaja {defNuestra.goles} {defNuestra.goles === 1 ? "gol" : "goles"} a balón parado en {defNuestra.partidos} partidos
                  {defNuestra.goles ? ` (${desglose(defNuestra)})` : ""}: {puestoDef(defNuestra.goles)}.º que menos de {defensa.length}{tipo === "todos" && defPenaltis === "sin" ? " sin contar penaltis" : ""}; la mediana del grupo, {dec(medDef, 1)}.
                  {defProximo && ` Próximo rival, ${defProximo.equipo}: ${defProximo.goles}${defProximo.goles ? ` (${desglose(defProximo)})` : ""}, ${puestoDef(defProximo.goles)}.º que menos.`}
                  {masEncajan.length === 2 && ` Los que más encajan: ${masEncajan[0].equipo} (${masEncajan[0].goles}) y ${masEncajan[1].equipo} (${masEncajan[1].goles}).`}
                </Lectura>
              </div>
            ) : undefined
          }
        >
          <AbpDefensivoEquipos filas={defensa} tipos={tiposDef} nosotros={NOSOTROS} proximo={proximo} elegido={lado === "contra" ? elEquipo : ""} onEquipo={verEnContra} />
        </Panel>
      )}

      {/* Por tipo */}
      <Panel
        title="Goles por tipo"
        subtitle="Remates, goles y lo que vale cada remate"
        icon={Flag}
        bodyClassName="p-0"
        analisis={
          tipoMasGol && totalGolesTipo > 0 ? (
            <div className="px-4 pb-4 sm:px-5">
              <Lectura>
                {quien}: el {TIPO_TEXTO[tipoMasGol.t].toLowerCase()} da {tipoMasGol.goles} de {totalGolesTipo} goles ({pct(tipoMasGol.goles, totalGolesTipo)}).
                {mejorConversion && ` Sin contar el penalti, el que más convierte es ${TIPO_TEXTO[mejorConversion.t].toLowerCase()}: ${pct(mejorConversion.goles, mejorConversion.n)} de sus remates acaban en gol.`}
              </Lectura>
            </div>
          ) : undefined
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[22rem] text-[12px]">
            <thead>
              <tr className="border-b border-white/10 text-left text-[11px] uppercase tracking-wider text-white/40">
                <th className="px-4 py-2 font-medium">Tipo</th>
                <th className="px-2 py-2 text-right font-medium">Remates</th>
                <th className="px-2 py-2 text-right font-medium">Goles</th>
                <th className="px-2 py-2 text-right font-medium">Conversión</th>
                <th className="px-2 py-2 text-right font-medium">xG medio</th>
                <th className="px-4 py-2 text-right font-medium">Gol − xG</th>
              </tr>
            </thead>
            <tbody>
              {porTipo.map((f) => (
                <tr
                  key={f.t}
                  onClick={() => setTipo(tipo === f.t ? "todos" : f.t)}
                  className={`cursor-pointer border-b border-white/[0.05] hover:bg-white/[0.04] ${tipo === f.t ? "bg-[#C8A96B]/10" : ""}`}
                >
                  <td className="px-4 py-2 text-white/80">{TIPO_TEXTO[f.t]}</td>
                  <td className="px-2 py-2 text-right tabular-nums text-white/60">{f.n}</td>
                  <td className="px-2 py-2 text-right font-semibold tabular-nums text-white">{f.goles}</td>
                  <td className="px-2 py-2 text-right tabular-nums text-white/70">{pct(f.goles, f.n)}</td>
                  <td className="px-2 py-2 text-right tabular-nums text-white/60">{dec(f.xg / f.n)}</td>
                  <td className="px-4 py-2 text-right tabular-nums text-white/70">{conSigno(f.goles - f.xg)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* El campo */}
      <div id="abp-cat-campo" className="grid scroll-mt-20 gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Panel
          title={mapa === "caida" ? "Dónde cae el balón" : "Desde dónde se remata"}
          subtitle={conRemates ? "Goles y remates, sin penaltis" : "Los goles, sin penaltis"}
          icon={Crosshair}
          action={
            <Segmented
              ariaLabel="Qué punto se pinta"
              value={mapa}
              onChange={setMapa}
              options={[
                { key: "caida", label: "Caída" },
                { key: "remate", label: "Remate" },
              ]}
            />
          }
        >
          <MarcoGrafico tipos={[{ clave: "campo", nombre: "Campo" }, { clave: "lista", nombre: "Lista de acciones" }]} tipo={tipoCampo} onTipo={(t) => setTipoCampo(t as "campo" | "lista")}>
            {tipoCampo === "lista" ? (
              <ol className="max-h-[420px] space-y-1 overflow-auto text-[13px]">
                {enMapa.map((a, i) => (
                  <li key={`${a.id}-${a.seg}-${i}`} className="flex gap-2 border-b border-white/[0.06] pb-1 text-white/80">
                    <span className="w-6 shrink-0 tabular-nums text-white/45">{i + 1}</span>
                    <span className="min-w-0 flex-1">{tituloDe(a)}{a.xg != null ? <span className="text-white/50"> · xG {dec(a.xg)}</span> : null}</span>
                    {a.r === "gol" && <span className="shrink-0 font-semibold text-[#C8A96B]">Gol</span>}
                  </li>
                ))}
              </ol>
            ) : null}
          </MarcoGrafico>
          {tipoCampo === "campo" && <MediaCampo
            onPunto={(i, origen) => {
              const a = enMapa[i];

              if (a) abre(origen, tituloDe(a), opcionesDe(a, true));
            }}
            puntos={enMapa.map((a, i) => ({
              id: `${a.id}-${a.seg}-${i}`,
              p: (mapa === "caida" ? a.caida : a.remate) as PuntoWy,
              color: a.r !== "gol" ? tinta(0.6) : a.cabeza ? ORO : COMPARADO,
              tenue: a.r !== "gol",
              titulo: `${tituloDe(a)}${a.xg != null ? ` · xG ${dec(a.xg)}` : ""}`,
            }))}
            flechas={
              mapa === "caida"
                ? enMapa.filter((a) => a.r === "gol" && a.saque && a.caida).map((a, i) => ({ id: `${a.id}-${a.seg}-${i}`, de: a.saque as PuntoWy, a: a.caida as PuntoWy }))
                : []
            }
          />}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/55">
            <span className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: ORO }} /> Gol de cabeza
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: COMPARADO }} /> Gol con el pie
              </span>
              {conRemates && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ background: tinta(0.35) }} /> Remate sin gol
                </span>
              )}
            </span>
            <Button onClick={() => setConRemates((v) => !v)}>
              {conRemates ? "Sólo los goles" : "Ver también los remates"}
            </Button>
          </div>
        </Panel>

        <Panel
          title="Cómo llega el gol"
          subtitle="Zona de caída, cabeza o pie, y a qué toque"
          icon={Shield}
          analisis={
            zonaTop && golesZona > 0 ? (
              <div className="px-4 pb-4 sm:px-5">
                <Lectura>
                  {zonaTop.texto}: {zonaTop.n} de {golesZona} goles con caída ({pct(zonaTop.n, golesZona)}).
                  {cabeza.cabeza + cabeza.pie > 0 && ` ${pct(cabeza.cabeza, cabeza.cabeza + cabeza.pie)} de los goles sin penalti son de cabeza.`}
                </Lectura>
              </div>
            ) : undefined
          }
        >
          <div className="space-y-4">
            {zonas.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] uppercase tracking-wider text-white/40">Dónde cae en los goles</p>
                {zonas.map((z) => (
                  <Barra key={z.zona} etiqueta={z.texto} valor={z.n} max={Math.max(...zonas.map((x) => x.n))} detalle={pct(z.n, golesZona)} />
                ))}
              </div>
            )}

            {cabeza.cabeza + cabeza.pie > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] uppercase tracking-wider text-white/40">Con qué se remata el gol</p>
                <Barra etiqueta="De cabeza" valor={cabeza.cabeza} max={Math.max(cabeza.cabeza, cabeza.pie)} detalle={pct(cabeza.cabeza, cabeza.cabeza + cabeza.pie)} />
                <Barra etiqueta="Con el pie" valor={cabeza.pie} max={Math.max(cabeza.cabeza, cabeza.pie)} detalle={pct(cabeza.pie, cabeza.cabeza + cabeza.pie)} />
              </div>
            )}

            {jugadas.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] uppercase tracking-wider text-white/40">A qué toque llega el remate (goles · conversión)</p>
                {jugadas.map((x) => (
                  <Barra key={x.j} etiqueta={JUGADA_TEXTO[x.j]} valor={x.goles} max={Math.max(...jugadas.map((y) => y.goles), 1)} detalle={`de ${x.n} · ${pct(x.goles, x.n)}`} />
                ))}
              </div>
            )}
          </div>
        </Panel>
      </div>

      {/* Por equipo */}
      <Panel
        title="Por equipo"
        subtitle={tipo === "todos" ? "Goles a balón parado a favor y en contra" : `Sólo ${TIPO_TEXTO[tipo].toLowerCase()}`}
        icon={Users}
        bodyClassName="p-0"
        action={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <SelectorModoEquipo />
            <Segmented
              ariaLabel="Ordenar por"
              value={orden}
              onChange={setOrden}
              options={[
                { key: "gf", label: "A favor" },
                { key: "gc", label: "En contra" },
                { key: "dif", label: "Diferencia" },
              ]}
            />
          </div>
        }
        analisis={
          nuestro ? (
            <div className="px-4 pb-4 sm:px-5">
              <Lectura>
                Real Madrid Castilla: {nuestro.gf} a favor y {nuestro.gc} en contra, {posNuestra}.º de {ranking.length} por {orden === "gf" ? "goles a favor" : orden === "gc" ? "menos goles encajados" : "diferencia"}.
              </Lectura>
            </div>
          ) : undefined
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[21rem] text-[12px]">
            <thead>
              <tr className="border-b border-white/10 text-left text-[11px] uppercase tracking-wider text-white/40">
                <th className="px-4 py-2 font-medium">#</th>
                <th className="px-2 py-2 font-medium">Equipo</th>
                <th className="px-2 py-2 text-right font-medium">A favor</th>
                <th className="px-2 py-2 text-right font-medium">En contra</th>
                <th className="px-2 py-2 text-right font-medium">Dif.</th>
                <th className="px-4 py-2 text-right font-medium">Remates</th>
              </tr>
            </thead>
            <tbody>
              {ranking.map((r, i) => {
                const marca = r.equipo === NOSOTROS ? "nosotros" : r.equipo === proximo ? "proximo" : "";

                return (
                  <tr
                    key={r.equipo}
                    onClick={() => setEquipo(elEquipo === r.equipo ? "" : r.equipo)}
                    className={`cursor-pointer border-b border-white/[0.05] hover:bg-white/[0.04] ${elEquipo === r.equipo ? "bg-white/[0.06]" : marca === "nosotros" ? "bg-[#C8A96B]/10" : ""}`}
                  >
                    <td className="px-4 py-2 tabular-nums text-white/40">{i + 1}</td>
                    <td className="max-w-[12rem] px-2 py-2 text-white/85">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <EtiquetaEquipo nombre={r.equipo} color={marca === "proximo" ? COMPARADO : undefined} textoClassName={marca === "nosotros" ? "font-semibold text-[#C8A96B]" : marca === "proximo" ? "font-semibold" : ""} />
                        {marca === "proximo" && <span className="shrink-0 text-[11px] text-white/40">próximo rival</span>}
                      </span>
                    </td>
                    <td className="px-2 py-2 text-right font-semibold tabular-nums text-white">{r.gf}</td>
                    <td className="px-2 py-2 text-right tabular-nums text-white/70">{r.gc}</td>
                    <td className="px-2 py-2 text-right tabular-nums text-white/60">{r.gf - r.gc > 0 ? `+${r.gf - r.gc}` : r.gf - r.gc < 0 ? `−${r.gc - r.gf}` : 0}</td>
                    <td className="px-4 py-2 text-right tabular-nums text-white/50">{r.rf}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Minuto y nombres */}
      <div className="grid gap-4 lg:grid-cols-3">
        {nGoles > 0 && (
          <Panel
            title="En qué minuto"
            subtitle="Goles por franja de 15'"
            icon={Clock}
            analisis={
              <div className="px-4 pb-4 sm:px-5">
                <Lectura>
                  La franja con más goles es la de {FRANJAS[franjaTop]}: {franjas[franjaTop]} de {nGoles}.
                </Lectura>
              </div>
            }
          >
            <div className="space-y-1.5">
              {FRANJAS.map((f, i) => (
                <Barra key={f} etiqueta={f} valor={franjas[i]} max={Math.max(...franjas)} />
              ))}
            </div>
          </Panel>
        )}

        {lanzadores.length > 0 && (
          <Panel title="Lanzadores" subtitle="Goles que nacen de su saque (sin penaltis)" icon={Flag}>
            <div className="space-y-1.5">
              {lanzadores.map((x) => (
                <Barra key={`${x.nombre}|${x.eq}`} etiqueta={`${x.nombre} · ${x.eq}`} valor={x.n} max={lanzadores[0].n} />
              ))}
            </div>
          </Panel>
        )}

        {rematadores.length > 0 && (
          <Panel title="Rematadores" subtitle="Goles a balón parado (sin penaltis)" icon={Crosshair}>
            <div className="space-y-1.5">
              {rematadores.map((x) => (
                <Barra key={`${x.nombre}|${x.eq}`} etiqueta={`${x.nombre} · ${x.eq}`} valor={x.n} max={rematadores[0].n} />
              ))}
            </div>
          </Panel>
        )}
      </div>

      {/* La lista */}
      {nGoles > 0 && (
        <Panel title="Los goles, uno a uno" subtitle={`${nGoles} ${nGoles === 1 ? "gol" : "goles"} · ${dec(xgGoles, 1)} xG · del más reciente al más antiguo`} icon={ListOrdered} bodyClassName="p-0">
          <ul className="divide-y divide-white/[0.05]">
            {golesVisibles.map((a, i) => (
              <li key={`${a.id}-${a.seg}-${i}`} data-fila-accion={claveDe(a)} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-4 py-2.5 text-[12px] outline-none sm:px-5">
                <span className="w-20 shrink-0 tabular-nums text-white/40">
                  {fechaCorta(a.fecha)} · {jCorta(a.jornada)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="font-medium text-white/85">{a.eq}</span>
                  <span className="text-white/40"> · {a.partido}</span>
                  <span className="block text-white/55">
                    {a.min}&apos; · {TIPO_TEXTO[a.t]}
                    {a.rm && ` · ${a.rm}`}
                    {a.t !== "penalti" && (a.cabeza ? " de cabeza" : " con el pie")}
                    {a.lz && ` · saca ${a.lz}`}
                  </span>
                </span>
                {a.xg != null && <span className="shrink-0 tabular-nums text-white/50">xG {dec(a.xg)}</span>}
                <span className="basis-full sm:pl-[5.75rem]">
                  <BotonesAccion titulo={tituloDe(a)} opciones={opcionesDe(a, false)} />
                </span>
              </li>
            ))}
          </ul>

          {goles.length > 20 && (
            <div className="border-t border-white/[0.05] px-4 py-2.5 sm:px-5">
              <Button onClick={() => setTodosGoles((v) => !v)}>
                {todosGoles ? "Ver sólo los 20 últimos" : `Ver los ${goles.length}`}
              </Button>
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}
