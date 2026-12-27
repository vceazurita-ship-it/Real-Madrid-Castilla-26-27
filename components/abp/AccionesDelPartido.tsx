"use client";

/**
 * ACCIÓN A ACCIÓN, CON SU VÍDEO (04/11/2026).
 *
 * La lista de las acciones a balón parado que dejan los filtros de /setpieces
 * y /setpieces_def, cada una contada como en el vídeo post de ABP
 * (`rotuloDeAccion`, la misma hoja) y con «Ver la acción» y «Abrir en Hudl ·
 * mm:ss» (`VerAccion`, común a todas las pantallas de análisis). El corte y
 * el segundo de Hudl salen de `abp:cortes` (`scripts/abp-cortes.mjs`); la
 * acción que aún no lo tiene sale igual, sin botones.
 */

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { LineChart, Presentation } from "lucide-react";

import { VerAccion } from "@/components/video/VerAccion";
import { ESTADO, InfoTip, Pastilla } from "@/components/ui/kit";
import { ReproductorSeguido } from "@/components/video/ReproductorSeguido";
import { acabaEnRemate, desenlace, esGolDeLaAccion, nombreDeAccion, type EnlaceAccionAbp, type FilaAbpCorte } from "@/lib/abp/cortes-abp";
import { zonaLegible } from "@/lib/abp/accionFrase";
import { buscaJornada, cargaJornadas } from "@/lib/abp/jornada";

export type AccionDeLista = {
  clave: string | null;
  /** «J10», «PR03»: la chapa de la jornada. */
  jornada: string;
  rival: string;
  fila: FilaAbpCorte;
};

/** Cuántas se ven antes de «Ver todas» (10/11/2026, jueces: plegada, las primeras 6 y el resto a un toque). */
const A_LA_VISTA = 6;
/** Hasta aquí (un partido) salen todas, sin botón (16/11/2026). */
const MUESTRA_PARTIDO = 15;

/** «Saca Aguado · remata Mario»: sólo lo que la hoja tiene; cada nombre, a su ficha si la hay (16/11/2026). */
function quienes(f: FilaAbpCorte, fichaDe?: (nombre: string) => string | null, visibles = false): ReactNode[] {
  const nombre = (n: string) => {
    const href = fichaDe?.(n);
    /* 05/12/2026 (jueces): los nuestros, también a su seguimiento con el jugador ya elegido. */
    const seguimiento = href && href.startsWith("/individual?") ? `${href}&pestana=seguimiento` : null;
    return href ? (
      <>
      <Link
        href={href}
        className={
          visibles
            ? "font-semibold underline decoration-[#C8A96B]/60 underline-offset-2 hover:decoration-[#C8A96B]"
            : "font-semibold text-white/85 underline decoration-[#C8A96B]/55 underline-offset-2 hover:decoration-[#C8A96B]"
        }
        style={visibles ? { color: "var(--rmcf-gold-ink)" } : undefined}
        title={`La ficha de ${n}`}
      >
        {n}
      </Link>
      {seguimiento ? (
        /* 14/12/2026 (marketing): «(seguimiento)» en letra se leía como texto suelto; ahora un icono con su nombre (y el nombre, que va a la ficha, se ve como enlace). */
        <Link href={seguimiento} title={`El seguimiento de ${n}`} aria-label={`El seguimiento de ${n}`} className="ml-0.5 inline-flex align-middle text-white/45 hover:text-[#C8A96B]">
          <LineChart size={12} aria-hidden />
        </Link>
      ) : null}
      </>
    ) : (
      n
    );
  };
  const trozos: ReactNode[] = [];
  if (f.sacador) trozos.push(<span key="saca">Saca {nombre(f.sacador)}</span>);
  if (f.remate && f.rematador) trozos.push(<span key="remata">remata {nombre(f.rematador)}</span>);
  return trozos;
}

/** El envío solo («Bombeado»), sin la zona: la zona va en su columna (16/11/2026). */
function soloEnvio(f: FilaAbpCorte) {
  const envio = f.envio && !/no aplica/i.test(f.envio) ? f.envio.trim() : "";

  return envio ? `${envio.charAt(0).toLocaleUpperCase("es-ES")}${envio.slice(1).toLocaleLowerCase("es-ES")}` : "";
}

/** Dónde cae, en llano: «segundo palo», «en corto 2v1». */
function caidaDe(f: FilaAbpCorte) {
  const crudo = f.zonaCaida && !/no aplica|^fuera$/i.test(f.zonaCaida) ? f.zonaCaida : "";
  const zona = zonaLegible(crudo);

  if (zona) return /^\d+v\d+$/.test(zona) ? `en corto ${zona}` : zona;
  if (/^corto$/i.test(f.envio ?? "")) return "en corto";
  /* 17/11/2026 (jueces, ronda 20): la falta directa no «cae»: va a puerta. */
  return nombreDeAccion(f) === "Falta directa" || f.clase === "penalti" ? "directa a puerta" : "";
}

/** Acaba en gol o en remate: lo que se busca primero en la lista. */
const pesa = (final: string) => /^gol|marcamos$|penalti/.test(final) || /^remate|tiro directo/.test(final);

export function AccionesDelPartido({
  acciones,
  enlaces,
  fichaDe,
  enlacesVisibles = false,
  pizarra,
  videoPorMinuto,
}: {
  acciones: AccionDeLista[];
  enlaces: Map<string, EnlaceAccionAbp>;
  /** Dónde abre la ficha de un jugador citado (sacador, rematador); `null` si no la tiene. */
  fichaDe?: (nombre: string) => string | null;
  /** 20/11/2026 (ronda 7, ABP ofensivo): los nombres con ficha, en oro, para que se vea que abren. */
  enlacesVisibles?: boolean;
  /**
   * 27/11/2026 (jueces, ronda 10): en cada fila, a la pizarra ABP con el rival
   * ya elegido (`/abp-pizarra?rival=ID`, el ID de la hoja RIVALES). Sin ID, la
   * pizarra a secas.
   */
  pizarra?: { rival: string; texto: string };
  /**
   * 14/12/2026 (jueces, tercera vuelta, marketing y análisis): la acción sin
   * su corte, con el vídeo de Opta de ese minuto («Ver vídeo · 82′»), junto a
   * la pizarra. Opcional: quien no lo pasa, como siempre.
   */
  videoPorMinuto?: (a: AccionDeLista) => ReactNode;
}) {
  const [todas, setTodas] = useState(false);
  const [idPizarra, setIdPizarra] = useState("");
  const rivalPizarra = pizarra?.rival ?? "";
  useEffect(() => {
    if (!rivalPizarra) return;
    const ctrl = new AbortController();
    cargaJornadas(ctrl.signal)
      .then((lista) => setIdPizarra(buscaJornada(lista, { rival: rivalPizarra })?.id ?? ""))
      .catch(() => undefined);
    return () => ctrl.abort();
  }, [rivalPizarra]);
  /*
  | 05/12/2026 (jueces): la pizarra abre la diapositiva de ESA acción (córner o
  | falta, a favor o en contra), no la primera: `&diapositiva=<plantilla>`.
  */
  const hrefPizarra = (fila: FilaAbpCorte) => {
    if (!idPizarra) return "/abp-pizarra";
    const contra = fila.lado === "contra";
    const tipo = nombreDeAccion(fila);
    const plantilla =
      fila.clase === "corner"
        ? contra ? "corner-def" : "corner-of"
        : fila.clase === "penalti"
          ? contra ? "" : "directas"
          : tipo === "Falta directa"
            ? contra ? "falta-dir-def" : "directas"
            : contra ? "falta-lat-def" : "falta-lat-of";
    return `/abp-pizarra?rival=${encodeURIComponent(idPizarra)}${plantilla ? `&diapositiva=${plantilla}` : ""}`;
  };

  if (!acciones.length) return null;

  /*
  | 16/11/2026 (jueces): el post de ABP lleva TODAS las acciones del partido:
  | con las 7 de una jornada, «Ver las 7» escondía justo el gol encajado del
  | 86′. Hasta MUESTRA_PARTIDO salen todas; con más (varias jornadas), se
  | pliega, pero lo que acaba en gol o remate va arriba y nunca queda oculto.
  */
  const plegable = acciones.length > MUESTRA_PARTIDO;
  const ordenadas = plegable ? [...acciones.filter((a) => pesa(desenlace(a.fila))), ...acciones.filter((a) => !pesa(desenlace(a.fila)))] : acciones;
  const vistas = todas || !plegable ? ordenadas : ordenadas.slice(0, Math.max(A_LA_VISTA, ordenadas.filter((a) => pesa(desenlace(a.fila))).length));
  const conVideo = acciones.filter((a) => a.clave && enlaces.has(a.clave)).length;
  /* 17/11/2026 (jueces, ronda 20): de qué fuente es el vídeo; el de Opta no se llama «de Hudl». */
  const conHudl = acciones.filter((a) => a.clave && enlaces.get(a.clave)?.hudl).length;
  const conOpta = acciones.filter((a) => a.clave && !enlaces.get(a.clave)?.hudl && enlaces.get(a.clave)?.opta).length;
  const fuenteVideo = conHudl && conOpta ? "de Hudl (o de Opta, en las que aún no están etiquetadas)" : conOpta ? "de Opta" : "de Hudl";
  /* Sin una sola zona de caída, la columna «Cae en» no sale. */
  const hayCaida = acciones.some((a) => caidaDe(a.fila));
  const columnas = hayCaida ? "md:grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,9rem)_minmax(0,11rem)]" : "md:grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,11rem)]";
  const variosPartidos = new Set(acciones.map((a) => a.jornada)).size > 1;
  const finales = acciones.map((a) => desenlace(a.fila));
  /* El glosario, sólo de lo que sale en la lista (16/11/2026, jueces). */
  const glosario = [
    finales.some((f) => / forzado/.test(f)) ? "remate forzado: se remata con oposición encima o sin perfilarse" : "",
    finales.some((f) => / limpio/.test(f)) ? "remate limpio: remata sin oposición directa" : "",
    finales.some((f) => /rechace/.test(f)) ? "rechace nuestro o suyo: quién se queda el segundo balón tras el despeje" : "",
  ]
    .filter(Boolean)
    .map((t, i) => (i === 0 ? t.charAt(0).toUpperCase() + t.slice(1) : t))
    .join(" · ");

  /*
  | 27/11/2026 (jueces, ronda 11): un resumen de una línea encima de la lista
  | de un partido («3 de 5 con remate · 0 goles»), para leerla sin recorrerla.
  */
  /* 27/12/2026 (jueces, fútbol): la misma regla que la pantalla (`acabaEnRemate`): «4 de 7 con remate» y «Remates concedidos 3» no cuadraban. */
  const conRemate = acciones.filter((a) => acabaEnRemate(a.fila)).length;
  /* El gol del que saca; en la hoja de en contra, nuestro gol a la contra no es un gol encajado. */
  const goles = acciones.filter((a) => esGolDeLaAccion(a.fila)).length;
  const resumen = !variosPartidos && acciones.length >= 2 ? `${conRemate} de ${acciones.length} con remate · ${goles} ${goles === 1 ? "gol" : "goles"}` : "";

  return (
    <div className="space-y-3">
      {resumen ? <p className="text-[14px] font-semibold text-white/90">{resumen}</p> : null}
      {conVideo > 0 && (
        <p className="text-xs leading-relaxed text-white/50">
          {conVideo === acciones.length ? "Cada acción" : `${conVideo} de ${acciones.length} acciones`} con su corte del vídeo {fuenteVideo}
          {conHudl ? " y el minuto para abrir el partido en Hudl" : ""}.
        </p>
      )}

      {/* 03/12/2026 (el analista): todas seguidas, en el orden de la lista (por minuto), cada una con su rótulo y desenlace. */}
      <ReproductorSeguido
        cortes={acciones.flatMap((a) => {
          const v = a.clave ? enlaces.get(a.clave)?.video : undefined;
          if (!v) return [];
          const final = desenlace(a.fila);
          return [
            {
              video: v,
              titulo: `${variosPartidos ? `${a.jornada} · ` : ""}${a.fila.minuto}′ ${nombreDeAccion(a.fila)}`,
              detalle: final,
              tono: final === "gol en contra" ? "text-rose-400" : final === "gol" || /marcamos$/.test(final) ? "text-emerald-400" : undefined,
            },
          ];
        })}
      />

      {/*
      | 16/11/2026 (jueces): zona de caída y desenlace en columnas fijas (antes
      | iban en el texto de la fila), para leer la lista de arriba abajo. En el
      | móvil cada acción se apila con su rótulo.
      */}
      <div className="rounded-xl border border-white/10">
        <div className={`hidden ${columnas} gap-4 border-b border-white/10 px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45 md:grid`}>
          <span>Minuto</span>
          <span>Acción</span>
          {hayCaida ? <span>Cae en</span> : null}
          <span>Desenlace</span>
        </div>
        <ol className="divide-y divide-white/[0.06]">
          {vistas.map((a, i) => {
            const enlace = a.clave ? enlaces.get(a.clave) : undefined;
            const final = desenlace(a.fila);
            /* 17/12/2026 (estilo visual común, jueces): el desenlace en Pastilla (punto de color, texto en tinta), no texto rojo sobre rosa. */
            const colorFinal = final === "gol en contra" ? ESTADO.mal : final === "gol" || /marcamos$/.test(final) ? ESTADO.bien : ESTADO.neutro;
            /* 10/11/2026 (jueces): el gol en contra, en una fila destacada y no sólo en rojo. */
            const destacada = final === "gol en contra";
            const trozosDetalle: ReactNode[] = [soloEnvio(a.fila), ...quienes(a.fila, fichaDe, enlacesVisibles)].filter(Boolean);
            const detalle = trozosDetalle.length
              ? trozosDetalle.map((t, k) => (
                  <span key={k}>
                    {k ? " · " : ""}
                    {t}
                  </span>
                ))
              : null;
            const caida = caidaDe(a.fila);

            return (
              <li
                key={a.clave ?? `${a.jornada}-${i}`}
                className={`grid min-w-0 grid-cols-1 gap-1.5 px-3 py-3 ${columnas} md:items-start md:gap-4 ${destacada ? "border-l-4" : ""}`}
                style={destacada ? { borderLeftColor: ESTADO.mal } : undefined}
              >
                <div className="flex items-baseline gap-2">
                  {variosPartidos && <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[11px] font-medium text-white/60">{a.jornada}</span>}
                  <span className="font-mono tabular-nums text-sm font-semibold text-white">{a.fila.minuto}&apos;</span>
                </div>

                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-medium text-white/90">
                    {nombreDeAccion(a.fila)}
                    {variosPartidos && a.rival ? <span className="font-normal text-white/45"> · {a.rival}</span> : null}
                  </p>
                  {detalle && <p className="text-[13px] text-white/60">{detalle}</p>}
                  {enlace || pizarra || videoPorMinuto ? (
                    <div className="flex min-w-0 flex-wrap items-start gap-1.5">
                      {enlace && <VerAccion video={enlace.video} hudl={enlace.hudl} opta={enlace.opta} que="la acción" compacto />}
                      {!enlace?.video && videoPorMinuto ? videoPorMinuto(a) : null}
                      {pizarra ? (
                        <Link
                          href={hrefPizarra(a.fila)}
                          title={`${pizarra.texto}${pizarra.rival ? ` · ${pizarra.rival}` : ""}`}
                          aria-label={pizarra.texto}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-white/75 transition hover:bg-white/[0.06] hover:text-white"
                        >
                          {/* 17/12/2026 (estilo visual común): acción repetida en cada fila → icono con su nombre en el title. */}
                          <Presentation size={14} className="text-[#C8A96B]" aria-hidden />
                        </Link>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {caida ? (
                  <p className="text-[13px] text-white/75">
                    <span className="text-white/45 md:hidden">Cae en </span>
                    {caida}
                  </p>
                ) : hayCaida ? (
                  <span className="hidden md:block" aria-hidden />
                ) : null}

                <p className="text-[13px] font-medium">
                  <span className="font-normal text-white/45 md:hidden">Desenlace: </span>
                  <Pastilla color={colorFinal} fuerte={destacada}>{final}</Pastilla>
                </p>
              </li>
            );
          })}
        </ol>
      </div>

      {/* 17/12/2026 (estilo visual común): el glosario, al ⓘ. */}
      {glosario ? (
        <p className="flex items-center gap-1 text-[12px] text-white/55">
          Glosario de la lista
          <InfoTip etiqueta="Glosario de la lista de acciones">{glosario}.</InfoTip>
        </p>
      ) : null}

      {plegable && (todas || vistas.length < acciones.length) ? (
        <button type="button" onClick={() => setTodas((x) => !x)} className="text-xs text-[#C8A96B] underline-offset-2 hover:underline">
          {todas ? "Ver menos" : `Ver las ${acciones.length}`}
        </button>
      ) : null}
    </div>
  );
}
