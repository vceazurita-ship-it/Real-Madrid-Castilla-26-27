"use client";

/**
 * CÓMO VA LA JORNADA, DE UN VISTAZO.
 *
 * Una franja compacta (antes cuatro fichas; 29/10/2026) encima de los partidos. Existe porque el fin de
 * semana la pregunta no es «cuál es el ranking de la temporada» sino **qué está
 * pasando ahora**: si aún se puede apostar, cuántos partidos se han jugado,
 * quién va ganando la jornada y de cuándo son los números que se están mirando.
 *
 * Esa última es la que más se olvida y la que más engaña: un 3 de 9 no
 * significa lo mismo a las once de la noche del sábado —con seis por jugar—
 * que el lunes. Por eso se dice la hora y de dónde salen: los baja solos de
 * BeSoccer el trabajo nocturno, o los ha puesto alguien a mano.
 */

import { CalendarDays, CheckCircle2, Clock, Lock, RefreshCw, Smile, Trophy } from "lucide-react";

import { Avatar } from "@/components/quiniela/Avatar";
/* 17/12/2026 (estilo visual común): Anillo y Pastilla del kit en la franja del plazo. */
import { Anillo, ESTADO, ORO_CP, Pastilla } from "@/components/ui/kit";
import { marcadorDe, type JornadaQuiniela } from "@/lib/quiniela/modelo";
import { PERSONA_POR_SLUG, nombreCorto } from "@/lib/quiniela/staff";

/** "hace 12 minutos", "hace 3 horas", "ayer". */
function hace(iso: string, ahora: Date) {
  const minutos = Math.round((ahora.getTime() - new Date(iso).getTime()) / 60000);

  if (!Number.isFinite(minutos) || minutos < 0) return "";

  if (minutos < 2) return "ahora mismo";

  if (minutos < 60) return `hace ${minutos} min`;

  const horas = Math.round(minutos / 60);

  if (horas < 24) return `hace ${horas} h`;

  const dias = Math.round(horas / 24);

  return dias === 1 ? "ayer" : `hace ${dias} días`;
}

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** «2026-10-25» -> { largo: "domingo 25", corto: "dom 25 oct" }. */
function diaDe(fecha: string) {
  const dia = new Date(`${fecha}T12:00:00Z`);

  if (Number.isNaN(dia.getTime())) return null;

  const nombre = DIAS[dia.getUTCDay()];

  return {
    largo: `${nombre} ${dia.getUTCDate()}`,
    corto: `${nombre.slice(0, 3)} ${dia.getUTCDate()} ${MESES[dia.getUTCMonth()]}`,
  };
}

/*
| CUÁNTO QUEDA (11/11/2026, marketing): «se cierra el viernes 13» obliga a
| echar la cuenta; «faltan 2 días» es lo primero que se lee. Se calcula con el
| `ahora` que llega de `useAhora`, nunca con un reloj dentro del render.
*/
function cuantoFalta(hasta: Date | null | undefined, ahora: Date) {
  if (!hasta) return "";

  const ms = hasta.getTime() - ahora.getTime();

  if (!Number.isFinite(ms) || ms <= 0) return "";

  const minutos = Math.floor(ms / 60000);
  const horas = Math.floor(minutos / 60);
  const dias = Math.floor(horas / 24);

  /* 07/12/2026 (marketing): comprobable, con las horas («faltan 3 d 17 h»), no sólo «faltan 3 días». */
  if (dias >= 2) {
    const resto = horas - dias * 24;

    return resto > 0 ? `faltan ${dias} d ${resto} h` : `faltan ${dias} días`;
  }

  if (dias === 1) {
    const resto = horas - 24;

    return resto > 0 ? `falta 1 día y ${resto} h` : "falta 1 día";
  }

  if (horas >= 1) return horas === 1 ? "falta 1 hora" : `faltan ${horas} horas`;

  return minutos <= 1 ? "falta 1 minuto" : `faltan ${minutos} minutos`;
}

/** El instante del cierre → «vie 20», en hora de Madrid. */
function cierreCorto(cuando: Date) {
  return new Intl.DateTimeFormat("es-ES", { weekday: "short", day: "numeric", timeZone: "Europe/Madrid" })
    .format(cuando)
    .replace(",", "")
    .replace(".", "");
}

/** «A», «A y B», «A, B y C». */
function enLista(nombres: string[]) {
  if (nombres.length <= 1) return nombres.join("");

  return `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}`;
}

/*
| Un dato de la franja (29/10/2026, análisis y marketing): las cuatro fichas
| ocupaban casi una pantalla en el móvil y cortaban el texto con puntos
| suspensivos («Se cierra el viernes 30 de…»). Ahora es una franja compacta
| donde cada dato es una frase completa que baja de línea si no cabe.
*/
function Dato({
  icono: Icono,
  tono = "normal",
  className = "",
  children,
}: {
  icono: typeof Clock;
  tono?: "normal" | "oro" | "aviso";
  className?: string;
  children: React.ReactNode;
}) {
  /* Con la tinta del tema (19/10/2026): el oro y el amarillo claros, sobre la
     ficha del modo día, se quedaban en 1,9:1. Así oscurecen de día y siguen
     igual de noche. */
  const color =
    tono === "oro"
      ? "var(--rmcf-gold-ink)"
      : tono === "aviso"
        ? "color-mix(in srgb, rgb(245 158 11) 70%, rgb(var(--rmcf-ink-rgb)))"
        : undefined;

  return (
    <p className={`flex min-w-0 items-start gap-1.5 text-[13px] leading-snug text-white/70 ${className}`}>
      <Icono size={14} aria-hidden className="mt-0.5 shrink-0" style={color ? { color } : undefined} />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

export function EstadoJornada({
  jornada,
  numero,
  jugadores,
  partidos,
  cerrada,
  ultimasHoras,
  cuandoCierra: cierre,
  cierreEn,
  ahora,
  primerPartido,
  faltan = [],
  verCaritas,
  onVerCaritas,
  apostar,
  children,
}: {
  jornada: JornadaQuiniela;
  numero: number;
  jugadores: string[];
  /** Cuántos partidos tiene la jornada. */
  partidos: number;
  cerrada: boolean;
  ultimasHoras: boolean;
  cuandoCierra: string;
  /** El instante del cierre (viernes 12:00 de Madrid), para decir cuánto falta. */
  cierreEn?: Date | null;
  ahora: Date;
  /** El primero que se juega: con 0 jugados es lo que cuenta la cuarta ficha. */
  primerPartido?: { fecha: string; local: string; visitante: string; /** «19:00», si se sabe. */ hora?: string };
  /**
   * Quién no la tiene completa (30/10/2026): «Quién juega» era una tarjeta
   * aparte y ahora va en esta franja, con el enlace a las caritas.
   */
  faltan?: string[];
  verCaritas?: boolean;
  onVerCaritas?: () => void;
  /** 20/11/2026 (ronda 4, marketing): el botón de apostar (o de entrar, sin sesión) junto al plazo. */
  apostar?: { href: string; texto: string };
  /** Lo que se despliega debajo (las caritas, la lista de quién juega). */
  children?: React.ReactNode;
}) {
  const jugados = jornada.resultados.filter(Boolean).length;

  /* Quién va ganando la jornada, con los partidos que ya se han jugado. */
  const marcadores = jugadores
    .map((slug) => ({ slug, marcador: marcadorDe(jornada, slug) }))
    .sort((a, b) => b.marcador.aciertos - a.marcador.aciertos);

  const mejor = marcadores[0];

  const lideres = marcadores.filter(
    (uno) => mejor && uno.marcador.aciertos === mejor.marcador.aciertos,
  );

  /*
  | Cuántos han dejado su apuesta: es el otro «estado» que se pregunta.
  |
  | **Se cuenta con `puestos`, no con los pronósticos.** Antes del viernes el
  | servidor sólo manda el pronóstico de quien pregunta —de los demás manda
  | cuántos signos llevan— así que contando aquí salía siempre «1 de 10» y el
  | pie decía «faltan 9 por empezar» con la quiniela de todos ya rellena. El
  | panel de al lado, que sí usa `puestos`, decía lo contrario en la misma
  | pantalla.
  */
  const cuantosPuestos = (slug: string) =>
    jornada.puestos?.[slug] ?? (jornada.pronosticos[slug] ?? []).filter(Boolean).length;

  const completas = jugadores.filter((slug) => cuantosPuestos(slug) === partidos).length;

  /* Quién falta ya no se dice aquí (29/10/2026, marketing): sale una sola vez,
     en «Quién juega». La franja se queda con la cuenta y la barra. */

  const falta = cerrada ? "" : cuantoFalta(cierreEn, ahora);

  const diaPrimero = primerPartido ? diaDe(primerPartido.fecha) : null;

  const cuando = jornada.resultadosEn ? hace(jornada.resultadosEn, ahora) : "";

  const deDonde =
    jornada.origenResultados === "opta"
      ? "Opta"
      : jornada.origenResultados === "besoccer"
      ? "BeSoccer"
      : jornada.origenResultados === "mano"
        ? "puestos a mano"
        : "";

  const nombreDe = (slug: string) => {
    const persona = PERSONA_POR_SLUG.get(slug);

    return persona ? nombreCorto(persona) : slug;
  };

  return (
    <>
    <div
      className="flex min-w-0 flex-col gap-2 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6"
      /* 17/12/2026 (estilo visual común): el color del estado, en el borde (las clases ámbar no se traducían en modo día). */
      style={cerrada ? undefined : { borderColor: `${ultimasHoras ? ESTADO.medio : ORO_CP}55` }}
    >
      {/* 1. El plazo: es lo que más se pregunta, va primero y entero. */}
      {/* Toda la fila y más grande (11/11/2026, marketing): «faltan 2 días» es lo primero que se lee. */}
      <Dato
        icono={cerrada ? Lock : Clock}
        tono={cerrada ? "normal" : ultimasHoras ? "aviso" : "oro"}
        className="sm:basis-full"
      >
        {/* 17/11/2026 (marketing): una sola frase con el cierre y la cuenta atrás:
            «Cierra el vie 20, 12:00 · faltan 3 días». */}
        {falta ? (
          <>
            <strong className={`${ultimasHoras ? "text-[18px] font-bold" : "text-[15px] font-semibold"} text-white`}>
              {ultimasHoras ? "Cierra hoy a las 12:00" : cierreEn ? `Cierra el ${cierreCorto(cierreEn)} a las 12:00` : `Jornada ${numero} abierta`}
            </strong>
            {/* 17/12/2026 (estilo visual común; marketing): la cuenta atrás y la jornada, en pastillas. */}
            <span className="ml-2 inline-flex flex-wrap items-center gap-1.5 align-middle">
              <Pastilla color={ultimasHoras ? ESTADO.medio : ORO_CP} fuerte>
                <span className="font-mono tabular-nums">{falta}</span>
              </Pastilla>
              <Pastilla color={ESTADO.neutro}>
                jornada <span className="font-mono tabular-nums">{numero}</span>
              </Pastilla>
            </span>
            {/* 14/12/2026: también fuera de las últimas horas (el «Entrar» sin sesión va aquí, junto al plazo). */}
            {apostar ? (
              <a
                href={apostar.href}
                className={`ml-3 inline-flex items-center rounded-xl bg-[#C8A96B] align-middle font-semibold text-[#0B0F14] transition hover:brightness-110 ${
                  ultimasHoras ? "min-h-10 px-4 text-[14px]" : "min-h-9 px-3.5 text-[13px]"
                }`}
              >
                {apostar.texto}
              </a>
            ) : null}
          </>
        ) : (
          <>
            <strong className="font-semibold text-white">
              {/* «Cerrada a las apuestas» (30/10/2026, marketing): «cerrada» junto a
                  «Empieza el domingo» parecía una contradicción. */}
              Jornada {numero} {cerrada ? "cerrada a las apuestas" : ultimasHoras ? "· hoy cierra" : "abierta"}
            </strong>
            {!cerrada && cierre ? ` · se cierra el ${cierre}` : ""}
          </>
        )}
      </Dato>

      {/* 2. Quién ha apostado: la cuenta y la barra, sin nombres. */}
      <Dato icono={CheckCircle2}>
        {/* 11/11/2026 (marketing): una línea con la cuenta, una barra que se ve y los nombres de quien falta. */}
        <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
          {/* 17/12/2026 (estilo visual común; marketing): la cuenta, en un anillo («5/11»). */}
          <Anillo
            pct={jugadores.length ? (completas / jugadores.length) * 100 : 0}
            color={ORO_CP}
            tam={40}
            grosor={4}
            dentro={<span className="text-[11px]">{completas}/{jugadores.length}</span>}
            etiqueta={`${completas} de ${jugadores.length} ${cerrada ? "apostaron" : "con la apuesta completa"}`}
          />
          <span>{cerrada ? "apostaron" : "con la apuesta completa"}</span>
          {faltan.length > 0 ? (
            <span className="text-white/70">
              · {cerrada ? (faltan.length === 1 ? "no la completó" : "no la completaron") : faltan.length === 1 ? "falta" : "faltan"} {faltan.length > 4 ? `${faltan.slice(0, 3).join(", ")} y ${faltan.length - 3} más` : enLista(faltan)}
            </span>
          ) : null}
        </span>
        {onVerCaritas ? (
          <button
            type="button"
            onClick={onVerCaritas}
            aria-expanded={verCaritas}
            /* 20/11/2026 (ronda 7, marketing): enlace secundario, sin el oro del botón de apostar. */
            /* 17/12/2026 (estilo visual común; marketing): icono con su rótulo al pasar. */
            aria-label={verCaritas ? "Ocultar las caras" : "Ver las caras"}
            title={verCaritas ? "Ocultar las caras" : "Ver las caras"}
            className={`ml-1 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 transition hover:bg-white/[0.07] hover:text-white ${verCaritas ? "bg-white/[0.07] text-white" : "text-white/60"}`}
          >
            <Smile size={15} aria-hidden />
          </button>
        ) : null}
      </Dato>

      {/* 3. Los partidos jugados; con 0, cuándo empieza y cuál es el primero. */}
      {jugados === 0 ? (
        diaPrimero && primerPartido ? (
          <Dato icono={CalendarDays}>
            Se juega desde el {diaPrimero.largo}{primerPartido.hora ? ` a las ${primerPartido.hora}` : ""}: {primerPartido.local} – {primerPartido.visitante}
          </Dato>
        ) : null
      ) : (
        <Dato icono={RefreshCw}>
          <strong className="font-semibold tabular-nums text-white">
            {jugados}/{partidos}
          </strong>{" "}
          jugados
          {cuando ? ` · actualizado ${cuando}${deDonde ? ` (${deDonde})` : ""}` : deDonde ? ` · ${deDonde}` : ""}
        </Dato>
      )}

      {/* Abierta, «Lo que ha puesto cada uno» ya no es una tarjeta vacía: es esta
          línea (29/10/2026, marketing). */}
      {!cerrada && (
        <span className="inline-flex">
          <Pastilla color={ESTADO.neutro} titulo="Lo que ha puesto cada uno se verá al cerrar">
            <Lock size={11} aria-hidden className="-ml-0.5" /> 1-X-2 oculto hasta el cierre
          </Pastilla>
        </span>
      )}

      {/* 4. Quién va ganando la jornada, con la base. */}
      {jugados > 0 && mejor && mejor.marcador.aciertos > 0 && (
        <Dato icono={Trophy} tono="oro">
          {lideres.length === 1 ? (
            <span className="inline-flex items-center gap-1.5">
              <Avatar slug={lideres[0].slug} lado={18} />
              <span>
                Va ganando <strong className="font-semibold text-white">{nombreDe(lideres[0].slug)}</strong>
                {` · ${mejor.marcador.aciertos} de ${jugados}`}
              </span>
            </span>
          ) : lideres.length > 3 ? (
            `${lideres.length} empatados a ${mejor.marcador.aciertos} de ${jugados}`
          ) : (
            `En cabeza con ${mejor.marcador.aciertos} de ${jugados}: ${enLista(lideres.map((uno) => nombreDe(uno.slug)))}`
          )}
        </Dato>
      )}
    </div>
    {children}
    </>
  );
}
