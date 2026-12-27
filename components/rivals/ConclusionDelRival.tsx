"use client";

/*
|--------------------------------------------------------------------------
| EL RIVAL EN UNA LÍNEA (16/12/2026, jueces de fútbol, análisis y marketing)
|--------------------------------------------------------------------------
|
| «La pantalla es larguísima»: arriba, antes del campograma, las tres claves
| del rival en una línea —cómo llega, su arma y dónde hacerle daño—, cada una
| con la cifra que la sostiene, y a un toque, con el rival ya puesto, sus
| goles en vídeo, su balón parado, el plan de partido y Duelos.
|
| Las frases se arman en la pantalla con los mismos datos de los bloques de
| abajo («Cómo llega», «Dónde nos hacen daño», «Lo que le hace distinto» y «El
| once de un vistazo»), así que no pueden decir otra cosa. Lo que no tiene
| dato no sale (ni la clave ni su enlace).
*/

import Link from "next/link";

import { BotonGolesEnVideo } from "@/components/rivals/BotonGolesEnVideo";
import { conRivalEnUrl } from "@/lib/rivals/rival-en-curso";
import { trackModuleVisit } from "@/lib/module-usage";
import { Delta, Desplegable, ESTADO, Heroe, InfoTip, Pastilla, type PuntoMini } from "@/components/ui/kit";

export type ClaveDelRival = {
  /** «Cómo llega», «Su arma», «Dónde hacerle daño». */
  rotulo: string;
  /** La frase con su cifra. */
  texto: string;
  /** 27/12/2026: la frase corta que va a la vista en la tarjeta sin cifra (la entera, `texto`, al ⓘ). */
  frase?: string;
  /** Lo pequeño de debajo de `frase` (percentil, base). */
  fraseDetalle?: string;
  /** De dónde sale la cifra («BeSoccer», «Opta, temporada»…), en pequeño. */
  fuente?: string;
  /** «#como-llega»: baja al bloque que la cuenta entera. */
  ancla?: string;
  color: string;
  /*
  | 17/12/2026 (estilo visual común, jueces): cada clave en su tarjeta con la
  | cifra grande (`Heroe`). Opcionales: sin cifra, la frase va en la tarjeta.
  */
  /** La cifra protagonista («12.º», «16,1»). */
  cifra?: string;
  /** Lo que acompaña a la cifra («21 pts», «centros por partido»). */
  unidad?: string;
  /** Una línea corta debajo («mediana del grupo 14,9»). */
  pie?: string;
  /** Su serie (los últimos resultados…), para el micrográfico. */
  serie?: PuntoMini[];
  /** 27/12/2026 (análisis y marketing): sus últimos resultados, en pastillas V/E/D con color y marcador (en vez de barras grises). */
  forma?: { resultado: "G" | "E" | "P"; marcador: string; rival: string; enCasa: boolean; fecha: string }[];
  /** % frente a la mediana, para el `Delta`. */
  frenteMediana?: number | null;
  /** Si más es mejor PARA ÉL (colorea el Delta) o neutro. */
  sentido?: "mas" | "menos" | null;
};

export const CHIP_VIDEO =
  "inline-flex min-h-9 shrink-0 items-center whitespace-nowrap rounded-full border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-3 py-1 text-[13px] font-semibold text-[#C8A96B] transition-colors hover:border-[#C8A96B]/70 hover:bg-[#C8A96B]/20 sm:min-h-0";

export function ConclusionDelRival({
  equipo,
  rivalId = "",
  jornada,
  claves,
  className = "",
  sinAcciones = false,
}: {
  equipo: string;
  rivalId?: string;
  /** «J17»: la del próximo partido contra él, si la hay. */
  jornada?: string;
  claves: ClaveDelRival[];
  className?: string;
  /** 27/12/2026 (fútbol y marketing): sin su fila «Sus goles en vídeo · Ir a», cuando la pantalla ya la lleva arriba. */
  sinAcciones?: boolean;
}) {
  if (!equipo) return null;

  const llaves = { equipo, id: rivalId };
  const enlaces = [
    { ruta: "/scout-rival-abp", texto: "Su balón parado", title: `El balón parado de ${equipo}, a favor y en contra` },
    { ruta: "/match-preparation", texto: `Plan de partido${jornada ? ` ${jornada}` : ""}`, title: `El plan contra ${equipo}` },
    { ruta: "/duelos", texto: "Duelos", title: `Nuestro once contra el de ${equipo}, puesto a puesto` },
  ];

  return (
    <section aria-label={`${equipo} en una línea`} className={`min-w-0 ${className}`}>
      {claves.length > 0 && (
        <div className={`grid min-w-0 grid-cols-1 gap-2 ${claves.length >= 3 ? "sm:grid-cols-3" : claves.length === 2 ? "sm:grid-cols-2" : ""}`}>
          {claves.map((c) => {
            const info = (
              <>
                {c.rotulo}: {c.texto}
                {c.fuente ? ` (${c.fuente})` : ""}.
                {c.forma?.length ? (
                  <span className="mt-1 block">
                    Del más reciente al más antiguo (su marcador primero): {c.forma.map((r) => `${r.fecha} ${r.resultado === "G" ? "V" : r.resultado === "E" ? "E" : "D"} ${r.marcador} ${r.enCasa ? "ante" : "en"} ${r.rival}`).join(" · ")}.
                  </span>
                ) : null}
              </>
            );
            const enlace = c.ancla ? (
              <a href={c.ancla} className="text-[11px] font-semibold text-white/55 hover:text-[#C8A96B] hover:underline">
                Ver ↓
              </a>
            ) : null;

            return c.cifra ? (
              <div key={c.rotulo} className="relative min-w-0">
                <Heroe
                  etiqueta={c.rotulo}
                  valor={c.cifra}
                  unidad={c.unidad}
                  serie={c.serie}
                  info={info}
                  delta={c.frenteMediana != null ? <Delta pct={c.frenteMediana} sentido={c.sentido ?? null} sufijo=" vs mediana" /> : undefined}
                  pie={
                    c.forma?.length ? (
                      <span className="flex min-w-0 flex-col gap-1">
                        <span className="flex min-w-0 flex-wrap gap-1" aria-label="Sus últimos resultados, del más reciente al más antiguo">
                          {c.forma.map((r, i) => (
                            <Pastilla
                              key={`${r.fecha}-${i}`}
                              color={r.resultado === "G" ? ESTADO.bien : r.resultado === "E" ? ESTADO.neutro : ESTADO.mal}
                              titulo={`${r.fecha} · ${r.resultado === "G" ? "ganó" : r.resultado === "E" ? "empató" : "perdió"} ${r.marcador} ${r.enCasa ? "en casa ante" : "en el campo de"} ${r.rival}`}
                            >
                              {r.resultado === "G" ? "V" : r.resultado === "E" ? "E" : "D"} {r.marcador}
                            </Pastilla>
                          ))}
                        </span>
                        {c.pie && <span>{c.pie}</span>}
                      </span>
                    ) : (
                      c.pie
                    )
                  }
                />
                {enlace && <span className="absolute right-3 top-3">{enlace}</span>}
              </div>
            ) : (
              /* Sin cifra (dónde hacerle daño): la frase, en dos líneas como mucho; entera, al ⓘ. */
              <div key={c.rotulo} className="relative flex min-w-0 flex-col gap-1.5 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-4">
                <div className="flex items-center gap-1">
                  <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: c.color }} aria-hidden />
                  <span className="truncate font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">{c.rotulo}</span>
                  <InfoTip etiqueta={`Cómo se lee: ${c.rotulo}`}>{info}</InfoTip>
                  {enlace && <span className="ml-auto">{enlace}</span>}
                </div>
                <p className="line-clamp-3 text-base font-semibold leading-snug text-white">{(c.frase ?? c.texto).charAt(0).toUpperCase() + (c.frase ?? c.texto).slice(1)}</p>
                {c.fraseDetalle && <p className="text-[12px] leading-snug text-white/60">{c.fraseDetalle}</p>}
              </div>
            );
          })}
        </div>
      )}
      {/* 17/12/2026 (2.ª vuelta, marketing): la fila de cuatro botones, a un vídeo y un «Ir a ▾» (las tres pantallas dentro). */}
      {!sinAcciones && <nav aria-label={`A un toque, con ${equipo} ya puesto`} data-export-hide className={`flex min-w-0 flex-wrap items-center gap-1.5 ${claves.length > 0 ? "mt-2" : ""}`}>
        <BotonGolesEnVideo equipo={equipo} lado="favor" etiqueta={`${equipo} · vídeo`} className={CHIP_VIDEO} title={`Los goles de ${equipo}, de seguido o uno a uno`}>
          ▶ Sus goles en vídeo
        </BotonGolesEnVideo>
        <Desplegable
          boton={
            <span className="inline-flex items-center gap-1 px-1 text-[13px] font-medium">
              Ir a <span aria-hidden>▾</span>
            </span>
          }
          etiqueta={`Ir a otra pantalla de ${equipo}`}
          ancho={240}
          lado="izquierda"
        >
          {(cierra) =>
            enlaces.map((e) => (
              <Link
                key={e.ruta}
                href={conRivalEnUrl(e.ruta, llaves)}
                title={e.title}
                role="menuitem"
                onClick={() => {
                  trackModuleVisit(e.ruta);
                  cierra();
                }}
                className="block rounded-lg px-2.5 py-2 text-[13px] text-white/85 hover:bg-white/[0.06] hover:text-white"
              >
                {e.texto} ›
              </Link>
            ))
          }
        </Desplegable>
      </nav>}
    </section>
  );
}

export default ConclusionDelRival;
