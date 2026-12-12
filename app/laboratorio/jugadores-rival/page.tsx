"use client";

/**
 * VÍDEO DE LOS JUGADORES RIVALES POR SUS FORTALEZAS (24/11/2026) · sólo administrador.
 *
 * Petición del analista: los cortes de Opta de cada jugador del rival, según
 * sus fortalezas, como mucho 2 minutos y de sus últimos partidos, «en una
 * sección que sólo vea yo». Lo monta la noche del lunes scripts/opta-clips-jugador.mjs
 * (el rival de la próxima jornada); aquí se ve:
 * - el rival (pestañas, el próximo primero) y sus últimos partidos;
 * - una tarjeta por jugador: puesto, minutos, sus fortalezas como barra de
 *   percentil contra su línea en la categoría, el vídeo y la lista de cortes
 *   (pinchar uno salta a ese momento del vídeo);
 * - los RASGOS DE SU PUESTO (25/11/2026, «no solo de sus mayores fortalezas
 *   sino también de cosas específicas de posición»): hacia dónde regatea,
 *   desde dónde centra, cómo remata, qué hace tras robo, si arriesga en su
 *   campo… con sus cifras; y el vídeo por capítulos (pastillas que saltan);
 * - debajo, los que no tienen vídeo y por qué.
 *
 * EDITAR, MARCAR Y SUBIR (29/11/2026, el analista: «las lupas no señalan al
 * jugador correcto… prefiero que me pidas que yo te lo indique»; «que cada clip
 * pueda quitarse o añadirse, acortarse o alargarse»; «que se pueda pedir algún
 * clip más»; «que lo pueda subir directamente a nuestro canal de YouTube»):
 * - «Editar clips» abre el editor (components/laboratorio/EditorClips.tsx):
 *   quitar, poner, reordenar, segundos antes y después, marcar al jugador en
 *   el fotograma de cada clip y «Pedir más clips». «Volver a montar» deja el
 *   encargo `clips-video` al ordenador del club (tope de 2 minutos).
 * - «Subir a YouTube» (components/laboratorio/SubirYoutubeRival.tsx): a la
 *   lista del rival, con el título «Equipo - dorsal Nombre» y el enlace en su
 *   ficha de Plantillas rivales.
 *
 * VERSIÓN 2, EL VÍDEO QUE EL ANALISTA DEJA EN HUDL (09/12/2026, «quiero poder
 * dejar un vídeo en Hudl individual de algunos jugadores rivales y que los
 * añadas como versión 2»): un vídeo suelto de la biblioteca de Hudl titulado
 * «RIVAL - JUGADOR» (o parecido: guion bajo, sin espacios, con «v2»), de 20
 * minutos o menos. Lo baja scripts/hudl-clips-rival.mjs (cada noche y con
 * «Pedir a Hudl») a `privado/hudl-jugador/`; aquí la tarjeta del jugador
 * lleva «Versión 1 · Opta» y «Versión 2 · Hudl» (la 2, por defecto). Si el
 * nombre no casa con nadie del rival, o el rival no tiene versión 1, sale su
 * tarjeta sola. Jugado el partido contra ese rival, se borra de B2.
 *
 * LISTAS DE HUDL (11/12/2026, el analista: «que sea una subsección de Clips
 * rival y que tenga exactamente la misma funcionalidad»): la pestaña «Listas de
 * Hudl» (?vista=hudl) enseña cada lista «RIVAL - JUGADOR» de Hudl montada como
 * estos vídeos, con el mismo editor, «Volver a montar», YouTube y descarga
 * (components/laboratorio/ClipsHudlRival.tsx, scripts/hudl-montaje.mjs).
 *
 * El candado está en layout.tsx (servidor), en la API (/api/opta/clips-jugador
 * y /api/opta/clips-edicion) y en /api/video (la carpeta `privado/` sólo para
 * el administrador).
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { Clapperboard } from "lucide-react";

import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { AbpHeader } from "@/components/abp/ui";
import { useEscudos } from "@/components/data/graficas";
import { SubirYoutubeRival } from "@/components/laboratorio/SubirYoutubeRival";
import { normalizaDocEdicion, type DocEdicionClips, type EdicionClips, type SubidaYoutube } from "@/lib/clips-edicion";
import { useDocHudl } from "@/components/rivals/ClipsDeHudl";
import { ClipsHudlRival } from "@/components/laboratorio/ClipsHudlRival";
import { VideoConPortada } from "@/components/laboratorio/VideoConPortada";
import { useParametro } from "@/components/condicional/utiles";
import { esDelEquipo, videosDelEquipo, type VideoConId } from "@/lib/hudl-clips";
import { desnuda } from "@/lib/rivals/youtube-listas";

const fechaCorta = (iso: string) => (iso ? iso.slice(5, 10).split("-").reverse().join("/") : "");
const duracion = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const enLaWeb = (url: string) => url.replace(/^https?:\/\/[^/]+/, "");

/** El nombre del vídeo de Hudl, como lo escribió el analista: «9 SOBERÓN» → «Soberón (9)». */
const nombreHudl = (v: VideoConId) => {
  const n = (v.nombre ?? "").toLowerCase().replace(/(^|[\s.'-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());
  return n ? `${n}${v.dorsal ? ` (${v.dorsal})` : ""}` : `Dorsal ${v.dorsal}`;
};

/** El vídeo de Hudl (versión 2): el vídeo y su subida al canal. */
function VideoVersion2({ v, nombre, equipo, escudo, subido, onSubido }: { v: VideoConId; nombre: string; equipo: string; escudo?: string | null; subido?: SubidaYoutube; onSubido: (s: Omit<SubidaYoutube, "en">) => void }) {
  return (
    <>
      <VideoConPortada src={enLaWeb(v.url ?? "")} nombre={nombre} detalle={`${equipo} · versión 2 · Hudl`} escudo={escudo} segundos={v.segundos} />
      <div className="relative mt-2 flex flex-wrap items-center gap-2 px-4 pb-4">
        {v.ruta && <SubirYoutubeRival nombre={nombre} equipo={equipo} ruta={v.ruta} segundos={v.segundos} subido={subido} onSubido={onSubido} />}
        <span className="text-[11.5px] text-white/55">
          Tu vídeo de Hudl «{v.titulo}»{v.subidoEn ? `, subido el ${fechaCorta(v.subidoEn)}` : ""}
        </span>
      </div>
    </>
  );
}

/** La tarjeta de un vídeo de Hudl que no tiene versión 1 (o cuyo nombre no casa con nadie del rival). */
function TarjetaSoloHudl({ v, equipo, escudo, subido, onSubido }: { v: VideoConId; equipo: string; escudo: string | null; subido?: SubidaYoutube; onSubido: (s: Omit<SubidaYoutube, "en">) => void }) {
  return (
    <article className="relative min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.05] to-white/[0.015]">
      <header className="relative flex items-center gap-3 px-4 pt-4">
        {escudo ? <img src={escudo} alt="" className="h-9 w-9 shrink-0 object-contain" /> : null}
        <div className="min-w-0">
          <h3 className="truncate text-lg font-black tracking-tight text-white">{nombreHudl(v)}</h3>
          <p className="text-[12px] text-white/55">{equipo} · versión 2 · Hudl</p>
        </div>
        {v.segundos ? <span className="ml-auto shrink-0 rounded-full border border-white/15 px-2 py-0.5 text-[11px] tabular-nums text-white/70">{duracion(v.segundos)}</span> : null}
      </header>
      <VideoVersion2 v={v} nombre={nombreHudl(v)} equipo={equipo} escudo={escudo} subido={subido} onSubido={onSubido} />
    </article>
  );
}

export default function JugadoresRivalPage() {
  const [equipo, setEquipo] = useState("");
  const escudoDe = useEscudos();
  /* Lo editado a mano (subida a YouTube de los vídeos sueltos de Hudl). */
  const [ediciones, setEdiciones] = useState<DocEdicionClips>({ jugadores: {} });

  useEffect(() => {
    let vivo = true;
    /* 12/12/2026, el analista: «los que traíamos de Opta, elimina y no volvamos a traerlos». Sólo Hudl. */
    fetch("/api/opta/clips-edicion?seccion=rival", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => vivo && j?.ok && setEdiciones(normalizaDocEdicion(j.doc, "rival")))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, []);

  const guardaEdicion = useCallback((id: string, e: EdicionClips) => setEdiciones((d) => ({ jugadores: { ...d.jugadores, [id]: e } })), []);

  /* La subida a YouTube queda apuntada en la edición del jugador (para enseñar el enlace). */
  const apuntaSubida = async (id: string, s: Omit<SubidaYoutube, "en">) => {
    try {
      const r = await fetch("/api/opta/clips-edicion", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ seccion: "rival", clave: id, youtube: s }) });
      const j = (await r.json()) as { ok?: boolean; edicion?: EdicionClips };
      if (j.ok && j.edicion) guardaEdicion(id, j.edicion);
    } catch {
      /* el enlace ya está en la ficha; aquí sólo no se enseña */
    }
  };

  /* Los vídeos de jugador que el analista deja en Hudl (versión 2, 09/12/2026). */
  const docHudl = useDocHudl();
  /* Los equipos por cuándo se revisaron (el próximo rival suele ir primero en la pasada); detrás, los que sólo tienen vídeo de Hudl. */
  const equipos = useMemo(() => {
    const deOpta: { teamId: string; nombre: string }[] = [];
    const soloHudl = new Map<string, (typeof deOpta)[number]>();
    /* Los rivales con listas de Hudl (11/12/2026) también tienen pestaña aunque no tengan vídeo de Opta. */
    const conLista = Object.values(docHudl?.listas ?? {})
      .filter((l) => l.clips.some((c) => c.url))
      .map((l) => ({ rival: l.rival, url: "lista" }));
    for (const v of [...Object.values(docHudl?.videos ?? {}), ...conLista]) {
      if (!v.url || deOpta.some((e) => esDelEquipo(v, e.nombre))) continue;
      if ([...soloHudl.values()].some((e) => esDelEquipo(v, e.nombre))) continue;
      const clave = `hudl:${desnuda(v.rival)}`;
      if (!soloHudl.has(clave)) soloHudl.set(clave, { teamId: clave, nombre: v.rival });
    }
    return [...deOpta, ...soloHudl.values()];
  }, [docHudl]);
  /* ?equipo=NOMBRE (11/12/2026): desde ABP con Opta y otras pantallas, con el rival ya elegido. */
  const equipoUrl = useParametro("equipo");
  const elegido = equipos.find((e) => e.teamId === equipo) ?? (equipoUrl ? equipos.find((e) => esDelEquipo({ rival: equipoUrl }, e.nombre)) : undefined) ?? equipos[0];
  /* Los vídeos sueltos de Hudl («RIVAL - JUGADOR») del rival elegido. */
  const jugadores = useMemo(() => ({ sueltos: elegido ? videosDelEquipo(docHudl, elegido.nombre) : [] }), [docHudl, elegido]);

  return (
    <main className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">
        <Sidebar />
        <section className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          <div className="min-w-0 px-4 py-6 sm:px-6 lg:px-10">
            <AbpHeader
              area="Laboratorio Scout · Sólo administrador"
              title="Jugadores rivales en vídeo"
              lead="Los jugadores del próximo rival que mandas a Hudl («RIVAL - JUGADOR»): cada lista sale clipeada, montada en un vídeo con portada y rótulos, editable y lista para subir al canal."
            />

            {!docHudl && <div className="mt-6 h-40 animate-pulse rounded-2xl bg-white/[0.05]" />}
            {docHudl && !equipos.length && (
              <p className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/70">
                Todavía no hay vídeos. Manda a Hudl una lista por jugador del próximo rival titulada «RIVAL - JUGADOR» (por ejemplo «ZARAGOZA - JARDI»): esa noche sale clipeada y montada aquí, o antes con «Pedir a Hudl».
              </p>
            )}

            {elegido && (
              <>
                <div className="mt-5 flex flex-wrap items-center gap-2">
                  {equipos.map((e) => {
                    const on = e.teamId === elegido.teamId;
                    const escudo = escudoDe(e.nombre);
                    return (
                      <button
                        key={e.teamId}
                        type="button"
                        onClick={() => setEquipo(e.teamId)}
                        className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${
                          on ? "border-[#C8A96B]/70 bg-[#C8A96B]/15 text-white" : "border-white/15 text-white/65 hover:text-white"
                        }`}
                      >
                        {escudo ? <img src={escudo} alt="" className="h-5 w-5 object-contain" /> : <Clapperboard className="h-4 w-4" />}
                        {e.nombre}
                      </button>
                    );
                  })}
                </div>

                {/* El rival elegido en las otras pantallas, a un toque (11/12/2026, los jueces). */}
                <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-white/60">
                  <span className="font-semibold text-white/80">{elegido.nombre}:</span>
                  <a href={`/rivals?equipo=${encodeURIComponent(elegido.nombre)}`} className="underline decoration-white/25 underline-offset-2 hover:text-white">Plantilla</a>
                  <a href={`/scout-rival-individual?equipo=${encodeURIComponent(elegido.nombre)}`} className="underline decoration-white/25 underline-offset-2 hover:text-white">Scout individual</a>
                  <a href={`/scout-rival-abp?equipo=${encodeURIComponent(elegido.nombre)}`} className="underline decoration-white/25 underline-offset-2 hover:text-white">Su balón parado</a>
                  <a href={`/duelos?equipo=${encodeURIComponent(elegido.nombre)}`} className="underline decoration-white/25 underline-offset-2 hover:text-white">Duelos</a>
                </p>

                {(
                  <ClipsHudlRival
                    key={elegido.nombre}
                    equipo={elegido.nombre}
                    docHudl={docHudl}
                    escudo={escudoDe(elegido.nombre)}
                    escudoDe={escudoDe}
                    onAbrir={(rival) => {
                      const e = equipos.find((x) => esDelEquipo({ rival }, x.nombre));
                      if (e) setEquipo(e.teamId);
                      document.getElementById("clips-hudl-rival")?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                  />
                )}
                {/* Los vídeos sueltos de Hudl titulados «RIVAL - JUGADOR». */}
                {jugadores.sueltos.length > 0 && (
                  <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
                    {jugadores.sueltos.map((v) => (
                      <TarjetaSoloHudl
                        key={v.id}
                        v={v}
                        equipo={elegido.nombre}
                        escudo={escudoDe(elegido.nombre)}
                        subido={ediciones.jugadores[`hudl:${v.id}`]?.youtube}
                        onSubido={(s) => void apuntaSubida(`hudl:${v.id}`, s)}
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
