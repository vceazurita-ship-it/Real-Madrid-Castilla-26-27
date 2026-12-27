"use client";

/*
| OPTA EN EL BALÓN PARADO Y EL SAQUE DE BANDA DEL DÍA A DÍA (10/11/2026)
|
| La pestaña «Categoría · Opta» de ABP ofensivo y defensivo y de saque de
| banda ofensivo y defensivo. Lo de arriba de esas pantallas es lo que apunta
| el analista; esto lo complementa con dos bloques:
|
| 1. El Castilla en la categoría: las cifras de equipo de Opta
|    (`opta:equipos`, ligero) con su puesto y su percentil en el grupo y en
|    Primera RFEF. Se pide al abrir la pestaña.
| 2. Cada saque de la temporada (`opta:abp-eventos`, ≈6,6 MB, y
|    `opta:remates`): plegado, y sólo se pide al desplegarlo. Mapa de dónde
|    caen, de los remates, lanzadores y rematadores; en banda, por altura.
|
| Las cuentas son las del laboratorio de ABP (lib/opta-abp.ts,
| lib/opta-eventos.ts) más lo de lib/opta-abp-dia.ts. Un porcentaje de menos
| de 20 saques no lleva puesto: se da como «3 de 15».
*/

import Link from "next/link";
import { useEnlaceClipOpta } from "@/hooks/useCortesOpta";
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Database, FlaskConical, Info, Map as MapaIcono } from "lucide-react";

import { AbpEquipoAEquipo } from "@/components/abp/AbpEquipoAEquipo";
import { admiteRemate, BarraFiltrosAbp, filtraSaques, ProveedorFiltrosAbp, textoBanda, textoFiltros, useFiltrosAbp } from "@/components/abp/FiltrosAbpOpta";
import { BotonImagen } from "@/components/data/visual/BotonImagen";
import { CampoOpta, SOBRE_CESPED } from "@/components/campo/CampoOpta";
import { ORDEN_ZONAS, zonaCaida } from "@/components/abp-lab/OptaAbpEventos";
import { Panel, Segmented } from "@/components/abp/ui";
import { InfoTip } from "@/components/ui/kit";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { useAdmin } from "@/hooks/useAdmin";
import { aObjetos, CASTILLA_OPTA, DOCS_OPTA, type TablaOpta } from "@/lib/opta";
import { textoAbp } from "@/lib/opta-abp";
import {
  ALTURAS_BANDA,
  alturaBanda,
  contextoDia,
  deEquipo,
  hastaTexto,
  puestoSaques,
  rematadores,
  SITUACIONES_DE,
  type AreaDia,
  type LadoDia,
  type LineaDia,
  type PosicionDia,
} from "@/lib/opta-abp-dia";
import { esFaltaAlArea, lanzadores, pistaDe, rematesDe, resumenSaques, saquesDe, type Remate, type ResumenSaques, type Saque } from "@/lib/opta-eventos";

/** Con menos saques, un porcentaje se da en crudo («3 de 15») y sin puesto. */
const MUESTRA_PCT = 20;

const coma = (v: number, d = 1) => v.toFixed(d).replace(".", ",");
const pct = (v: number | null | undefined) => (v == null ? "" : `${coma(v * 100)} %`);
const fechaCorta = (f: string) => (f.length >= 10 ? `${f.slice(8, 10)}/${f.slice(5, 7)}` : "");

const MEJOR = "var(--rmcf-dif-mejor)";
const PEOR = "var(--rmcf-dif-peor)";
const MEDIO = "var(--rmcf-rate-mid)";
const NEUTRO = "rgb(var(--rmcf-ink-rgb) / 0.45)";
const colorDe = (p: number | null, juzgable: boolean) => (!juzgable || p == null ? NEUTRO : p >= 60 ? MEJOR : p > 40 ? MEDIO : PEOR);

const UNIDAD = { pp: "por partido", total: "en la temporada", pct: "" } as const;

/* ------------------------------------------------------------------ */
/*  Piezas                                                             */
/* ------------------------------------------------------------------ */

function Cargando({ texto, alto = "h-40" }: { texto: string; alto?: string }) {
  return (
    <div className="space-y-3" role="status" aria-live="polite">
      <p className="text-[13px] text-white/60">{texto}</p>
      <div className={`${alto} animate-pulse rounded-2xl bg-white/[0.06]`} />
    </div>
  );
}

function Fuente({ children }: { children: ReactNode }) {
  return <p className="mt-3 text-[11px] text-white/45">{children}</p>;
}

/* 17/11/2026 (jueces, ronda 19): el Laboratorio es sólo del administrador; a
   los demás no se les manda a una puerta cerrada (el detalle evento a evento
   está plegado aquí debajo). */
function AlLaboratorio() {
  const { admin } = useAdmin();
  if (!admin) return null;
  return (
    <Link
      href="/laboratorio/abp?seccion=opta"
      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs text-white/75 hover:text-white"
    >
      <FlaskConical size={13} aria-hidden /> Detalle en el Laboratorio de ABP
    </Link>
  );
}

function Pista({ pos, juzgable, rotulo }: { pos: PosicionDia; juzgable: boolean; rotulo: string }) {
  const color = colorDe(pos.p, juzgable);
  return (
    <div className="flex min-w-0 items-center gap-2 text-[11px]">
      <span className="w-[4.5rem] shrink-0 text-white/45">{rotulo}</span>
      <span className="relative block h-2 min-w-0 flex-1 rounded-full bg-white/10">
        <span className="absolute inset-y-[-3px] left-1/2 w-px bg-white/30" aria-hidden />
        {pos.p != null && <span className="absolute inset-y-0 rounded-full" style={{ left: `${Math.min(50, pos.p)}%`, width: `${Math.abs(pos.p - 50)}%`, background: color }} />}
      </span>
      {/* 10/12/2026 (jueces): «P53» era jerga; queda el puesto («10.º de 20») y el percentil, dicho con palabras, al pasar por encima. */}
      <span
        className="w-[4.25rem] shrink-0 text-right font-semibold tabular-nums"
        style={{ color }}
        title={pos.p == null ? undefined : `Mejor que el ${pos.p} % de los ${pos.de}`}
      >{`${pos.puesto}.º de ${pos.de}`}</span>
    </div>
  );
}

function Cifra({ rotulo, valor, detalle, tono }: { rotulo: string; valor: string; detalle?: ReactNode; tono?: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">{rotulo}</p>
      <p className="mt-0.5 text-xl font-semibold tabular-nums text-white" style={tono ? { color: tono } : undefined}>
        {valor}
      </p>
      {detalle && <p className="mt-0.5 text-[11px] leading-snug text-white/55">{detalle}</p>}
    </div>
  );
}

function Punto({ color, children }: { color: string; children: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: color, boxShadow: "0 0 0 1px rgba(0,0,0,0.4)" }} />
      {children}
    </span>
  );
}

/** Un bloque pesado, plegado: no se pide nada hasta que se abre. */
function Plegado({ titulo, detalle, children }: { titulo: string; detalle: string; children: ReactNode }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
      <button
        type="button"
        onClick={() => setAbierto((a) => !a)}
        aria-expanded={abierto}
        className="flex w-full min-w-0 items-center gap-3 px-4 py-3.5 text-left hover:bg-white/[0.03] sm:px-5"
      >
        <MapaIcono size={16} className="shrink-0 text-[#C8A96B]" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-white">{titulo}</span>
          <span className="block text-[11px] text-white/50">{detalle}</span>
        </span>
        <ChevronDown size={16} className={`shrink-0 text-white/50 transition-transform ${abierto ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {abierto && <div className="border-t border-white/10 p-4 sm:p-5">{children}</div>}
    </section>
  );
}

/** 27/12/2026: el contenido, plegado tras un resumen sólo si `plegar`; si no, tal cual. */
function PliegaSi({ plegar, resumen, children }: { plegar: boolean; resumen: string; children: ReactNode }) {
  if (!plegar) return <>{children}</>;
  return (
    <details className="group min-w-0 rounded-xl border border-white/10 bg-white/[0.02]">
      <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 px-3 py-2 text-[12px] font-semibold text-white/75 [&::-webkit-details-marker]:hidden">
        <ChevronDown size={14} className="shrink-0 transition-transform group-open:rotate-180" aria-hidden />
        <span className="group-open:hidden">{resumen}</span>
        <span className="hidden group-open:inline">Ocultar las cifras</span>
      </summary>
      <div className="px-3 pb-2">{children}</div>
    </details>
  );
}

/* ------------------------------------------------------------------ */
/*  1. El Castilla en la categoría (opta:equipos)                      */
/* ------------------------------------------------------------------ */

/** Lo que cuenta la hoja de ABP (el etiquetado del cuerpo técnico), para cuadrar los goles con Opta. */
export type GolesHoja = { goles: number; acciones: number; jornadas: number };

/* Una cifra de temporada de 0 a 3 (goles, penaltis) es tendencia: no se juzga como fortaleza ni carencia. */
const POCOS_TOTAL = 3;
const esTendencia = (l: LineaDia) => l.m.modo === "total" && l.valor <= POCOS_TOTAL;

function ContextoOpta({ area, lado, hoja }: { area: AreaDia; lado: LadoDia; hoja?: GolesHoja | null }) {
  const { docs, cargando } = useDocsOpta<[TablaOpta, TablaOpta]>(DOCS_OPTA.equipos, DOCS_OPTA.partidos);
  const [equiposT, partidosT] = docs;
  const ctx = useMemo(() => contextoDia(equiposT, partidosT, area, lado), [equiposT, partidosT, area, lado]);
  const [abierta, setAbierta] = useState("");
  const foto = useRef<HTMLDivElement>(null);

  if (cargando) return <Cargando texto="Leyendo los datos de Opta de la categoría…" />;
  if (!ctx || !ctx.lineas.length) {
    return (
      <p className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/65">
        Los datos de Opta llegan con la descarga de los lunes (o el botón «Opta» de Ajustes).
      </p>
    );
  }

  const juzgable = (l: LineaDia) => l.m.mejorAlto !== null && !l.pocos;
  const pos = (l: LineaDia) => l.grupo ?? l.categoria;
  const orden = ctx.lineas.filter((l) => juzgable(l) && !esTendencia(l) && pos(l).p != null).sort((a, b) => (pos(b).p ?? 0) - (pos(a).p ?? 0));
  /* 17/11/2026 (ronda 19): de mejor a peor puesto, para leerlo sin tabla; lo que es estilo o volumen, al final. */
  const lineasOrdenadas = [...ctx.lineas].sort((a, b) => {
    const pa = juzgable(a) && pos(a).p != null ? pos(a).p! : -1;
    const pb = juzgable(b) && pos(b).p != null ? pos(b).p! : -1;
    return pb - pa;
  });
  /* Los goles de Opta frente a los de la hoja: si no cuadran, se dice por qué. */
  const lineaGoles = area === "abp" ? ctx.lineas.find((l) => l.m.clave === (lado === "favor" ? "GoalSetPly" : "GoalSetPly|OPP")) : undefined;
  const golesOpta = lineaGoles ? Math.round(lineaGoles.valor) : null;
  const nG = (n: number) => `${n} ${n === 1 ? "gol" : "goles"}`;
  const cuadreGoles =
    hoja && golesOpta != null && golesOpta !== hoja.goles
      ? `${lado === "favor" ? "Goles a balón parado" : "Goles encajados a balón parado"}: la hoja de ABP cuenta ${nG(hoja.goles)} en ${hoja.acciones} acciones de ${hoja.jornadas} jornadas etiquetadas; Opta, ${nG(golesOpta)} en ${ctx.partidos} partidos. No miden lo mismo: la hoja es el etiquetado del cuerpo técnico (cada córner y falta con su desenlace, también la segunda jugada) y Opta aplica su propia regla de jugada a balón parado (y no cuenta los penaltis). Para la charla, la de la hoja: es la que se ve en el vídeo.`
      : "";
  /* 17/11/2026 (jueces, ronda 20): en banda, por qué Opta cuenta 223 saques y la hoja 219. */
  const lineaSaques = area === "banda" ? ctx.lineas.find((l) => l.m.modo === "pct" && l.casos != null) : undefined;
  const saquesOpta = lineaSaques?.casos != null ? Math.round(lineaSaques.casos) : null;
  const cuadreSaques =
    area === "banda" && hoja && saquesOpta != null && saquesOpta !== hoja.acciones
      ? /* 20/11/2026 (jueces, ronda 4): una frase corta; los porcentajes de esta tarjeta son de Opta y llevan su base de Opta. */
        `Aquí la base es Opta: ${saquesOpta} saques en ${ctx.partidos} partidos (los registra todos); el resto de la página usa la hoja, ${hoja.acciones} etiquetados en el vídeo.`
      : "";
  /*
  | 20/11/2026 (ronda 7, fútbol, ABP ofensivo): «Remates de córner 1,58 por
  | partido» (unos 19) no cuadraba con «Córners que acaban en remate 8,6 % de
  | 58» (unos 5). Cuentan cosas distintas: se dice con las dos cifras.
  */
  /* 27/11/2026 (jueces, ronda 11): «remates tras córner», con las mismas columnas que «¿Y frente al rival?» (antes ShotCrnrs, que sumaba también los bloqueados). */
  const lineaRematesCrnr = area === "abp" && lado === "favor" ? ctx.lineas.find((l) => l.m.clave === "RematesCrnr") : undefined;
  const lineaCrnrRemate = area === "abp" && lado === "favor" ? ctx.lineas.find((l) => l.m.clave === "CrnrRemate%") : undefined;
  const cuadreCorner =
    lineaRematesCrnr && lineaCrnrRemate && lineaCrnrRemate.casos != null && ctx.partidos > 0
      ? (() => {
          const remates = Math.round(lineaRematesCrnr.valor * ctx.partidos);
          const corners = Math.round(lineaCrnrRemate.casos);
          const conRemate = Math.round(((lineaCrnrRemate.valor <= 1 ? lineaCrnrRemate.valor * 100 : lineaCrnrRemate.valor) / 100) * corners);
          return `Córners: «remates tras córner» cuenta cada remate de la jugada, también el del rechace (unos ${remates} en ${ctx.partidos} partidos, la misma cifra que «¿Y frente al rival?»); «córners que acaban en remate» cuenta los córners con al menos un remate en la primera jugada (${conRemate} de ${corners}). Un córner puede dar varios remates: por eso la primera es mayor.`;
        })()
      : "";
  /*
  | 27/11/2026 (jueces, ronda 11, banda defensivo): «saques del rival que
  | llegan» y «saques del rival (volumen)» daban el mismo puesto (17º/20 y
  | 37º/40). Comprobado con las copias: cada una sale de su columna (ThrowInSc
  | ÷ ThrowIn frente a ThrowIn) y el puesto coincide de verdad. Se dice.
  */
  const mismoPuesto =
    area === "banda" && ctx.lineas.length === 2
      ? (() => {
          const [a, b] = ctx.lineas;
          const igual = (x: PosicionDia | null, y: PosicionDia | null) => !!x && !!y && x.puesto === y.puesto && x.de === y.de;
          return igual(a.grupo, b.grupo) && igual(a.categoria, b.categoria)
            ? `Las dos cifras dan el mismo puesto (${a.grupo ? `${a.grupo.puesto}º de ${a.grupo.de} en el grupo y ` : ""}${a.categoria.puesto}º de ${a.categoria.de} en la categoría) por casualidad: cada una sale de su propia cuenta de Opta (los saques, y de ellos los que llegan a ${lado === "favor" ? "un compañero" : "uno de los suyos"}).`
            : "";
        })()
      : "";
  const mejor = orden[0];
  const peor = orden.at(-1);
  const pobl = ctx.nGrupo ? "grupo" : "categoría";
  const quien = lado === "favor" ? "El Castilla" : "Lo que le hacen al Castilla";
  const hasta = hastaTexto(ctx.hasta);

  return (
    <div ref={foto} className="min-w-0">
    <Panel
      title={area === "abp" ? (lado === "favor" ? "Opta · nuestro balón parado en la categoría" : "Opta · el balón parado que nos hacen, en la categoría") : lado === "favor" ? "Opta · nuestros saques de banda en la categoría" : "Opta · los saques de banda del rival, en la categoría"}
      /* 17/12/2026 (estilo visual común, 2.ª vuelta, análisis): una línea; cómo se lee el puesto y las bases que no cuadran, al ⓘ de debajo. */
      subtitle={`${quien} en ${ctx.partidos} partidos, frente a ${ctx.nGrupo ? `su grupo (${ctx.nGrupo}) y ` : ""}la categoría (${ctx.nTotal})`}
      icon={Database}
      action={
        <span className="flex flex-wrap items-center gap-2" data-sin-captura>
          <AlLaboratorio />
          <BotonImagen objetivo={foto} nombre={`Opta ${area === "abp" ? "ABP" : "banda"} ${lado === "favor" ? "a favor" : "en contra"} - en la categoria`} />
        </span>
      }
    >
      {/* 11/12/2026: son las cifras de temporada que da Opta por equipo; los filtros de arriba no las cambian. */}
      {/* 17/12/2026 (estilo visual común, 2.ª vuelta): esa nota y los cuadres hoja/Opta (córners, goles, saques), al ⓘ: el gráfico ya no va detrás de cuatro párrafos. */}
      <p className="mb-3 flex items-center gap-1 text-[11px] text-white/50">
        Cifras de temporada de Opta · bases
        <InfoTip etiqueta="Bases de Opta y por qué no cuadran con la hoja">
          <span className="block">Cifras de temporada de Opta por equipo: los filtros de arriba no las cambian (sí todo lo de debajo). El puesto va del mejor al peor{lado === "contra" ? " (aquí, menos es mejor)" : ""}; en las de volumen, del que más al que menos.</span>
          {cuadreSaques ? <span className="mt-1.5 block">{cuadreSaques}</span> : null}
          {cuadreCorner ? <span className="mt-1.5 block">{cuadreCorner}</span> : null}
          {cuadreGoles ? <span className="mt-1.5 block">{cuadreGoles}</span> : null}
          {mismoPuesto ? <span className="mt-1.5 block">{mismoPuesto}</span> : null}
        </InfoTip>
      </p>
      {/* 27/12/2026 (jueces, marketing, saque de banda): un titular con puesto («13.º de 20 en saques que llegan a un compañero (83,1 % de 337)»). */}
      {area === "banda" && lineaSaques && !lineaSaques.pocos ? (
        <p className="mb-3 text-base font-bold leading-snug text-white">
          {pos(lineaSaques).puesto}.º de {pos(lineaSaques).de} en {lineaSaques.m.nombre.charAt(0).toLocaleLowerCase("es-ES")}
          {lineaSaques.m.nombre.slice(1)} ({textoAbp(lineaSaques.m, lineaSaques.valor)}
          {lineaSaques.casos != null ? ` de ${Math.round(lineaSaques.casos)}` : ""})
          {lineaSaques.m.mejorAlto === false ? <span className="ml-1 text-[12px] font-normal text-white/55">· menos es mejor</span> : null}
        </p>
      ) : null}
      {/* 27/12/2026 (jueces, análisis): «conservamos 66 %» (vídeo) y «llegan a un compañero 83 %» (Opta) parecían contradecirse: cada una mide una cosa. */}
      {area === "banda" ? (
        <p className="-mt-2 mb-3 text-[12px] text-white/60">
          {lado === "favor"
            ? "Opta cuenta el primer toque (si lo recibe un compañero); el vídeo, «conservamos», si la jugada acaba con el balón para nosotros."
            : "Opta cuenta el primer toque (si lo recibe uno de los suyos); el vídeo, «recuperamos», quién se queda el balón al final de la jugada."}
        </p>
      ) : null}
      {mejor && peor && mejor !== peor && (
        <div className="mb-4 space-y-1 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[13px] leading-relaxed text-white/85">
          <p>
            <b style={{ color: MEJOR }}>Lo mejor:</b> {mejor.m.nombre.toLowerCase()}, {textoAbp(mejor.m, mejor.valor)}
            {mejor.m.modo === "pp" ? " por partido" : ""} ({pos(mejor).puesto}º de {pos(mejor).de} en su {pobl}).
          </p>
          <p>
            <b style={{ color: PEOR }}>Lo peor:</b> {peor.m.nombre.toLowerCase()}, {textoAbp(peor.m, peor.valor)}
            {peor.m.modo === "pp" ? " por partido" : ""} ({pos(peor).puesto}º de {pos(peor).de} en su {pobl}).
          </p>
        </div>
      )}


      {/* 27/12/2026 (jueces, análisis): en ABP, con «Lo mejor / Lo peor» a la vista, las nueve cifras se pliegan (los goles ya salían en las tarjetas, en «¿Es lo de siempre?» y en «Frente al rival»). */}
      <PliegaSi plegar={lineasOrdenadas.length > 3 && Boolean(mejor && peor && mejor !== peor)} resumen={`Las ${lineasOrdenadas.length} cifras con su puesto`}>
      <ul className="divide-y divide-white/[0.06]">
        {lineasOrdenadas.map((l) => {
          const abiertaEsta = abierta === l.m.clave;
          const estilo = l.m.mejorAlto === null;
          return (
            <li key={l.m.clave} className="min-w-0 py-2.5">
              <div className="flex min-w-0 items-baseline gap-2">
                <button
                  type="button"
                  onClick={() => setAbierta(abiertaEsta ? "" : l.m.clave)}
                  aria-expanded={abiertaEsta}
                  title="Pulsa para ver qué mide"
                  className="min-w-0 flex-1 truncate text-left text-[13px] text-white/85 underline decoration-dotted underline-offset-4 hover:text-white"
                >
                  {l.m.nombre}
                  {l.m.mejorAlto === false && <span className="ml-1.5 text-[11px] text-white/55">(menos es mejor)</span>}
                  {estilo && <span className="ml-1.5 text-[11px] text-white/50">(volumen)</span>}
                  {esTendencia(l) && !estilo && <span className="ml-1.5 text-[11px] text-white/50">· tendencia, pocos casos</span>}
                </button>
                <span className="shrink-0 text-[13px] font-semibold tabular-nums text-white">
                  {textoAbp(l.m, l.valor)}
                  <span className="ml-1 text-[11px] font-normal text-white/55">
                    {/* 27/12/2026 (jueces, análisis): «9,6 % de 83» chocaba con «1,9 remates por cada 10 córners»: éste es el córner con remate en la PRIMERA jugada. */}
                    {l.m.modo === "pct" && l.casos != null ? `de ${Math.round(l.casos)}${l.m.clave === "CrnrRemate%" ? " · 1.ª jugada" : ""} (Opta)` : UNIDAD[l.m.modo]}
                  </span>
                </span>
              </div>
              {l.pocos ? (
                <p className="mt-1 text-[11px] text-white/45">Muy pocos intentos para ponerlo en la tabla.</p>
              ) : (
                <div className="mt-1.5 space-y-1">
                  {l.grupo && <Pista pos={l.grupo} juzgable={juzgable(l) && !esTendencia(l)} rotulo="Su grupo" />}
                  <Pista pos={l.categoria} juzgable={juzgable(l) && !esTendencia(l)} rotulo="Categoría" />
                </div>
              )}
              {abiertaEsta && (
                <p className="mt-1.5 text-[11px] leading-relaxed text-white/50">
                  {l.m.comoLeer}
                  {l.grupo?.mediana != null ? ` Mediana del grupo: ${textoAbp(l.m, l.grupo.mediana)}.` : ""}
                  {l.categoria.mediana != null ? ` Mediana de la categoría: ${textoAbp(l.m, l.categoria.mediana)}.` : ""}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      </PliegaSi>
      <Fuente>
        Fuente: Opta{hasta ? ` · ${hasta}` : ""}.{area === "abp" ? " Goles en la temporada; el resto, por partido o en porcentaje." : ""}
      </Fuente>
    </Panel>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  2. Cada saque (opta:abp-eventos + opta:remates)                    */
/* ------------------------------------------------------------------ */

type DatosSaques = { saques: Saque[]; remates: Remate[]; equipos: string[]; cargando: boolean };

function useSaquesOpta(): DatosSaques {
  const { docs, cargando } = useDocsOpta<[TablaOpta, TablaOpta, TablaOpta, TablaOpta]>(DOCS_OPTA.abpEventos, DOCS_OPTA.remates, DOCS_OPTA.jugadores, DOCS_OPTA.castilla);
  const [abpT, rematesT, jugadoresT, castillaT] = docs;
  return useMemo(() => {
    const pista = pistaDe(aObjetos(jugadoresT), aObjetos(castillaT));
    const remates = rematesDe(rematesT, pista);
    const saques = saquesDe(abpT, remates, pista);
    const equipos = [...new Set(saques.map((s) => s.teamId).filter(Boolean))];
    return { saques, remates, equipos, cargando };
  }, [abpT, rematesT, jugadoresT, castillaT, cargando]);
}

/** Partidos del Castilla y el último, de todos sus saques (de los dos lados). */
function partidosCastilla(ss: Saque[]) {
  const suyos = ss.filter((s) => s.teamId === CASTILLA_OPTA || s.rivalId === CASTILLA_OPTA);
  return { n: new Set(suyos.map((s) => s.partido)).size, hasta: suyos.reduce((m, s) => (s.fecha > m ? s.fecha : m), "") };
}

/** «27,9 %» con su detalle, o «3 de 15» si hay pocos. */
function cifraPct(
  r: ResumenSaques,
  aciertos: number,
  valor: number | null,
  cat: number | null,
  puesto: PosicionDia | null,
): { valor: string; detalle: string; tono?: string } {
  if (r.n < MUESTRA_PCT) return { valor: `${aciertos} de ${r.n}`, detalle: "pocos saques para un porcentaje" };
  const partes = [`${aciertos} de ${r.n}`, cat != null ? `categoría ${pct(cat)}` : "", puesto ? `${puesto.puesto}º de ${puesto.de}` : ""].filter(Boolean);
  return { valor: pct(valor), detalle: partes.join(" · "), tono: puesto ? colorDe(puesto.p, true) : undefined };
}

function TablaLanzadores({ ss, lado, max = 8 }: { ss: Saque[]; lado: LadoDia; max?: number }) {
  const tabla = lanzadores(ss);
  if (!tabla.length) return null;
  const equipoDe = (n: string) => ss.find((s) => s.lanzador === n)?.equipo ?? "";
  return (
    <div className="min-w-0 overflow-x-auto">
      <h3 className="mb-1 text-[13px] font-semibold text-white">{lado === "favor" ? "Quién los saca" : "Quién nos los saca"}</h3>
      <table className="w-full min-w-[340px] text-left text-[12px] tabular-nums">
        <thead>
          <tr className="border-b border-white/10 text-[11px] text-white/50">
            <th className="py-1.5 pr-2 font-semibold">Lanzador</th>
            <th className="py-1.5 pr-2 text-right font-semibold">Saques</th>
            <th className="py-1.5 pr-2 text-right font-semibold">Llegan</th>
            <th className="py-1.5 pr-2 text-right font-semibold">Remate</th>
            <th className="py-1.5 text-right font-semibold" title="Goles esperados">G. esp.</th>
          </tr>
        </thead>
        <tbody>
          {tabla.slice(0, max).map((l) => (
            <tr key={l.lanzador} className="border-b border-white/[0.06]">
              <td className="max-w-[170px] truncate py-1.5 pr-2 text-white/85">
                {l.lanzador}
                {lado === "contra" && <span className="ml-1 text-[11px] text-white/40">{equipoDe(l.lanzador)}</span>}
              </td>
              <td className="py-1.5 pr-2 text-right text-white/75">{l.n}</td>
              <td className="py-1.5 pr-2 text-right text-white/75">{l.completos}</td>
              <td className="py-1.5 pr-2 text-right text-white/75">{l.conRemate}</td>
              <td className="py-1.5 text-right text-white/75">{coma(l.xG, 2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------------- ABP: córners y faltas al área ---------------- */

type TipoAbp = "corner" | "falta";

function SaquesAbp({ lado }: { lado: LadoDia }) {
  const { saques: todosSaques, remates: todosRemates, equipos, cargando } = useSaquesOpta();
  /* 18/11/2026: nuestro corte de B2 si está; si no, ProVision en ese segundo. */
  const clip = useEnlaceClipOpta();
  const [tipoElegido, setTipo] = useState<TipoAbp>("corner");
  /* 11/12/2026: los filtros comunes de la pestaña (partidos, parte, marcador, saques y remate). */
  const { f: filtros } = useFiltrosAbp();
  const fotoSaques = useRef<HTMLDivElement>(null);
  const fotoRemates = useRef<HTMLDivElement>(null);
  const saques = useMemo(() => filtraSaques(todosSaques, filtros, lado), [todosSaques, filtros, lado]);
  const remates = useMemo(() => {
    const ok = admiteRemate(filtros);
    const partidos = new Set(saques.map((s) => s.partido));
    return todosRemates.filter((r) => ok(r) && partidos.has(r.partido));
  }, [todosRemates, saques, filtros]);

  if (cargando) return <Cargando texto="Leyendo cada córner y falta de la categoría…" alto="h-64" />;
  if (!todosSaques.length) return null;
  const tiposVisibles = ([
    { key: "corner", label: "Córners" },
    { key: "falta", label: "Faltas al área" },
  ] as const).filter((o) => filtros.saques.includes(o.key));
  if (!tiposVisibles.length) return <p className="text-sm text-white/60">Elige córner o falta lateral en los filtros de arriba para ver cada saque.</p>;
  const tipo: TipoAbp = tiposVisibles.some((o) => o.key === tipoElegido) ? tipoElegido : tiposVisibles[0].key;
  const pie = `Opta · ${textoFiltros(filtros)}`;

  const delTipo = saques.filter((s) => (tipo === "corner" ? s.abp === "corner" : esFaltaAlArea(s)));
  const nuestros = deEquipo(delTipo, CASTILLA_OPTA, lado);
  const r = resumenSaques(nuestros);
  const cat = resumenSaques(delTipo);
  const jugados = partidosCastilla(saques);
  const favor = lado === "favor";
  const puestoRemate = r.n >= MUESTRA_PCT ? puestoSaques(delTipo, equipos, lado, (x) => x.pctRemate, favor) : null;
  const remate = cifraPct(r, r.conRemate, r.pctRemate, cat.pctRemate, puestoRemate);
  const llegan = cifraPct(r, r.completos, r.pctCompleto, cat.pctCompleto, null);

  const zonas = ORDEN_ZONAS.map((z) => ({ z, ...resumenSaques(nuestros.filter((s) => zonaCaida(s) === z)) })).filter((z) => z.n > 0);
  const sit = SITUACIONES_DE[tipo];
  const susRemates = remates.filter((x) => sit.includes(x.situacion) && (favor ? x.teamId === CASTILLA_OPTA : x.rivalId === CASTILLA_OPTA));
  const tiradores = rematadores(susRemates);
  const nombreTipo = tipo === "corner" ? "córners" : "faltas al área";
  const hasta = hastaTexto(jugados.hasta);

  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {tiposVisibles.length > 1 && <Segmented ariaLabel="Qué saque" options={[...tiposVisibles]} value={tipo} onChange={setTipo} />}
        <AlLaboratorio />
      </div>

      {r.n === 0 ? (
        <p className="text-sm text-white/60">{favor ? `El Castilla no ha sacado ${nombreTipo} esta temporada.` : `No le han sacado ${nombreTipo} al Castilla esta temporada.`}</p>
      ) : (
        <div ref={fotoSaques} className="min-w-0">
          <div className="mb-2 flex justify-end" data-sin-captura>
            <BotonImagen objetivo={fotoSaques} nombre={`${favor ? "Nuestros" : "Sus"} ${nombreTipo} - donde caen`} />
          </div>
          <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
            <Cifra rotulo={favor ? "Saques" : "Nos sacan"} valor={String(r.n)} detalle={jugados.n ? `${coma(r.n / jugados.n, 2)} por partido en ${jugados.n} partidos` : undefined} />
            <Cifra rotulo={`Acaban en remate${favor ? "" : " suyo"}`} valor={remate.valor} detalle={remate.detalle} tono={remate.tono} />
            <Cifra rotulo="Goles esperados de la jugada" valor={coma(r.xG, 2)} detalle={`${r.goles} ${r.goles === 1 ? "gol" : "goles"} en la misma jugada`} />
            <Cifra rotulo={favor ? "Llegan a un compañero" : "Llegan a uno de los suyos"} valor={llegan.valor} detalle={llegan.detalle} />
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="min-w-0">
              <h3 className="mb-1 text-[13px] font-semibold text-white">Dónde caen</h3>
              <CampoOpta vertical mitad ariaLabel={`Dónde caen los ${nombreTipo} ${favor ? "del Castilla" : "que le sacan al Castilla"}`} maxAlto={420}>
                {(p) =>
                  nuestros.map((s, i) => {
                    const [x1, y1] = p(s.x, s.y);
                    const [x2, y2] = p(s.finX, s.finY);
                    const gol = s.remates.some((x) => x.gol);
                    const conRemate = s.remates.length > 0;
                    const color = gol ? SOBRE_CESPED.gol : conRemate ? SOBRE_CESPED.verde : s.completo ? "rgba(255,255,255,0.75)" : SOBRE_CESPED.rival;
                    return (
                      <a key={i} href={clip(s, "passes")} target="_blank" rel="noopener noreferrer" style={{ cursor: "pointer" }}>
                        <line x1={x1} y1={y1} x2={x2} y2={y2} style={{ stroke: color, strokeOpacity: 0.16, strokeWidth: 2 }} />
                        <circle cx={x2} cy={y2} r={conRemate ? 10 : 7} style={{ fill: color, fillOpacity: conRemate ? 0.95 : 0.55, stroke: "rgba(0,0,0,0.4)", strokeWidth: 1.5 }}>
                          <title>{`${fechaCorta(s.fecha)} ${s.minuto}′ · ${s.lanzador}${s.receptor ? ` a ${s.receptor}` : ""} · ${favor ? `contra ${s.rival}` : s.equipo} · pincha: vídeo en Opta`}</title>
                        </circle>
                      </a>
                    );
                  })
                }
              </CampoOpta>
              <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/55">
                <Punto color={SOBRE_CESPED.gol}>Gol en la jugada</Punto>
                <Punto color={SOBRE_CESPED.verde}>Acaba en remate</Punto>
                <Punto color="rgba(255,255,255,0.75)">Llega a un compañero</Punto>
                <Punto color={SOBRE_CESPED.rival}>No llega</Punto>
              </p>
              <p className="mt-1 text-[11px] text-white/45">Visto desde quien saca{favor ? "" : " (el rival ataca hacia arriba: es nuestra área)"}.</p>
            </div>

            <div className="min-w-0 space-y-4">
              {zonas.length > 0 && (
                <div className="min-w-0 overflow-x-auto">
                  <h3 className="mb-1 text-[13px] font-semibold text-white">Por zona de caída</h3>
                  <table className="w-full min-w-[320px] text-left text-[12px] tabular-nums">
                    <thead>
                      <tr className="border-b border-white/10 text-[11px] text-white/50">
                        <th className="py-1.5 pr-2 font-semibold">Zona (desde el lado del saque)</th>
                        <th className="py-1.5 pr-2 text-right font-semibold">Saques</th>
                        <th className="py-1.5 pr-2 text-right font-semibold">Con remate</th>
                        <th className="py-1.5 text-right font-semibold" title="Goles esperados">G. esp.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {zonas.map((z) => (
                        <tr key={z.z} className="border-b border-white/[0.06]">
                          <td className="py-1.5 pr-2 text-white/80">{z.z}</td>
                          <td className="py-1.5 pr-2 text-right text-white/75">{z.n}</td>
                          <td className="py-1.5 pr-2 text-right text-white/75">{z.conRemate}</td>
                          <td className="py-1.5 text-right text-white/75">{coma(z.xG, 2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <TablaLanzadores ss={nuestros} lado={lado} />
            </div>
          </div>
          <p className="mt-3 text-[10.5px] text-white/40">{pie}</p>
        </div>
      )}

      {susRemates.length > 0 && (
        <div ref={fotoRemates} className="mt-6 min-w-0">
        <div className="mb-2 flex justify-end" data-sin-captura>
          <BotonImagen objetivo={fotoRemates} nombre={`${favor ? "Nuestros" : "Sus"} remates de ${tipo === "corner" ? "corner" : "falta"}`} />
        </div>
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="min-w-0">
            <h3 className="mb-1 text-[13px] font-semibold text-white">
              {favor ? "Nuestros remates" : "Sus remates"} de {tipo === "corner" ? "córner" : "falta"}: {susRemates.length}
            </h3>
            <CampoOpta vertical mitad ariaLabel={`Remates de ${tipo === "corner" ? "córner" : "falta"} ${favor ? "del Castilla" : "contra el Castilla"}`} maxAlto={420}>
              {(p) =>
                susRemates.map((x, i) => {
                  const [cx, cy] = p(x.x, x.y);
                  const color = x.gol ? SOBRE_CESPED.gol : x.aPuerta ? SOBRE_CESPED.puerta : SOBRE_CESPED.fuera;
                  return (
                    <a key={i} href={clip(x, "shots")} target="_blank" rel="noopener noreferrer" style={{ cursor: "pointer" }}>
                    <circle cx={cx} cy={cy} r={6 + Math.sqrt(x.xG) * 22} style={{ fill: color, fillOpacity: 0.8, stroke: "rgba(0,0,0,0.45)", strokeWidth: 1.5 }}>
                      <title>{`${fechaCorta(x.fecha)} ${x.minuto}′ · ${x.tirador} · xG ${coma(x.xG, 2)}${x.gol ? " · GOL" : ""} · pincha: vídeo en Opta`}</title>
                    </circle>
                    </a>
                  );
                })
              }
            </CampoOpta>
            <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/55">
              <Punto color={SOBRE_CESPED.gol}>Gol</Punto>
              <Punto color={SOBRE_CESPED.puerta}>A puerta</Punto>
              <Punto color={SOBRE_CESPED.fuera}>Fuera o bloqueado</Punto>
              <span>El tamaño son los goles esperados del remate.</span>
            </p>
            <p className="mt-1 text-[11px] text-white/45">
              Todos los remates que Opta marca como {tipo === "corner" ? "córner" : "falta (directa o en jugada)"}, también los de la segunda jugada.
            </p>
          </div>
          <div className="min-w-0 overflow-x-auto">
            <h3 className="mb-1 text-[13px] font-semibold text-white">{favor ? "Quién remata" : "Quién nos remata"}</h3>
            <table className="w-full min-w-[320px] text-left text-[12px] tabular-nums">
              <thead>
                <tr className="border-b border-white/10 text-[11px] text-white/50">
                  <th className="py-1.5 pr-2 font-semibold">Rematador</th>
                  <th className="py-1.5 pr-2 text-right font-semibold">Remates</th>
                  <th className="py-1.5 pr-2 text-right font-semibold">De cabeza</th>
                  <th className="py-1.5 pr-2 text-right font-semibold">A puerta</th>
                  <th className="py-1.5 pr-2 text-right font-semibold">Goles</th>
                  <th className="py-1.5 text-right font-semibold" title="Goles esperados">G. esp.</th>
                </tr>
              </thead>
              <tbody>
                {tiradores.slice(0, 8).map((t) => (
                  <tr key={`${t.tirador}|${t.equipo}`} className="border-b border-white/[0.06]">
                    <td className="max-w-[170px] truncate py-1.5 pr-2 text-white/85">
                      {t.tirador}
                      {!favor && <span className="ml-1 text-[11px] text-white/40">{t.equipo}</span>}
                    </td>
                    <td className="py-1.5 pr-2 text-right text-white/75">{t.remates}</td>
                    <td className="py-1.5 pr-2 text-right text-white/75">{t.cabeza}</td>
                    <td className="py-1.5 pr-2 text-right text-white/75">{t.aPuerta}</td>
                    <td className="py-1.5 pr-2 text-right text-white/75">{t.goles}</td>
                    <td className="py-1.5 text-right text-white/75">{coma(t.xG, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <p className="mt-3 text-[10.5px] text-white/40">{pie}</p>
        </div>
      )}

      <Fuente>
        Fuente: Opta{hasta ? ` · ${hasta}` : ""}. «Acaba en remate» es en la misma jugada (la secuencia de Opta, como su «córners que acaban en remate»).
        {tipo === "falta" ? " Faltas al área: sacadas en campo rival y que caen en el área." : ""}
      </Fuente>
    </div>
  );
}

/* ---------------- Saque de banda ---------------- */

function SaquesBanda({ lado }: { lado: LadoDia }) {
  const { saques: todosSaques, equipos, cargando } = useSaquesOpta();
  const clip = useEnlaceClipOpta();
  /* 11/12/2026: los filtros comunes (partidos, parte, marcador) e imagen de cada bloque. */
  const { f: filtros } = useFiltrosAbp();
  const saques = useMemo(() => filtraSaques(todosSaques, filtros, lado), [todosSaques, filtros, lado]);
  const foto = useRef<HTMLDivElement>(null);

  if (cargando) return <Cargando texto="Leyendo cada saque de banda de la categoría…" alto="h-64" />;
  if (!saques.length) return null;

  const banda = saques.filter((s) => s.abp === "banda");
  const nuestros = deEquipo(banda, CASTILLA_OPTA, lado);
  if (!nuestros.length) return null;
  const favor = lado === "favor";
  const r = resumenSaques(nuestros);
  const cat = resumenSaques(banda);
  const jugados = partidosCastilla(saques);
  const llegan = cifraPct(r, r.completos, r.pctCompleto, cat.pctCompleto, puestoSaques(banda, equipos, lado, (x) => x.pctCompleto, favor));
  const remate = cifraPct(r, r.conRemate, r.pctRemate, cat.pctRemate, puestoSaques(banda, equipos, lado, (x) => x.pctRemate, favor));
  const hasta = hastaTexto(jugados.hasta);

  const alturas = ALTURAS_BANDA.map((a) => {
    const suyos = nuestros.filter((s) => alturaBanda(s) === a.key);
    const deCat = banda.filter((s) => alturaBanda(s) === a.key);
    return { ...a, r: resumenSaques(suyos), cat: resumenSaques(deCat) };
  }).filter((a) => a.r.n > 0);

  /* Frente a la categoría en esa altura: verde si es mejor, naranja si peor. */
  const tonoFrente = (v: number | null, ref: number | null, n: number) => {
    if (v == null || ref == null || n < MUESTRA_PCT) return undefined;
    const mejor = favor ? v > ref : v < ref;
    return Math.abs(v - ref) < 0.01 ? undefined : mejor ? MEJOR : PEOR;
  };

  return (
    <div ref={foto} className="min-w-0">
      <div className="mb-2 flex justify-end" data-sin-captura>
        <BotonImagen objetivo={foto} nombre={`Saques de banda ${favor ? "a favor" : "en contra"} - Opta`} />
      </div>
      <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Cifra rotulo={favor ? "Saques de banda" : "Saques del rival"} valor={String(r.n)} detalle={jugados.n ? `${coma(r.n / jugados.n)} por partido en ${jugados.n} partidos` : undefined} />
        <Cifra rotulo={favor ? "Llegan a un compañero" : "Llegan a uno de los suyos"} valor={llegan.valor} detalle={llegan.detalle} tono={llegan.tono} />
        <Cifra rotulo={favor ? "Acaban en remate" : "Acaban en remate suyo"} valor={remate.valor} detalle={remate.detalle} tono={remate.tono} />
        <Cifra rotulo="Goles esperados de la jugada" valor={coma(r.xG, 2)} detalle={`${r.goles} ${r.goles === 1 ? "gol" : "goles"} en la misma jugada`} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <h3 className="mb-1 text-[13px] font-semibold text-white">Desde dónde se sacan</h3>
          <CampoOpta ariaLabel={`Saques de banda ${favor ? "del Castilla" : "del rival contra el Castilla"}`}>
            {(p) =>
              nuestros.map((s, i) => {
                const [x1, y1] = p(s.x, Math.min(101, Math.max(-1, s.y)));
                const [x2, y2] = p(s.finX, s.finY);
                const conRemate = s.remates.length > 0;
                const color = conRemate ? SOBRE_CESPED.verde : s.completo ? "rgba(255,255,255,0.75)" : SOBRE_CESPED.rival;
                return (
                  <a key={i} href={clip(s, "passes")} target="_blank" rel="noopener noreferrer" style={{ cursor: "pointer" }}>
                    <line x1={x1} y1={y1} x2={x2} y2={y2} style={{ stroke: color, strokeOpacity: conRemate ? 0.6 : 0.14, strokeWidth: 2 }} />
                    <circle cx={x1} cy={y1} r={conRemate ? 10 : 6} style={{ fill: color, fillOpacity: conRemate ? 0.95 : 0.6, stroke: "rgba(0,0,0,0.4)", strokeWidth: 1.5 }}>
                      <title>{`${fechaCorta(s.fecha)} ${s.minuto}′ · ${s.lanzador}${s.receptor ? ` a ${s.receptor}` : ""} · ${favor ? `contra ${s.rival}` : s.equipo} · pincha: vídeo en Opta`}</title>
                    </circle>
                  </a>
                );
              })
            }
          </CampoOpta>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/55">
            <Punto color={SOBRE_CESPED.verde}>Acaba en remate</Punto>
            <Punto color="rgba(255,255,255,0.75)">Llega a un compañero</Punto>
            <Punto color={SOBRE_CESPED.rival}>No llega</Punto>
          </p>
          <p className="mt-1 text-[11px] text-white/45">
            {favor ? "Atacamos hacia la derecha." : "El rival ataca hacia la derecha: nuestra portería es la de la derecha."} El punto es el saque; la línea, adónde va.
          </p>
        </div>

        <div className="min-w-0 space-y-4">
          <div className="min-w-0 overflow-x-auto">
            <h3 className="mb-1 text-[13px] font-semibold text-white">Por altura del campo, frente a la categoría</h3>
            <table className="w-full min-w-[340px] text-left text-[12px] tabular-nums">
              <thead>
                <tr className="border-b border-white/10 text-[11px] text-white/50">
                  <th className="py-1.5 pr-2 font-semibold">Altura</th>
                  <th className="py-1.5 pr-2 text-right font-semibold">Saques</th>
                  <th className="py-1.5 pr-2 text-right font-semibold" title="Llegan a un compañero · la categoría en esa altura">Llegan (cat.)</th>
                  <th className="py-1.5 text-right font-semibold" title="Acaban en remate en la misma jugada · la categoría en esa altura">Remate (cat.)</th>
                </tr>
              </thead>
              <tbody>
                {alturas.map((a) => (
                  <tr key={a.key} className="border-b border-white/[0.06]" title={a.detalle}>
                    <td className="py-1.5 pr-2 text-white/80">{a.nombre}</td>
                    <td className="py-1.5 pr-2 text-right text-white/75">{a.r.n}</td>
                    <td className="py-1.5 pr-2 text-right text-white/75">
                      <span style={{ color: tonoFrente(a.r.pctCompleto, a.cat.pctCompleto, a.r.n) }}>{a.r.n >= MUESTRA_PCT ? pct(a.r.pctCompleto) : `${a.r.completos} de ${a.r.n}`}</span>
                      <span className="ml-1 text-[11px] text-white/40">({pct(a.cat.pctCompleto)})</span>
                    </td>
                    <td className="py-1.5 text-right text-white/75" title={`${a.r.conRemate} de ${a.r.n}`}>
                      {/* Los remates son pocos: el porcentaje va sin color. */}
                      {a.r.n >= MUESTRA_PCT ? pct(a.r.pctRemate) : `${a.r.conRemate} de ${a.r.n}`}
                      <span className="ml-1 text-[11px] text-white/40">({pct(a.cat.pctRemate)})</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1 text-[11px] text-white/45">Entre paréntesis, la categoría entera en esa altura (vista desde quien saca). Los remates son pocos: se comparan, pero no se colorean.</p>
          </div>
          <TablaLanzadores ss={nuestros} lado={lado} max={6} />
        </div>
      </div>

      <Fuente>
        Fuente: Opta{hasta ? ` · ${hasta}` : ""} · {textoBanda(filtros)}. «Acaba en remate» es en la misma jugada (la secuencia de Opta): también cuenta el remate que llega tras varios pases.
      </Fuente>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Lo que montan las pantallas                                        */
/* ------------------------------------------------------------------ */

/** La pestaña «Categoría · Opta» de ABP ofensivo (favor) y defensivo (contra). */
export function OptaAbpDia({ lado, hoja }: { lado: LadoDia; hoja?: GolesHoja | null }) {
  /* 11/12/2026: un solo juego de filtros para toda la pestaña (sin penaltis por defecto). */
  return (
    <ProveedorFiltrosAbp>
    <div className="space-y-5">
      <BarraFiltrosAbp lado={lado} />
      <ContextoOpta area="abp" lado={lado} hoja={hoja} />
      {/* 10/12/2026: goles, remates y xG de cada equipo de la categoría, en once visualizaciones plegables. */}
      <AbpEquipoAEquipo lado={lado} />
      <Plegado
        titulo={lado === "favor" ? "Cada córner y falta de la temporada" : "Cada córner y falta que nos han sacado"}
        detalle="Dónde caen, remates, lanzadores y rematadores, evento a evento. Se carga al abrirlo (≈6 MB)."
      >
        <SaquesAbp lado={lado} />
      </Plegado>
    </div>
    </ProveedorFiltrosAbp>
  );
}

/** La pestaña «Categoría · Opta» de saque de banda ofensivo (favor) y defensivo (contra). */
/*
| 27/11/2026 (jueces, ronda 11, saque de banda): las dos bases de la pantalla
| (la hoja y Opta) dichas en una línea ARRIBA, junto a la conclusión, y no
| sólo en el bloque de la categoría. Usa los mismos documentos ligeros que ese
| bloque (opta:equipos y opta:partidos, compartidos: no se bajan dos veces).
| Si Opta no ha llegado o cuenta lo mismo, no sale nada.
*/
/** `enLinea` (17/12/2026, estilo visual común): el texto suelto, para ir dentro de un ⓘ. */
export function NotaBasesBanda({ lado, hoja, enLinea = false }: { lado: LadoDia; hoja?: GolesHoja | null; enLinea?: boolean }) {
  const { docs } = useDocsOpta<[TablaOpta, TablaOpta]>(DOCS_OPTA.equipos, DOCS_OPTA.partidos);
  const [equiposT, partidosT] = docs;
  const ctx = useMemo(() => contextoDia(equiposT, partidosT, "banda", lado), [equiposT, partidosT, lado]);
  const linea = ctx?.lineas.find((l) => l.m.modo === "pct" && l.casos != null);
  if (!hoja || !linea || linea.casos == null) return null;
  const saquesOpta = Math.round(linea.casos);
  const llegan = `${coma(linea.valor * 100, 0)} %`;
  if (enLinea) {
    return (
      <span className="mt-1.5 block">
        Cifras del vídeo: {hoja.acciones} saques {lado === "favor" ? "" : "del rival "}etiquetados y cómo acaba la jugada. Opta registra {saquesOpta} en {ctx?.partidos ?? hoja.jornadas} partidos y sólo mira el primer toque
        («llegan a {lado === "favor" ? "un compañero" : "uno de los suyos"}», {llegan}); sus cifras, sólo en «¿Y frente al rival?» y «¿Y frente a la categoría?».
      </span>
    );
  }
  /* 05/12/2026 (jueces): para el entrenador, una frase; el detalle técnico, tras la «i». */
  return (
    <details className="mt-2 text-[12px] leading-snug text-white/65">
      <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1.5 [&::-webkit-details-marker]:hidden">
        <Info size={13} className="shrink-0" style={{ color: "var(--rmcf-gold-ink)" }} aria-hidden />
        <span>Cifras del vídeo ({hoja.acciones} saques); las de Opta, aparte.</span>
      </summary>
      <p className="mt-1 [overflow-wrap:anywhere]">
        Esta parte usa la hoja, {hoja.acciones} saques {lado === "favor" ? "" : "del rival "}etiquetados en el vídeo, y cuenta cómo acaba la jugada.
        {" "}Opta registra {saquesOpta} en {ctx?.partidos ?? hoja.jornadas} partidos y sólo mira el primer toque («llegan a {lado === "favor" ? "un compañero" : "uno de los suyos"}», {llegan}). Por eso no coinciden; las cifras de Opta sólo salen en «¿Y frente al rival?» y «¿Y frente a la categoría?».
      </p>
    </details>
  );
}

/*
| 14/12/2026 (jueces, tercera vuelta, análisis): las tarjetas de ABP a favor y
| en contra decían «menos es mejor» sin decir frente a qué. Esta es la
| referencia del grupo en Opta para una cifra: el Castilla, la mediana de los
| equipos de su grupo y su puesto. Es otra fuente (Opta registra todos los
| saques con su propia regla), por eso se dice. Sin dato, cadena vacía.
*/
export function useReferenciaGrupoAbp(lado: LadoDia) {
  const { docs } = useDocsOpta<[TablaOpta, TablaOpta]>(DOCS_OPTA.equipos, DOCS_OPTA.partidos);
  const [equiposT, partidosT] = docs;
  const ctx = useMemo(() => contextoDia(equiposT, partidosT, "abp", lado), [equiposT, partidosT, lado]);
  return useCallback(
    (clave: string, que?: string) => {
      const l = ctx?.lineas.find((x) => x.m.clave === clave);
      if (!l) return "";
      const pos = l.grupo ?? l.categoria;
      if (pos.mediana == null) return "";
      const unidad = UNIDAD[l.m.modo];
      return `Referencia Opta, ${que ?? l.m.nombre.toLowerCase()}${unidad ? ` ${unidad}` : ""}: el Castilla ${textoAbp(l.m, l.valor)}, mediana ${l.grupo ? "de su grupo" : "de la categoría"} ${textoAbp(l.m, pos.mediana)} (${pos.puesto}.º de ${pos.de}${l.m.mejorAlto === false ? "; 1.º, el que menos concede" : ""}).`;
    },
    [ctx],
  );
}

/**
 * 17/12/2026 (estilo visual común, 2.ª vuelta, fútbol y marketing): el `Delta` de
 * una tarjeta de ABP frente a la mediana del grupo, con las DOS cifras de Opta (el
 * Castilla y la mediana, por partido: misma fuente y misma regla). Devuelve el %
 * de diferencia y si en esa cifra más es mejor; null sin dato.
 */
/** `area` (27/12/2026): también el saque de banda («banda»), con las mismas cuentas; por defecto, ABP. */
export function useDeltaGrupoAbp(lado: LadoDia, area: AreaDia = "abp") {
  const { docs } = useDocsOpta<[TablaOpta, TablaOpta]>(DOCS_OPTA.equipos, DOCS_OPTA.partidos);
  const [equiposT, partidosT] = docs;
  const ctx = useMemo(() => contextoDia(equiposT, partidosT, area, lado), [equiposT, partidosT, area, lado]);
  return useCallback(
    (
      clave: string,
    ): {
      pct: number;
      mejorAlto: boolean | null;
      /** 27/12/2026 (jueces): la cifra de Opta del Castilla y la mediana, como se escriben, para ponerlas junto al % (la de la hoja no es la misma). */
      valorTexto: string;
      medianaTexto: string;
      /** «por partido», «en la temporada» o vacío (porcentaje). */
      unidad: string;
      puesto: number;
      de: number;
      enGrupo: boolean;
    } | null => {
      const l = ctx?.lineas.find((x) => x.m.clave === clave);
      if (!l || l.valor == null) return null;
      const pos = l.grupo ?? l.categoria;
      if (pos.mediana == null || !pos.mediana) return null;
      return {
        pct: (l.valor / pos.mediana - 1) * 100,
        mejorAlto: l.m.mejorAlto ?? null,
        valorTexto: textoAbp(l.m, l.valor),
        medianaTexto: textoAbp(l.m, pos.mediana),
        unidad: UNIDAD[l.m.modo],
        puesto: pos.puesto,
        de: pos.de,
        enGrupo: Boolean(l.grupo),
      };
    },
    [ctx],
  );
}

export function OptaBandaDia({ lado, hoja }: { lado: LadoDia; hoja?: GolesHoja | null }) {
  return (
    <ProveedorFiltrosAbp>
    <div className="space-y-5">
      <BarraFiltrosAbp lado={lado} modo="banda" />
      <ContextoOpta area="banda" lado={lado} hoja={hoja} />
      <Plegado
        titulo={lado === "favor" ? "Cada saque de banda de la temporada" : "Cada saque de banda del rival"}
        detalle="Por altura del campo, si llega y si acaba en remate, frente a la categoría. Se carga al abrirlo (≈6 MB)."
      >
        <SaquesBanda lado={lado} />
      </Plegado>
    </div>
    </ProveedorFiltrosAbp>
  );
}
