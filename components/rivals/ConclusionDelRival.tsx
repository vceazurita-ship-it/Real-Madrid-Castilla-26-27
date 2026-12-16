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

export type ClaveDelRival = {
  /** «Cómo llega», «Su arma», «Dónde hacerle daño». */
  rotulo: string;
  /** La frase con su cifra. */
  texto: string;
  /** De dónde sale la cifra («BeSoccer», «Opta, temporada»…), en pequeño. */
  fuente?: string;
  /** «#como-llega»: baja al bloque que la cuenta entera. */
  ancla?: string;
  color: string;
};

const CHIP =
  "inline-flex min-h-9 shrink-0 items-center whitespace-nowrap rounded-full border border-white/15 bg-white/[0.03] px-3 py-1 text-[13px] font-medium text-white/80 transition hover:border-[#C8A96B] hover:text-white sm:min-h-0";
const CHIP_VIDEO =
  "inline-flex min-h-9 shrink-0 items-center whitespace-nowrap rounded-full border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-3 py-1 text-[13px] font-semibold text-[#C8A96B] transition-colors hover:border-[#C8A96B]/70 hover:bg-[#C8A96B]/20 sm:min-h-0";

export function ConclusionDelRival({
  equipo,
  rivalId = "",
  jornada,
  claves,
  className = "",
}: {
  equipo: string;
  rivalId?: string;
  /** «J17»: la del próximo partido contra él, si la hay. */
  jornada?: string;
  claves: ClaveDelRival[];
  className?: string;
}) {
  if (!equipo) return null;

  const llaves = { equipo, id: rivalId };
  const enlaces = [
    { ruta: "/scout-rival-abp", texto: "Su balón parado", title: `El balón parado de ${equipo}, a favor y en contra` },
    { ruta: "/match-preparation", texto: `Plan de partido${jornada ? ` ${jornada}` : ""}`, title: `El plan contra ${equipo}` },
    { ruta: "/duelos", texto: "Duelos", title: `Nuestro once contra el de ${equipo}, puesto a puesto` },
  ];

  return (
    <section aria-label={`${equipo} en una línea`} className={`min-w-0 rounded-2xl border border-[#C8A96B]/30 bg-[#C8A96B]/[0.05] px-4 py-3 ${className}`}>
      {claves.length > 0 && (
        <p className="text-[15px] leading-snug text-white sm:text-base">
          {claves.map((c, i) => (
            <span key={c.rotulo}>
              {i > 0 ? <span className="text-white/35"> · </span> : null}
              <b className="font-semibold" style={{ color: c.color }}>
                {c.rotulo}:
              </b>{" "}
              {c.ancla ? (
                <a href={c.ancla} className="underline decoration-white/20 underline-offset-2 hover:decoration-[#C8A96B]">
                  {c.texto}
                </a>
              ) : (
                c.texto
              )}
              {c.fuente ? <span className="text-[12px] text-white/55"> ({c.fuente})</span> : null}
            </span>
          ))}
        </p>
      )}
      <nav aria-label={`A un toque, con ${equipo} ya puesto`} data-export-hide className={`flex min-w-0 flex-wrap items-center gap-1.5 ${claves.length > 0 ? "mt-2" : ""}`}>
        <BotonGolesEnVideo equipo={equipo} lado="favor" etiqueta={`${equipo} · vídeo`} className={CHIP_VIDEO} title={`Los goles de ${equipo}, de seguido o uno a uno`}>
          ▶ Sus goles en vídeo
        </BotonGolesEnVideo>
        {enlaces.map((e) => (
          <Link key={e.ruta} href={conRivalEnUrl(e.ruta, llaves)} title={e.title} onClick={() => trackModuleVisit(e.ruta)} className={CHIP}>
            {e.texto} ›
          </Link>
        ))}
      </nav>
    </section>
  );
}

export default ConclusionDelRival;
