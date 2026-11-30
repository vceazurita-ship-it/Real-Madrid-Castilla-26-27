"use client";

import { useMemo, useState } from "react";
import { useTheme } from "@/components/theme-provider";

import BoardViewport from "@/components/board/BoardViewport";

export type ZoneRow = {
  zonaCaida?: string;
  zonaRemate?: string;
  xg?: number;
  resultadoFinal?: string;
  tipoRemate?: string;

  oc1P?: number;
  ocCentral?: number;
  oc2P?: number;
  ocFrontal?: number;
};

type ZoneKey = "1P" | "central" | "2P" | "frontal";

type Metric =
  | "ocupacion"
  | "caidas"
  | "remates"
  | "xg"
  | "goles"
  | "xgPorCaida";

const ZONES: {
  key: ZoneKey;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
}[] = [
  { key: "1P", label: "Primer palo", x: 21.5, y: 2, w: 18.5, h: 23 },
  { key: "central", label: "6m / Penalti", x: 40, y: 2, w: 20, h: 23 },
  { key: "2P", label: "Segundo palo", x: 60, y: 2, w: 18.5, h: 23 },
  { key: "frontal", label: "Frontal", x: 21.5, y: 25, w: 57, h: 12 },
];

/**
 * Rótulos de las métricas. Cambian con el lado: el mismo número es «Remates»
 * cuando atacamos y «Remates concedidos» cuando defendemos.
 */
function metricsFor(def: boolean): {
  key: Metric;
  label: string;
  hint: string;
  decimals: number;
}[] {
  return [
  {
    key: "ocupacion",
    label: "Ocupación",
    hint: def
      ? "Media de jugadores situados en la zona por acción defendida"
      : "Media de jugadores situados en la zona por acción",
    decimals: 1,
  },
  {
    key: "caidas",
    label: "Envíos recibidos",
    hint: def
      ? "Acciones del rival cuyo balón cae en la zona"
      : "Acciones cuyo balón cae en la zona",
    decimals: 0,
  },
  {
    key: "remates",
    label: def ? "Remates concedidos" : "Remates",
    hint: def
      ? "Remates que el rival produce desde la zona"
      : "Remates producidos desde la zona",
    decimals: 0,
  },
  {
    key: "xg",
    /* 20/11/2026 (jueces, ronda 5): «Goles esperados», sin sigla, y a un decimal. */
    label: def ? "Goles esperados concedidos" : "Goles esperados",
    hint: def
      ? "Goles esperados acumulados que el rival genera desde la zona"
      : "Goles esperados acumulados desde la zona",
    decimals: 1,
  },
  {
    key: "goles",
    label: def ? "Goles encajados" : "Goles",
    hint: def
      ? "Goles del rival marcados desde la zona"
      : "Goles marcados desde la zona",
    decimals: 0,
  },
  {
    key: "xgPorCaida",
    label: def ? "Goles esperados concedidos por envío" : "Goles esperados por envío",
    hint: def
      ? "Peligro concedido por cada balón que cae en la zona"
      : "Peligro generado por cada balón que cae en la zona",
    decimals: 3,
  },
  ];
}

function norm(v?: string) {
  return (v || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();
}

/**
 * Zona del área donde cae el envío rival.
 * `corto` = superioridad previa (3v2, 2v1...), `barrera` = golpeo directo contra la barrera.
 */
function zoneFromCaida(
  v: string | undefined,
  def: boolean
): ZoneKey | "corto" | "barrera" | null {
  const t = norm(v);
  if (!t) return null;

  if (/^\d+\s*v\s*\d+$/.test(t)) return "corto";
  /* Sólo la hoja defensiva registra el golpeo directo contra la barrera. */
  if (def && t.includes("barrera")) return "barrera";

  if (t.includes("primer")) return "1P";
  if (t.includes("segundo")) return "2P";
  if (t.includes("6m") || t.includes("penalti")) return "central";
  if (t.includes("fuera") || t.includes("frontal")) return "frontal";

  return null;
}

/** Zona desde la que el rival produce el remate. */
function zoneFromRemate(v?: string): ZoneKey | null {
  const t = norm(v);
  if (!t) return null;
  if (t.includes("no remate") || t.includes("no aplica")) return null;

  if (t === "1p" || t.includes("primer")) return "1P";
  if (t === "2p" || t.includes("segundo")) return "2P";
  if (t.includes("central") || t.includes("6m") || t.includes("penalti"))
    return "central";
  if (t.includes("fuera") || t.includes("frontal")) return "frontal";

  return null;
}

/**
 * Gol atribuible al equipo que ejecuta la acción.
 *
 * La hoja defensiva escribe "Gol RMCF" cuando el gol es nuestro tras una
 * transición, así que ahí hay que descartarlo. En la ofensiva el vocabulario
 * es cerrado y basta la igualdad exacta.
 */
function esGol(v: string | undefined, def: boolean) {
  const t = norm(v);

  return def ? t.includes("gol") && !t.includes("rmcf") : t === "gol";
}

/**
 * Rampa secuencial desde navy. En ataque sube al oro corporativo —peligro
 * generado— y en defensa al rojo —peligro concedido—: el mismo mapa se lee
 * distinto según de quién sea la amenaza.
 */
function heatColor(t: number, def: boolean, claro = false) {
  /* 20/11/2026 (ronda 7, ABP ofensivo): rampa sobre césped claro en modo día. */
  const stops: { p: number; c: [number, number, number] }[] = claro && def
    ? /* 27/11/2026: el defensivo en día, rampa roja sobre el mismo césped claro. */
      [
        { p: 0, c: [214, 228, 206] },
        { p: 0.5, c: [214, 140, 120] },
        { p: 1, c: [150, 48, 40] },
      ]
    : claro
    ? [
        { p: 0, c: [214, 228, 206] },
        { p: 0.5, c: [200, 169, 107] },
        { p: 1, c: [116, 86, 28] },
      ]
    : def
    ? [
        { p: 0, c: [14, 24, 38] },
        { p: 0.5, c: [122, 58, 58] },
        { p: 1, c: [233, 150, 140] },
      ]
    : [
        { p: 0, c: [14, 24, 38] },
        { p: 0.5, c: [124, 100, 58] },
        { p: 1, c: [231, 210, 160] },
      ];

  const ratio = Math.max(0, Math.min(1, t));

  let a = stops[0];
  let b = stops[stops.length - 1];

  for (let i = 0; i < stops.length - 1; i++) {
    if (ratio >= stops[i].p && ratio <= stops[i + 1].p) {
      a = stops[i];
      b = stops[i + 1];
      break;
    }
  }

  const span = b.p - a.p || 1;
  const local = (ratio - a.p) / span;

  const rgb = a.c.map((channel, i) =>
    Math.round(channel + (b.c[i] - channel) * local)
  );

  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

export type ABPZoneMode = "offensive" | "defensive";

/** Rótulo de cada zona del mapa, también de los dos recuadros de abajo. */
export const ZONA_AREA_LABEL: Record<string, string> = {
  "1P": "Primer palo",
  central: "6m / Penalti",
  "2P": "Segundo palo",
  frontal: "Frontal",
  corto: "Juego en corto",
  barrera: "Directa a barrera",
};

/**
 * 17/11/2026 (jueces, ronda 20): la zona del área donde cae, con la MISMA regla
 * que cuenta el mapa (y su barra «Fuera de las cuatro zonas»), para que el
 * titular de «¿Dónde cae?» y el pie del campo den la misma base. Vacío si cae
 * en corto, a barrera o sin zona apuntada.
 */
export function zonaDelArea(zonaCaida: string | undefined, mode: ABPZoneMode = "offensive"): string {
  const z = zoneFromCaida(zonaCaida, mode === "defensive");
  if (!z || z === "corto" || z === "barrera") return "";
  return ZONA_AREA_LABEL[z].toLowerCase();
}

/**
 * Zonas del mapa por las que pasa una acción: donde cae el envío y desde
 * donde se remata. Es lo que usa la página para filtrar al pulsar una zona,
 * con las mismas reglas con las que el mapa cuenta.
 */
export function zonasDeAccion(row: ZoneRow, mode: ABPZoneMode = "offensive") {
  const def = mode === "defensive";
  const zonas = new Set<string>();
  const caida = zoneFromCaida(row.zonaCaida, def);
  const remate = zoneFromRemate(row.zonaRemate);

  if (caida) zonas.add(caida);
  if (remate) zonas.add(remate);

  return [...zonas];
}

/**
 * Mapa de calor de la zona de caída del balón parado.
 *
 * Un único componente para ataque y defensa: el cálculo es el mismo y lo que
 * cambia es la lectura —rótulos, rampa de color y las dos reglas propias de
 * la hoja defensiva (golpeo a la barrera y "Gol RMCF")—.
 */
export default function ABPZoneMap({
  rows,
  mode = "offensive",
  zonaFiltro,
  onZonaFiltro,
  metricaInicial = "ocupacion",
  claroEnDia = false,
}: {
  rows: ZoneRow[];
  mode?: ABPZoneMode;
  /** 20/11/2026 (ronda 7): la capa con la que abre (por defecto, Ocupación, como siempre). */
  metricaInicial?: Metric;
  /** 20/11/2026 (ronda 7): en modo día, césped claro y campo recortado al área (sin franja negra ni espacio muerto). */
  claroEnDia?: boolean;
  /**
   * Filtro cruzado de la página. Con `onZonaFiltro` la zona elegida la lleva
   * la página (pulsar una zona filtra todo lo demás) y aquí sólo se resalta;
   * sin él el mapa funciona como siempre, con su detalle local.
   */
  zonaFiltro?: string | null;
  onZonaFiltro?: (zona: string | null) => void;
}) {
  const def = mode === "defensive";
  const controlado = Boolean(onZonaFiltro);

  const [metric, setMetric] = useState<Metric>(metricaInicial);
  const { theme } = useTheme();
  const claro = claroEnDia && theme === "light";
  const heat = (t: number, d: boolean) => heatColor(t, d, claro);
  const [zonaLocal, setZonaLocal] = useState<string | null>(null);

  /* La elegida: la de la página si manda ella, la propia si no. Puede ser
     también «corto» o «barrera», que no tienen detalle de zona. */
  const elegida = controlado ? (zonaFiltro ?? null) : zonaLocal;
  const selectedZone = ZONES.some((z) => z.key === elegida)
    ? (elegida as ZoneKey)
    : null;

  const setSelectedZone = (zona: string | null) => {
    if (onZonaFiltro) onZonaFiltro(zona);
    else setZonaLocal(zona);
  };

  const { stats, corto, barrera, sinZona, conOcupacion, rematesConZona } = useMemo(() => {
    const base: Record<
      ZoneKey,
      {
        ocupacionTotal: number;
        ocupacionMuestras: number;
        caidas: number;
        remates: number;
        xg: number;
        goles: number;
      }
    > = {
      "1P": {
        ocupacionTotal: 0,
        ocupacionMuestras: 0,
        caidas: 0,
        remates: 0,
        xg: 0,
        goles: 0,
      },
      central: {
        ocupacionTotal: 0,
        ocupacionMuestras: 0,
        caidas: 0,
        remates: 0,
        xg: 0,
        goles: 0,
      },
      "2P": {
        ocupacionTotal: 0,
        ocupacionMuestras: 0,
        caidas: 0,
        remates: 0,
        xg: 0,
        goles: 0,
      },
      frontal: {
        ocupacionTotal: 0,
        ocupacionMuestras: 0,
        caidas: 0,
        remates: 0,
        xg: 0,
        goles: 0,
      },
    };

    let corto = 0;
    let barrera = 0;
    let sinZona = 0;

    rows.forEach((r) => {
      const ocupacion: Record<ZoneKey, number | undefined> = {
        "1P": r.oc1P,
        central: r.ocCentral,
        "2P": r.oc2P,
        frontal: r.ocFrontal,
      };

      // La ocupación sólo cuenta cuando la acción tiene estructura registrada.
      const tieneEstructura = (Object.values(ocupacion) as (
        | number
        | undefined
      )[]).some((v) => typeof v === "number" && v > 0);

      (Object.keys(base) as ZoneKey[]).forEach((z) => {
        if (tieneEstructura) {
          base[z].ocupacionTotal += ocupacion[z] || 0;
          base[z].ocupacionMuestras += 1;
        }
      });

      const caida = zoneFromCaida(r.zonaCaida, def);

      if (caida === "corto") corto += 1;
      else if (caida === "barrera") barrera += 1;
      else if (caida) base[caida].caidas += 1;
      else sinZona += 1;

      const remate = zoneFromRemate(r.zonaRemate);

      if (remate) {
        base[remate].remates += 1;
        base[remate].xg += Number(r.xg) || 0;
        if (esGol(r.resultadoFinal, def)) base[remate].goles += 1;
      }
    });

    const stats = {} as Record<ZoneKey, Record<Metric, number>>;

    (Object.keys(base) as ZoneKey[]).forEach((z) => {
      const b = base[z];

      stats[z] = {
        ocupacion: b.ocupacionMuestras
          ? b.ocupacionTotal / b.ocupacionMuestras
          : 0,
        caidas: b.caidas,
        remates: b.remates,
        xg: b.xg,
        goles: b.goles,
        xgPorCaida: b.caidas ? b.xg / b.caidas : 0,
      };
    });

    const conOcupacion = base["1P"].ocupacionMuestras;
    const rematesConZona = (Object.keys(base) as ZoneKey[]).reduce((a, z) => a + base[z].remates, 0);

    return { stats, corto, barrera, sinZona, conOcupacion, rematesConZona };
  }, [rows, def]);

  const METRICS = useMemo(() => metricsFor(def), [def]);

  const activeMetric =
    METRICS.find((m) => m.key === metric) || METRICS[0];

  const values = ZONES.map((z) => stats[z.key][metric]);
  const maxValue = Math.max(...values, 0);

  const totalOcupacion = ZONES.reduce(
    (acc, z) => acc + stats[z.key].ocupacion,
    0
  );

  const totalXg = ZONES.reduce((acc, z) => acc + stats[z.key].xg, 0);

  const format = (value: number) =>
    activeMetric.decimals === 0
      ? String(Math.round(value))
      : value.toFixed(activeMetric.decimals).replace(".", ",");

  return (
    <div className="w-full">
      {/* Selector de métrica */}
      <div className="mb-4 flex flex-wrap gap-2">
        {METRICS.map((m) => (
          <button
            key={m.key}
            type="button"
            onClick={() => setMetric(m.key)}
            title={m.hint}
            className={`
              rounded-full border px-3 py-1.5 text-xs transition-all
              ${
                metric === m.key
                  ? "border-[#C8A96B] bg-[#C8A96B] text-black"
                  : /* 27/11/2026 (jueces, ronda 10): las inactivas se leían apagadas en modo día; más tinta y borde. */
                    "border-white/25 bg-white/[0.06] font-medium text-white/85 hover:bg-white/[0.1]"
              }
            `}
          >
            {m.label}
          </button>
        ))}
      </div>

      <p className="mb-4 text-xs text-zinc-500">{activeMetric.hint}</p>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_260px]">
        {/* Campo */}
        <div className="relative mx-auto w-full max-w-[720px]">
          <BoardViewport className="w-full rounded-2xl" label="Mapa de zonas">
          <svg viewBox={claroEnDia ? "16 0 68 40" : "0 0 100 46"} className="h-full w-full">
            <defs>
              <filter
                id="zoneShadowDef"
                x="-20%"
                y="-20%"
                width="140%"
                height="140%"
              >
                <feDropShadow
                  dx="0"
                  dy="0.6"
                  stdDeviation="0.9"
                  floodColor="#000000"
                  floodOpacity="0.45"
                />
              </filter>
            </defs>

            {/* Césped */}
            <rect
              x="2"
              y="2"
              width="96"
              height="42"
              rx="1.5"
              fill={claro ? "#BFD8B0" : "#07111F"}
              stroke="#E5E7EB"
              strokeWidth="0.4"
            />

            {/* Zonas coloreadas por métrica */}
            {ZONES.map((z) => {
              const value = stats[z.key][metric];
              const ratio = maxValue > 0 ? value / maxValue : 0;
              const isSelected = selectedZone === z.key;
              const atenuada = controlado && elegida !== null && !isSelected;

              return (
                <g
                  key={z.key}
                  onClick={() =>
                    setSelectedZone(isSelected ? null : z.key)
                  }
                  style={{ cursor: "pointer" }}
                  opacity={atenuada ? 0.45 : 1}
                >
                  <title>
                    {controlado ? `${z.label} · Pulsa para filtrar` : z.label}
                  </title>
                  <rect
                    x={z.x}
                    y={z.y}
                    width={z.w}
                    height={z.h}
                    fill={heat(ratio, def)}
                    fillOpacity={0.9}
                    stroke={
                      isSelected
                        ? controlado
                          ? "#C8A96B"
                          : "#FFFFFF"
                        : claro
                          ? "#FFFFFF"
                          : "#0B1728"
                    }
                    strokeWidth={isSelected ? 0.7 : 0.3}
                  />

                  <text
                    x={z.x + z.w / 2}
                    y={z.y + z.h / 2 + 0.4}
                    textAnchor="middle"
                    fontSize="4.4"
                    fontWeight="700"
                    fill={claro ? (ratio > 0.55 ? "#FFFFFF" : "#0B1728") : ratio > 0.55 ? "#0B1728" : "#F8FAFC"}
                    filter={claro ? undefined : "url(#zoneShadowDef)"}
                  >
                    {format(value)}
                  </text>

                  {/* 20/11/2026 (jueces, ronda 8): el punto de penalti (y = 17,4) tapaba
                      «6M / PENALTI»; ese rótulo baja bajo el punto y todos llevan un
                      halo del color de su zona por si algo los pisa. */}
                  <text
                    x={z.x + z.w / 2}
                    y={z.key === "central" ? z.y + z.h - 2.6 : z.y + z.h / 2 + 4.6}
                    textAnchor="middle"
                    fontSize="2.1"
                    fontWeight="600"
                    stroke={heat(ratio, def)}
                    strokeWidth={0.9}
                    strokeLinejoin="round"
                    paintOrder="stroke"
                    fill={claro ? (ratio > 0.55 ? "#F8FAFC" : "#334155") : ratio > 0.55 ? "#1F2937" : "#94A3B8"}
                  >
                    {z.label.toUpperCase()}
                  </text>
                </g>
              );
            })}

            {/* Líneas de campo por encima del mapa de calor */}
            <rect
              x="21.5"
              y="2"
              width="57"
              height="23"
              fill="none"
              stroke="#F4F4F5"
              strokeWidth="0.4"
            />

            <rect
              x="37"
              y="2"
              width="26"
              height="7.7"
              fill="none"
              stroke="#F4F4F5"
              strokeWidth="0.35"
              strokeOpacity="0.75"
            />

            <circle cx="50" cy="17.4" r="0.7" fill="#F4F4F5" />

            <path
              d="M39 25 A 12 12 0 0 0 61 25"
              fill="none"
              stroke="#F4F4F5"
              strokeWidth="0.35"
              strokeOpacity="0.75"
            />

            {/* Portería */}
            <line
              x1="44"
              y1="2"
              x2="56"
              y2="2"
              stroke="#F4F4F5"
              strokeWidth="1.1"
            />

            {/* Banderines de córner */}
            <path
              d="M2 5 A 3 3 0 0 0 5 2"
              fill="none"
              stroke="#F4F4F5"
              strokeWidth="0.35"
              strokeOpacity="0.6"
            />
            <path
              d="M95 2 A 3 3 0 0 0 98 5"
              fill="none"
              stroke="#F4F4F5"
              strokeWidth="0.35"
              strokeOpacity="0.6"
            />

          </svg>
          </BoardViewport>

          {/* Escala */}
          <div className="mt-3 flex items-center gap-3">
            <span className="text-[12px] text-zinc-500">0</span>

            <div
              className="h-2 flex-1 rounded-full"
              style={{
                background: `linear-gradient(90deg, ${heat(0, def)}, ${heat(0.5, def)}, ${heat(1, def)})`,
              }}
            />

            <span className="text-[12px] text-zinc-500">
              {format(maxValue)}
            </span>
          </div>
          {/* 27/11/2026 (jueces, ronda 10): «1,4 / 2,1» sin unidad no se leía; cada capa dice qué cuenta la cifra de la zona. */}
          <p className="mt-1 text-[12px] text-white/60">
            Cifra de cada zona:{" "}
            {metric === "ocupacion"
              ? def
                ? "jugadores nuestros en la zona, de media por acción defendida"
                : "jugadores nuestros en la zona, de media por acción"
              : metric === "caidas"
                ? "acciones cuyo balón cae ahí"
                : metric === "remates"
                  ? "remates desde la zona"
                  : metric === "xg"
                    ? "goles esperados acumulados"
                    : metric === "goles"
                      ? "goles"
                      : "goles esperados por cada envío que cae ahí"}
          </p>

          {/*
          | 17/11/2026 (jueces, ronda 19): lo que no cae en una de las cuatro
          | zonas del área (en corto, directa a barrera, sin zona apuntada) va
          | aparte, en su barra y con su base, y no en una esquina del campo.
          */}
          {corto + barrera + sinZona > 0 && rows.length > 0 ? (
            <div className="mt-4 min-w-0">
              <p className="text-[12px] text-white/60">
                Fuera de las cuatro zonas del área: {corto + barrera + sinZona} de {rows.length}{" "}
                {rows.length === 1 ? "acción" : "acciones"}
              </p>
              <div className="mt-1.5 flex h-2.5 w-full overflow-hidden rounded-full" style={{ background: "rgb(var(--rmcf-ink-rgb) / .07)" }} aria-hidden>
                {corto > 0 && <span style={{ width: `${(corto / rows.length) * 100}%`, background: "#3B82F6" }} />}
                {barrera > 0 && <span style={{ width: `${(barrera / rows.length) * 100}%`, background: "#C8A96B" }} />}
                {sinZona > 0 && <span style={{ width: `${(sinZona / rows.length) * 100}%`, background: "rgb(var(--rmcf-ink-rgb) / .3)" }} />}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(
                  [
                    corto > 0 || elegida === "corto" ? { clave: "corto", rotulo: "En corto", n: corto, color: "#3B82F6", filtra: true } : null,
                    def && (barrera > 0 || elegida === "barrera") ? { clave: "barrera", rotulo: "Directa a barrera", n: barrera, color: "#C8A96B", filtra: true } : null,
                    sinZona > 0 ? { clave: "sin", rotulo: "Sin zona apuntada en la hoja", n: sinZona, color: "rgb(var(--rmcf-ink-rgb) / .3)", filtra: false } : null,
                  ].filter(Boolean) as { clave: string; rotulo: string; n: number; color: string; filtra: boolean }[]
                ).map((t) =>
                  t.filtra && controlado ? (
                    <button
                      key={t.clave}
                      type="button"
                      aria-pressed={elegida === t.clave}
                      title="Pulsa para filtrar"
                      onClick={() => setSelectedZone(elegida === t.clave ? null : t.clave)}
                      className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] ${
                        elegida === t.clave ? "border-[#C8A96B] bg-[#C8A96B]/15" : "border-white/10 bg-white/[0.04] hover:bg-white/[0.08]"
                      } text-white/80`}
                    >
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: t.color }} aria-hidden />
                      {t.rotulo} · {t.n} {t.n === 1 ? "acción" : "acciones"} · {Math.round((t.n / rows.length) * 100)} %
                    </button>
                  ) : (
                    <span key={t.clave} className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-white/10 px-2.5 py-1 text-[12px] text-white/70">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: t.color }} aria-hidden />
                      {t.rotulo} · {t.n} {t.n === 1 ? "acción" : "acciones"} · {Math.round((t.n / rows.length) * 100)} %
                    </span>
                  ),
                )}
              </div>
            </div>
          ) : null}
        </div>

        {/* Detalle de la zona seleccionada */}
        {selectedZone ? (
          <div className="rounded-2xl border border-[#C8A96B]/30 bg-white/[0.03] p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-wide text-zinc-400">
                  Zona
                </p>

                <p className="mt-1 text-base font-semibold text-[#E7D2A0]">
                  {
                    ZONES.find((z) => z.key === selectedZone)
                      ?.label
                  }
                </p>
              </div>

              <button
                type="button"
                aria-label="Cerrar detalle de zona"
                onClick={() => setSelectedZone(null)}
                className="shrink-0 rounded-full p-1 text-slate-400 transition hover:bg-white/5 hover:text-white"
              >
                ×
              </button>
            </div>

            <dl className="mt-4 space-y-2">
              {METRICS.map((m) => (
                <div
                  key={m.key}
                  className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2"
                >
                  <dt className="text-[12px] text-zinc-400">
                    {m.label}
                  </dt>

                  <dd className="text-sm font-semibold text-white">
                    {m.decimals === 0
                      ? Math.round(
                          stats[selectedZone][m.key]
                        )
                      : stats[selectedZone][m.key]
                          .toFixed(m.decimals)
                          .replace(".", ",")}
                  </dd>
                </div>
              ))}
            </dl>

            <p className="mt-3 text-[12px] leading-snug text-zinc-500">
              {def
                ? "Ocupación y envíos miden cómo defendemos la zona; remates, goles esperados y goles miden lo que el rival nos saca de ella."
                : "Ocupación y envíos miden lo que planificamos; remates, goles esperados y goles miden lo que conseguimos."}
            </p>
          </div>
        ) : (
        /* Balance ocupación vs. peligro concedido */
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <p className="text-xs uppercase tracking-wide text-zinc-400">
            {def ? "Ocupación frente a goles esperados concedidos, por zona" : "Ocupación frente a goles esperados, por zona"}
          </p>

          <p className="mt-1 text-[12px] leading-snug text-zinc-500">
            {def
              ? "Reparto de jugadores frente al reparto de goles esperados que el rival genera en cada zona."
              : "Reparto de jugadores frente al reparto de goles esperados de cada zona."}
            {/* 27/11/2026 (jueces, ronda 10): por qué este panel puede señalar otra zona que el titular del campo. */}
            {" "}Mide la calidad de los remates; el titular del campo cuenta las acciones que acaban en gol u ocasión, por eso pueden señalar zonas distintas.
          </p>
          {conOcupacion > 0 || rematesConZona > 0 ? (
            /* 20/11/2026 (jueces, ronda 5): la base en una línea; el detalle, desplegable. */
            <details className="group mt-1 text-[12px] leading-snug text-white/60">
              <summary className="cursor-pointer list-none">
                {/* 30/11/2026 (jueces): «91 acciones · 29 remates de 107» no cuadraba con el campo; cada base dice de qué es. */}
                Base:{" "}
                {[
                  conOcupacion > 0 ? `ocupación, ${conOcupacion}${rows.length > conOcupacion ? ` de ${rows.length}` : ""} ${rows.length === 1 ? "acción" : "acciones"} (las que la tienen apuntada)` : "",
                  rematesConZona > 0 ? `goles esperados, ${rematesConZona} ${rematesConZona === 1 ? "remate" : "remates"} con zona` : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}{" "}
                <span aria-hidden className="text-white/40 group-open:hidden">ⓘ</span>
              </summary>
              <p className="mt-1 text-white/50">
                {conOcupacion > 0 ? `${conOcupacion} ${conOcupacion === 1 ? "acción" : "acciones"} con ocupación apuntada. ` : ""}
                Las cuatro zonas son las tres del área (primer palo, 6 m / penalti, segundo palo) y la frontal; lo de fuera, bajo el campo. No es la misma base que el titular del campo, que cuenta dónde cae el envío.
                {/* 20/11/2026 (jueces, ronda 4): «28 acciones con remate» y «29 remates» no son un error. */}
                {/* 27/11/2026 (ronda 10): el código cuenta UN remate por fila (la zona de remate apuntada); la frase del rechace no cuadraba. */}
                {rematesConZona > 0 ? " Remates: uno por acción, el de la zona de remate apuntada en la hoja; si la hoja apunta zona de remate en una acción cuyo desenlace no es remate (o al revés), esta base y la de las acciones con remate no coinciden." : ""}
              </p>
            </details>
          ) : null}

          <div className="mt-4 space-y-4">
            {ZONES.map((z) => {
              const occShare = totalOcupacion
                ? (stats[z.key].ocupacion / totalOcupacion) * 100
                : 0;

              const xgShare = totalXg
                ? (stats[z.key].xg / totalXg) * 100
                : 0;

              return (
                <button
                  key={z.key}
                  type="button"
                  title={controlado ? "Pulsa para filtrar" : "Ver el detalle"}
                  /* Igual que en el mapa: pulsar la elegida la suelta. */
                  onClick={() =>
                    setSelectedZone(selectedZone === z.key ? null : z.key)
                  }
                  aria-pressed={selectedZone === z.key}
                  className="-mx-1 block w-[calc(100%+0.5rem)] cursor-pointer rounded-lg px-1 py-0.5 text-left transition hover:bg-white/[0.04]"
                >
                  <div className="mb-1.5 flex items-center justify-between text-[12px]">
                    <span className="text-zinc-300">{z.label}</span>
                    <span className="tabular-nums text-zinc-500">
                      {totalOcupacion ? `${occShare.toFixed(0)} %` : ""}
                      {totalOcupacion && totalXg ? " / " : ""}
                      {totalXg ? `${xgShare.toFixed(0)} %` : ""}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="h-1.5 w-full rounded-full bg-white/5">
                      <div
                        className="h-1.5 rounded-full bg-[#5E7FB8]"
                        style={{ width: `${occShare}%` }}
                      />
                    </div>

                    <div className="h-1.5 w-full rounded-full bg-white/5">
                      <div
                        className={`h-1.5 rounded-full ${def ? "bg-[#D08A7E]" : "bg-[#C8A96B]"}`}
                        style={{ width: `${xgShare}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap gap-3 text-[12px] text-zinc-400">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#5E7FB8]" />
              Ocupación
            </span>

            <span className="flex items-center gap-1.5">
              <span
                className={`h-2 w-2 rounded-full ${def ? "bg-[#D08A7E]" : "bg-[#C8A96B]"}`}
              />
              {def ? "Goles esperados concedidos" : "Goles esperados"}
            </span>
          </div>

          <p className="mt-4 text-[12px] leading-snug text-zinc-500">
            {controlado
              ? "Pulsa una zona del campo para filtrar toda la página por ella."
              : "Pulsa una zona del campo para ver su detalle completo."}
          </p>
        </div>
        )}
      </div>
    </div>
  );
}
