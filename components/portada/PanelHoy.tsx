"use client";

/**
 * LO DE HOY, EN LA PORTADA (02/11/2026).
 *
 * «La portada se me queda corta»: el partido estaba arriba, pero lo que el
 * analista tiene que hacer hoy vivía en otra pestaña y las herramientas de
 * todos los días (coding, pizarras, informes) a dos pantallas, entre las 46
 * áreas. Aquí, debajo del partido:
 *
 * - **Tu día** (sólo administrador): las tareas de hoy del microciclo
 *   (`semanaDelMicro`), que se marcan aquí mismo; lo que quedó de días
 *   anteriores y los envíos de la semana que faltan. Mismos documentos y
 *   misma lógica que «Mis tareas» (`useMisTareas`): marcar aquí es marcar allí.
 * - **Mesa de trabajo**: las herramientas fijas y lo último abierto en este
 *   aparato (`useRutasRecientes`), con cuándo.
 */

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  BarChart3,
  Check,
  ChevronRight,
  Clock3,
  LayoutGrid,
  ListChecks,
  Scissors,
  Send,
  ShieldAlert,
  SquareKanban,
  Target,
  User,
  Wrench,
  Bus,
  Clapperboard,
  Magnet,
  Goal,
  Star,
  CalendarDays,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { alrededorDe, soloDia } from "@/lib/castilla/calendario";
import { conRivalEnUrl } from "@/lib/rivals/rival-en-curso";

import { CabeceraBloque } from "@/components/portada/CabeceraBloque";
import { Anillo, ESTADO, Micro, ORO_CP, Pastilla } from "@/components/ui/kit";
import { ModoFoco, colaDelFoco, useAccionesFoco } from "@/components/portada/ModoFoco";
import { EVENTO_VER_ATRASADAS } from "@/components/portada/AvisoTareasPendientes";
import ModulesExplorer from "@/components/ui/ModulesExplorer";
import { useCalendario } from "@/hooks/useCalendario";
import { useMisTareas, useSesionesDelMicro } from "@/hooks/useMisTareas";
import { MarcaAutomatica } from "@/components/portada/MarcaAutomatica";
import { pantallaCompletaAlNavegar } from "@/hooks/usePantallaCompleta";
import { MODULES } from "@/lib/modules";
import { trackModuleVisit, useRutasRecientes } from "@/lib/module-usage";
import {
  EVENTO_ABRIR,
  alternaHechaAuto,
  alternaHechaPropia,
  hoyEnMadrid,
  pendientesAnteriores,
  rotuloDia,
  semanaDelMicro,
  type TareaDelDia,
} from "@/lib/portada/mis-tareas";

/** Los envíos de la semana: lo que el cuerpo técnico espera recibir. */
const ENVIOS = new Set(["informe-post", "informe-previa"]);

type Herramienta = { href: string; titulo: string; desc: string; icono: LucideIcon; soloAdmin?: boolean; completa?: boolean };

const MESA: Herramienta[] = [
  { href: "/coding", titulo: "Coding", desc: "Marcar el partido y cortar clips", icono: Scissors, soloAdmin: true },
  /* Pizarra ABP y Pizarra táctica ya están en el bloque del partido (05/11/2026). */
  { href: "/jugadores-sesion", titulo: "Sesión de hoy", desc: "Equipos de cada tarea del día", icono: SquareKanban },
  { href: "/data-analisis", titulo: "Análisis de datos", desc: "El partido, el equipo, los jugadores y la categoría", icono: BarChart3 },
  { href: "/individual", titulo: "Ficha del jugador", desc: "Fichas y seguimiento", icono: User },
];

/*
| LOS ATAJOS SEGÚN EL DÍA (01/12/2026, navegación fase 3; experto de fútbol:
| «la portada debería cambiar según el MD para que nadie tenga que buscar el
| 80 % de los días»). Con el calendario de siempre (`alrededorDe`):
|   - día de partido: la Sala, el plan, la pizarra y el viaje;
|   - MD+1 y MD+2: el partido jugado (vídeo, robos/pérdidas/faltas, ABP, notas);
|   - MD-4 a MD-1: el próximo rival, con el rival ya puesto en los enlaces;
|   - el resto: la semana (microciclo, sesión y análisis del entreno).
| Detrás, los atajos de siempre que no estén ya.
*/
type Momento = { rotulo: string; atajos: Herramienta[] };

const DIA = 86_400_000;
const diasEntre = (a: string, b: string) => Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / DIA);

function momentoDeHoy(partidos: Parameters<typeof alrededorDe>[0], ahora: number, hoy: string): Momento | null {
  if (!ahora || !hoy || !partidos.length) return null;

  const { proximo, anterior } = alrededorDe(partidos, ahora);
  const faltan = proximo ? diasEntre(soloDia(proximo.cuando), hoy) : null;
  const desde = anterior ? diasEntre(hoy, soloDia(anterior.cuando)) : null;

  /*
  | 01/12/2026 (3.ª ronda, fútbol: «dos listas de lo de hoy que no coinciden»):
  | la tarjeta del partido (ProximoPartido, `hoyToca`) lleva lo principal del
  | día y aquí va lo que la COMPLETA, con las mismas condiciones, para que no
  | se repita nada ni se contradigan.
  */
  const md = (n: number) => (desde !== null && desde >= 1 && desde <= 2 && n > 2 ? `MD+${desde}` : `MD-${n}`);

  if (faltan === 0 || desde === 0) {
    return {
      rotulo: "Día de partido",
      /* 11/12/2026 (fútbol): la pizarra ya está en la tarjeta del partido; aquí sólo lo que no está allí. */
      atajos: [{ href: "/desplazamiento", titulo: "Viaje", desc: "Horario y desplazamiento", icono: Bus }],
    };
  }

  if (proximo && faltan === 1) {
    /*
     * 11/12/2026 (fútbol y marketing: «Atajos repite la tarjeta del partido»):
     * la ficha del rival y la pizarra ya están en la tarjeta; aquí, el viaje
     * y lo de todos los días (sesión, coding y análisis de datos).
     */
    return {
      rotulo: `MD-1 · ${proximo.rival}`,
      atajos: [
        { href: "/desplazamiento", titulo: "Viaje", desc: "Horario y desplazamiento", icono: Bus },
        { href: "/jugadores-sesion", titulo: "Sesión de hoy", desc: "Equipos de cada tarea del día", icono: UsersRound },
      ],
    };
  }

  if (desde !== null && desde >= 1 && desde <= 2 && anterior) {
    return {
      rotulo: `${md(faltan ?? 99)} · el partido jugado`,
      atajos: [
        { href: "/match-plans", titulo: "Vídeos de partidos", desc: "El vídeo y el balance", icono: Clapperboard },
        { href: "/laboratorio/transiciones", titulo: "Robos, pérdidas y faltas", desc: "Las transiciones del partido", icono: Magnet },
        { href: "/setpieces", titulo: "ABP del partido", desc: "El balón parado a favor y en contra", icono: Goal },
        { href: "/ratings", titulo: "Valoraciones", desc: "Las notas del partido", icono: Star },
      ],
    };
  }

  if (proximo && faltan !== null && faltan >= 2 && faltan <= 4) {
    const llaves = { equipo: proximo.rival, id: "" };

    return {
      rotulo: `MD-${faltan} · ${proximo.rival}`,
      /* 11/12/2026 (fútbol): ficha del rival, duelos y microciclo ABP ya están en la tarjeta del partido. */
      atajos: [
        { href: conRivalEnUrl("/scout-rival-individual", llaves), titulo: "Sus jugadores en vídeo", desc: `Los vídeos de los jugadores de ${proximo.rival}`, icono: Clapperboard },
        { href: "/desplazamiento", titulo: "Viaje", desc: "Horario y desplazamiento", icono: Bus },
      ],
    };
  }

  return {
    rotulo: "La semana",
    atajos: [
      { href: "/microcycles", titulo: "Microciclo", desc: "La semana y sus sesiones", icono: CalendarDays },
      { href: "/jugadores-sesion", titulo: "Sesión de hoy", desc: "Equipos de cada tarea del día", icono: UsersRound },
      { href: "/analisis-entrenamiento", titulo: "Análisis del entreno", desc: "Objetivos de la sesión en vídeo", icono: ListChecks },
    ],
  };
}

/** Los accesos fijos de la mesa: la portada no los repite en «Áreas de trabajo». */
export const HREFS_MESA = MESA.map((h) => h.href);

const TITULOS = new Map(MODULES.map((m) => [m.href, { titulo: m.title, icono: m.icon }]));

/** «hace 5 min», «hace 3 h», «ayer», «hace 4 días». */
function haceCuanto(cuando: number, ahora: number) {
  const min = Math.max(0, Math.round((ahora - cuando) / 60_000));

  if (min < 1) return "ahora mismo";
  if (min < 60) return `hace ${min} min`;

  const horas = Math.round(min / 60);

  if (horas < 24) return `hace ${horas} h`;

  const dias = Math.round(horas / 24);

  return dias === 1 ? "ayer" : `hace ${dias} días`;
}

export function PanelHoy({ admin }: { admin: boolean }) {
  return (
    /* 20/11/2026 (ronda 7, marketing): «Tu día» y «Atajos» a todo el ancho, uno bajo otro: en dos columnas quedaba un hueco a la derecha de «Atajos». */
    <div className="grid min-w-0 gap-4">
      {admin && <TuDia />}
      <MesaDeTrabajo admin={admin} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  TU DÍA                                                             */
/* ------------------------------------------------------------------ */

function TuDia() {
  const { partidos } = useCalendario();
  const { sesiones, rastros } = useSesionesDelMicro();
  const { hechas, doc, cambiaHechas, cambiaDoc, cargando, guardando } = useMisTareas();

  const [hoy, setHoy] = useState("");

  useEffect(() => {
    const id = setTimeout(() => setHoy(hoyEnMadrid()), 0);

    return () => clearTimeout(id);
  }, []);

  const semana = useMemo(
    () => (hoy && partidos.length ? semanaDelMicro({ partidos, hoy, hechas, doc, sesiones, rastros }) : null),
    [partidos, hoy, hechas, doc, sesiones, rastros],
  );

  const vencidas = useMemo(
    () => (hoy && partidos.length ? pendientesAnteriores({ partidos, hoy, hechas, doc, sesiones, rastros }) : []),
    [partidos, hoy, hechas, doc, sesiones, rastros],
  );

  const abreTareas = () => window.dispatchEvent(new CustomEvent(EVENTO_ABRIR));
  const abreAtrasadas = () => window.dispatchEvent(new CustomEvent(EVENTO_VER_ATRASADAS));

  /* La misma tarea del mismo día, una vez (como la ventana de atrasadas). */
  const atrasadas = useMemo(() => {
    const vistas = new Set<string>();

    return vencidas.filter((t) => {
      const clave = `${t.texto.trim().toLowerCase()}|${t.fecha}`;

      if (vistas.has(clave)) return false;
      vistas.add(clave);

      return true;
    });
  }, [vencidas]);

  /* 20/11/2026 (ronda 5): las atrasadas, plegadas bajo lo de hoy; se despliegan las tres primeras con «Hecha». */
  const [verAtrasadas, setVerAtrasadas] = useState(false);

  /* Modo foco (22/11/2026): lo pendiente de hoy, una a una. */
  const [foco, setFoco] = useState(false);
  const { onHecha, onPospone } = useAccionesFoco({ cambiaHechas, cambiaDoc, dias: semana?.dias ?? [], hoy });

  /* El saludo, por la hora de Madrid (se mira en un efecto, no en el render). */
  const [saludo, setSaludo] = useState("");

  useEffect(() => {
    const id = setTimeout(() => {
      const h = Number(new Date().toLocaleString("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", hour12: false }));
      setSaludo(h < 6 ? "Buenas noches" : h < 14 ? "Buenos días" : h < 21 ? "Buenas tardes" : "Buenas noches");
    }, 0);

    return () => clearTimeout(id);
  }, []);

  const marca = (t: TareaDelDia, hecha: boolean) => {
    if (t.tipo === "auto") cambiaHechas((h) => alternaHechaAuto(h, t.clave, hecha, Boolean(t.prueba)));
    else cambiaDoc((d) => alternaHechaPropia(d, t.id, hecha));
  };

  const marco = "portada-entra portada-tarjeta relative flex min-w-0 flex-col overflow-hidden p-4 sm:p-6";

  if (!semana || cargando) {
    return (
      <section className={marco} aria-busy="true" aria-label="Tu día">
        <span className="h-4 w-32 animate-pulse rounded bg-white/10" />
        <span className="mt-4 h-5 w-3/4 animate-pulse rounded bg-white/10" />
        <span className="mt-3 h-5 w-2/3 animate-pulse rounded bg-white/10" />
        <span className="mt-3 h-5 w-1/2 animate-pulse rounded bg-white/10" />
      </section>
    );
  }

  const deHoy = semana.dias.find((d) => d.fecha === hoy) ?? null;
  const tareasHoy = deHoy?.tareas ?? [];
  const hechasHoy = tareasHoy.filter((t) => t.hecha).length;
  const pendientesHoy = tareasHoy.length - hechasHoy;

  /* Los envíos que faltan, de hoy en adelante. */
  const envios = semana.dias.flatMap((d) => d.tareas).filter((t) => ENVIOS.has(t.id) && !t.hecha && t.fecha >= hoy);

  /* Con el día despejado se dice qué viene, no un hueco. */
  const siguiente = semana.dias
    .filter((d) => d.fecha > hoy)
    .flatMap((d) => d.tareas)
    .find((t) => !t.hecha);

  const rotulo = deHoy ? `${rotuloDia(hoy).split(" ")[0]} ${Number(hoy.slice(8, 10))} · ${deHoy.md}` : rotuloDia(hoy);
  const pct = tareasHoy.length ? Math.round((hechasHoy / tareasHoy.length) * 100) : 100;

  const colaFoco = colaDelFoco(tareasHoy, atrasadas);

  /* «Buenas tardes · te quedan 2 de hoy · envíos pendientes: 1».
     27/12/2026 (marketing: «8 atrasadas» salía tres veces): la cuenta de
     atrasadas sólo en su fila; con el día despejado, el titular dice lo que
     toca («Lo siguiente: detallar la sesión del martes 29 · informe previa el
     jueves»). */
  const primerEnvio = envios[0];
  const resumen = [
    pendientesHoy ? `te ${pendientesHoy === 1 ? "queda 1" : `quedan ${pendientesHoy}`} de hoy` : tareasHoy.length ? "lo de hoy está hecho" : "",
    !tareasHoy.length && siguiente ? `Lo siguiente: ${textoDesde(siguiente.texto, siguiente.fecha, hoy)}` : "",
    primerEnvio
      ? `${primerEnvio.id === "informe-post" ? "informe post" : "informe previa"} ${primerEnvio.fecha === hoy ? "hoy" : `el ${rotuloDia(primerEnvio.fecha).split(" ")[0].toLowerCase()}`}${envios.length > 1 ? ` (+${envios.length - 1})` : ""}`
      : "",
  ].filter(Boolean);

  return (
    <section className={marco} aria-label="Tu día">
      {foco && <ModoFoco tareas={colaFoco} hoy={hoy} onHecha={onHecha} onPospone={onPospone} onCierra={() => setFoco(false)} />}

      <div className="relative flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {/* 17/12/2026 (estilo visual común): un titular de una línea con la cifra («0 de 3 hechas · 20 atrasadas»); el saludo, junto al rótulo. */}
          <p className="portada-rotulo">Tu día{saludo ? <span className="font-medium normal-case tracking-normal"> · {saludo}</span> : null}</p>
          <h2 className="fuente-club mt-1 text-[28px] font-bold uppercase leading-none text-white">{rotulo}</h2>
          {saludo && (tareasHoy.length > 0 || resumen.length > 0) && (
            <p className="mt-1.5 text-base font-semibold leading-snug text-white">
              {[tareasHoy.length ? `${hechasHoy} de ${tareasHoy.length} hechas` : "", ...resumen.slice(tareasHoy.length ? 1 : 0)].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>


        <div className="flex flex-wrap items-center gap-4">
          {colaFoco.length > 0 && (
            <button
              type="button"
              onClick={() => setFoco(true)}
              /* 17/12/2026 (estilo visual común): neutro; el oro de la portada es «Ficha del rival». */
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.03] px-4 text-sm font-semibold text-white/85 transition hover:-translate-y-px hover:bg-white/[0.07]"
              title={`Las ${colaFoco.length} pendientes, una a una: H hecha · S saltar · P mañana`}
            >
              <Target className="h-4 w-4 text-[#C8A96B]" aria-hidden /> Modo foco
              <span className="sr-only"> · {colaFoco.length} pendientes</span>
            </button>
          )}
          {tareasHoy.length > 0 && (
            /* 17/12/2026 (estilo visual común): el Anillo del kit, con la cifra dentro (sin repetirla al lado). */
            <div title={`${hechasHoy} de ${tareasHoy.length} hechas hoy`}>
              <Anillo pct={pct} color={pct === 100 ? ESTADO.bien : ORO_CP} dentro={`${hechasHoy}/${tareasHoy.length}`} etiqueta={`${hechasHoy} de ${tareasHoy.length} hechas hoy`} tam={60} grosor={6} />
            </div>
          )}
        </div>
      </div>

      {tareasHoy.length > 0 ? (
        <ul className="relative mt-4 space-y-2">
          {tareasHoy.slice(0, 5).map((t) => (
            <li key={t.clave} className="portada-celda flex min-w-0 items-start gap-2.5 px-3 py-2.5" style={{ borderRadius: 12 }}>
              <button
                type="button"
                onClick={() => marca(t, !t.hecha)}
                aria-pressed={t.hecha}
                aria-label={t.hecha ? `Desmarcar ${t.texto}` : `Marcar ${t.texto} como hecha`}
                className={`zona-dedo mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${t.hecha ? "border-emerald-400 bg-emerald-500/80" : "border-white/30 hover:border-[#D8B45A]"}`}
              >
                {t.hecha && <Check className="h-3.5 w-3.5 text-white" />}
              </button>

              <div className="min-w-0 flex-1">
                {t.href ? (
                  <Link href={t.href} onClick={() => trackModuleVisit(t.href!)} className={`text-[14px] font-medium hover:underline ${t.hecha ? "text-white/45 line-through" : "text-white/90"}`}>
                    {t.texto}
                  </Link>
                ) : (
                  <span className={`text-[14px] font-medium ${t.hecha ? "text-white/45 line-through" : "text-white/90"}`}>{t.texto}</span>
                )}
                {!t.hecha && t.hecho && <p className="mt-0.5 text-[12px] leading-snug text-white/50">{t.hecho}</p>}
                {t.automatica && t.prueba && <MarcaAutomatica prueba={t.prueba} />}
              </div>

              {t.prioridad === "alta" && !t.hecha && (
                <span className="shrink-0"><Pastilla color={ESTADO.mal}>alta</Pastilla></span>
              )}
            </li>
          ))}
          {tareasHoy.length > 5 && (
            <li className="text-[12px] text-white/55">Y {tareasHoy.length - 5} más en Mis tareas</li>
          )}
        </ul>
      ) : (
        <p className="portada-celda relative mt-4 px-3 py-3 text-[14px] text-white/75">
          {deHoy?.tipo === "libre" ? "Día libre en el microciclo." : "Hoy está despejado."}
          {/* 25/12/2026 (fútbol): «mañana» es la del día de la tarea, así que se dice cuál. 27/12/2026: el qué ya va en el titular; aquí, cuándo toca. */}
          {siguiente && saludo ? (
            <span className="text-white/60"> Lo siguiente toca el {rotuloDia(siguiente.fecha).replace(/^./, (c) => c.toLowerCase())}.</span>
          ) : siguiente ? (
            <>
              {" "}Lo siguiente: <span className="font-semibold text-white/90">{textoDesde(siguiente.texto, siguiente.fecha, hoy)}</span>
              <span className="text-white/55"> · {rotuloDia(siguiente.fecha)}</span>
            </>
          ) : null}
        </p>
      )}

      {/* Lo que no puede esperar: lo de días anteriores y los envíos. */}
      {/*
        20/11/2026 (ronda 4, los tres jueces): las atrasadas, por su nombre y su
        día, en una franja que abre la ventana para marcarlas o pasarlas a hoy.
        Ya no sale sola al entrar (tapaba la cabecera del partido).
      */}
      {/*
        20/11/2026 (ronda 5, análisis y marketing): lo de hoy primero; las
        atrasadas, plegadas en una línea con su cuenta por día («lun 16 · 2»).
        Al desplegar, las tres primeras con su día y «Hecha» aquí mismo, y la
        ventana para pasarlas a hoy o ver el resto.
      */}
      {atrasadas.length > 0 && (() => {
        const dia = (f: string) => `${rotuloDia(f).split(" ")[0].slice(0, 3).toLowerCase()} ${Number(f.slice(8, 10))}`;
        const porDia = new Map<string, TareaDelDia[]>();
        for (const t of atrasadas) porDia.set(t.fecha, [...(porDia.get(t.fecha) ?? []), t]);
        const dias = [...porDia.entries()].sort(([a], [b]) => a.localeCompare(b));
        const cuenta = dias.map(([f, l]) => `${dia(f)} · ${l.length}`).join(", ");
        /* Las tres más antiguas siempre; plegado, sólo ésas (agrupadas por su día). */
        const TOPE = 3;
        const restantes = Math.max(0, atrasadas.length - TOPE);
        const visibles: [string, TareaDelDia[]][] = verAtrasadas
          ? dias
          : (() => {
              const out: [string, TareaDelDia[]][] = [];
              let quedan = TOPE;
              for (const [f, l] of dias) {
                if (quedan <= 0) break;
                out.push([f, l.slice(0, quedan)]);
                quedan -= Math.min(quedan, l.length);
              }
              return out;
            })();

        /*
        | 20/11/2026 (ronda 7, los tres jueces): el desglose salía en rosa
        | pálido sobre rosa (`text-red-200/90` no tiene equivalencia en modo
        | día) y no se leía. Ahora un botón claro, «7 atrasadas · verlas ›», en
        | la tinta del tema; el desglose por día sólo desde la tableta (en el
        | móvil se queda en «7 atrasadas · verlas»). Al abrirlo, las de cada
        | día bajo su día, cada una a su pantalla y con «Hecha».
        */
        return (
          <div className="portada-celda relative mt-3 min-w-0 text-[13px] leading-snug" style={{ borderRadius: 12, boxShadow: "inset 3px 0 0 var(--rmcf-dif-peor, #D95F02)" }}>
            <button
              type="button"
              onClick={() => setVerAtrasadas((v) => !v)}
              disabled={restantes === 0}
              aria-expanded={verAtrasadas}
              className="flex min-h-11 w-full min-w-0 items-center gap-2 px-3 py-2 text-left"
            >
              <ShieldAlert className="h-4 w-4 shrink-0" style={{ color: "var(--rmcf-dif-peor, #D95F02)" }} aria-hidden />
              <span className="flex min-w-0 flex-1 items-center gap-3 text-white/85">
                <b className="font-bold text-white">
                  {atrasadas.length === 1 ? "1 atrasada" : `${atrasadas.length} atrasadas`}
                </b>
                {/* 17/12/2026 (estilo visual común): la cuenta por día, dibujada (una barra por día; el detalle, al pasar). */}
                <span className="hidden sm:inline-flex" title={cuenta}>
                  <Micro
                    ancho={Math.min(140, dias.length * 18)}
                    alto={22}
                    etiqueta={`Atrasadas por día: ${cuenta}`}
                    serie={dias.map(([f, l]) => ({ v: l.length, color: ESTADO.alto, titulo: `${dia(f)} · ${l.length}` }))}
                  />
                </span>
                <span className="sr-only">{cuenta}</span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold" style={{ color: "var(--rmcf-gold-ink)" }}>
                {restantes === 0 ? null : verAtrasadas ? "Plegar" : `Ver ${restantes} más`}
                {restantes > 0 ? <ChevronRight className={`h-4 w-4 transition-transform ${verAtrasadas ? "rotate-90" : ""}`} aria-hidden /> : null}
              </span>
            </button>

            {/* 27/12/2026 (análisis, sigue de la ronda anterior): las 3 más antiguas, a la vista con su «Hecha»; el resto, tras «Verlas». */}
            <div className="border-t border-white/[0.08] px-3 pb-2.5 pt-1.5">
                {visibles.map(([f, lista]) => (
                  <div key={f} className="mt-1.5 first:mt-0">
                    <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-white/65">
                      {dia(f)} · {lista.length}
                    </p>
                    <ul className="mt-1 space-y-1">
                      {lista.map((t) => (
                        <li key={t.clave} className="flex min-w-0 items-center gap-2">
                          {t.href ? (
                            <Link
                              href={t.href}
                              onClick={() => trackModuleVisit(t.href!)}
                              className="min-w-0 flex-1 font-medium text-white/90 underline decoration-white/25 underline-offset-2 hover:decoration-current"
                            >
                              {textoDesde(t.texto, t.fecha, hoy)}
                            </Link>
                          ) : (
                            <span className="min-w-0 flex-1 font-medium text-white/90">{textoDesde(t.texto, t.fecha, hoy)}</span>
                          )}
                          <button
                            type="button"
                            onClick={() => marca(t, true)}
                            className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-white/20 px-2.5 text-[12px] font-semibold text-white/85 transition hover:bg-white/[0.08]"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden />
                            Hecha
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={abreAtrasadas}
                  className="mt-2 min-h-9 text-[12.5px] font-semibold underline underline-offset-2"
                  style={{ color: "var(--rmcf-gold-ink)" }}
                >
                  Pasarlas a hoy
                </button>
            </div>
          </div>
        );
      })()}

      {envios.length > 0 && (
        <div className="relative mt-3 flex flex-wrap gap-2">
          {envios.map((t) => (
            <Link
              key={t.clave}
              href={t.href ?? "/microcycles"}
              onClick={() => trackModuleVisit(t.href ?? "/microcycles")}
              className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-[#D8B45A]/45 bg-[#D8B45A]/10 px-3 py-1.5 text-[12.5px] font-semibold text-[#F7D98B] transition hover:bg-[#D8B45A]/20"
              title={t.hecho}
            >
              <Send className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {t.id === "informe-post" ? "Informe post" : "Informe previa"} · {t.fecha === hoy ? "hoy" : rotuloDia(t.fecha).split(" ")[0].toLowerCase()}
              </span>
            </Link>
          ))}
        </div>
      )}

      <div className="relative mt-auto flex items-center justify-between gap-3 pt-4">
        <span className="text-[12px] text-white/55">
          {/* 20/11/2026 (análisis): sin repetir «N por hacer hoy»; ya lo dice el anillo de arriba. */}
          {pendientesHoy > 0 ? "" : tareasHoy.length ? "Todo lo de hoy, hecho" : `Hasta el partido ante ${semana.proximo.rival}`}
          {guardando ? " · guardando…" : ""}
        </span>
        <button
          type="button"
          onClick={abreTareas}
          className="group inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold"
          style={{ color: "var(--rmcf-gold-ink)" }}
        >
          <ListChecks className="h-4 w-4" />
          Toda la semana
          <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>
    </section>
  );
}

/** Un anillo de avance, dorado, que se llena con lo hecho hoy. */
/* ------------------------------------------------------------------ */
/*  MESA DE TRABAJO                                                    */
/* ------------------------------------------------------------------ */

function MesaDeTrabajo({ admin }: { admin: boolean }) {
  const { partidos } = useCalendario();

  const recientes = useRutasRecientes(4, ["/"]).filter((r) => TITULOS.has(r.href));

  /* Las áreas, plegadas: se abren aquí mismo con su buscador y sus filtros. */
  const [verAreas, setVerAreas] = useState(false);

  const [ahora, setAhora] = useState(0);

  /* El día de Madrid, no el de UTC: a las 00:30 ya es el día siguiente aquí. */
  const [hoy, setHoy] = useState("");

  useEffect(() => {
    const id = setTimeout(() => {
      setAhora(Date.now());
      setHoy(hoyEnMadrid());
    }, 0);

    return () => clearTimeout(id);
  }, []);

  const momento = useMemo(() => momentoDeHoy(partidos, ahora, hoy), [partidos, ahora, hoy]);
  /* Los del día delante; detrás, los de siempre que no estén ya (por ruta, sin la consulta). */
  const herramientas = useMemo(() => {
    const delDia = momento?.atajos ?? [];
    const yaEstan = new Set(delDia.map((h) => h.href.split("?")[0]));

    /* 01/12/2026 (2.ª ronda, fútbol y usabilidad): eran 9 y «Todas las áreas»; ahora los del día y, como mucho, dos de siempre. */
    const fijos = MESA.filter((h) => !yaEstan.has(h.href) && (admin || !h.soloAdmin)).slice(0, 2);

    return [...delDia.filter((h) => admin || !h.soloAdmin), ...fijos];
  }, [momento, admin]);

  return (
    <section
      className="portada-entra portada-tarjeta relative min-w-0 overflow-hidden p-4 sm:p-6"
      style={{ animationDelay: "80ms" }}
      aria-label="Mesa de trabajo"
    >
      {/* 17/11/2026 (fútbol): «Mesa de trabajo» y «Áreas de trabajo» eran dos rejillas de enlaces; ahora un solo bloque, con las áreas detrás de un botón. */}
      <CabeceraBloque icono={Wrench} titulo="Atajos" sub={momento ? `Para hoy (${momento.rotulo}), las de todos los días y lo último que abriste` : "Las herramientas de todos los días y lo último que abriste"} />

      {/* La que queda sola ocupa la fila (02/11/2026): a lo ancho en el móvil y, en la tableta, las de la última fila se reparten el hueco. */}
      {/*
        18/11/2026 (ronda 22, marketing): la portada se acorta. Los atajos pasan
        de tarjetas altas con su explicación a una fila de botones (la
        explicación queda en el `title`), y «Todas las áreas» va en la misma
        fila en vez de en un renglón aparte.
      */}
      <div className="mt-4 grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap">
        {herramientas.map((h) => {
          const Icono = h.icono;

          return (
            <Link
              key={h.href}
              href={h.completa ? `${h.href}?once=1` : h.href}
              data-del-dia={momento?.atajos.includes(h) ? "" : undefined}
              onClick={() => {
                trackModuleVisit(h.href.split("?")[0]);
                if (h.completa) pantallaCompletaAlNavegar();
              }}
              title={h.desc}
              className="portada-celda portada-viva group inline-flex min-h-[44px] min-w-0 items-center gap-2 px-3 py-2 text-[13.5px] font-semibold leading-tight text-white/90"
              style={{ borderRadius: 12 }}
            >
              <Icono className="h-4 w-4 shrink-0" style={{ color: "var(--rmcf-gold-ink)" }} aria-hidden />
              <span className="min-w-0 break-words">{h.titulo}</span>
              <ArrowUpRight className="ml-auto h-3.5 w-3.5 shrink-0 text-white/30 transition-all group-hover:text-[#D8B45A]" aria-hidden />
            </Link>
          );
        })}
        {!verAreas && (
          <button
            type="button"
            onClick={() => setVerAreas(true)}
            className="portada-celda portada-viva inline-flex min-h-[44px] min-w-0 items-center gap-2 px-3 py-2 text-[13.5px] font-semibold leading-tight text-white/85"
            style={{ borderRadius: 12 }}
          >
            <LayoutGrid className="h-4 w-4 shrink-0" style={{ color: "var(--rmcf-gold-ink)" }} aria-hidden />
            Todas las áreas ({MODULES.length})
            <ChevronRight className="ml-auto h-4 w-4 shrink-0" aria-hidden />
          </button>
        )}
      </div>

      {recientes.length > 0 && ahora > 0 && (
        /* 18/11/2026 (ronda 22): en una línea que baja si no cabe, no en dos columnas. */
        <div className="mt-3 flex flex-wrap items-center gap-x-1 gap-y-1 border-t border-white/[0.07] pt-2.5">
          <p className="mr-1 flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.16em] text-white/60">
            <Clock3 className="h-3.5 w-3.5" />
            Lo último
          </p>
          <ul className="contents">
            {recientes.map((r) => {
              const modulo = TITULOS.get(r.href)!;
              const Icono = modulo.icono;

              return (
                <li key={r.href} className="min-w-0">
                  <Link
                    href={r.href}
                    onClick={() => trackModuleVisit(r.href)}
                    className="group flex min-w-0 items-center gap-2 rounded-xl px-2 py-1.5 transition-colors hover:bg-white/[0.05]"
                  >
                    <Icono className="h-4 w-4 shrink-0 text-white/45 group-hover:text-[#D8B45A]" />
                    <span className="min-w-0 truncate text-[13px] font-medium text-white/85">{modulo.titulo}</span>
                    <span className="shrink-0 text-[12px] text-white/55">{haceCuanto(r.cuando, ahora)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {verAreas ? (
        <div className="mt-4 border-t border-white/[0.07] pt-3">
          <ModulesExplorer excluir={HREFS_MESA} />
        </div>
      ) : null}
    </section>
  );
}

/**
 * «Detallar la sesión de mañana» dicho desde hoy (25/12/2026, fútbol). La
 * tarea es del día anterior a la sesión; vista otro día (lo siguiente, las
 * atrasadas), «mañana» engaña: se dice qué sesión es, «la sesión del martes 29».
 */
function textoDesde(texto: string, fecha: string, hoy: string) {
  if (fecha === hoy || !/de mañana/.test(texto) || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return texto;
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  const nombre = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"][d.getUTCDay()];
  return texto.replace("de mañana", `del ${nombre} ${d.getUTCDate()}`);
}
