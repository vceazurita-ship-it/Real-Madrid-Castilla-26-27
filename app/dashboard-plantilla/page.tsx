"use client";
import { PendienteFuente } from "@/components/ui/PendienteFuente";
import { Anillo, FilaConFundido, Heroe, InfoTip, ORO_CP, Pastilla, Segmentos } from "@/components/ui/kit";
import { traeCsv, traeJson } from "@/lib/hojaCsv";
import { coma } from "@/lib/formatoNumero";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Papa from "papaparse";

import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { getPlayerImage } from "@/lib/playerImages";
import { nombrePuesto, posicionDe, puestoEnPalabras } from "@/lib/posiciones";
import { nombreVisible } from "@/lib/nombreJugador";
import { esDelCastilla, fichajesQueFaltan, licenciaDe } from "@/lib/fichajes";
import { useRatingsSeason } from "@/hooks/useRatings";
import { formatRating, ratingColor } from "@/lib/ratings/compute";
import { dorsalDe } from "@/lib/dorsales";
import { isHiddenPlayer } from "@/lib/hiddenPlayers";
import { ALMACEN_VACIO, type AlmacenEquipos } from "@/lib/sesion-equipos/modelo";
import { almacenSinPorteros } from "@/lib/sesion-equipos/puestos";
import { SESIONES_DESDE_TEXTO, resumenDeSesiones, type ResumenSesiones, type SesionesDeJugador } from "@/lib/sesion-equipos/estadistica";
import { PUESTOS, type Puesto } from "@/lib/data-analisis/individual";
import { CORTE_SUB21_TEXTO, EDAD_SUB21 } from "@/lib/comparativa-u21";
import type { FilaJugador, FilaPartido } from "@/lib/data-analisis/leer";
import {
  AVISOS,
  avisosDe,
  construyeJugadores,
  partidosDeLiga,
  partidosWyscout,
  type Aviso,
  type FichaPlantilla,
  type JugadorDash,
  type PartidoLiga,
  type TipoAviso,
} from "@/lib/plantilla/dashboard";

import { AlertTriangle, ExternalLink, RotateCcw, Search, UserRound, X } from "lucide-react";

import { Pestanas, usePestanaUrl } from "@/components/analisis/Pestanas";
import { esPortero } from "@/lib/seguimiento";
import { useCalendario } from "@/hooks/useCalendario";
import { proximoPartido } from "@/lib/castilla/calendario";
import { EnlacesJugador, NombreJugador, hrefJugador, type DestinoJugador } from "@/components/individual/EnlacesJugador";
import { DOCS_OPTA, traeOpta, type TablaOpta } from "@/lib/opta";
import { NOMBRE_PUESTO } from "@/lib/opta-ficha";
import { MINUTOS_RENDIMIENTO_OPTA, indicesOpta } from "@/lib/plantilla/rendimiento-opta";

/*
|--------------------------------------------------------------------------
| DASHBOARD DE PLANTILLA · NUEVO ENFOQUE (31/10/2026)
|--------------------------------------------------------------------------
|
| Fuera lo que no se registra: estado de la hoja de controles (lesionado,
| selección, recuperación), su «% de óptimos», la tarta de estados y la
| curva de controles. Esa hoja dejó de escribirse el 24/08 y el analista no
| va a hacer ese seguimiento.
|
| Lo que queda es lo que se mueve cada semana: minutos y participación
| (Wyscout y Valoraciones), avisos para el cuerpo técnico, edad y contratos
| (Wyscout), rendimiento por puesto (Wyscout y, al lado, Opta) y nota de partido
| (Valoraciones), y la asistencia a las sesiones registradas. El modelo vive
| en `lib/plantilla/dashboard.ts`.
*/

/* La hoja JUGADORES publicada: plantilla, licencia y ficha de competencias. */
const SCOUTING_CSV =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vTkdtHaPU7QWiWPxOWJYkfpD-RvFF3dsnRDGVjh9e3rkoA9pDQFNp6WPNRZafrAMNfe8cLlBqkf9S9k/pub?gid=205498392&single=true&output=csv";

/* Paleta validada de DATA (ver nota «data-analisis»): mejor / peor / destacado. */
const MEJOR = "var(--rmcf-dif-mejor)";
const PEOR = "var(--rmcf-dif-peor)";
const ORO = "var(--rmcf-gold-ink)";
const tinta = (alfa: number) => `rgb(var(--rmcf-ink-rgb) / ${alfa})`;
const oroAl = (por: number) => `color-mix(in srgb, var(--rmcf-gold-ink) ${por}%, transparent)`;

const METRICAS = [
  { key: "mentalidad", label: "Mentalidad" },
  { key: "habitos", label: "Hábitos" },
  { key: "interpretacion", label: "Interpretación" },
  { key: "fisica", label: "Física" },
  { key: "tecnica", label: "Técnica" },
] as const;

type MetricaKey = (typeof METRICAS)[number]["key"];

type ScoutingCSV = {
  ID_JUGADOR: string;
  NOMBRE: string;
  APODO: string;
  POSICION: string;
  DORSAL: string;
  FOTO_URL: string;
  MENTALIDAD: string;
  HABITOS: string;
  INTERPRETACION: string;
  CAPACIDAD_FISICA: string;
  TECNICA: string;
  FORTALEZAS: string;
  ASPECTOS_MEJORA: string;
  HUDL_PERFIL_URL: string;
  LICENCIA: string;
};

type Ficha = FichaPlantilla & {
  dorsal: string;
  foto: string;
  licencia: string;
  mentalidad: number;
  habitos: number;
  interpretacion: number;
  fisica: number;
  tecnica: number;
  media: number;
  /* Las cinco a 5 es el valor por defecto de la hoja, no una ficha: no cuenta. */
  valorado: boolean;
  fortalezas: string;
  aspectosMejora: string;
  hudl: string;
};

type Jugador = JugadorDash<Ficha>;

type RespuestaData = { ok?: boolean; jugadores?: FilaJugador[]; partidos?: FilaPartido[] };

type Vista = "plantilla" | "jornadas" | "jugador" | "rendimiento";

function toNumber(value: unknown) {
  const parsed = Number(String(value ?? "").replace(",", "."));
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalize(value: unknown) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

const nombreDe = (j: Jugador) => nombreVisible(j.ficha.nombre || j.ficha.apodo);

const etiquetaPuesto = (p: Puesto) => PUESTOS.find((x) => x.key === p)?.label ?? p;

/** «CD TERUEL» → «Teruel», «UE SANT ANDREU» → «Sant Andreu»: lo que cabe en una columna. */
function rivalCorto(nombre: string) {
  const limpio = String(nombre || "")
    .replace(/\b(CD|UD|AD|SD|UE|CF|FC|RCD|CE|SAD|C\.D\.|U\.D\.)\b\.?/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  const palabras = limpio.split(" ").filter(Boolean);
  const corto = palabras.length > 1 && palabras[0].length <= 4 ? `${palabras[0]} ${palabras[1]}` : (palabras[0] ?? "");

  /* 28/11/2026 (fútbol, estilo): cada palabra con su mayúscula, como en
     Valoraciones («Real Murcia», no «Real murcia»). */
  return corto
    .split(" ")
    .map((p, i) => (i > 0 && /^(de|del|la|las|los|el)$/i.test(p) ? p.toLowerCase() : p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()))
    .join(" ");
}

const fechaCorta = (iso: string) => iso.split("-").reverse().slice(0, 2).join("/");

const mesAnio = (iso: string) => {
  const [anio, mes] = iso.split("-").map(Number);
  if (!anio || !mes) return iso;
  return new Date(Date.UTC(anio, mes - 1, 1)).toLocaleDateString("es-ES", { month: "long", year: "numeric", timeZone: "UTC" });
};

export default function DashboardPlantilla() {
  const [scoutingRows, setScoutingRows] = useState<ScoutingCSV[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  /* Una sola lectura del reloj (no se lee en el render). */
  const [ahora] = useState(() => Date.now());
  const hoy = useMemo(() => new Date(ahora).toISOString().slice(0, 10), [ahora]);

  /* 31/10/2026: abre con «¿Cómo está la plantilla?» (minutos, avisos, edad). */
  const [vista, setVista] = usePestanaUrl<Vista>("vista", ["plantilla", "jornadas", "jugador", "rendimiento"], "plantilla");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [busca, setBusca] = useState("");
  const [puesto, setPuesto] = useState<Puesto | "">("");
  const [grupo, setGrupo] = useState<"" | "castilla">("");

  const { season: ratingsSeason } = useRatingsSeason();

  /* Wyscout: minutos, edad, contrato y percentiles. Si no llega, los minutos
     salen de Valoraciones y la pantalla lo dice. */
  const [wyscout, setWyscout] = useState<RespuestaData | null>(null);
  const [wyEstado, setWyEstado] = useState<"cargando" | "listo" | "falla">("cargando");

  useEffect(() => {
    let vivo = true;

    traeJson<RespuestaData>("/api/data-analisis")
      .then((r) => {
        if (!vivo) return;
        setWyscout(r?.jugadores ? r : null);
        setWyEstado(r?.jugadores?.length ? "listo" : "falla");
      })
      .catch(() => {
        if (vivo) setWyEstado("falla");
      });

    return () => {
      vivo = false;
    };
  }, []);

  /* Sesiones registradas en /jugadores-sesion (sólo lectura). */
  const [almacenSesiones, setAlmacenSesiones] = useState<AlmacenEquipos>(ALMACEN_VACIO);

  useEffect(() => {
    let cancelled = false;

    fetch("/api/docs?key=jugadores-sesion", { cache: "no-store" })
      .then((r) => r.json() as Promise<{ data?: AlmacenEquipos | null }>)
      .then((d) => {
        if (!cancelled && d?.data && Array.isArray(d.data.sesiones)) setAlmacenSesiones(d.data);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  /* `loading` arranca en true y sólo se reinicia desde «Reintentar». */
  useEffect(() => {
    let cancelled = false;

    traeCsv(SCOUTING_CSV)
      .then((csv) => {
        if (cancelled) return;
        const filas = Papa.parse<ScoutingCSV>(csv, { header: true, skipEmptyLines: true }).data;
        setScoutingRows(filas.filter((row) => !isHiddenPlayer(row.NOMBRE, row.APODO)));
      })
      .catch((error) => {
        if (cancelled) return;
        console.error("Error cargando datos de plantilla:", error);
        setLoadError("No se han podido cargar los datos de la plantilla.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  /*
  |--------------------------------------------------------------------------
  | FICHAS (hoja JUGADORES + fichajes del puente)
  |--------------------------------------------------------------------------
  */

  const fichas = useMemo<Ficha[]>(() => {
    const vistos = new Set<string>();

    const deLaHoja: Ficha[] = scoutingRows
      .filter((s) => {
        if (!s.ID_JUGADOR || vistos.has(s.ID_JUGADOR)) return false;
        vistos.add(s.ID_JUGADOR);
        return true;
      })
      .map((s) => {
        const mentalidad = toNumber(s.MENTALIDAD);
        const habitos = toNumber(s.HABITOS);
        const interpretacion = toNumber(s.INTERPRETACION);
        const fisica = toNumber(s.CAPACIDAD_FISICA);
        const tecnica = toNumber(s.TECNICA);
        const valores = [mentalidad, habitos, interpretacion, fisica, tecnica].filter((v) => v > 0);
        const nombre = s.NOMBRE || s.APODO || "";
        const licencia = licenciaDe(nombre, s.LICENCIA || "");

        return {
          id: s.ID_JUGADOR,
          nombre,
          apodo: s.APODO || "",
          posicionHoja: posicionDe(nombre, s.POSICION || ""),
          delCastilla: esDelCastilla(nombre, licencia),
          dorsal: s.DORSAL || String(dorsalDe(nombre) ?? ""),
          foto: getPlayerImage(nombre, "cerca", s.ID_JUGADOR) || s.FOTO_URL || "",
          licencia,
          mentalidad,
          habitos,
          interpretacion,
          fisica,
          tecnica,
          media: valores.length ? valores.reduce((a, b) => a + b, 0) / valores.length : 0,
          valorado: valores.length > 0 && !(valores.length === 5 && valores.every((v) => v === 5)),
          fortalezas: s.FORTALEZAS ?? "",
          aspectosMejora: s.ASPECTOS_MEJORA ?? "",
          hudl: s.HUDL_PERFIL_URL ?? "",
        };
      });

    /* Los fichajes que la hoja aún no trae también son de la plantilla. */
    const fichajes: Ficha[] = fichajesQueFaltan(deLaHoja.map((p) => p.nombre))
      .filter((f) => !isHiddenPlayer(f.nombre, f.apodo))
      .map((f) => ({
        id: f.id,
        nombre: f.nombre,
        apodo: f.apodo ?? "",
        posicionHoja: f.posicion,
        delCastilla: esDelCastilla(f.nombre, f.licencia),
        dorsal: f.dorsal ? String(f.dorsal) : String(dorsalDe(f.nombre) ?? ""),
        foto: f.foto || "",
        licencia: f.licencia,
        mentalidad: 0,
        habitos: 0,
        interpretacion: 0,
        fisica: 0,
        tecnica: 0,
        media: 0,
        valorado: false,
        fortalezas: "",
        aspectosMejora: "",
        hudl: "",
      }));

    return [...deLaHoja, ...fichajes];
  }, [scoutingRows]);

  /*
  |--------------------------------------------------------------------------
  | JUGADORES CON SUS CIFRAS
  |--------------------------------------------------------------------------
  */

  const partidos = useMemo(() => partidosDeLiga(ratingsSeason, hoy), [ratingsSeason, hoy]);

  const partidosWy = useMemo(() => (wyscout?.partidos ? partidosWyscout(wyscout.partidos, hoy) : 0), [wyscout, hoy]);
  const partidosEquipo = Math.max(partidos.length, partidosWy);

  /* Los del Castilla y, de fuera, sólo quien ha jugado con nosotros. */
  const todos = useMemo<Jugador[]>(
    () =>
      construyeJugadores(fichas, wyscout?.jugadores ?? [], partidos, partidosEquipo, partidosWy)
        .filter((j) => j.ficha.delCastilla || j.minutos > 0 || j.apariciones.some((a) => a.jugo))
        .sort((a, b) => b.minutos - a.minutos || a.ficha.nombre.localeCompare(b.ficha.nombre, "es")),
    [fichas, wyscout, partidos, partidosEquipo, partidosWy],
  );

  const filtrados = useMemo(() => {
    const q = normalize(busca);

    return todos.filter((j) => {
      if (grupo === "castilla" && !j.ficha.delCastilla) return false;
      if (puesto && j.puesto !== puesto) return false;
      if (q && !normalize(j.ficha.nombre).includes(q) && !normalize(j.ficha.apodo).includes(q) && !String(j.ficha.dorsal).includes(q)) return false;
      return true;
    });
  }, [todos, grupo, puesto, busca]);

  const avisos = useMemo(() => avisosDe(filtrados, partidosEquipo), [filtrados, partidosEquipo]);

  /* 16/11/2026 (jueces): la cifra de arriba cuenta lo que se ve abajo. Quien
     juega poco y además lleva tres partidos sin jugar sale en UNA fila
     («Juega poco … y tres partidos sin jugar»), así que cuenta una vez. */
  const avisosVisibles = useMemo(() => {
    const juegaPoco = new Set(avisos.filter((a) => a.tipo === "pocos").map((a) => a.jugador.ficha.id));
    return avisos.filter((a) => !(a.tipo === "sinJugar" && juegaPoco.has(a.jugador.ficha.id)));
  }, [avisos]);

  const sesionesReg = useMemo(
    /* 16/11/2026: los porteros llevan registro aparte; lo guardado antes con ellos dentro no cuenta (`almacenSinPorteros`). */
    () =>
      resumenDeSesiones(
        almacenSinPorteros(almacenSesiones, fichas.map((p) => ({ nombre: p.nombre, apodo: p.apodo, posicion: p.posicionHoja }))),
        fichas.map((p) => ({ id: p.id, nombre: p.nombre, apodo: p.apodo })),
      ),
    [almacenSesiones, fichas],
  );

  const seleccionado = useMemo(
    () => filtrados.find((j) => j.ficha.id === selectedId) ?? filtrados[0] ?? null,
    [filtrados, selectedId],
  );

  const abreFicha = (id: string) => {
    setSelectedId(id);
    setVista("jugador");
  };

  /*
  |--------------------------------------------------------------------------
  | CIFRAS DE ARRIBA
  |--------------------------------------------------------------------------
  */

  const posibles = partidosEquipo * 90;
  const posiblesWy = partidosWy * 90;
  const delCastilla = filtrados.filter((j) => j.ficha.delCastilla).length;
  const conMinutos = filtrados.filter((j) => j.minutos > 0 || j.apariciones.some((a) => a.jugo)).length;
  /* 27/11/2026 (análisis, ronda 11): las tarjetas, sobre la misma cohorte (licencia del Castilla). */
  const conMinutosCastilla = filtrados.filter((j) => j.ficha.delCastilla && (j.minutos > 0 || j.apariciones.some((a) => a.jugo))).length;
  const conEdad = filtrados.filter((j) => j.edad !== null && j.fuenteMinutos === "wyscout");
  const minutosConEdad = conEdad.reduce((a, j) => a + j.minutos, 0);
  const minutosSub21 = conEdad.filter((j) => (j.edad ?? 99) <= EDAD_SUB21).reduce((a, j) => a + j.minutos, 0);
  const ultimo = partidos[partidos.length - 1];
  const valorados = partidos.filter((p) => [...p.jugadores.values()].some((r) => Number(r.rating) > 0));
  const ultimoValorado = valorados[valorados.length - 1];

  const kpis: { title: string; value: string | number; base: string }[] = [
    {
      /* 17/11/2026 (ronda 19): una cohorte, la de licencia; los de fuera, aparte. */
      title: "Jugadores del Castilla",
      value: delCastilla,
      base: `con licencia del Castilla${filtrados.length > delCastilla ? ` · aparte, ${filtrados.length - delCastilla} de fuera con minutos` : ""}`,
    },
    /* 27/11/2026 (marketing, ronda 10): cuatro tarjetas; «Partidos de liga»
       pasa a la línea de fuentes de la cabecera y a «Quién cuenta». */
    {
      title: "Han jugado",
      value: delCastilla > 0 ? conMinutosCastilla : conMinutos,
      /* 27/11/2026 (marketing, ronda 9): qué cuenta, para que no choque con los 0′ de «Juega poco».
         Ronda 10: corta; la regla entera, en «Quién cuenta».
         Ronda 11 (análisis): sobre los mismos de licencia que la primera tarjeta y los avisos. */
      base:
        delCastilla > 0
          ? `de los ${delCastilla} con licencia del Castilla: un minuto o más, o una aparición en Valoraciones`
          : `de los ${filtrados.length} del grupo: un minuto o más, o una aparición en Valoraciones`,
    },
    ...(minutosConEdad > 0
      ? [
          {
            title: "Minutos sub-21",
            value: `${Math.round((minutosSub21 / minutosConEdad) * 100)} %`,
            /* 08/11/2026 (jueces): un porcentaje solo no dice si es mucho; se da la base en minutos. */
            /* 27/11/2026 (ronda 10): la regla de edad, en «Quién cuenta». */
            /* 27/11/2026 (análisis, ronda 11): son minutos del equipo, también los de los de fuera; se dice. */
            base: `${minutosSub21.toLocaleString("es-ES")}′ de ${minutosConEdad.toLocaleString("es-ES")}′ del equipo (con los de fuera), de los que tienen edad en Wyscout`,
          },
        ]
      : []),
    {
      title: "Avisos",
      value: avisosVisibles.length,
      /* 07/11/2026: avisos no son jugadores (uno puede tener dos). */
      /* 10/11/2026: qué los dispara, en la propia tarjeta. */
      /* 16/11/2026: la cifra es la de las filas que se ven abajo. */
      base: `${new Set(avisosVisibles.map((a) => a.jugador.ficha.id)).size} de los ${delCastilla} con licencia del Castilla · minutos, partidos sin jugar, notas y amarillas`,
    },
  ];

  const hayFiltros = Boolean(busca || puesto || grupo);

  /*
  |--------------------------------------------------------------------------
  | RENDER
  |--------------------------------------------------------------------------
  */

  return (
    <div className="flex min-h-screen bg-[#0B0F14] text-white">
      <Sidebar />

      <main className="min-w-0 flex-1 max-sm:pb-20">
        <Topbar />

        <div className="w-full min-w-0 space-y-6 px-4 py-6 sm:px-6 md:px-8 md:py-8">
          {/* CABECERA */}

          <div>
            <p className="text-xs uppercase tracking-[0.35em] text-[#C8A96B]">RMCF CASTILLA · PLANTILLA</p>

            <div className="mt-4 flex min-w-0 items-center gap-4">
              <h1 className="min-w-0 truncate text-2xl font-semibold md:text-4xl">Dashboard de plantilla</h1>
              <div className="hidden h-px min-w-0 flex-1 bg-gradient-to-r from-[#C8A96B]/30 via-white/10 to-transparent md:block" />
            </div>
            {/* 07/12/2026 (el analista): si Wyscout u Opta aún no tienen nuestro último partido, se dice.
                14/12/2026 (marketing): como sello gris, hasta dónde llega cada fuente, sin franja ámbar. */}
            <PendienteFuente comoSello className="mt-3" />

            {/* De dónde sale cada cosa y hasta cuándo, en una línea. */}
            <p className="mt-2 text-[13px] leading-snug text-white/60">
              {/* 10/11/2026: se cuentan los partidos con alguna nota (la cifra de
                  /ratings) y se nombra el último valorado; si hay jugados sin
                  valorar todavía, se dice en la misma línea. */}
              {ultimoValorado
                ? /* 14/12/2026 (2.ª vuelta, análisis): la cabecera de bases, en una línea corta; hasta dónde llega cada fuente ya lo dice el sello de arriba. */
                  `Valoraciones: ${valorados.length}${partidos.length > valorados.length ? ` de ${partidos.length}` : ""} ${valorados.length === 1 ? "partido valorado" : "partidos valorados"}`
                : ultimo
                  ? `Valoraciones: ${partidos.length} ${partidos.length === 1 ? "partido jugado" : "partidos jugados"}, todavía por valorar`
                  : "Valoraciones: cargando partidos"}
              {" · "}
              {wyEstado === "listo"
                ? `Wyscout: ${wyscout?.partidos ? partidosWyscout(wyscout.partidos, hoy) : 0} partidos`
                : wyEstado === "cargando"
                  ? "Wyscout: cargando"
                  : "Wyscout no ha respondido: los minutos salen de Valoraciones"}
              {/* 27/11/2026 (ronda 10): lo que decía la tarjeta «Partidos de liga». */}
              {partidosEquipo > 0 ? ` · ${posibles}′ posibles por jugador` : ""}
            </p>
          </div>

          {/* ERROR */}

          {loadError && (
            <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
              <AlertTriangle size={18} className="shrink-0" />
              <span className="min-w-0 flex-1">{loadError}</span>
              <button
                onClick={() => {
                  setLoading(true);
                  setLoadError(null);
                  setReloadKey((key) => key + 1);
                }}
                className="flex items-center gap-2 rounded-xl border border-red-400/40 px-4 py-2 transition hover:bg-red-500/20"
              >
                <RotateCcw size={14} />
                Reintentar
              </button>
            </div>
          )}

          {/* FILTROS */}

          <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-4">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <div className="relative min-w-0 xl:col-span-2">
                <span className="mb-2 block text-[11px] uppercase tracking-wider text-white/40">Buscar</span>
                <Search size={18} className="absolute left-4 top-[2.6rem] text-white/40" />
                <input
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Nombre o dorsal..."
                  className="w-full min-w-0 rounded-xl border border-white/10 bg-[#11161D] py-3 pl-11 pr-4 text-sm outline-none transition focus:border-[#C8A96B]"
                />
              </div>

              {/* 17/12/2026 (estilo visual común, fútbol y marketing): puesto y grupo con Segmentos del kit,
                  a la vista también en el móvil (antes, tras «Filtros +»). */}
              <div className="flex min-w-0 flex-col gap-2 xl:col-span-2">
                <span className="block text-[11px] uppercase tracking-wider text-white/55">Puesto y grupo</span>
                <FilaConFundido etiqueta="Filtrar por puesto">
                  <div className="shrink-0">
                    <Segmentos
                      etiqueta="Puesto"
                      pequeño
                      valor={(puesto || "todos") as string}
                      onCambia={(v) => setPuesto(v === "todos" ? "" : (v as Puesto))}
                      opciones={[{ k: "todos", t: "Todos" }, ...PUESTOS.map((p) => ({ k: p.key as string, t: p.label }))]}
                    />
                  </div>
                </FilaConFundido>
                <Segmentos
                  etiqueta="Grupo"
                  pequeño
                  valor={grupo || "todos"}
                  onCambia={(v) => setGrupo(v === "todos" ? "" : "castilla")}
                  opciones={[
                    { k: "todos", t: "Todos los que juegan con el Castilla" },
                    { k: "castilla", t: "Sólo licencia del Castilla" },
                  ]}
                />
              </div>
            </div>

            {hayFiltros && (
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/5 pt-4">
                {busca && <Chip label="Búsqueda" value={busca} onClear={() => setBusca("")} />}
                {puesto && <Chip label="Puesto" value={etiquetaPuesto(puesto)} onClear={() => setPuesto("")} />}
                {grupo && <Chip label="Grupo" value="Licencia del Castilla" onClear={() => setGrupo("")} />}
                <button
                  onClick={() => {
                    setBusca("");
                    setPuesto("");
                    setGrupo("");
                  }}
                  className="ml-auto flex items-center gap-2 rounded-xl border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-4 py-2 text-sm text-[#C8A96B] transition hover:bg-[#C8A96B]/20"
                >
                  <RotateCcw size={14} />
                  Limpiar filtros
                </button>
              </div>
            )}
          </div>

          {loading ? (
            <DashboardSkeleton />
          ) : fichas.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-10 text-center text-white/40">
              La hoja de la plantilla no ha devuelto jugadores.
            </div>
          ) : (
            <>
              {/* CIFRAS */}

              {/* 17/12/2026 (estilo visual común, fútbol y marketing): las cuatro cifras como Heroe del kit
                  (cifra en Geist Mono), «Minutos sub-21» con su Anillo y la base de cada una al ⓘ. */}
              <div className="grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4">
                {kpis.map((kpi) => {
                  /* 07/11/2026: «Avisos» lleva a su tarjeta. 17/11/2026 (ronda 20,
                     jueces): «Minutos sub-21», al reparto por edad con sus nombres. */
                  const destino =
                    kpi.title === "Avisos" && avisosVisibles.length > 0
                      ? { id: "avisos-semana", texto: "Ver los avisos →" }
                      : kpi.title === "Minutos sub-21"
                        ? { id: "edad-plantilla", texto: "Ver quién, por edad →" }
                        : null;
                  const heroe = (
                    <Heroe
                      etiqueta={kpi.title}
                      valor={kpi.value}
                      info={kpi.base}
                      delta={
                        kpi.title === "Minutos sub-21" && minutosConEdad > 0 ? (
                          <Anillo
                            pct={(minutosSub21 / minutosConEdad) * 100}
                            color={ORO_CP}
                            tam={40}
                            grosor={5}
                            dentro=""
                            etiqueta={`${minutosSub21.toLocaleString("es-ES")}′ de ${minutosConEdad.toLocaleString("es-ES")}′`}
                          />
                        ) : undefined
                      }
                      pie={destino ? <span className="font-medium text-[color:var(--rmcf-gold-ink,#C8A96B)]">{destino.texto}</span> : undefined}
                    />
                  );
                  if (destino) {
                    return (
                      <div
                        key={kpi.title}
                        role="link"
                        tabIndex={0}
                        onClick={() => {
                          setVista("plantilla");
                          requestAnimationFrame(() =>
                            document.getElementById(destino.id)?.scrollIntoView({ behavior: "smooth", block: "start" }),
                          );
                        }}
                        onKeyDown={(e) => {
                          if (e.key !== "Enter" && e.key !== " ") return;
                          e.preventDefault();
                          setVista("plantilla");
                          requestAnimationFrame(() =>
                            document.getElementById(destino.id)?.scrollIntoView({ behavior: "smooth", block: "start" }),
                          );
                        }}
                        className="min-w-0 cursor-pointer rounded-2xl text-left transition hover:ring-1 hover:ring-[#C8A96B]/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C8A96B]"
                      >
                        {heroe}
                      </div>
                    );
                  }

                  return (
                    <div key={kpi.title} className="min-w-0">
                      {heroe}
                    </div>
                  );
                })}
              </div>

              {/* 16/11/2026 (jueces): tres poblaciones en la misma pantalla
                  (27, 23, 21) se explican en una sola línea.
                  27/11/2026 (ronda 10, jueces): plegada tras un «?», con la
                  regla de cada tarjeta; el titular deja a la vista el total. */}
              <details className="group -mt-3 text-[12px] leading-snug text-white/60">
                <summary className="inline-flex cursor-pointer list-none flex-wrap items-center gap-1.5 font-medium text-[#C8A96B] [&::-webkit-details-marker]:hidden">
                  <span aria-hidden className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-[#C8A96B]/50 text-[11px] font-bold">?</span>
                  Quién cuenta: {filtrados.length} jugadores
                  {filtrados.length > delCastilla ? ` = ${delCastilla} del Castilla + ${filtrados.length - delCastilla} de fuera` : ""}
                </summary>
                <div className="mt-1.5 space-y-1">
                  <p>
                    {filtrados.length} jugadores
                    {filtrados.length > delCastilla ? ` = ${delCastilla} con licencia del Castilla + ${filtrados.length - delCastilla} de fuera que han jugado con nosotros` : " con licencia del Castilla"}
                    {` · ${conMinutos} han jugado al menos un minuto o salen en Valoraciones (titular o con nota) aunque no lleven minutos anotados${filtrados.length > delCastilla && delCastilla > 0 ? ` (${conMinutosCastilla} de ellos con licencia del Castilla: la cifra de la tarjeta)` : ""}`}
                    {conEdad.length > 0 && conEdad.length < filtrados.length ? ` · Wyscout publica la edad de ${conEdad.length}` : ""}
                    {" · los avisos son sólo de licencia del Castilla."}
                  </p>
                  {minutosConEdad > 0 && (
                    <p>Minutos sub-21: los jugados por los de {CORTE_SUB21_TEXTO}, la misma regla que la Comparativa categoría.</p>
                  )}
                  <p>
                    {partidosWy > 0 && partidosWy !== partidos.length
                      ? `Partidos: ${partidos.length} en Valoraciones (${partidos.length * 90}′) y ${partidosWy} en Wyscout (${posiblesWy}′); cada minuto se mide sobre los partidos de su fuente.`
                      : `Partidos de liga: ${partidosEquipo}, ${posibles}′ posibles por jugador.`}
                  </p>
                  <p>Avisos: por minutos, partidos sin jugar, notas y amarillas; un jugador puede tener dos.</p>
                </div>
              </details>

              <div className="sticky top-0 z-20 -mx-4 bg-[#0B0F14] px-4 py-2 sm:-mx-6 sm:px-6 md:-mx-8 md:px-8">
                {/* 17/12/2026 (fútbol): el mismo nombre en escritorio y en móvil (sin «corto»). */}
                <Pestanas
                  pegada={false}
                  etiqueta="Vistas del dashboard de plantilla"
                  valor={vista}
                  onCambia={setVista}
                  opciones={[
                    { clave: "plantilla", label: "¿Cómo está la plantilla?" },
                    { clave: "jornadas", label: "¿Quién juega cada jornada?" },
                    { clave: "jugador", label: "¿Cómo está cada uno?" },
                    { clave: "rendimiento", label: "¿Quién rinde más?" },
                  ]}
                />
              </div>

              {filtrados.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-10 text-center text-white/40">
                  Ningún jugador coincide con los filtros seleccionados.
                </div>
              ) : (
                <>
                  {vista === "plantilla" && (
                    /* 27/11/2026 (marketing, ronda 10): en el móvil, «De quién hablar
                       esta semana» va primero, antes de las barras; en escritorio
                       sigue en la columna derecha, arriba. */
                    <div className="grid min-w-0 content-start items-start gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] xl:grid-rows-[auto_1fr]">
                      <div id="avisos-semana" className="min-w-0 scroll-mt-20 xl:col-start-2 xl:row-start-1">
                        <BloqueAvisos avisos={avisos} onAbre={abreFicha} partidosEquipo={partidosEquipo} deLicencia={delCastilla} />
                      </div>
                      <div className="min-w-0 space-y-6 xl:col-start-1 xl:row-span-2 xl:row-start-1">
                        <BloqueMinutos jugadores={filtrados} onAbre={abreFicha} />
                      </div>
                      <div className="min-w-0 space-y-6 xl:col-start-2 xl:row-start-2">
                        <div id="edad-plantilla" className="scroll-mt-20">
                          <BloqueEdad jugadores={filtrados} />
                        </div>
                        <BloqueContratos jugadores={filtrados} />
                        <BloqueSesiones resumen={sesionesReg} jugadores={filtrados} />
                      </div>
                    </div>
                  )}

                  {vista === "jornadas" && <BloqueJornadas jugadores={filtrados} partidos={partidos} onAbre={abreFicha} />}

                  {vista === "jugador" && seleccionado && (
                    <FichaJugador
                      jugador={seleccionado}
                      lista={filtrados}
                      partidos={partidos}
                      sesiones={sesionesReg}
                      onSelect={setSelectedId}
                    />
                  )}

                  {vista === "rendimiento" && (
                    /* 29/11/2026: el de Opta, al lado del de Wyscout (petición del analista); la nota, debajo. */
                    <div className="grid min-w-0 gap-6 lg:grid-cols-2">
                      <BloqueIndice jugadores={filtrados} onAbre={abreFicha} wyEstado={wyEstado} />
                      <BloqueIndiceOpta jugadores={filtrados} onAbre={abreFicha} />
                      <BloqueNotas jugadores={filtrados} onAbre={abreFicha} />
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}

/*
|--------------------------------------------------------------------------
| PIEZAS COMUNES
|--------------------------------------------------------------------------
*/

/** Un bloque: la pregunta que responde y de dónde sale lo que enseña. */
/* 29/11/2026: qué fuente es cada bloque, con su color (los dos gemelos, Wyscout y Opta, van uno al lado del otro). */
const FUENTES = {
  wyscout: { nombre: "Wyscout", color: "#2E7BD6" },
  opta: { nombre: "Opta", color: ORO },
} as const;

function SelloFuente({ fuente }: { fuente: keyof typeof FUENTES }) {
  const f = FUENTES[fuente];
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.14em]"
      style={{ borderColor: `color-mix(in srgb, ${f.color} 55%, transparent)`, color: f.color }}
      title={`Datos de ${f.nombre}`}
    >
      <span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: f.color }} />
      {f.nombre}
    </span>
  );
}

function Bloque({
  pregunta,
  base,
  leer,
  fuente,
  children,
}: {
  pregunta: string;
  base: React.ReactNode;
  /** 16/11/2026: el método largo, plegado en «Cómo se lee». */
  leer?: React.ReactNode;
  /** El sello de la fuente junto a la pregunta, y una raya de su color arriba. */
  fuente?: keyof typeof FUENTES;
  children: React.ReactNode;
}) {
  /* 17/12/2026 (estilo visual común, los tres jueces): la forma del Bloque del kit. La pregunta
     («¿Quién juega y cuánto?») va en versalitas mono oro; lo que seguía a « · » (la cifra y su
     base corta) es la frase de una línea; `base` y «Cómo se lee», al ⓘ. */
  const corte = pregunta.indexOf(" · ");
  const rotulo = corte < 0 ? pregunta : pregunta.slice(0, corte);
  const frase = corte < 0 ? "" : pregunta.slice(corte + 3);
  const fraseMayus = frase ? frase.charAt(0).toUpperCase() + frase.slice(1) : "";
  return (
    <section
      className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-5"
      style={fuente ? { borderTopWidth: 3, borderTopColor: FUENTES[fuente].color } : undefined}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="min-w-0 font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#C8A96B]">{rotulo}</h2>
        <InfoTip etiqueta={`Cómo se lee: ${rotulo}`}>
          <span className="block">{base}</span>
          {leer && <span className="mt-1.5 block space-y-1">{leer}</span>}
        </InfoTip>
        {fuente && <span className="ml-auto"><SelloFuente fuente={fuente} /></span>}
      </div>
      {fraseMayus && <p className="mt-1.5 text-base font-semibold leading-snug text-white sm:text-lg">{fraseMayus}</p>}
      <div className="mt-3 min-w-0">{children}</div>
    </section>
  );
}

/** Barra horizontal 0-100 con su color. */
function Barra({ pct, color, alto = "h-2" }: { pct: number; color: string; alto?: string }) {
  return (
    <div className={`${alto} w-full overflow-hidden rounded-full`} style={{ background: tinta(0.1) }}>
      <div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: color }} />
    </div>
  );
}

function Chip({ label, value, onClear }: { label: string; value: string; onClear: () => void }) {
  return (
    <span className="flex min-w-0 items-center gap-2 rounded-full border border-[#C8A96B]/30 bg-[#C8A96B]/10 py-1 pl-3 pr-1 text-xs text-[#C8A96B]">
      <span className="text-white/40">{label}:</span>
      <span className="max-w-[160px] truncate font-medium">{value}</span>
      <button onClick={onClear} aria-label={`Quitar filtro ${label}`} className="rounded-full p-1 transition hover:bg-[#C8A96B]/20">
        <X size={12} />
      </button>
    </span>
  );
}

/** La foto de la ficha; si no hay o no carga, las iniciales. */
function FotoOIniciales({ foto, nombre }: { foto: string; nombre: string }) {
  const [falla, setFalla] = useState(false);

  if (foto && !falla) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img src={foto} alt={nombre} className="h-full w-full object-cover" onError={() => setFalla(true)} />
    );
  }

  const iniciales = nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((palabra) => palabra[0])
    .join("")
    .toUpperCase();

  return (
    <div role="img" aria-label={nombre} className="flex h-full items-center justify-center bg-[#C8A96B]/15 text-xl font-bold text-[#C8A96B]">
      {iniciales || <UserRound size={32} />}
    </div>
  );
}

/** Lo de fuera de la licencia del Castilla, marcado al lado del nombre. */
function DeFuera({ jugador }: { jugador: Jugador }) {
  if (jugador.ficha.delCastilla) return null;

  return (
    <span className="ml-1.5 shrink-0 rounded-full border border-white/15 px-1.5 py-px text-[11px] text-white/55" title={`Licencia ${jugador.ficha.licencia}`}>
      {jugador.ficha.licencia}
    </span>
  );
}

/*
|--------------------------------------------------------------------------
| ¿QUIÉN JUEGA Y CUÁNTO?
|--------------------------------------------------------------------------
*/

function BloqueMinutos({ jugadores, onAbre }: { jugadores: Jugador[]; onAbre: (id: string) => void }) {
  const deValoraciones = jugadores.find((j) => j.fuenteMinutos === "valoraciones" && j.minutos > 0);
  const deWyscout = jugadores.find((j) => j.fuenteMinutos === "wyscout");
  /* 16/11/2026 (jueces): quien no ha jugado ni un minuto no es un 0 % de
     rendimiento: sale aparte, en una línea, y no en el gráfico. */
  const sinMinutos = jugadores.filter((j) => j.minutos <= 0 && !j.apariciones.some((a) => a.jugo));
  const conMinutos = jugadores.filter((j) => !sinMinutos.includes(j));
  /* 17/11/2026 (ronda 20, jueces): el título es la conclusión, con su grupo y
     su fuente; el método va plegado en «Cómo se lee». */
  const mitad = conMinutos.filter((j) => (j.pct ?? 0) >= 50).length;
  const poco = conMinutos.filter((j) => (j.pct ?? 0) < 25).length;

  return (
    <Bloque
      pregunta={
        deWyscout
          ? /* 14/12/2026 (2.ª vuelta, análisis: el título mezclaba bases): la población, una, en el título. */
            `¿Quién juega y cuánto? · de los ${conMinutos.length} con minutos, ${mitad} con la mitad o más${poco ? ` y ${poco} por debajo del 25 %` : ""}`
          : "¿Quién juega y cuánto, puesto a puesto?"
      }
      base={
        <>
          {/* 05/12/2026 (análisis): la misma cohorte que «Han jugado» (licencia
              del Castilla), y los de fuera, aparte y dichos. 14/12/2026
              (marketing y análisis): una sola línea; el resto, en «Cómo se lee». */}
          {conMinutos.length} con minutos
          {conMinutos.some((j) => !j.ficha.delCastilla)
            ? ` (${conMinutos.filter((j) => j.ficha.delCastilla).length} del Castilla + ${conMinutos.filter((j) => !j.ficha.delCastilla).length} de fuera)`
            : ""}{" "}
          · {deWyscout ? `% sobre ${deWyscout.posibles}′ posibles${deValoraciones ? " (Wyscout; con *, Valoraciones)" : " (Wyscout)"}` : "minutos de Valoraciones"}
        </>
      }
      leer={
        <>
          <p>
            Minutos de Wyscout{deWyscout ? ` sobre los ${deWyscout.posibles}′ de los partidos que tiene su descarga` : ""}; titular y suplente, de Valoraciones.
            {deValoraciones ? ` Con asterisco, minutos de Valoraciones, sobre sus ${deValoraciones.posibles}′: no tienen fila en Wyscout.` : ""}
          </p>
          <p>Titular: marcado en Valoraciones o con 90′ jugados. «Tendencia»: con un solo partido de titular, el porcentaje no es firme.</p>
          <p>Wyscout cuenta también el añadido y Valoraciones anota 90′ por partido completo: por eso los minutos de una y otra no coinciden.</p>
          <p>Cada fuente se mide sobre sus propios partidos, para que un partido que Wyscout aún no ha publicado no hunda a nadie.</p>
          {/* 14/12/2026 (2.ª vuelta, marketing: dos líneas de base y una leyenda de 4 líneas
              antes del gráfico): la nota de las fuentes y la leyenda de colores, aquí. */}
          <p>
            Minutos de Wyscout, con el añadido: por eso no coinciden con los de{" "}
            <Link href="/individual" className="underline decoration-dotted underline-offset-2 hover:text-white">Plantilla</Link> y{" "}
            <Link href="/ratings" className="underline decoration-dotted underline-offset-2 hover:text-white">Valoraciones</Link>, que anotan 90′ por partido completo.
          </p>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="h-2.5 w-5 rounded-sm" style={{ background: ORO }} />
              25 % o más
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="h-2.5 w-5 rounded-sm" style={{ background: PEOR }} />
              menos del 25 % (juega poco)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="h-2.5 w-5 rounded-sm opacity-45" style={{ background: ORO }} />
              atenuado y «tendencia»: menos de 3 partidos, el % no es firme
            </span>
          </p>
        </>
      }
    >
      {/* 27/11/2026 (jueces, ronda 10): el gráfico de cabecera, por tramos
          (≥50 %, 25-50 %, <25 %), con los que juegan poco ya nombrados.
          Debajo sigue el detalle puesto a puesto. */}
      {deWyscout && conMinutos.length > 0 && (
        <div className="-mt-1 mb-4 min-w-0">
          <div className="flex h-7 w-full overflow-hidden rounded-md" role="img" aria-label={`${mitad} con la mitad o más, ${conMinutos.length - mitad - poco} entre el 25 y el 50 %, ${poco} por debajo del 25 %`}>
            {[
              { n: mitad, texto: "≥50 %", fondo: `color-mix(in srgb, ${ORO} 60%, transparent)` },
              { n: conMinutos.length - mitad - poco, texto: "25-50 %", fondo: `color-mix(in srgb, ${ORO} 28%, transparent)` },
              { n: poco, texto: "<25 %", fondo: `color-mix(in srgb, ${PEOR} 50%, transparent)` },
            ]
              .filter((t) => t.n > 0)
              .map((t) => (
                <div
                  key={t.texto}
                  className="flex min-w-0 items-center justify-center overflow-hidden px-1 text-xs font-semibold tabular-nums"
                  style={{ width: `${(t.n / conMinutos.length) * 100}%`, background: t.fondo, color: tinta(0.92) }}
                  title={`${t.texto}: ${t.n}`}
                >
                  <span className="truncate">{t.n}</span>
                </div>
              ))}
          </div>
          <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-white/65">
            <span>{mitad} con la mitad o más</span>
            {conMinutos.length - mitad - poco > 0 && <span>{conMinutos.length - mitad - poco} entre el 25 y el 50 %</span>}
            {poco > 0 && <span>{poco} por debajo del 25 %</span>}
          </p>
          {poco > 0 && (
            /* 27/11/2026 (marketing, ronda 11): los que juegan menos del 25 %, en
               chips que abren su ficha, sin frase encima. */
            <ul aria-label="Juegan menos del 25 %" className="mt-2 flex min-w-0 flex-wrap gap-1.5">
              {conMinutos
                .filter((j) => (j.pct ?? 0) < 25)
                .map((j) => (
                  <li key={j.ficha.id} className="min-w-0">
                    <NombreJugador
                      jugador={{ id: j.ficha.id, nombre: j.ficha.nombre }}
                      className="inline-flex min-h-[28px] max-w-full items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-0.5 text-xs text-white/85"
                    >
                      <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${j.titular + j.suplente < 3 ? "opacity-45" : ""}`} style={{ background: PEOR }} />
                      <span className="min-w-0 break-words">{nombreDe(j)}</span>
                      <span className="tabular-nums text-white/55">
                        {Math.min(100, j.pct ?? 0)} %{j.fuenteMinutos === "valoraciones" ? "*" : ""}
                        {/* 14/12/2026 (2.ª vuelta, análisis): con menos de 3 partidos, «tendencia» en la propia chip. */}
                        {j.titular + j.suplente < 3 ? ` · ${j.titular + j.suplente} PJ · tendencia` : ""}
                      </span>
                    </NombreJugador>
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}

      <div className="space-y-5">
        {PUESTOS.map((p) => {
          const suyos = conMinutos.filter((j) => j.puesto === p.key);
          if (!suyos.length) return null;

          const fijos = suyos.filter((j) => (j.pct ?? 0) >= 50).length;

          return (
            /* 14/12/2026 (marketing): la lista ocupaba más de tres pantallas; cada
               puesto se pliega con su cabecera como resumen (el gráfico por tramos
               y los que juegan poco, arriba, siguen a la vista). */
            <details key={p.key} className="group min-w-0">
              <summary className="flex cursor-pointer list-none flex-wrap items-baseline justify-between gap-x-3 border-b border-white/5 pb-1.5 [&::-webkit-details-marker]:hidden">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#C8A96B]">
                  <span aria-hidden className="mr-1 inline-block transition group-open:rotate-90">›</span>
                  {p.label}
                </h3>
                <span className="text-[11px] text-white/50">
                  {suyos.length} {suyos.length === 1 ? "jugador" : "jugadores"} · {fijos} con la mitad de los minutos o más
                  {/* 27/11/2026 (marketing, ronda 11): la base de los porteros, dicha. */}
                  {p.key === "POR" ? ` · % sobre los mismos ${suyos[0]?.posibles ?? 0}′ que el resto del grupo` : ""}
                </span>
              </summary>

              <ul className="mt-2 space-y-1">
                {suyos.map((j) => {
                  const pct = Math.min(100, j.pct ?? 0);

                  return (
                    <li
                      key={j.ficha.id}
                      className="grid w-full min-w-0 grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)] items-center gap-3 rounded-lg px-1.5 py-1.5 transition hover:bg-white/[0.04] sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)]"
                    >
                        {/* 07/11/2026: en el móvil la etiqueta del equipo
                            (JUV A, RMC) va debajo y el nombre no se corta.
                            16/11/2026: el nombre abre su ficha en Plantilla. */}
                        <div className="min-w-0">
                        <span className="flex min-w-0 flex-col items-start text-sm leading-tight text-white/85 sm:flex-row sm:items-center">
                          <NombreJugador jugador={{ id: j.ficha.id, nombre: j.ficha.nombre }} className="max-w-full break-words sm:truncate">
                            {nombreDe(j)}
                          </NombreJugador>
                          <span className="-ml-1.5 mt-0.5 sm:ml-0 sm:mt-0">
                            <DeFuera jugador={j} />
                          </span>
                        </span>
                        {/* 27/11/2026 (marketing, ronda 11): su Comparativa y sus vídeos, con él ya elegido.
                            05/12/2026 (marketing): con su rótulo en pantalla ancha. */}
                        <EnlacesJugador
                          compacto
                          rotuloAncho
                          className="mt-0.5"
                          jugador={{ id: j.ficha.id, nombre: j.ficha.nombre }}
                          /* 06/12/2026 (análisis y marketing): un solo botón a la vista (Ficha);
                             Comparativa y Vídeos, en «Más» (antes, dos botones repetidos en cada fila). */
                          destinos={["ficha"]}
                          mas={["comparativa", "videos"]}
                        />
                        </div>

                      <button
                        type="button"
                        onClick={() => onAbre(j.ficha.id)}
                        title={`Ver a ${nombreDe(j)} en «¿Cómo está cada uno?»`}
                        className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-left"
                      >
                        {/* 05/12/2026 (análisis): con menos de 3 partidos (tendencia), la barra atenuada:
                            se veía tan firme como las de toda la temporada. */}
                        <span className={`block min-w-0 ${j.titular + j.suplente > 0 && j.titular + j.suplente < 3 && j.minutos > 0 ? "opacity-45" : ""}`}>
                          <Barra pct={pct} color={pct < 25 ? PEOR : ORO} />
                        </span>

                        <span className="text-right tabular-nums">
                          <span className="block text-sm font-semibold text-white">
                            {j.minutos}′{j.fuenteMinutos === "valoraciones" && j.minutos > 0 ? "*" : ""}
                            {/* 10/11/2026: separado («804′81 %» se leía como una cifra) y,
                                si pasa de los posibles, se dice que es por el añadido. */}
                            {/* 17/11/2026 (ronda 19): «804′ de 990′ (81 %)», el mismo cálculo para
                                todos; el añadido se explica en la ayuda. */}
                            <span className="ml-1 text-xs font-normal text-white/55">
                              de {j.posibles}′ ({pct} %)
                            </span>
                          </span>
                          {j.titular + j.suplente > 0 && (
                            <span className="block text-[12px] text-white/60">
                              {j.titular} tit. · {j.suplente} sup.
                              {/* 08/11/2026: con un solo partido de titular, el % no es firme.
                                  20/11/2026 (ronda 5): la base en el propio dato («1 partido · tendencia»). */}
                              {j.titular + j.suplente < 3 && j.minutos > 0 && (
                                <span className="text-white/55">
                                  {" "}· {j.titular + j.suplente} {j.titular + j.suplente === 1 ? "partido" : "partidos"} · tendencia
                                </span>
                              )}
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </details>
          );
        })}

        {sinMinutos.length > 0 && (
          <p className="border-t border-white/5 pt-3 text-[12px] leading-snug text-white/60">
            <span className="font-semibold text-white/75">Sin minutos esta temporada ({sinMinutos.length}):</span>{" "}
            {sinMinutos.map((j, i) => (
              <span key={j.ficha.id}>
                {i > 0 && ", "}
                <NombreJugador jugador={{ id: j.ficha.id, nombre: j.ficha.nombre }}>{nombreDe(j)}</NombreJugador>
                {j.puesto === "POR" ? " (portero)" : ""}
              </span>
            ))}
          </p>
        )}
      </div>
    </Bloque>
  );
}

/*
|--------------------------------------------------------------------------
| AVISOS
|--------------------------------------------------------------------------
*/

const ORDEN_AVISOS: TipoAviso[] = ["sinJugar", "pocos", "amarillas", "carga", "nota"];

/* 27/11/2026 (ronda 11): el motivo de cada aviso en dos o tres palabras, para la fila por jugador. */
const MOTIVO_CORTO: Record<TipoAviso, string> = {
  pocos: "juega poco",
  sinJugar: "3 sin jugar",
  carga: "carga alta",
  amarillas: "a una amarilla",
  nota: "nota a la baja",
};

/* 16/11/2026 (jueces): el «qué hacer» de cada aviso, a un toque y con el
   jugador ya elegido. */
const ACCION_AVISO: Record<TipoAviso, { destino: DestinoJugador; label: string }> = {
  pocos: { destino: "registrar", label: "Registrar seguimiento" },
  sinJugar: { destino: "registrar", label: "Registrar seguimiento" },
  carga: { destino: "valoraciones", label: "Valoraciones" },
  amarillas: { destino: "valoraciones", label: "Valoraciones" },
  nota: { destino: "videos", label: "Vídeos" },
};

function BloqueAvisos({
  avisos,
  onAbre,
  partidosEquipo,
  deLicencia = 0,
}: {
  avisos: Aviso<Ficha>[];
  onAbre: (id: string) => void;
  partidosEquipo: number;
  /** Cuántos con licencia del Castilla: la base del título (la misma de las tarjetas). */
  deLicencia?: number;
}) {
  /* 10/11/2026: quien juega poco y además lleva tres sin jugar va en una
     sola fila (la de «Juega poco») con las dos razones. */
  const tambienSinJugar = new Set(avisos.filter((a) => a.tipo === "sinJugar").map((a) => a.jugador.ficha.id));
  const juegaPoco = new Set(avisos.filter((a) => a.tipo === "pocos").map((a) => a.jugador.ficha.id));
  const visibles = avisos.filter((a) => !(a.tipo === "sinJugar" && juegaPoco.has(a.jugador.ficha.id)));

  /* Semáforo: un punto por jugador, naranja con dos avisos o más, oro con uno. */
  /* 27/11/2026 (marketing, ronda 11): una fila por jugador con todos sus motivos. */
  /* 06/12/2026 (análisis y marketing): una sola lista, una fila por jugador con
     sus motivos y cifras; antes, el semáforo y las listas por tipo repetían nombres. */
  const porJugador = new Map<string, { jugador: Jugador; n: number; motivos: string[]; detalle: { tipo: TipoAviso; cifra: string }[] }>();
  for (const a of visibles) {
    const previo = porJugador.get(a.jugador.ficha.id);
    const conSinJugar = a.tipo === "pocos" && tambienSinJugar.has(a.jugador.ficha.id);
    const motivos = [...(previo?.motivos ?? []), MOTIVO_CORTO[a.tipo], ...(conSinJugar ? [MOTIVO_CORTO.sinJugar] : [])];
    const detalle = [...(previo?.detalle ?? []), { tipo: a.tipo, cifra: `${a.cifra}${conSinJugar ? " · y tres partidos sin jugar" : ""}` }];
    porJugador.set(a.jugador.ficha.id, { jugador: a.jugador, n: (previo?.n ?? 0) + 1 + (conSinJugar ? 1 : 0), motivos, detalle });
  }
  const semaforo = [...porJugador.values()].sort((a, b) => b.n - a.n || nombreDe(a.jugador).localeCompare(nombreDe(b.jugador), "es"));
  /* 28/11/2026 (análisis y marketing, estilo): «Juega poco» y «Carga alta»
     llevan a la semana (Microciclos) y al próximo rival, a un toque. */
  const { partidos: calendario } = useCalendario();
  const [ahora] = useState(() => Date.now());
  const proximoRival = proximoPartido(calendario, ahora)?.rival ?? null;
  /* 10/12/2026 (marketing): los 5 más graves (ya van por nº de avisos) y el
     resto plegado tras «Ver los N». */
  const [verTodos, setVerTodos] = useState(false);
  const enLista = verTodos ? semaforo : semaforo.slice(0, 5);

  return (
    <Bloque
      pregunta={
        visibles.length
          ? /* 14/12/2026 (2.ª vuelta, análisis): la población en el título, la misma de las tarjetas. */
            `¿De quién hay que hablar esta semana? · ${porJugador.size}${deLicencia ? ` de los ${deLicencia}` : ""} con licencia del Castilla`
          : "¿De quién hay que hablar esta semana?"
      }
      base="Sin porteros en los de minutos; primero quien más avisos acumula. El nombre abre su ficha; el botón, lo que hay que hacer; «Seguimiento ›», el suyo ya filtrado."
      /* 14/12/2026 (2.ª vuelta, análisis): «Cómo se lee» y «Qué es cada motivo» repetían
         bloque; lo de las fuentes pasa a «Qué es cada motivo y qué hacer». */
    >
      {visibles.length === 0 ? (
        <p className="text-sm text-white/60">Con estas reglas no sale ningún aviso esta semana.</p>
      ) : (
        <div className="space-y-4">
          <ul aria-label="Avisos por jugador" className="space-y-1.5">
            {enLista.map(({ jugador, n, detalle }) => {
              const acciones = [...new Set(detalle.map((d) => ACCION_AVISO[d.tipo].destino))];
              return (
                <li key={jugador.ficha.id} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-sm">
                  <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: n >= 2 ? PEOR : ORO }} title={n >= 2 ? "Dos avisos o más" : "Un aviso"} />
                  <NombreJugador jugador={{ id: jugador.ficha.id, nombre: jugador.ficha.nombre }} className="font-semibold text-white">
                    {nombreDe(jugador)}
                  </NombreJugador>
                  {detalle.map((d) => (
                    <button
                      key={d.tipo}
                      type="button"
                      onClick={() => onAbre(jugador.ficha.id)}
                      title={`${AVISOS[d.tipo].titulo}: ${d.cifra}. Ver su resumen en «¿Cómo está cada uno?»`}
                      /* 17/12/2026 (estilo visual común, fútbol y marketing): el motivo como Pastilla de una línea y la cifra en mono al lado. */
                      className="inline-flex min-w-0 max-w-full items-center gap-1.5 text-left text-xs text-white/75 transition hover:text-white"
                    >
                      <Pastilla color={n >= 2 ? PEOR : ORO}>{MOTIVO_CORTO[d.tipo]}</Pastilla>
                      <span className="min-w-0 truncate font-mono text-[11px] tabular-nums text-white/60">{d.cifra}</span>
                    </button>
                  ))}
                  {/* 14/12/2026 (2.ª vuelta, marketing: una sola acción por fila; análisis: su
                      seguimiento ya filtrado a la vista): el botón de lo que hay que hacer y,
                      en texto, «Seguimiento ›». Sin «Más»: el nombre ya abre la ficha. */}
                  <span className="ml-auto inline-flex items-center gap-1">
                    <EnlacesJugador jugador={{ id: jugador.ficha.id, nombre: jugador.ficha.nombre }} destinos={[acciones[0]]} />
                    {acciones[0] !== "dashboard" && (
                      <Link
                        href={hrefJugador("dashboard", { id: jugador.ficha.id, nombre: jugador.ficha.nombre })}
                        title={`Su seguimiento, ya filtrado · ${jugador.ficha.nombre}`}
                        className="inline-flex min-h-[28px] items-center px-1 text-xs font-semibold text-white/70 underline-offset-2 hover:text-white hover:underline"
                      >
                        Seguimiento ›
                      </Link>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          {semaforo.length > 5 && (
            <button
              type="button"
              onClick={() => setVerTodos((v) => !v)}
              className="-mt-2 text-xs font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] hover:underline"
            >
              {verTodos ? "Ver sólo los 5 primeros" : `Ver los ${semaforo.length}`}
            </button>
          )}

          {/* La regla y el «qué hacer» de cada motivo, una vez y sin nombres. */}
          <details className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-xs text-white/70">
            <summary className="cursor-pointer select-none font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)]">Qué es cada motivo y qué hacer</summary>
            <p className="mt-1.5">Minutos y amarillas, de Wyscout; partidos y notas, de Valoraciones ({partidosEquipo} partidos). Los minutos se miden sobre los partidos de su fuente para todos, también para quien llegó con la liga empezada.</p>
            <ul className="mt-1.5 space-y-1.5">
              {ORDEN_AVISOS.filter((tipo) => visibles.some((a) => a.tipo === tipo)).map((tipo) => (
                <li key={tipo}>
                  <b className="text-white/85">{AVISOS[tipo].titulo}</b> ({visibles.filter((a) => a.tipo === tipo).length}): {AVISOS[tipo].regla}. Qué hacer: {AVISOS[tipo].accion}.
                </li>
              ))}
            </ul>
          </details>

          {visibles.some((a) => a.tipo === "carga" || a.tipo === "pocos") && (
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium">
              <Link href="/microcycles" className="text-[color:var(--rmcf-gold-ink,#C8A96B)] hover:underline">
                {visibles.some((a) => a.tipo === "carga") ? "Dosificar la semana en Microciclos →" : "Buscarles minutos en la semana (Microciclos) →"}
              </Link>
              {proximoRival && (
                <Link href={`/rivals?equipo=${encodeURIComponent(proximoRival)}`} className="text-[color:var(--rmcf-gold-ink,#C8A96B)] hover:underline">
                  El próximo rival: {proximoRival} →
                </Link>
              )}
            </p>
          )}
        </div>
      )}
    </Bloque>
  );
}

/*
|--------------------------------------------------------------------------
| EDAD Y CONTRATOS
|--------------------------------------------------------------------------
*/

function BloqueEdad({ jugadores }: { jugadores: Jugador[] }) {
  const conEdad = jugadores.filter((j) => j.edad !== null);
  if (!conEdad.length) return null;

  const total = conEdad.reduce((a, j) => a + j.minutos, 0);
  const edadMedia = total > 0 ? conEdad.reduce((a, j) => a + (j.edad ?? 0) * j.minutos, 0) / total : null;

  const tramos = [
    { label: "18 o menos", test: (e: number) => e <= 18 },
    { label: "19", test: (e: number) => e === 19 },
    { label: "20", test: (e: number) => e === 20 },
    { label: "21", test: (e: number) => e === 21 },
    { label: "22", test: (e: number) => e === 22 },
    { label: "23 o más", test: (e: number) => e >= 23 },
  ]
    .map((t) => {
      const suyos = conEdad.filter((j) => t.test(j.edad ?? 0));
      const minutos = suyos.reduce((a, j) => a + j.minutos, 0);
      return { ...t, suyos, minutos, pct: total > 0 ? Math.round((minutos / total) * 100) : 0 };
    })
    .filter((t) => t.suyos.length);

  return (
    <Bloque
      /* 27/11/2026 (marketing, ronda 11): la base en el título. */
      pregunta={`¿Qué edad tiene quien juega? · ${conEdad.length} de ${jugadores.length} con edad`}
      base={`Edad de Wyscout de los ${conEdad.length} con fila${conEdad.length < jugadores.length ? ` (de ${jugadores.length})` : ""}. La barra es su parte de los minutos jugados.`}
    >
      {edadMedia !== null && (
        <p className="mb-3 text-sm text-white/75">
          Edad media en el campo, pesada por minutos: <span className="font-semibold text-white">{coma(edadMedia)} años</span>
        </p>
      )}
      <ul className="space-y-2">
        {tramos.map((t) => (
          <li key={t.label} className="grid min-w-0 grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-3 text-sm">
            <span className="text-white/70">{t.label}</span>
            <Barra pct={t.pct} color={ORO} />
            <span className="text-right tabular-nums text-white/60" title={t.suyos.map(nombreDe).join(", ")}>
              {t.pct} % · {t.suyos.length}
            </span>
          </li>
        ))}
      </ul>
    </Bloque>
  );
}

function BloqueContratos({ jugadores }: { jugadores: Jugador[] }) {
  const conFecha = jugadores.filter((j) => /^\d{4}-\d{2}-\d{2}$/.test(j.contrato));
  if (!conFecha.length) return null;

  const porFecha = new Map<string, Jugador[]>();
  for (const j of conFecha) porFecha.set(j.contrato, [...(porFecha.get(j.contrato) ?? []), j]);
  const fechas = [...porFecha.keys()].sort();

  return (
    <Bloque
      pregunta={`¿Cuándo acaban los contratos? · ${conFecha.length} de ${jugadores.length} con fecha`}
      base={`Fecha de fin de contrato que publica Wyscout, de ${conFecha.length} de ${jugadores.length} jugadores.`}
    >
      {/* 17/12/2026 (estilo visual común, los tres jueces: «se lee como texto suelto»): línea de tiempo
          por año, una ficha por año con su cifra; en oro, el más próximo. Cada nombre abre su ficha. */}
      {(() => {
        const anios = [...new Set(fechas.map((f) => f.slice(0, 4)))];
        const maxAnio = Math.max(1, ...anios.map((a) => fechas.filter((f) => f.startsWith(a)).reduce((n, f) => n + porFecha.get(f)!.length, 0)));
        return (
          <ol className="grid min-w-0 gap-2 sm:grid-cols-2 xl:grid-cols-2 2xl:grid-cols-4" aria-label="Fin de contrato por año">
            {anios.map((anio, i) => {
              const suyas = fechas.filter((f) => f.startsWith(anio));
              const n = suyas.reduce((t, f) => t + porFecha.get(f)!.length, 0);
              return (
                <li key={anio} className={`min-w-0 rounded-xl border p-2.5 ${i === 0 ? "border-[#C8A96B]/60 bg-[#C8A96B]/10" : "border-white/10 bg-white/[0.03]"}`}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-mono text-lg font-bold tabular-nums text-white">{anio}</span>
                    <span className="font-mono text-sm tabular-nums text-white/70">{n}</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full" style={{ width: `${(n / maxAnio) * 100}%`, background: i === 0 ? ORO : tinta(0.45) }} />
                  </div>
                  {suyas.map((f) => (
                    <p key={f} className="mt-1.5 text-[12px] leading-snug text-white/75">
                      <span className="font-semibold text-white/85">Hasta {mesAnio(f)}</span>
                      {": "}
                      {porFecha.get(f)!.map((j, k) => (
                        <span key={j.ficha.id}>
                          {k > 0 ? ", " : ""}
                          <NombreJugador jugador={{ id: j.ficha.id, nombre: j.ficha.nombre }}>{nombreDe(j)}</NombreJugador>
                        </span>
                      ))}
                    </p>
                  ))}
                </li>
              );
            })}
          </ol>
        );
      })()}
    </Bloque>
  );
}

/*
|--------------------------------------------------------------------------
| SESIONES REGISTRADAS
|--------------------------------------------------------------------------
*/

function BloqueSesiones({ resumen, jugadores }: { resumen: ResumenSesiones; jugadores: Jugador[] }) {
  /* 20/11/2026 (ronda 5, dos jueces): los ocho con menos sesiones y el resto
     tras «Ver los N»; la lista entera ocupaba más de una pantalla. */
  const [verTodos, setVerTodos] = useState(false);
  const filas = jugadores
    .map((j) => ({ j, d: resumen.porJugador.get(j.ficha.id) }))
    .filter((f): f is { j: Jugador; d: SesionesDeJugador } => Boolean(f.d) && !esPortero(f.j.ficha.posicionHoja))
    /* 07/11/2026: de menos a más, para que arriba salga a quién le falta grupo. */
    .sort((a, b) => a.d.sesiones - b.d.sesiones || a.j.ficha.nombre.localeCompare(b.j.ficha.nombre, "es"));

  if (!resumen.totalSesiones || !filas.length) return null;

  const media = filas.reduce((acc, f) => acc + f.d.sesiones, 0) / filas.length;
  /* 08/11/2026 (jueces): la base, y quién del Castilla no sale en la lista. */
  /* 17/11/2026 (ronda 19): sin porteros (llevan su registro aparte, como en
     los avisos); salían «sin ninguna sesión» con el 81 % de los minutos. */
  const delCastilla = jugadores.filter((j) => j.ficha.delCastilla && !esPortero(j.ficha.posicionHoja));
  const conSesion = filas.filter((f) => f.j.ficha.delCastilla && !esPortero(f.j.ficha.posicionHoja)).length;
  const sinSesion = delCastilla.filter((j) => !resumen.porJugador.has(j.ficha.id));

  return (
    <Bloque
      pregunta={`¿Quién entrena con el grupo ${SESIONES_DESDE_TEXTO}? · ${conSesion} de ${delCastilla.length} de campo del Castilla con sesión`}
      base={`Sesiones registradas en Jugadores sesión ${SESIONES_DESDE_TEXTO}: ${resumen.totalSesiones} ${resumen.totalSesiones === 1 ? "sesión" : "sesiones"}, media de ${coma(media)} por jugador. De menos a más; en naranja, por debajo del 70 % de las sesiones. Porteros, en su propio registro.`}
    >
      {sinSesion.length > 0 && (
        <p className="mb-3 text-[13px] leading-snug" style={{ color: PEOR }}>
          <span className="font-semibold">Sin ninguna sesión en la lista del día ({sinSesion.length}):</span>{" "}
          {/* 20/11/2026 (ronda 5, análisis): cada nombre abre su ficha y, al lado, registrar su seguimiento ya elegido. */}
          {sinSesion.map((j, i) => (
            <span key={j.ficha.id} className="inline-flex flex-wrap items-center gap-1 align-middle">
              {i > 0 && <span aria-hidden>·</span>}
              <NombreJugador jugador={{ id: j.ficha.id, nombre: j.ficha.nombre }} className="font-semibold">
                {nombreDe(j)}
              </NombreJugador>
              <EnlacesJugador jugador={{ id: j.ficha.id, nombre: j.ficha.nombre }} destinos={["registrar"]} />
            </span>
          ))}
        </p>
      )}
      {/* 08/11/2026: el nombre nunca se corta; dos columnas sólo con ancho de sobra. */}
      <ul className="grid gap-x-6 gap-y-2 2xl:grid-cols-2">
        {(verTodos ? filas : filas.slice(0, 8)).map(({ j, d }) => {
          const pct = Math.round((d.sesiones / resumen.totalSesiones) * 100);
          const bajo = pct < 70;

          return (
            <li key={j.ficha.id} className="grid min-w-0 grid-cols-[minmax(8rem,1fr)_4.5rem_auto] items-center gap-3 text-sm">
              {/* 27/11/2026 (fútbol, ronda 9): que se vea que el nombre abre su ficha. */}
              <NombreJugador jugador={{ id: j.ficha.id, nombre: j.ficha.nombre }} className="min-w-0 break-words leading-tight text-white/80 underline decoration-dotted decoration-[#C8A96B]/60">
                {nombreDe(j)}
              </NombreJugador>
              <Barra pct={pct} color={bajo ? PEOR : ORO} />
              <span className="shrink-0 text-right tabular-nums" style={{ color: bajo ? PEOR : undefined }}>
                <span className={bajo ? "font-semibold" : "text-white/60"}>{d.sesiones} de {resumen.totalSesiones}</span>
              </span>
            </li>
          );
        })}
      </ul>
      {filas.length > 8 && (
        <button
          type="button"
          onClick={() => setVerTodos((v) => !v)}
          aria-expanded={verTodos}
          className="mt-3 inline-flex min-h-[36px] items-center rounded-full border border-white/15 px-3 text-xs font-semibold text-white/70 transition hover:text-white sm:min-h-[30px]"
        >
          {verTodos ? "Ver sólo los ocho con menos sesiones" : `Ver los ${filas.length}`}
        </button>
      )}
    </Bloque>
  );
}

/*
|--------------------------------------------------------------------------
| ¿QUIÉN JUEGA CADA JORNADA?
|--------------------------------------------------------------------------
*/

function Celda({ a }: { a: JugadorDash["apariciones"][number] }) {
  if (!a.jugo) {
    return <span className="block h-8 w-9 rounded-md border border-dashed" style={{ borderColor: tinta(0.14) }} aria-label="No jugó" />;
  }

  const texto = a.minutos !== null ? String(a.minutos) : "•";

  return (
    <span
      className="flex h-8 w-9 items-center justify-center rounded-md text-[11px] font-semibold tabular-nums"
      style={
        a.titular
          ? { background: oroAl(85), color: "var(--rmcf-on-gold)" }
          : { background: oroAl(28), color: tinta(0.9) }
      }
      aria-label={`${a.titular ? "Titular" : "Suplente"}${a.minutos !== null ? `, ${a.minutos} minutos` : ", minutos sin anotar"}`}
    >
      {texto}
    </span>
  );
}

function BloqueJornadas({ jugadores, partidos, onAbre }: { jugadores: Jugador[]; partidos: PartidoLiga[]; onAbre: (id: string) => void }) {
  if (!partidos.length) {
    return (
      <Bloque pregunta="¿Quién juega cada jornada?" base="Valoraciones de partido.">
        <p className="text-sm text-white/60">Valoraciones todavía no ha devuelto partidos jugados.</p>
      </Bloque>
    );
  }

  const usados = partidos.map((_, i) => jugadores.filter((j) => j.apariciones[i]?.jugo).length);

  return (
    <Bloque
      pregunta="¿Quién juega cada jornada?"
      base="Valoraciones de partido: en oro fuerte, titular (marcado o 90′); en oro suave, desde el banquillo; con un punto, jugó sin minutos anotados; en blanco, no jugó. La cifra son sus minutos."
    >
      <div className="-mx-1 overflow-x-auto pb-2">
        <table className="min-w-full border-separate" style={{ borderSpacing: "4px 3px" }}>
          <thead>
            <tr>
              <th className="sticky left-0 z-10 min-w-[8.5rem] bg-[#0B0F14] text-left text-[11px] font-medium text-white/50">Jugador</th>
              {partidos.map((p) => (
                <th key={p.match.id} className="text-center text-[11px] font-medium leading-tight text-white/55" title={`${p.match.opponent} · ${fechaCorta(p.match.date)}${p.match.result ? ` · ${p.match.result}` : ""}`}>
                  <span className="block font-semibold text-white/80">J{p.jornada}</span>
                  <span className="block max-w-[3rem] truncate">{rivalCorto(p.match.opponent)}</span>
                </th>
              ))}
              <th className="whitespace-nowrap pl-2 text-right text-[11px] font-medium text-white/50">Tit · Sup</th>
            </tr>
          </thead>
          <tbody>
            {PUESTOS.map((pu) => {
              const suyos = jugadores.filter((j) => j.puesto === pu.key);
              if (!suyos.length) return null;

              return [
                <tr key={`${pu.key}-cab`}>
                  <td colSpan={partidos.length + 2} className="sticky left-0 whitespace-nowrap bg-[#0B0F14] pt-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#C8A96B]">
                    {pu.label}
                  </td>
                </tr>,
                ...suyos.map((j) => (
                  <tr key={j.ficha.id}>
                    <td className="sticky left-0 z-10 bg-[#0B0F14] pr-2">
                      <button type="button" onClick={() => onAbre(j.ficha.id)} className="flex max-w-[9rem] items-center truncate text-left text-[13px] text-white/85 hover:text-[#C8A96B]">
                        <span className="truncate">{nombreDe(j)}</span>
                      </button>
                    </td>
                    {j.apariciones.map((a, i) => (
                      <td key={partidos[i].match.id}>
                        <Celda a={a} />
                      </td>
                    ))}
                    <td className="whitespace-nowrap pl-2 text-right text-[12px] tabular-nums text-white/65">
                      {j.titular} · {j.suplente}
                    </td>
                  </tr>
                )),
              ];
            })}
            <tr>
              <td className="sticky left-0 z-10 bg-[#0B0F14] pt-3 text-[11px] text-white/55">Jugadores usados</td>
              {usados.map((n, i) => (
                <td key={partidos[i].match.id} className="pt-3 text-center text-[12px] font-semibold tabular-nums text-white/75">
                  {n}
                </td>
              ))}
              <td />
            </tr>
          </tbody>
        </table>
      </div>
    </Bloque>
  );
}

/*
|--------------------------------------------------------------------------
| ¿CÓMO ESTÁ CADA UNO?
|--------------------------------------------------------------------------
*/

function Cifra({ titulo, valor, base }: { titulo: string; valor: string; base: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.02] p-3">
      <div className="text-xs text-white/60">{titulo}</div>
      <div className="mt-0.5 text-xl font-bold text-white">{valor}</div>
      <div className="mt-0.5 text-xs leading-snug text-white/60">{base}</div>
    </div>
  );
}

function MetricBar({ label, value, reference }: { label: string; value: number; reference: number }) {
  const diff = Number((value - reference).toFixed(1));

  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <span className="truncate text-white/55">{label}</span>
        <span className="shrink-0 font-semibold text-white">
          {coma(value)}
          <span
            className="ml-2 font-normal"
            style={{ color: Math.abs(diff) < 1 ? tinta(0.5) : diff > 0 ? MEJOR : PEOR }}
            title="Frente a la media de los jugadores con ficha"
          >
            {diff > 0 ? "+" : ""}
            {coma(diff)}
          </span>
        </span>
      </div>
      <div className="mt-1.5">
        <Barra pct={(value / 10) * 100} color={ORO} />
      </div>
    </div>
  );
}

function Percentiles({ titulo, filas }: { titulo: string; filas: Jugador["fuertes"] }) {
  if (!filas.length) return null;

  return (
    <div className="min-w-0">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/55">{titulo}</p>
      <ul className="mt-2 space-y-2">
        {filas.map((f) => (
          <li key={f.metrica.columna} className="min-w-0">
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className="min-w-0 truncate text-white/75" title={f.metrica.columna}>
                {f.metrica.nombre}
              </span>
              <span className="shrink-0 tabular-nums text-white/60">percentil {f.percentil}</span>
            </div>
            <div className="mt-1">
              <Barra pct={f.percentil} color={f.percentil >= 60 ? MEJOR : f.percentil < 40 ? PEOR : ORO} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FichaJugador({
  jugador: j,
  lista,
  partidos,
  sesiones,
  onSelect,
}: {
  jugador: Jugador;
  lista: Jugador[];
  partidos: PartidoLiga[];
  sesiones: ResumenSesiones;
  onSelect: (id: string) => void;
}) {
  const index = lista.findIndex((x) => x.ficha.id === j.ficha.id);
  const conFicha = lista.filter((x) => x.ficha.valorado);
  const mediaDe = (k: MetricaKey) => (conFicha.length ? conFicha.reduce((a, x) => a + x.ficha[k], 0) / conFicha.length : 0);
  const sesionesSuyas = sesiones.porJugador.get(j.ficha.id);
  const sigla = j.wy?.posicion.split(",")[0]?.trim() ?? "";
  const dondeJuega = sigla ? puestoEnPalabras(sigla) : "";

  const datos = [
    nombrePuesto(j.ficha.posicionHoja),
    dondeJuega ? `juega de ${dondeJuega} (Wyscout)` : "",
    j.ficha.licencia,
    j.edad !== null ? `${j.edad} años` : "",
    /^\d{4}-\d{2}-\d{2}$/.test(j.contrato) ? `contrato hasta ${mesAnio(j.contrato)}` : "",
  ].filter(Boolean);

  return (
    <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-6">
        <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.025] p-4 md:p-5">
          <div className="flex min-w-0 items-center gap-4">
            <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0B0F14]">
              <FotoOIniciales foto={j.ficha.foto} nombre={j.ficha.nombre} />
            </div>
            <div className="min-w-0 flex-1">
              {j.ficha.dorsal && <span className="text-sm font-bold text-[#C8A96B]">#{j.ficha.dorsal}</span>}
              <h2 className="truncate text-lg font-semibold">{nombreDe(j)}</h2>
              <p className="break-words text-xs leading-snug text-white/55">{datos.join(" · ")}</p>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between gap-3">
            <button
              onClick={() => index > 0 && onSelect(lista[index - 1].ficha.id)}
              disabled={index <= 0}
              className="min-h-[44px] rounded-lg border border-white/40 px-3 text-sm font-medium text-white/85 transition hover:border-[#C8A96B] disabled:cursor-not-allowed disabled:opacity-60"
            >
              ← Anterior
            </button>
            <select
              value={j.ficha.id}
              onChange={(e) => onSelect(e.target.value)}
              aria-label="Elegir jugador"
              className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-white/10 bg-[#11161D] px-2 text-sm text-white/85 outline-none focus:border-[#C8A96B]"
            >
              {lista.map((x) => (
                <option key={x.ficha.id} value={x.ficha.id}>
                  {nombreDe(x)}
                </option>
              ))}
            </select>
            <button
              onClick={() => index < lista.length - 1 && onSelect(lista[index + 1].ficha.id)}
              disabled={index >= lista.length - 1}
              className="min-h-[44px] rounded-lg border border-white/40 px-3 text-sm font-medium text-white/85 transition hover:border-[#C8A96B] disabled:cursor-not-allowed disabled:opacity-60"
            >
              Siguiente →
            </button>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <Cifra
              titulo="Minutos"
              valor={`${j.minutos}′`}
              base={`${j.pct ?? 0} % de ${j.posibles}′ · ${j.fuenteMinutos === "wyscout" ? "Wyscout" : "Valoraciones"}`}
            />
            <Cifra
              titulo="Partidos"
              valor={String(j.partidos)}
              base={j.titular + j.suplente > 0 ? `${j.titular} de titular y ${j.suplente} de suplente (Valoraciones)` : `de ${partidos.length} de liga`}
            />
            <Cifra
              titulo="Goles y asistencias"
              valor={`${j.goles} · ${j.asistencias}`}
              base={j.wy ? "Wyscout, temporada" : "Valoraciones"}
            />
            {j.notas ? (
              <Cifra
                titulo="Nota de partido"
                valor={formatRating(j.notas.avg)}
                base={`${j.notas.played} ${j.notas.played === 1 ? "partido valorado" : "partidos valorados"} · forma ${formatRating(j.notas.form)} (5 últimos)`}
              />
            ) : (
              <Cifra titulo="Amarillas" valor={String(j.amarillas ?? 0)} base={j.amarillas !== null ? "Wyscout, temporada" : "Valoraciones"} />
            )}
          </div>

          {sesionesSuyas && (
            <p className="mt-4 border-t border-white/5 pt-3 text-sm text-white/70">
              Sesiones registradas {SESIONES_DESDE_TEXTO}: estuvo en {sesionesSuyas.sesiones} de {sesiones.totalSesiones}
              {sesionesSuyas.tareasTotales > 0 ? `; hizo ${sesionesSuyas.tareasHechas} de ${sesionesSuyas.tareasTotales} tareas` : ""}
              {sesionesSuyas.comodin > 0 ? `, ${sesionesSuyas.comodin} como comodín` : ""}.
            </p>
          )}

          {/* 16/11/2026 (jueces): su ficha, su seguimiento y sus valoraciones a un toque. */}
          <EnlacesJugador
            className="mt-4"
            jugador={{ id: j.ficha.id, nombre: j.ficha.nombre }}
            destinos={["ficha", "seguimiento", "registrar", "valoraciones", "comparativa", "videos"]}
          />

          <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-white/5 pt-3 text-xs">
            {j.wy && (
              <Link href={hrefJugador("data", { id: j.ficha.id, nombre: j.wy.jugador })} title={`Sus datos · ${j.ficha.nombre} en Data análisis (Wyscout y Opta)`} className="text-[#C8A96B] transition hover:text-[#e0c68d]">
                Sus datos en Análisis de datos
              </Link>
            )}
            {j.ficha.hudl && (
              <a href={j.ficha.hudl} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-[#C8A96B] transition hover:text-[#e0c68d]">
                Hudl
                <ExternalLink size={12} />
              </a>
            )}
          </div>
        </section>
      </div>

      <div className="min-w-0 space-y-6">
        {partidos.length > 0 && (
          <Bloque
            pregunta="¿Cuánto ha jugado cada jornada?"
            base="Minutos de Valoraciones por partido; en oro fuerte, de titular. Con un punto, jugó sin minutos anotados."
          >
            <div className="flex min-w-0 items-end gap-1.5 overflow-x-auto pb-1">
              {j.apariciones.map((a, i) => {
                const p = partidos[i];
                const alto = a.jugo ? (a.minutos !== null ? Math.max(8, (a.minutos / 90) * 100) : 30) : 0;

                return (
                  <div key={p.match.id} className="flex min-w-[2.25rem] flex-1 flex-col items-center gap-1" title={`${p.match.opponent} · ${fechaCorta(p.match.date)}`}>
                    <span className="text-[11px] tabular-nums text-white/70">{a.jugo ? (a.minutos !== null ? a.minutos : "•") : ""}</span>
                    <div className="flex h-24 w-full items-end rounded-md" style={{ background: tinta(0.05) }}>
                      <div className="w-full rounded-md" style={{ height: `${alto}%`, background: a.titular ? oroAl(85) : oroAl(35) }} />
                    </div>
                    <span className="text-[11px] font-semibold text-white/70">J{p.jornada}</span>
                    <span className="max-w-[3rem] truncate text-[11px] text-white/45">{rivalCorto(p.match.opponent)}</span>
                  </div>
                );
              })}
            </div>
          </Bloque>
        )}

        {(j.fuertes.length > 0 || j.flojos.length > 0) && (
          <Bloque
            pregunta="¿Qué hace mejor y peor que los de su puesto?"
            base={`Wyscout, temporada: percentil contra los ${j.contraPuesto} jugadores de ${etiquetaPuesto(j.puesto).toLowerCase()} de la liga con 90′ o más. 50 es la media; más es mejor.${j.indice !== null ? ` Su media en todas las métricas de su puesto: ${j.indice}.` : ""}`}
          >
            <div className="grid min-w-0 gap-5 sm:grid-cols-2">
              <Percentiles titulo="Lo que más destaca" filas={j.fuertes} />
              <Percentiles titulo="Lo que más le falta" filas={j.flojos} />
            </div>
          </Bloque>
        )}

        {j.ficha.valorado && (
          <Bloque
            pregunta="¿Cómo le ve el cuerpo técnico?"
            base={`Ficha de competencias de la hoja JUGADORES, de 0 a 10. La diferencia es frente a la media de los ${conFicha.length} con ficha en la lista; en gris, si es menor de 1 punto.`}
          >
            <div className="space-y-3">
              {METRICAS.map(({ key, label }) => (
                <MetricBar key={key} label={label} value={j.ficha[key]} reference={mediaDe(key)} />
              ))}
            </div>

            {(j.ficha.fortalezas || j.ficha.aspectosMejora) && (
              <div className="mt-5 space-y-4 border-t border-white/5 pt-4 text-sm">
                {j.ficha.fortalezas && (
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-emerald-300">Fortalezas</p>
                    <p className="mt-1 whitespace-pre-line text-white/75">{j.ficha.fortalezas}</p>
                  </div>
                )}
                {j.ficha.aspectosMejora && (
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-[#C8A96B]">Aspectos de mejora</p>
                    <p className="mt-1 whitespace-pre-line text-white/75">{j.ficha.aspectosMejora}</p>
                  </div>
                )}
              </div>
            )}
          </Bloque>
        )}
      </div>
    </div>
  );
}

/*
|--------------------------------------------------------------------------
| ¿QUIÉN RINDE MÁS?
|--------------------------------------------------------------------------
*/

const MINIMO_NOTAS = 3;

function BloqueNotas({ jugadores, onAbre }: { jugadores: Jugador[]; onAbre: (id: string) => void }) {
  const lista = jugadores
    .filter((j) => (j.notas?.played ?? 0) >= MINIMO_NOTAS)
    .sort((a, b) => (b.notas?.avg ?? 0) - (a.notas?.avg ?? 0));
  const fuera = jugadores.filter((j) => j.notas && j.notas.played < MINIMO_NOTAS).length;

  return (
    <Bloque
      pregunta="¿Quién tiene mejor nota de partido?"
      base={`Nota media del cuerpo técnico en Valoraciones, de 0 a 10, con ${MINIMO_NOTAS} partidos valorados o más${fuera ? ` (${fuera} con menos quedan fuera)` : ""}. Entre paréntesis, la de los cinco últimos.`}
    >
      {lista.length === 0 ? (
        <p className="text-sm text-white/60">Todavía nadie tiene {MINIMO_NOTAS} partidos valorados.</p>
      ) : (
        <ul className="space-y-1">
          {lista.map((j, i) => (
            <li key={j.ficha.id}>
              <button
                type="button"
                onClick={() => onAbre(j.ficha.id)}
                className="grid w-full min-w-0 grid-cols-[1.5rem_minmax(0,7.5rem)_minmax(0,1fr)_auto] items-center gap-2.5 rounded-lg px-1 py-1.5 text-left transition hover:bg-white/[0.04] sm:grid-cols-[1.5rem_minmax(0,10rem)_minmax(0,1fr)_auto]"
              >
                <span className="text-right text-xs tabular-nums text-white/45">{i + 1}</span>
                <span className="min-w-0 truncate text-sm text-white/85">{nombreDe(j)}</span>
                <Barra pct={((j.notas?.avg ?? 0) / 10) * 100} color={ratingColor(j.notas?.avg ?? 0)} />
                <span className="text-right text-sm tabular-nums">
                  <span className="font-semibold text-white">{formatRating(j.notas?.avg ?? 0)}</span>
                  <span className="ml-1 text-xs text-white/50">
                    ({formatRating(j.notas?.form ?? 0)}) · {j.notas?.played}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Bloque>
  );
}

function BloqueIndice({ jugadores, onAbre, wyEstado }: { jugadores: Jugador[]; onAbre: (id: string) => void; wyEstado: "cargando" | "listo" | "falla" }) {
  const lista = jugadores.filter((j) => j.indice !== null).sort((a, b) => (b.indice ?? 0) - (a.indice ?? 0));

  return (
    <Bloque
      pregunta="¿Quién rinde más para su puesto según Wyscout?"
      fuente="wyscout"
      base="Media de sus percentiles en las métricas de su puesto contra los de ese puesto en la liga (Wyscout, temporada, 90′ o más). 50 es la media de la liga; en verde desde 60, en naranja por debajo de 45."
    >
      {lista.length === 0 ? (
        <p className="text-sm text-white/60">
          {wyEstado === "cargando" ? "Cargando Wyscout." : "Wyscout no ha devuelto jugadores del Castilla con 90′ o más."}
        </p>
      ) : (
        <ul className="space-y-1">
          {lista.map((j, i) => {
            const v = j.indice ?? 0;

            return (
              <li key={j.ficha.id}>
                <button
                  type="button"
                  onClick={() => onAbre(j.ficha.id)}
                  className="grid w-full min-w-0 grid-cols-[1.5rem_minmax(0,7.5rem)_minmax(0,1fr)_auto] items-center gap-2.5 rounded-lg px-1 py-1.5 text-left transition hover:bg-white/[0.04] sm:grid-cols-[1.5rem_minmax(0,10rem)_minmax(0,1fr)_auto]"
                >
                  <span className="text-right text-xs tabular-nums text-white/45">{i + 1}</span>
                  <span className="min-w-0 truncate text-sm text-white/85">{nombreDe(j)}</span>
                  <Barra pct={v} color={v >= 60 ? MEJOR : v < 45 ? PEOR : ORO} />
                  <span className="text-right text-sm tabular-nums">
                    <span className="font-semibold text-white">{v}</span>
                    <span className="ml-1 text-xs text-white/50">{PUESTOS.find((p) => p.key === j.puesto)?.corto}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Bloque>
  );
}

/*
| EL GEMELO CON OPTA (29/11/2026, petición del analista: «añade otro bloque
| para Opta en lugar de para Wyscout»). La misma cuenta que el de Wyscout
| —media de sus percentiles en las métricas de su puesto, contra los de ese
| puesto en la categoría con 90′ o más— con `opta:jugadores` (los dos grupos
| de Primera RFEF). Las cuentas, en lib/plantilla/rendimiento-opta.ts. El
| documento se pide sólo al abrir esta pestaña.
*/
/** opta:jugadores, una vez por pestaña (se reutiliza al volver a abrir «¿Quién rinde más?»). */
let optaJugadoresUnaVez: Promise<TablaOpta | null> | null = null;

function BloqueIndiceOpta({ jugadores, onAbre }: { jugadores: Jugador[]; onAbre: (id: string) => void }) {
  const [tabla, setTabla] = useState<TablaOpta | null>(null);
  const [estado, setEstado] = useState<"cargando" | "listo" | "falla">("cargando");

  useEffect(() => {
    let vivo = true;
    /* Revisión 29/11 (egress): una sola bajada por pestaña aunque se abra el bloque varias veces. */
    void (optaJugadoresUnaVez ??= traeOpta<TablaOpta>(DOCS_OPTA.jugadores)).then((t) => {
      if (!t) optaJugadoresUnaVez = null; /* si falla, la próxima vez se pide otra vez */
      if (!vivo) return;
      if (t?.filas?.length) {
        setTabla(t);
        setEstado("listo");
      } else setEstado("falla");
    });
    return () => {
      vivo = false;
    };
  }, []);

  const indices = useMemo(
    () => indicesOpta(tabla, jugadores.map((j) => ({ id: j.ficha.id, nombre: j.ficha.nombre, apodo: j.ficha.apodo }))),
    [tabla, jugadores],
  );

  const lista = jugadores
    .flatMap((j) => {
      const x = indices.get(j.ficha.id);
      return x?.estado === "ok" ? [{ j, x }] : [];
    })
    .sort((a, b) => b.x.indice - a.x.indice);
  const cortos = [...indices.values()].filter((x) => x.estado === "pocos-minutos").length;

  return (
    <Bloque
      pregunta="¿Quién rinde más para su puesto según Opta?"
      fuente="opta"
      base={`Media de sus percentiles en las métricas de su puesto contra los de ese puesto en la categoría (Opta, los dos grupos de Primera RFEF, temporada, ${MINUTOS_RENDIMIENTO_OPTA}′ o más). 50 es la media de la categoría; en verde desde 60, en naranja por debajo de 45.${cortos ? ` ${cortos === 1 ? "Uno" : cortos} con menos de ${MINUTOS_RENDIMIENTO_OPTA}′ en Opta ${cortos === 1 ? "queda" : "quedan"} fuera.` : ""}`}
      leer={
        <>
          <p>El puesto es el que le da Opta (donde más ha jugado), agrupado en los mismos seis que Wyscout: alguno puede salir en otro puesto que en el bloque de Wyscout.</p>
          <p>Las métricas son las de su puesto en la ficha de Opta: por 90′ salvo los porcentajes, y un porcentaje con menos de 15 intentos detrás no cuenta.</p>
          <p>Opta y Wyscout miden distinto (otras métricas y otra muestra): el mismo jugador no tiene por qué dar la misma cifra en los dos.</p>
        </>
      }
    >
      {lista.length === 0 ? (
        <p className="text-sm text-white/60">
          {estado === "cargando"
            ? "Cargando Opta."
            : estado === "falla"
              ? "Opta no ha respondido: vuelve a abrir la pestaña en un momento."
              : `Opta no tiene a ninguno de esta lista con ${MINUTOS_RENDIMIENTO_OPTA}′ o más.`}
        </p>
      ) : (
        <ul className="space-y-1">
          {lista.map(({ j, x }, i) => {
            const v = x.indice;

            return (
              <li key={j.ficha.id}>
                <button
                  type="button"
                  onClick={() => onAbre(j.ficha.id)}
                  title={`${x.jugadorOpta} en Opta · ${NOMBRE_PUESTO[x.puesto].uno} · ${x.minutos}′ · ${x.metricas} métricas contra ${x.contra} ${x.contraQuien === "puesto" ? NOMBRE_PUESTO[x.puesto].varios : "jugadores de campo"}`}
                  className="grid w-full min-w-0 grid-cols-[1.5rem_minmax(0,7.5rem)_minmax(0,1fr)_auto] items-center gap-2.5 rounded-lg px-1 py-1.5 text-left transition hover:bg-white/[0.04] sm:grid-cols-[1.5rem_minmax(0,10rem)_minmax(0,1fr)_auto]"
                >
                  <span className="text-right text-xs tabular-nums text-white/45">{i + 1}</span>
                  <span className="min-w-0 truncate text-sm text-white/85">{nombreDe(j)}</span>
                  <Barra pct={v} color={v >= 60 ? MEJOR : v < 45 ? PEOR : ORO} />
                  <span className="text-right text-sm tabular-nums">
                    <span className="font-semibold text-white">{v}</span>
                    <span className="ml-1 text-xs text-white/50">{PUESTOS.find((p) => p.key === x.puesto)?.corto ?? x.puesto}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Bloque>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="h-28 animate-pulse rounded-xl border border-white/10 bg-white/[0.03]" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, index) => (
          <div key={index} className="h-[360px] animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]" />
        ))}
      </div>
    </div>
  );
}
