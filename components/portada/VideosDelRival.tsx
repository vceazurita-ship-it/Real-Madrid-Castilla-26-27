"use client";

/**
 * EL RIVAL EN VÍDEO, A UN TOQUE DESDE LA PORTADA (16/11/2026, petición del
 * analista). En la fila «Del rival» de la tarjeta del próximo partido:
 *
 * - «▶ Sus goles en vídeo»: los goles que marca, de seguido o uno a uno
 *   (`GolesDelRivalEnVideo`, en un modal; Opta no se pide hasta abrirlo).
 * - «▶ Cómo le marcan»: lo mismo con los que encaja, que es por dónde
 *   hacerle daño.
 * - «Su último partido»: el resumen oficial de la RFEF de su último partido
 *   de liga, en YouTube (`/api/rivals/resumenes`, cacheado en el servidor).
 *
 * El pop-up es `ModalGolesEnVideo` (components/rivals/BotonGolesEnVideo.tsx),
 * el mismo que abre «Sus goles en vídeo» en el resto de la app (18/11/2026).
 * En la tira de accesos, al final, «Cómo son sus goles ›» lleva aparte a
 * Análisis de goles.
 *
 * Lo que no tiene dato no sale: sin resumen no hay enlace, y si Opta no tiene
 * goles del equipo, los dos botones se van.
 */

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Clapperboard, Play } from "lucide-react";

import { EnlaceComoSonSusGoles, ModalGolesEnVideo } from "@/components/rivals/BotonGolesEnVideo";
import type { LadoGoles, Tipo } from "@/components/rivals/GolesDelRivalEnVideo";
import { alRenovarResumenes, cargaResumenesRfef, mismoEquipo, urlResumen } from "@/lib/rivals/resumen-de-partido";
import type { ResumenRfef } from "@/lib/rivals/resumenes-rfef";
import { trackModuleVisit } from "@/lib/module-usage";

/* Mismo canto y sombra que los demás accesos de la portada (`.portada-viva`), en oro: es lo del rival en vídeo. */
const CHIP =
  "portada-viva group flex min-h-[52px] min-w-0 items-center gap-2.5 rounded-2xl border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-3 py-2 text-left text-[13.5px] font-semibold leading-tight text-[#C8A96B] hover:bg-[#C8A96B]/20";

/* El rótulo y lo que enseña, en la misma línea si cabe (y si no, debajo, entero: nunca cortado). */
const TEXTO_CHIP = "flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2";
const SUB_CHIP = "block text-[12px] font-medium opacity-80";

/* Chip suelto para la tira de accesos del área rival (AccesosDelRival). */
const CHIP_TIRA =
  "inline-flex min-h-9 min-w-0 shrink-0 items-center whitespace-nowrap justify-center rounded-full border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-3 py-1 text-center text-[13px] font-semibold leading-tight text-[#C8A96B] transition-colors hover:border-[#C8A96B]/70 hover:bg-[#C8A96B]/20 sm:min-h-0";

/** El botón de reproducir, en su círculo de oro. */
function Icono() {
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-transform group-hover:scale-110" style={{ background: "#D8B45A", color: "#0B0F14" }} aria-hidden>
      <Play className="ml-0.5 h-3.5 w-3.5" fill="currentColor" />
    </span>
  );
}

export function VideosDelRival({
  rival,
  etiqueta = "Próximo rival · vídeo",
  tipo = "todos",
  apilado = false,
  ultimoJugado = null,
}: {
  rival: string;
  /**
   * 14/12/2026 (fútbol): su último partido jugado (BeSoccer). Si el último con
   * resumen de la RFEF no es ése, el botón no dice «Su último partido».
   */
  ultimoJugado?: { rival: string; marcador?: string | null } | null;
  /** En la tarjeta estrecha del rival (portada): un vídeo por fila en todos los tamaños. */
  apilado?: boolean;
  /** Fuera de la portada (tira de accesos del área rival, 16/11/2026) el rival no tiene por qué ser el próximo. */
  etiqueta?: string;
  /** «abp»: desde ABP del rival, los goles a balón parado. */
  tipo?: Tipo;
}) {
  const [abierto, setAbierto] = useState<LadoGoles | null>(null);
  /* De qué rival se supo que no hay goles (17/11/2026): al cambiar de rival vuelven a salir sus botones. */
  const [sinGolesDe, setSinGolesDe] = useState<string | null>(null);
  const sinGoles = sinGolesDe === rival;
  const [resumenes, setResumenes] = useState<ResumenRfef[]>([]);
  /* 17/11/2026 (ronda 21, fútbol): hasta que llega la lista, el hueco de «Su último partido» se guarda; así el móvil y el escritorio enseñan lo mismo. */
  const [conResumenes, setConResumenes] = useState(false);

  useEffect(() => {
    let cancelado = false;

    cargaResumenesRfef().then((lista) => {
      if (cancelado) return;
      setResumenes(lista);
      setConResumenes(true);
    });
    /* 27/12/2026 (fútbol y marketing): si la copia del aparato era vieja, se repinta al llegar la nueva. */
    const quita = alRenovarResumenes((lista) => {
      if (!cancelado) setResumenes(lista);
    });

    return () => {
      cancelado = true;
      quita();
    };
  }, []);

  /* Su último partido de liga con resumen: la temporada más reciente y, dentro, la jornada más alta. */
  const ultimo = useMemo(() => {
    const suyos = resumenes.filter((r) => mismoEquipo(r.local, rival) || mismoEquipo(r.visitante, rival));

    return suyos.sort((a, b) => b.temporada - a.temporada || b.jornada - a.jornada)[0] ?? null;
  }, [resumenes, rival]);

  /* El contrario en ese resumen y si es de verdad su último partido jugado. */
  const contrario = ultimo ? (mismoEquipo(ultimo.local, rival) ? ultimo.visitante : ultimo.local) : "";
  const noEsElUltimo = Boolean(ultimo && ultimoJugado?.rival && !mismoEquipo(contrario, ultimoJugado.rival));
  const rotuloUltimo = noEsElUltimo ? "Último con vídeo" : "Su último partido";

  /* 27/12/2026 (fútbol): si el resumen guardado no es el de su último jugado, se vuelve a pedir la lista saltándose la copia (una vez por pestaña). */
  useEffect(() => {
    if (!noEsElUltimo) return;
    let cancelado = false;
    cargaResumenesRfef({ forzar: true }).then((lista) => {
      if (!cancelado && lista.length) setResumenes(lista);
    });
    return () => {
      cancelado = true;
    };
  }, [noEsElUltimo]);
  /*
  | 17/12/2026 (estilo visual común, fútbol: «dice “2-0 con CF Rayo
  | Majadahonda” y perdió 0-2»): el resultado, leído desde el rival y con su
  | verbo: «perdió 0-2 en CF Rayo Majadahonda» / «ganó 2-0 ante …».
  */
  const resultadoUltimo = (() => {
    if (!ultimo) return "";
    const enCasa = mismoEquipo(ultimo.local, rival);
    const suyos = Number(enCasa ? ultimo.golesLocal : ultimo.golesVisitante);
    const ajenos = Number(enCasa ? ultimo.golesVisitante : ultimo.golesLocal);
    if (!Number.isFinite(suyos) || !Number.isFinite(ajenos)) return `${ultimo.golesLocal}-${ultimo.golesVisitante} con ${contrario}`;
    const verbo = suyos > ajenos ? "ganó" : suyos < ajenos ? "perdió" : "empató";
    return `${verbo} ${suyos}-${ajenos} ${enCasa ? "ante" : "en"} ${contrario}`;
  })();

  const cierra = useCallback(() => setAbierto(null), []);
  const alVacio = useCallback(() => {
    setSinGolesDe(rival);
    setAbierto(null);
  }, [rival]);

  const abre = (lado: LadoGoles) => {
    trackModuleVisit("/analisis-goles");
    setAbierto(lado);
  };

  const hayAlgo = !sinGoles || Boolean(ultimo);
  /* En la portada, bloque propio con rótulo; en la tira de accesos del área rival, chips sueltos. */
  const enPortada = etiqueta === "Próximo rival · vídeo";

  return (
    <>
      {enPortada ? (
        <>
      {/* 16/11/2026 (rediseño): bloque propio con rótulo, tres botones con el icono de reproducir y lo que enseña cada uno debajo. */}
      {hayAlgo && (
        <div className="min-w-0">
          <p className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.18em] text-white/60">
            <Clapperboard className="h-3.5 w-3.5" style={{ color: "var(--rmcf-gold-ink)" }} aria-hidden />
            {rival} en vídeo
          </p>
          {/*
            17/11/2026 (ronda 21, los tres jueces): una fila por vídeo, a todo
            lo ancho, con lo que enseña al lado (no debajo): en la tarjeta del
            rival (440 px en escritorio, 390 en el móvil) tres columnas cortaban
            «Cómo le marcan · por dónde dañarle».
          */}
          <div className={apilado ? "grid gap-1.5" : "grid grid-cols-1 gap-1.5 sm:grid-cols-3"}>
            {!sinGoles && (
              <>
                <button type="button" className={CHIP} onClick={() => abre("favor")} title={`Los goles de ${rival}, de seguido o uno a uno`}>
                  <Icono />
                  <span className={TEXTO_CHIP}>
                    <span className="block">{tipo === "abp" ? "Sus goles a balón parado" : "Sus goles"}</span>
                    <span className={SUB_CHIP}>lo que marca</span>
                  </span>
                </button>
                <button type="button" className={CHIP} onClick={() => abre("contra")} title={`Los goles que le han marcado a ${rival}: por dónde hacerle daño`}>
                  <Icono />
                  <span className={TEXTO_CHIP}>
                    <span className="block">{tipo === "abp" ? "Cómo le marcan a balón parado" : "Cómo le marcan"}</span>
                    <span className={SUB_CHIP}>por dónde dañarle</span>
                  </span>
                </button>
              </>
            )}
            {ultimo ? (
              <a
                href={urlResumen(ultimo)}
                target="_blank"
                rel="noreferrer"
                className={CHIP}
                title={`Resumen de la RFEF · J${ultimo.jornada}: ${ultimo.local} ${ultimo.golesLocal}-${ultimo.golesVisitante} ${ultimo.visitante}${noEsElUltimo ? ` · su último jugado, con ${ultimoJugado?.rival}, aún no tiene resumen` : ""}`}
              >
                <Icono />
                <span className={TEXTO_CHIP}>
                  <span className="block">{rotuloUltimo}</span>
                  <span className={`${SUB_CHIP} tabular-nums`}>
                    J{ultimo.jornada} · {resultadoUltimo}
                  </span>
                </span>
              </a>
            ) : !conResumenes ? (
              <span aria-hidden className="block min-h-[52px] animate-pulse rounded-2xl border border-[#C8A96B]/20 bg-[#C8A96B]/[0.06]" />
            ) : null}
            {/* 20/11/2026 (ronda 4, fútbol): su balón parado, con el rival ya elegido en ABP del rival. */}
            {tipo !== "abp" ? (
              <Link
                href={`/scout-rival-abp?equipo=${encodeURIComponent(rival)}`}
                onClick={() => trackModuleVisit("/scout-rival-abp")}
                className={CHIP}
                title={`El balón parado de ${rival}, con sus acciones en vídeo`}
              >
                <Icono />
                <span className={TEXTO_CHIP}>
                  <span className="block">Su balón parado</span>
                  <span className={SUB_CHIP}>córners y faltas</span>
                </span>
              </Link>
            ) : null}
          </div>
        </div>
      )}
        </>
      ) : (
        <>
      {!sinGoles && (
        <>
          <button type="button" className={CHIP_TIRA} onClick={() => abre("favor")} title={`Los goles de ${rival}, de seguido o uno a uno`}>
            {tipo === "abp" ? "▶ Sus goles a balón parado" : "▶ Sus goles en vídeo"}
          </button>
          <button type="button" className={CHIP_TIRA} onClick={() => abre("contra")} title={`Los goles que le han marcado a ${rival}: por dónde hacerle daño`}>
            {tipo === "abp" ? "▶ Cómo le marcan a balón parado" : "▶ Cómo le marcan"}
          </button>
        </>
      )}
      {ultimo && (
        <a
          href={urlResumen(ultimo)}
          target="_blank"
          rel="noreferrer"
          className={CHIP_TIRA}
          title={`Resumen de la RFEF · J${ultimo.jornada}: ${ultimo.local} ${ultimo.golesLocal}-${ultimo.golesVisitante} ${ultimo.visitante}`}
        >
          ▶ {rotuloUltimo}
        </a>
      )}
      {/* 18/11/2026: la ida a Análisis de goles, aparte y secundaria (los vídeos se ven en el pop-up). */}
      {!sinGoles && <EnlaceComoSonSusGoles equipo={rival} />}
        </>
      )}

      {abierto && <ModalGolesEnVideo equipo={rival} lado={abierto} tipo={tipo} etiqueta={etiqueta} alCerrar={cierra} alVacio={alVacio} />}
    </>
  );
}
