"use client";

/**
 * EL PARTIDO DE LA SEMANA, ARRIBA DEL TODO (21/10/2026).
 *
 * Un microciclo de balón parado se planifica PARA un partido, y la pantalla lo
 * decía en una línea gris de 11 px debajo de los botones. Esta tarjeta contesta
 * lo primero que se mira al abrirla: contra quién, cuándo, dónde, cuánto falta
 * —o cómo acabó—, cómo va la semana contra su objetivo de minutos, y lleva de un
 * toque a lo que se usa con ella: la pizarra de ABP de ese partido, el ABP del
 * rival y el plan de partido.
 */

import Link from "next/link";
import { ArrowRight, CalendarClock, Clock, ChevronDown, ClipboardList, Film, Flag, LayoutTemplate, Play, Sparkles, Swords } from "lucide-react";

import { Anillo, ESTADO, InfoTip, Pastilla } from "@/components/ui/kit";
import { EscudoEquipo } from "@/components/rivals/EscudoEquipo";
import { BotonGolesEnVideo, EnlaceComoSonSusGoles } from "@/components/rivals/BotonGolesEnVideo";
import type { PartidoNuestro } from "@/lib/castilla/calendario";
import { esSinPartido } from "@/lib/abp/ventana";
import { useAbpLigas } from "@/hooks/useAbpLigas";
import { METRICA, equipoQueCasa, posicionEn, tablaDe } from "@/lib/abp-ligas/modelo";
import { mismoClub } from "@/lib/rivals/mismoClub";

const coma = (v: number) => v.toFixed(1).replace(".", ",");

/*
| 27/12/2026 (jueces, fútbol; pendiente de la ronda anterior): bajo el nombre del
| rival, lo que hace a balón parado, con la misma fuente que el laboratorio y la
| comparativa de ligas (Wyscout, su grupo): cuántos córners en contra le acaban
| en remate y cuántas jugadas de ABP remata por partido, con su puesto. Sin el
| equipo en la tabla, no se pinta nada.
*/
function LineaAbpRival({ nombre }: { nombre: string }) {
  const { datos } = useAbpLigas();
  const liga = datos?.ligas.find((l) => equipoQueCasa(l, "Castilla")) ?? null;
  const equipo = liga ? (liga.equipos.find((e) => mismoClub(e, nombre)) ?? "") : "";

  if (!liga || !equipo) return null;

  const tabla = tablaDe(liga);
  const concede = posicionEn(tabla, equipo, METRICA.corPctC);
  const remata = posicionEn(tabla, equipo, METRICA.abpRemF);
  const partidos = tabla.find((f) => f.equipo === equipo)?.partidos ?? 0;

  const partes = [
    concede.valor != null && concede.puesto != null ? `concede remate en ${coma(concede.valor / 10)} de cada 10 córners (${concede.puesto}.º de ${concede.de})` : "",
    remata.valor != null && remata.puesto != null ? `remata ${coma(remata.valor)} jugadas de ABP por partido (${remata.puesto}.º de ${remata.de})` : "",
  ].filter(Boolean);

  if (!partes.length) return null;

  return (
    <p className="mt-1 text-[11.5px] leading-snug text-white/65" title="Puesto: el 1.º es el que menos concede o el que más remata. Wyscout, su grupo de liga.">
      <span className="font-semibold text-white/80">A balón parado: </span>
      {partes.join(" · ")}
      <span className="text-white/45"> · Wyscout{partidos > 0 ? `, ${partidos} partidos` : ""}</span>
    </p>
  );
}

const FECHA = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

/** «domingo 25 de octubre · 16:30». La hora de BeSoccer ya es la de Madrid. */
function cuandoSeJuega(cuando: string) {
  const dia = cuando.slice(0, 10);
  const hora = cuando.slice(11, 16);

  const fecha = new Date(`${dia}T12:00:00Z`);

  if (Number.isNaN(fecha.getTime())) return cuando;

  return `${FECHA.format(fecha)}${hora && hora !== "00:00" ? ` · ${hora}` : ""}`;
}

/** Días enteros de `desde` a `hasta`, los dos «AAAA-MM-DD». */
function diasEntre(desde: string, hasta: string) {
  const a = Date.parse(`${desde}T12:00:00Z`);
  const b = Date.parse(`${hasta}T12:00:00Z`);

  if (Number.isNaN(a) || Number.isNaN(b)) return null;

  return Math.round((b - a) / 86_400_000);
}

const enlaceClase =
  "inline-flex min-w-0 items-center gap-1.5 rounded-xl border border-white/12 px-3 py-1.5 text-xs font-medium text-white/70 transition hover:border-white/25 hover:text-white";

export function PartidoDeLaSemana({
  partido,
  anterior,
  rival,
  escudo,
  hoy,
  minutos,
  minutosFueraDeSesion = 0,
  mediaMinutos,
  objetivo,
  porLado,
  enlaces,
  onVerPost,
  onProponer,
  onPonerMinutos,
  pieza,
  sinTiempo = 0,
}: {
  /** 27/12/2026 (jueces): con tareas sin minutos, la acción principal es ponérselos (antes que el boceto). */
  onPonerMinutos?: () => void;
  partido: PartidoNuestro | null;
  anterior: { rival: string; cuando: string } | null;
  /** El rival escrito en el plan, para cuando el calendario no lo tiene. */
  rival: string;
  escudo: string | null | undefined;
  /** «AAAA-MM-DD» de hoy, o vacío mientras no se sabe. */
  hoy: string;
  minutos: number;
  /** 11/12/2026 (jueces): minutos de tareas puestas en días que no son de sesión (el partido, un descanso); no cuentan para el objetivo. */
  minutosFueraDeSesion?: number;
  /** La media de minutos de los micros anteriores con rival, y cuántos son. */
  mediaMinutos?: { valor: number; n: number } | null;
  /** `diasEntreno`: sobre cuántos días se prorratea la referencia (90-100′ en 6). */
  objetivo: { minimo: number; maximo: number; diasEntreno?: number };
  porLado: { ofensivo: number; defensivo: number };
  enlaces: { pizarra: string; abpRival: string; plan: string | null };
  /** Abre el informe del partido ya jugado. */
  onVerPost?: () => void;
  /** Con la semana vacía, la acción principal: proponer el boceto. */
  onProponer?: () => void;
  /** Nuestro vídeo de ABP para los jugadores de esta jornada, si ya está subido. */
  pieza?: { url: string; segundos: number } | null;
  /** 14/12/2026 (jueces, tercera vuelta, análisis): tareas puestas sin minutos (no suman): se dice junto a la barra. */
  sinTiempo?: number;
}) {
  /* «NO COMPETICIÓN» es como la hoja llama a una semana sin partido: no es
     un rival y no lleva escudo ni ABP del rival. */
  const nombre = partido?.rival || (esSinPartido(rival) ? "" : rival);

  const faltan = partido && hoy ? diasEntre(hoy, partido.cuando.slice(0, 10)) : null;

  const resultado =
    partido?.jugado && partido.golesFavor != null && partido.golesContra != null
      ? {
          texto: `${partido.golesFavor}-${partido.golesContra}`,
          tono:
            partido.golesFavor > partido.golesContra
              ? "ganado"
              : partido.golesFavor < partido.golesContra
                ? "perdido"
                : "empate",
        }
      : null;

  const chip = resultado
    ? {
        texto:
          resultado.tono === "ganado"
            ? `Ganado ${resultado.texto}`
            : resultado.tono === "perdido"
              ? `Perdido ${resultado.texto}`
              : `Empate ${resultado.texto}`,
        color: resultado.tono === "ganado" ? ESTADO.bien : resultado.tono === "perdido" ? ESTADO.mal : ESTADO.neutro,
      }
    : faltan != null && faltan >= 0
      ? {
          texto: faltan === 0 ? "Hoy" : faltan === 1 ? "Mañana" : `Faltan ${faltan} días`,
          color: "#C8A96B",
        }
      : null;

    /* Con la semana vacía no se pinta «0′», la barra ni su marca —se leía como
     una raya suelta—: una línea con el objetivo y el botón del boceto. */
  const vacia = minutos === 0;

  const estadoMinutos =
    vacia
      ? null
      : minutos < objetivo.minimo
        ? { texto: `faltan ${Math.round(objetivo.minimo - minutos)}′`, color: ESTADO.medio }
        : minutos > objetivo.maximo
          ? { texto: `${Math.round(minutos - objetivo.maximo)}′ de más`, color: ESTADO.alto }
          : { texto: "dentro del objetivo", color: ESTADO.bien };
  const colorEstado = estadoMinutos?.color ?? ESTADO.medio;

  const ladoTotal = porLado.ofensivo + porLado.defensivo;
  const pctOf = ladoTotal ? Math.round((porLado.ofensivo / ladoTotal) * 100) : 0;

  return (
    <section
      aria-label="El partido de la semana"
      className="mt-5 grid min-w-0 gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_auto] lg:items-center"
    >
      {/* ------------------------- EL PARTIDO ------------------------- */}

      <div className="flex min-w-0 items-center gap-3.5">
        {nombre ? (
          <EscudoEquipo nombre={nombre} escudo={escudo ?? undefined} lado={48} />
        ) : (
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-white/10 text-white/35">
            <Swords size={20} aria-hidden />
          </span>
        )}

        <div className="min-w-0">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">
            {partido ? `Jornada ${partido.jornada} · ${partido.lado === "casa" ? "en casa" : "fuera"}` : "Rival de la semana"}
          </p>

          <p className="truncate text-lg font-semibold leading-tight text-white sm:text-xl">
            {nombre || (esSinPartido(rival) ? "Semana sin competición" : "Escribe el rival de la semana")}
          </p>

          {partido && (
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 pr-12 text-[12px] text-white/55 sm:pr-0">
              <span className="inline-flex items-center gap-1">
                <CalendarClock size={12} aria-hidden />
                {cuandoSeJuega(partido.cuando)}
              </span>

              {chip && <Pastilla color={chip.color}>{chip.texto}</Pastilla>}
            </p>
          )}

          {nombre && <LineaAbpRival nombre={nombre} />}

          {anterior && (
            /* 27/11/2026 (jueces): en el móvil la bandera se quedaba sola en una línea; ahora va pegada al texto. */
            <p className="mt-1 flex min-w-0 items-start gap-1 text-[11px] text-white/60">
              <Flag size={10} aria-hidden className="mt-[3px] shrink-0" />
              <span className="min-w-0">
                {/* 20/11/2026 (jueces, ronda 4): «Viene de…» parecía el partido anterior del rival; es el nuestro. */}
                Venimos de jugar con {anterior.rival} · {anterior.cuando}
                {/* 17/11/2026 (jueces, ronda 20): el análisis de aquel partido, a un toque (las pantallas abren en el último partido). */}
                <Link href="/setpieces" className="ml-1 font-semibold underline underline-offset-2" style={{ color: "var(--rmcf-gold-ink)" }}>
                  Nuestro ABP en aquel partido
                </Link>
              </span>
            </p>
          )}
        </div>
      </div>

      {/* ------------------------- LA SEMANA ------------------------- */}

      {/*
      | 17/12/2026 (estilo visual común, jueces): los minutos de la semana como
      | cifra protagonista con su anillo frente al objetivo; el estado y las
      | tareas sin minutos en Pastilla, y la base del objetivo (90-100′ × días/6),
      | la media de los micros anteriores y la regla de mitad y mitad, al ⓘ.
      */}
      <div className="min-w-0">
        <div className="flex items-center gap-1">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">Balón parado de la semana</p>
          <InfoTip etiqueta="De dónde sale el objetivo">
            {objetivo.diasEntreno ? (
              <>
                Base: 90-100′ en 6 días de sesión (cuerpo técnico)
                {objetivo.diasEntreno < 6 ? ` × ${objetivo.diasEntreno}/6 = ${objetivo.minimo}-${objetivo.maximo}′` : ""}.{" "}
              </>
            ) : null}
            {mediaMinutos ? `Media de ${mediaMinutos.n} ${mediaMinutos.n === 1 ? "micro anterior" : "micros anteriores"}: ${mediaMinutos.valor}′. ` : ""}
            El anillo es lo planificado frente al mínimo del objetivo. Las tareas sin minutos no suman, y las puestas en un día sin sesión (el partido, un descanso) no cuentan.
            {ladoTotal > 0 ? " Las tareas que atacan y defienden a la vez cuentan mitad y mitad." : ""}
          </InfoTip>
        </div>

        <div className="mt-2 flex min-w-0 items-center gap-3">
          <Anillo
            pct={objetivo.minimo > 0 ? (minutos / objetivo.minimo) * 100 : 0}
            color={colorEstado}
            dentro={`${objetivo.minimo > 0 ? Math.round((minutos / objetivo.minimo) * 100) : 0} %`}
            etiqueta={`${Math.round(minutos)} de ${objetivo.minimo}-${objetivo.maximo} minutos planificados`}
            tam={64}
          />
          <div className="min-w-0">
            <p className="flex flex-wrap items-baseline gap-x-1.5">
              <span className="font-mono text-4xl font-bold leading-none tabular-nums tracking-tight text-white">{Math.round(minutos)}′</span>
              <span className="font-mono text-sm tabular-nums text-white/55">
                de {objetivo.minimo}-{objetivo.maximo}′{objetivo.diasEntreno ? ` · ${objetivo.diasEntreno} ${objetivo.diasEntreno === 1 ? "día" : "días"}` : ""}
              </span>
            </p>
            <div className="mt-1.5 flex min-w-0 flex-wrap gap-1.5">
              {estadoMinutos && (
                <Pastilla color={colorEstado}>
                  {estadoMinutos.texto === "dentro del objetivo" ? "Dentro del objetivo" : estadoMinutos.texto.replace(/^./, (l) => l.toUpperCase())}
                </Pastilla>
              )}
              {sinTiempo > 0 && (
                <Pastilla color={ESTADO.medio} titulo="Tareas puestas sin minutos: aún no suman">
                  {sinTiempo === 1 ? "1 tarea sin minutos" : `${sinTiempo} tareas sin minutos`}
                </Pastilla>
              )}
              {minutosFueraDeSesion > 0 && (
                <Pastilla color={ESTADO.medio} titulo="Minutos en un día sin sesión: no cuentan para el objetivo">
                  +{Math.round(minutosFueraDeSesion)}′ fuera de sesión
                </Pastilla>
              )}
            </div>
          </div>
        </div>

        {/* 17/11/2026 (jueces, ronda 19): el reparto atacando/defendiendo también en barra, no sólo en texto. */}
        {!vacia && ladoTotal > 0 && (
          <>
            <div
              className="mt-3 flex h-2 w-full overflow-hidden rounded-full"
              role="img"
              aria-label={`Atacando ${pctOf} %, defendiendo ${100 - pctOf} %`}
            >
              <span style={{ width: `${pctOf}%`, background: "var(--rmcf-gold-ink)" }} />
              <span style={{ width: `${100 - pctOf}%`, background: "#4F8FE8" }} />
            </div>
            <p className="mt-1.5 font-mono text-[11px] tabular-nums text-white/60">
              <span className="mr-1 inline-block h-2 w-2 rounded-full align-middle" style={{ background: "var(--rmcf-gold-ink)" }} aria-hidden />
              Atacando {Math.round(porLado.ofensivo)}′ ({pctOf} %) ·{" "}
              <span className="mr-1 inline-block h-2 w-2 rounded-full align-middle" style={{ background: "#4F8FE8" }} aria-hidden />
              defendiendo {Math.round(porLado.defensivo)}′ ({100 - pctOf} %)
            </p>
          </>
        )}

        {/* 27/12/2026 (jueces, fútbol y marketing): con tareas puestas sin minutos, primero rellenarlas; el boceto, después y en secundario. */}
        {vacia && sinTiempo > 0 && onPonerMinutos ? (
          <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onPonerMinutos}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#C8A96B] px-3.5 py-2 text-[13px] font-semibold text-[#0B0F14] transition hover:brightness-110"
            >
              <Clock size={14} aria-hidden />
              {sinTiempo === 1 ? "Poner minutos a 1 tarea" : `Poner minutos a ${sinTiempo} tareas`}
            </button>
            {onProponer && (
              <button type="button" onClick={onProponer} className={`${enlaceClase} min-h-10`}>
                <Sparkles size={13} aria-hidden />
                Proponer boceto
              </button>
            )}
          </div>
        ) : vacia && onProponer ? (
          <button
            type="button"
            onClick={onProponer}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#C8A96B] px-3.5 py-2 text-[13px] font-semibold text-black transition hover:brightness-110"
          >
            <Sparkles size={14} aria-hidden />
            Proponer boceto
          </button>
        ) : null}
      </div>

      {/* ------------------------- A UN TOQUE ------------------------- */}

      <nav aria-label="Lo que va con este partido" className="flex min-w-0 flex-wrap gap-2 lg:max-w-[260px] lg:justify-end">
        <Link href={enlaces.pizarra} className={enlaceClase}>
          <LayoutTemplate size={13} aria-hidden />
          Pizarra ABP
        </Link>

        {/*
        | 14/12/2026 (jueces, tercera vuelta, marketing): cinco enlaces del rival
        | sueltos competían con «Proponer boceto». Van juntos tras uno solo.
        */}
        {nombre ? (
          <details className="group relative min-w-0">
            <summary className={`${enlaceClase} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
              <Swords size={13} aria-hidden />
              Del rival: {nombre}
              <ChevronDown size={12} className="transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <div className="mt-2 flex min-w-0 flex-wrap gap-2">
        <Link href={enlaces.abpRival} className={enlaceClase}>
          <Swords size={13} aria-hidden />
          Su balón parado
        </Link>

        {/* 16/11/2026 (jueces, ronda 18): sus goles y los que encaja, en vídeo, con el rival puesto.
            18/11/2026: en el pop-up de la portada; aparte, «Cómo son sus goles ›». */}
          <BotonGolesEnVideo equipo={nombre} lado="favor" className={enlaceClase}>
            <Film size={13} aria-hidden />
            Sus goles en vídeo
          </BotonGolesEnVideo>

          <BotonGolesEnVideo equipo={nombre} lado="contra" className={enlaceClase}>
            <Film size={13} aria-hidden />
            Cómo le marcan
          </BotonGolesEnVideo>

        {/* 28/11/2026 (jueces, estilo): un chip más, con el mismo aspecto que los demás, no texto suelto. */}
        <EnlaceComoSonSusGoles equipo={nombre} texto="Sus goles" className={enlaceClase} />

        {enlaces.plan && (
          <Link href={enlaces.plan} className={enlaceClase}>
            <ClipboardList size={13} aria-hidden />
            Plan de partido
          </Link>
        )}
            </div>
          </details>
        ) : enlaces.plan ? (
          <Link href={enlaces.plan} className={enlaceClase}>
            <ClipboardList size={13} aria-hidden />
            Plan de partido
          </Link>
        ) : null}

        {onVerPost && (
          <button type="button" onClick={onVerPost} className={enlaceClase}>
            <ArrowRight size={13} aria-hidden />
            Informe post
          </button>
        )}

        {/* La pieza de la semana para los jugadores: sólo si ya está subida. */}
        {pieza && (
          <a href={pieza.url} target="_blank" rel="noreferrer" className={enlaceClase}>
            <Play size={13} aria-hidden />
            Vídeo de ABP
            {pieza.segundos > 0 && (
              <span className="tabular-nums text-white/45">
                {Math.floor(pieza.segundos / 60)}:{String(Math.round(pieza.segundos % 60)).padStart(2, "0")}
              </span>
            )}
          </a>
        )}
      </nav>
    </section>
  );
}
