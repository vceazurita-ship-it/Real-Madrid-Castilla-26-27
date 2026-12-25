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
 * MESA POR JUGADOR Y CODING (25/12/2026, los tres jueces de Navidad: «sale
 * vacía a ocho días del Europa y no habla con Coding»): abre SIEMPRE en el
 * próximo rival del calendario (lib/rivals/orden-calendario), haya o no
 * listas; arriba, una tarjeta por jugador con lo de Hudl y lo cortado en
 * Coding juntos (components/laboratorio/MesaJugadoresRival.tsx), «Ver
 * seguido», «Cortar en Coding» (/coding?ambito=rival&equipo=&jugador=) y su
 * ficha; sin nada, el estado vacío con «Abrir Coding» y «Pedir a Hudl».
 * Lee ?equipo= y ?jugador= (resalta su tarjeta). Debajo, lo montado de Hudl.
 *
 * El candado está en layout.tsx (servidor), en la API (/api/opta/clips-jugador
 * y /api/opta/clips-edicion) y en /api/video (la carpeta `privado/` sólo para
 * el administrador).
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { Clapperboard } from "lucide-react";

import { Segmentos } from "@/components/ui/kit";
import { MesaJugadoresRival, type CorteCoding } from "@/components/laboratorio/MesaJugadoresRival";
import { leePlantillasRivales, type PlantillaRival } from "@/lib/coding/plantillas-rivales";
import { traeJson } from "@/lib/hojaCsv";
import { cargaOrdenRivales } from "@/lib/rivals/orden-calendario";
import { mismoClub } from "@/lib/rivals/mismoClub";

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
import { esDelEquipo, nombreDeRival, videosDelEquipo, type VideoConId } from "@/lib/hudl-clips";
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

  /*
  | 25/12/2026 (los tres jueces): el próximo rival, sus plantillas y lo
  | cortado en Coding de todos los rivales (una sola lectura).
  */
  const [proximo, setProximo] = useState<{ nombre: string; leido: boolean }>({ nombre: "", leido: false });
  const [ordenCalendario, setOrdenCalendario] = useState<string[]>([]);
  const [plantillas, setPlantillas] = useState<PlantillaRival[]>([]);
  const [cortes, setCortes] = useState<CorteCoding[] | null>(null);

  useEffect(() => {
    let vivo = true;
    void cargaOrdenRivales().then((orden) => {
      if (!vivo) return;
      setProximo({ nombre: orden.actual, leido: true });
      setOrdenCalendario(orden.equipos);
    });
    void traeJson("/api/rivals?action=rivalesPlantillas")
      .then((datos) => vivo && setPlantillas(leePlantillasRivales(datos)))
      .catch(() => undefined);
    fetch("/api/coding/sesiones?ambito=rival&porJugador=1", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => vivo && setCortes(j?.ok && Array.isArray(j.clips) ? (j.clips as CorteCoding[]) : []))
      .catch(() => vivo && setCortes([]));
    return () => {
      vivo = false;
    };
  }, []);

  /* ?equipo=NOMBRE (11/12/2026) y ?jugador=NOMBRE (25/12/2026, desde Coding). */
  const equipoUrl = useParametro("equipo");
  const jugadorUrl = useParametro("jugador");

  /*
  | Las pestañas: el próximo rival SIEMPRE el primero (aunque no tenga nada
  | todavía), el de la dirección si es otro, y los que tienen vídeo de Hudl o
  | cortes de Coding, por calendario. Se juntan por club («HUESCA» = «SD Huesca»).
  */
  const equipos = useMemo(() => {
    type Pestana = { teamId: string; nombre: string; coding: string; proximo: boolean; n: number };
    const lista: Pestana[] = [];
    const igual = (a: string, b: string) => mismoClub(a, b) || esDelEquipo({ rival: a }, b);
    const añade = (nombre: string, extra: Partial<Pestana> = {}) => {
      const limpio = (nombre ?? "").trim();
      if (!limpio) return null;
      let p = lista.find((e) => igual(e.nombre, limpio));
      if (!p) {
        p = { teamId: `eq:${desnuda(limpio)}`, nombre: limpio, coding: limpio, proximo: false, n: 0 };
        lista.push(p);
      }
      Object.assign(p, { ...extra, n: p.n + (extra.n ?? 0) });
      return p;
    };
    if (proximo.nombre) añade(proximo.nombre, { proximo: true });
    if (equipoUrl) añade(equipoUrl);
    for (const l of Object.values(docHudl?.listas ?? {})) {
      const n = l.clips.filter((c) => c.url).length;
      /* Con el alias («ATL MADRID» → Atlético Madrileño): si no, la pestaña salía con el escudo del Real Madrid. */
      if (n) añade(nombreDeRival(l.rival), { n });
    }
    for (const v of Object.values(docHudl?.videos ?? {})) if (v.url) añade(nombreDeRival(v.rival), { n: 1 });
    for (const c of cortes ?? []) {
      const p = añade(c.sesionTitulo, { n: 1 });
      /* El nombre con el que el coding guarda al rival, para volver a su sesión. */
      if (p) p.coding = c.sesionTitulo;
    }
    const puesto = (nombre: string) => {
      const i = ordenCalendario.findIndex((e) => igual(e, nombre));
      return i < 0 ? 999 : i;
    };
    return lista.sort((a, b) => Number(b.proximo) - Number(a.proximo) || puesto(a.nombre) - puesto(b.nombre) || a.nombre.localeCompare(b.nombre, "es"));
  }, [cortes, docHudl, equipoUrl, ordenCalendario, proximo.nombre]);

  const elegido =
    equipos.find((e) => e.teamId === equipo) ??
    (equipoUrl ? equipos.find((e) => mismoClub(e.nombre, equipoUrl) || esDelEquipo({ rival: equipoUrl }, e.nombre)) : undefined) ??
    equipos[0];
  /* Los vídeos sueltos de Hudl («RIVAL - JUGADOR») del rival elegido. */
  const jugadores = useMemo(() => ({ sueltos: elegido ? videosDelEquipo(docHudl, elegido.nombre) : [] }), [docHudl, elegido]);
  const plantilla = useMemo(
    () => (elegido ? (plantillas.find((p) => mismoClub(p.equipo, elegido.nombre) || esDelEquipo({ rival: elegido.nombre }, p.equipo))?.jugadores ?? []) : []),
    [elegido, plantillas],
  );
  const cortesDelRival = useMemo(
    () => (elegido ? (cortes ?? []).filter((c) => mismoClub(c.sesionTitulo, elegido.nombre) || esDelEquipo({ rival: c.sesionTitulo }, elegido.nombre)) : []),
    [cortes, elegido],
  );
  const leyendo = !docHudl || cortes === null || !proximo.leido;

  return (
    <main className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">
        <Sidebar />
        <section className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          <div className="min-w-0 px-4 py-6 sm:px-6 lg:px-10">
            <AbpHeader
              area="Laboratorio Scout · Sólo administrador"
              title="Clips del rival"
              lead="Cada jugador del próximo rival con lo que mandas a Hudl y lo que cortas en Coding, juntos: verlo seguido, cortar más o abrir su ficha."
            />

            {/* Sin el calendario leído no se pinta ninguna pestaña: abriría un instante en otro rival. */}
            {(!proximo.leido || (leyendo && !elegido)) && <div className="mt-6 h-40 animate-pulse rounded-2xl bg-white/[0.05]" />}

            {elegido && proximo.leido && (
              <>
                <div className="mt-5 min-w-0">
                  <Segmentos
                    etiqueta="Rival"
                    valor={elegido.teamId}
                    onCambia={(v) => setEquipo(v)}
                    opciones={equipos.map((e) => {
                      const escudo = escudoDe(e.nombre);
                      return {
                        k: e.teamId,
                        t: (
                          <>
                            {escudo ? <img src={escudo} alt="" className="h-4 w-4 object-contain" /> : <Clapperboard className="h-3.5 w-3.5" />}
                            {e.nombre}
                            {e.proximo ? <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#C8A96B]">próximo</span> : null}
                          </>
                        ),
                        ...(e.n ? { n: e.n } : {}),
                      };
                    })}
                  />
                </div>

                {/* El rival elegido en las otras pantallas, a un toque (11/12/2026, los jueces); Coding primero (25/12/2026). */}
                <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-white/60">
                  <span className="font-semibold text-white/80">{elegido.nombre}:</span>
                  <a href={`/coding?ambito=rival&equipo=${encodeURIComponent(elegido.coding)}`} className="underline decoration-white/25 underline-offset-2 hover:text-white">Coding</a>
                  <a href={`/rivals?equipo=${encodeURIComponent(elegido.nombre)}`} className="underline decoration-white/25 underline-offset-2 hover:text-white">Plantilla</a>
                  <a href={`/scout-rival-individual?equipo=${encodeURIComponent(elegido.nombre)}`} className="underline decoration-white/25 underline-offset-2 hover:text-white">Scout individual</a>
                  <a href={`/scout-rival-abp?equipo=${encodeURIComponent(elegido.nombre)}`} className="underline decoration-white/25 underline-offset-2 hover:text-white">Su balón parado</a>
                  <a href={`/duelos?equipo=${encodeURIComponent(elegido.nombre)}`} className="underline decoration-white/25 underline-offset-2 hover:text-white">Duelos</a>
                </p>

                {leyendo ? (
                  <div className="mt-5 h-40 animate-pulse rounded-2xl bg-white/[0.05]" />
                ) : (
                  <MesaJugadoresRival
                    key={elegido.teamId}
                    equipo={elegido.nombre}
                    equipoCoding={elegido.coding}
                    esProximo={elegido.proximo}
                    plantilla={plantilla}
                    docHudl={docHudl}
                    cortes={cortesDelRival}
                    jugadorPedido={jugadorUrl}
                  />
                )}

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
