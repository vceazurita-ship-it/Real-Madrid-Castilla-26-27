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

import { useAdmin } from "@/hooks/useAdmin";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Clapperboard, Crosshair, Film, Play, Scissors } from "lucide-react";

import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { AbpHeader } from "@/components/abp/ui";
import { useEscudos } from "@/components/data/graficas";
import { EditorClips } from "@/components/laboratorio/EditorClips";
import { SubirYoutubeRival } from "@/components/laboratorio/SubirYoutubeRival";
import { claveCorte, faltaMarcar, listaDeTrabajo, montajePendiente, normalizaDocEdicion, type DocEdicionClips, type EdicionClips, type SubidaYoutube } from "@/lib/clips-edicion";
import { cortesBaseJugador, minutoDe, type ClipsJugador, type CorteJugador, type DocClipsJugador } from "@/lib/opta-clips-jugador";
import { BotonPedir, useDocHudl } from "@/components/rivals/ClipsDeHudl";
import { ClipsHudlRival } from "@/components/laboratorio/ClipsHudlRival";
import { VideoConPortada } from "@/components/laboratorio/VideoConPortada";
import { useParametro } from "@/components/condicional/utiles";
import { comoJugarle, equipoCorto } from "@/lib/clips-consigna";
import { usePestanaUrl } from "@/components/analisis/Pestanas";
import { esDelEquipo, listasDelEquipo, listasDelJugador, videosDelEquipo, type VideoConId } from "@/lib/hudl-clips";
import { desnuda } from "@/lib/rivals/youtube-listas";

/* Un color por fortaleza, el mismo en la barra, la etiqueta y el corte. */
const COLOR: Record<string, string> = {
  remate: "#E8735F",
  regate: "#A98BF0",
  ultimoPase: "#C8A96B",
  centro: "#4F8FE8",
  progresion: "#3FBF9B",
  aereo: "#6FC3E8",
  recuperacion: "#E8B44F",
  entrada: "#D7DEE6",
  despeje: "#8A96A3",
  paradas: "#4FD18B",
  /* Los rasgos de su puesto (25/11/2026). */
  finalizacion: "#E8735F",
  progresa: "#3FBF9B",
  duelosAereos: "#6FC3E8",
  regateDireccion: "#A98BF0",
  centros: "#4F8FE8",
  transicion: "#F0C75E",
  riesgo: "#E85F8A",
  salida: "#5FD0C8",
  anticipacion: "#E8B44F",
  despejes: "#8A96A3",
  unoContraUno: "#C58BF0",
  llegadas: "#7FB0F5",
  apoyos: "#B8C76F",
  desmarque: "#F59A5F",
  paradasTipo: "#4FD18B",
  salidas: "#6FE0A8",
  piernaCambiada: "#C8A96B",
};
const color = (clave: string) => COLOR[clave] ?? "#C8A96B";

/** Los cortes de antes venían en mayúsculas («REMATE A PUERTA»); los nuevos, ya en frase. */
const frase = (t: string) => (t && t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t);

type Capitulo = { clave: string; titulo: string; desde: number; cortes: number };

/** Los capítulos del vídeo: los cortes seguidos de la misma fortaleza o rasgo. */
function capitulosDe(j: ClipsJugador, cortes: CorteJugador[]): Capitulo[] {
  const titulos = new Map<string, string>([...j.fortalezas.map((f) => [f.clave, f.nombre] as const), ...(j.rasgos ?? []).map((r) => [r.clave, r.titulo] as const)]);
  const lista: Capitulo[] = [];
  cortes.forEach((c, i) => {
    const ultimo = lista[lista.length - 1];
    if (ultimo && ultimo.clave === c.fortaleza) ultimo.cortes++;
    else lista.push({ clave: c.fortaleza, titulo: titulos.get(c.fortaleza) ?? frase(c.que), desde: i, cortes: 1 });
  });
  return lista;
}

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

function Tarjeta({
  j,
  escudo,
  edicion,
  onEditar,
  onSubido,
  v2,
  subidoV2,
  onSubidoV2,
}: {
  j: ClipsJugador;
  escudo: string | null;
  edicion: EdicionClips | null;
  onEditar: () => void;
  onSubido: (s: Omit<SubidaYoutube, "en">) => void;
  /** Su vídeo de Hudl (versión 2), si el analista lo ha dejado. */
  v2?: VideoConId | null;
  subidoV2?: SubidaYoutube;
  onSubidoV2: (s: Omit<SubidaYoutube, "en">) => void;
}) {
  /* La versión 2 es la del analista: sale primero cuando la hay. */
  const [elegida, setElegida] = useState<1 | 2>(2);
  const version = v2 && (elegida === 2 || !j.url) ? 2 : 1;
  /* Lo que falta por marcar, contado sobre lo que va a montarse (la edición si la hay). */
  const pendientesDeMarca = useMemo(() => faltaMarcar(listaDeTrabajo(cortesBaseJugador(j), edicion)).length, [j, edicion]);
  const montando = montajePendiente(edicion, j.montaje);
  const video = useRef<HTMLVideoElement>(null);
  const [activo, setActivo] = useState(-1);

  /* Dónde empieza cada corte en el vídeo: la portada (3 o 5 s según cuándo se montó) y los anteriores. */
  const portada = j.portada ?? 3;
  const cortes = useMemo(() => j.cortes ?? [], [j.cortes]);
  const inicios = useMemo(() => cortes.reduce<number[]>((acc, c, n, todos) => [...acc, n === 0 ? portada : acc[n - 1] + todos[n - 1].dura], []), [cortes, portada]);
  const capitulos = useMemo(() => capitulosDe(j, cortes), [j, cortes]);
  const capituloActivo = capitulos.findIndex((c) => activo >= c.desde && activo < c.desde + c.cortes);

  const salta = (i: number) => {
    const v = video.current;
    if (!v) return;
    v.currentTime = inicios[i] + 0.05;
    void v.play().catch(() => undefined);
  };

  const alAvanzar = () => {
    const t = video.current?.currentTime ?? 0;
    let i = -1;
    inicios.forEach((ini, n) => {
      if (t >= ini) i = n;
    });
    if (i !== activo) setActivo(i);
  };

  const enVideo = j.fortalezas.filter((f) => f.enVideo);
  const rasgos = j.rasgos ?? [];
  const [todosRasgos, setTodosRasgos] = useState(false);
  /* Editar y lo pendiente de marcar, sólo el administrador (2.ª ronda de jueces, 11/12). */
  const { admin } = useAdmin();
  const consigna = useMemo(() => comoJugarle(rasgos), [rasgos]);

  return (
    <article className="group relative min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.05] to-white/[0.015] shadow-[0_20px_60px_-30px_rgba(0,0,0,0.8)]">
      <div className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full blur-3xl" style={{ background: color(enVideo[0]?.clave ?? ""), opacity: 0.12 }} />

      <header className="relative flex items-center gap-3 px-4 pt-4">
        {escudo ? <img src={escudo} alt="" className="h-9 w-9 shrink-0 object-contain" /> : null}
        <div className="min-w-0">
          <h3 className="truncate text-lg font-black tracking-tight text-white">
            <a href={`/rivals?equipo=${encodeURIComponent(j.equipo)}`} className="hover:underline" title={`Plantilla de ${j.equipo}`}>
              {j.nombre}
            </a>
          </h3>
          <p className="text-[12px] text-white/55">
            {j.puesto}
            {j.rol && j.rol.toLowerCase() !== j.puesto.toLowerCase() ? ` · últimamente ${j.rol.toLowerCase()}` : ""}
            {j.minutos ? ` · ${j.minutos}' en la temporada` : ""}
          </p>
        </div>
        {(version === 2 ? v2?.segundos : j.segundos) ? (
          <span className="ml-auto shrink-0 rounded-full border border-white/15 px-2 py-0.5 text-[11px] tabular-nums text-white/70">{duracion((version === 2 ? v2?.segundos : j.segundos) ?? 0)}</span>
        ) : null}
      </header>

      {/* La orden para el cuerpo técnico (11/12/2026), lo primero bajo el nombre y con su cifra (2.ª ronda de jueces). */}
      {consigna && (
        <p className="relative mx-4 mt-3 rounded-xl border px-3 py-2 text-[12.5px] leading-snug text-white" style={{ borderColor: "color-mix(in srgb, #C8A96B 45%, transparent)", background: "color-mix(in srgb, #C8A96B 9%, transparent)" }}>
          <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[#E2CB94]">Cómo jugarle</span>
          {consigna.texto}.
          <span className="mt-0.5 block text-[11.5px] text-white/60">{consigna.porque ? `${consigna.porque} · ` : ""}de «{consigna.de}», últimos 5 partidos</span>
        </p>
      )}

      {/* Sus fortalezas: barra de percentil contra los de su línea en la categoría. */}
      {/* De cuándo es cada cosa: las fortalezas, de la temporada; los rasgos, de sus últimos 5 partidos (como en la portada del vídeo). */}
      {j.fortalezas.length > 0 && <h4 className="relative mt-3 px-4 text-[11px] font-bold uppercase tracking-[0.14em] text-white/45">Fortalezas · temporada <span className="font-normal normal-case tracking-normal">(p94 = mejor que el 94 % de su línea en la categoría)</span></h4>}
      <ul className="relative mt-1.5 space-y-1.5 px-4">
        {j.fortalezas.slice(0, 4).map((f) => (
          <li key={f.clave} className="grid grid-cols-[minmax(0,9.5rem)_1fr_2.6rem] items-center gap-2 text-[12px]">
            <span className={`truncate ${f.enVideo ? "font-semibold text-white" : "text-white/55"}`}>{f.nombre}</span>
            <span className="relative h-2 overflow-hidden rounded-full bg-white/[0.07]">
              <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${f.percentil}%`, background: color(f.clave), opacity: f.enVideo ? 1 : 0.45 }} />
            </span>
            <span className="text-right tabular-nums text-white/70">p{f.percentil}</span>
          </li>
        ))}
      </ul>
      {j.fortalezas.length > 0 && j.fortalezas.every((f) => f.relativa) && (
        <p className="relative mt-1 px-4 text-[11px] italic text-white/45">Nada en el 30 % mejor de su línea: es lo mejor que tiene.</p>
      )}

      {/* Los rasgos de su puesto: el título (el capítulo del vídeo) y sus cifras. */}
      {rasgos.length > 0 && (
        <section className="relative mx-4 mt-3 rounded-xl border border-white/10 bg-white/[0.025] p-3">
          <h4 className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/45">Rasgos de su puesto{j.rol ? ` · ${j.rol.toLowerCase()}` : ""} · últimos 5 partidos</h4>
          <ul className="mt-2 space-y-2">
            {(todosRasgos ? rasgos : rasgos.slice(0, 2)).map((r) => (
              <li key={r.clave} className="text-[12px] leading-snug">
                <span className="flex items-center gap-1.5 font-semibold text-white">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color(r.clave), opacity: r.enVideo ? 1 : 0.35 }} />
                  {r.titulo}
                  {r.enVideo ? <span className="text-[11px] font-normal text-white/40">· en el vídeo</span> : null}
                  {r.reciente ? (
                    <span className="rounded-full border border-amber-300/40 bg-amber-400/10 px-1.5 text-[11px] font-semibold text-amber-200" title="Va en contra de una de sus fortalezas de la temporada: es lo de sus últimos 5 partidos, y por eso no tiene capítulo en el vídeo">
                      forma reciente
                    </span>
                  ) : null}
                </span>
                <span className="mt-0.5 block pl-3.5 text-white/60">{r.texto}</span>
              </li>
            ))}
          </ul>
          {rasgos.length > 2 && (
            <button type="button" onClick={() => setTodosRasgos((t) => !t)} aria-expanded={todosRasgos} className="mt-1.5 inline-flex min-h-8 items-center text-[11.5px] font-semibold text-white/60 hover:text-white">
              {todosRasgos ? "Ver menos" : rasgos.length - 2 === 1 ? "Ver 1 rasgo más" : `Ver ${rasgos.length - 2} rasgos más`}
            </button>
          )}
        </section>
      )}

      {/* Versión 1 (Opta, montada por la app) y versión 2 (el vídeo del analista en Hudl). */}
      {v2 && (
        <div role="tablist" aria-label="Versión del vídeo" className="relative mx-4 mt-3 inline-flex rounded-xl border border-white/10 bg-white/[0.03] p-1">
          {([1, 2] as const).map((n) => (
            <button
              key={n}
              type="button"
              role="tab"
              aria-selected={version === n}
              disabled={n === 1 && !j.url}
              onClick={() => setElegida(n)}
              className={`min-h-9 rounded-lg px-3 text-[12px] font-semibold transition disabled:opacity-40 ${version === n ? "bg-[#C8A96B]/20 text-white" : "text-white/65 hover:text-white"}`}
            >
              {n === 1 ? "Versión 1 · Opta" : "Versión 2 · Hudl"}
            </button>
          ))}
        </div>
      )}

      {version === 2 && v2 ? (
        <VideoVersion2 v={v2} nombre={j.nombre} equipo={j.equipo} escudo={escudo} subido={subidoV2} onSubido={onSubidoV2} />
      ) : j.url ? (
        <>
          <VideoConPortada
            src={j.url.replace(/^https?:\/\/[^/]+/, "")}
            videoRef={video}
            onTimeUpdate={alAvanzar}
            nombre={j.nombre}
            detalle={`${j.equipo} · ${j.rol || j.puesto}`}
            escudo={escudo}
            clips={cortes.length}
            segundos={j.segundos}
            acento={color(enVideo[0]?.clave ?? "")}
          />
          {/* Editar el vídeo por clips y subirlo al canal (29/11/2026). */}
          <div className="relative mt-2 flex flex-wrap items-center gap-2 px-4">
{admin && (
            <button type="button" onClick={onEditar} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#C8A96B]/50 bg-[#C8A96B]/10 px-3 text-[12.5px] font-semibold text-[#E2CB94] hover:bg-[#C8A96B]/20">
              <Scissors className="h-4 w-4" /> Editar clips
            </button>
            )}
            {j.ruta && <SubirYoutubeRival nombre={j.nombre} equipo={j.equipo} ruta={j.ruta} segundos={j.segundos} subido={edicion?.youtube} onSubido={onSubido} />}
            {montando ? (
              <span className="text-[11.5px] text-white/55">Montaje pedido al ordenador del club</span>
            ) : pendientesDeMarca && admin ? (
              <button type="button" onClick={onEditar} className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-amber-200 hover:underline">
                <Crosshair className="h-3.5 w-3.5" /> Te falta indicar al jugador en {pendientesDeMarca === 1 ? "1 clip" : `${pendientesDeMarca} clips`}
              </button>
            ) : null}
          </div>
          {/* Los capítulos: pinchar salta al primero de sus cortes. */}
          {capitulos.length > 1 && (
            <ol className="relative mt-2 flex flex-wrap gap-1.5 px-4">
              {capitulos.map((c, i) => (
                <li key={`${c.clave}-${c.desde}`}>
                  <button
                    type="button"
                    onClick={() => salta(c.desde)}
                    className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition max-sm:min-h-10 ${
                      capituloActivo === i ? "border-[#C8A96B]/70 bg-[#C8A96B]/15 text-white" : "border-white/10 bg-white/[0.04] text-white/75 hover:border-white/30 hover:text-white"
                    }`}
                  >
                    <span className="h-2 w-2 rounded-full" style={{ background: color(c.clave) }} />
                    {c.titulo}
                    <span className="font-normal tabular-nums text-white/40">{c.cortes}</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
          <ol className="relative mt-2 flex flex-wrap gap-1.5 px-4 pb-4">
            {cortes.map((c, i) => (
              <li key={`${c.partido}-${c.parte}-${c.segundo}`}>
                <button
                  type="button"
                  onClick={() => salta(i)}
                  title={`${frase(c.que)} · vs ${c.rival} · ${fechaCorta(c.fecha)} · ${minutoDe(c.segundo)}`}
                  className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition max-sm:min-h-10 ${
                    activo === i ? "border-white/60 bg-white/15 text-white" : "border-white/10 bg-white/[0.03] text-white/70 hover:border-white/30 hover:text-white"
                  }`}
                >
                  <span className="h-2 w-2 rounded-full" style={{ background: color(c.fortaleza) }} />
                  {frase(c.que) || capitulos.find((k) => i >= k.desde && i < k.desde + k.cortes)?.titulo} · {minutoDe(c.segundo)}
                  <span className="text-white/40">{c.rival ? equipoCorto(c.rival) : ""}</span>
                </button>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p className="relative px-4 pb-4 pt-3 text-[12px] text-white/50">{j.sinVideo ?? "Sin vídeo todavía."}</p>
      )}
    </article>
  );
}

export default function JugadoresRivalPage() {
  const [doc, setDoc] = useState<DocClipsJugador | null>(null);
  const [error, setError] = useState("");
  const [equipo, setEquipo] = useState("");
  const escudoDe = useEscudos();
  /* Lo editado a mano (29/11/2026) y el jugador abierto en el editor. */
  const [ediciones, setEdiciones] = useState<DocEdicionClips>({ jugadores: {} });
  const [editando, setEditando] = useState<string | null>(null);
  /* Sube al acabar un montaje: se vuelve a leer el vídeo. */
  const [testigo, setTestigo] = useState(0);

  useEffect(() => {
    let vivo = true;
    fetch("/api/opta/clips-jugador", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!vivo) return;
        if (j?.ok) setDoc(j.doc);
        else setError(j?.error ?? "No se ha podido leer.");
      })
      .catch(() => vivo && setError("No se ha podido leer."));
    fetch("/api/opta/clips-edicion?seccion=rival", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => vivo && j?.ok && setEdiciones(normalizaDocEdicion(j.doc, "rival")))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [testigo]);

  const guardaEdicion = useCallback((id: string, e: EdicionClips) => setEdiciones((d) => ({ jugadores: { ...d.jugadores, [id]: e } })), []);
  const recarga = useCallback(() => setTestigo((n) => n + 1), []);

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
  /* Subsección: los vídeos de Opta o las listas de Hudl (11/12/2026). */
  const [vista, setVista] = usePestanaUrl<"opta" | "hudl">("vista", ["opta", "hudl"], "opta");

  /* Los equipos por cuándo se revisaron (el próximo rival suele ir primero en la pasada); detrás, los que sólo tienen vídeo de Hudl. */
  const equipos = useMemo(() => {
    const deOpta = doc ? Object.entries(doc.equipos).map(([teamId, e]) => ({ teamId, ...e })) : [];
    const soloHudl = new Map<string, (typeof deOpta)[number]>();
    /* Los rivales con listas de Hudl (11/12/2026) también tienen pestaña aunque no tengan vídeo de Opta. */
    const conLista = Object.values(docHudl?.listas ?? {})
      .filter((l) => l.clips.some((c) => c.url))
      .map((l) => ({ rival: l.rival, url: "lista" }));
    for (const v of [...Object.values(docHudl?.videos ?? {}), ...conLista]) {
      if (!v.url || deOpta.some((e) => esDelEquipo(v, e.nombre))) continue;
      if ([...soloHudl.values()].some((e) => esDelEquipo(v, e.nombre))) continue;
      const clave = `hudl:${desnuda(v.rival)}`;
      if (!soloHudl.has(clave)) soloHudl.set(clave, { teamId: clave, nombre: v.rival, jugadores: [], partidos: [] } as unknown as (typeof deOpta)[number]);
    }
    return [...deOpta, ...soloHudl.values()];
  }, [doc, docHudl]);
  /* ?equipo=NOMBRE (11/12/2026): desde ABP con Opta y otras pantallas, con el rival ya elegido. */
  const equipoUrl = useParametro("equipo");
  const elegido = equipos.find((e) => e.teamId === equipo) ?? (equipoUrl ? equipos.find((e) => esDelEquipo({ rival: equipoUrl }, e.nombre)) : undefined) ?? equipos[0];
  /* Cuántas listas de Hudl con clips tiene el rival elegido (en la pestaña). */
  const listasHudl = elegido ? listasDelEquipo(docHudl, elegido.nombre).filter((l) => l.clips.length).length : 0;

  const jugadores = useMemo(() => {
    const nada = { con: [] as { id: string; j: ClipsJugador; v2: VideoConId | null }[], sin: [] as ClipsJugador[], sueltos: [] as VideoConId[] };
    if (!elegido) return nada;
    const suyos = doc ? elegido.jugadores.map((id) => ({ id, j: doc.jugadores[id] })).filter((x) => x.j) : [];
    const videos = videosDelEquipo(docHudl, elegido.nombre);
    const plantilla = suyos.map((x) => ({ nombres: [x.j.nombre] }));
    const usados = new Set<string>();
    const conV2 = suyos.map((x) => {
      const v2 = listasDelJugador(videos, { nombres: [x.j.nombre] }, plantilla)[0] ?? null;
      if (v2) usados.add(v2.id);
      return { ...x, v2 };
    });
    return {
      con: conV2.filter((x) => x.j.url || x.v2),
      sin: conV2.filter((x) => !x.j.url && !x.v2).map((x) => x.j),
      sueltos: videos.filter((v) => !usados.has(v.id)),
    };
  }, [doc, docHudl, elegido]);

  /* El editor: los cortes del vídeo montado y dónde empieza cada uno en él (carátula y portada delante). */
  const abierto = editando && doc?.jugadores[editando] ? doc.jugadores[editando] : null;
  const vistaAbierta = useMemo(() => {
    if (!abierto?.url) return null;
    let t = abierto.portada ?? 3;
    const tramos: Record<string, { inicio: number; dura: number; antes?: number; despues?: number; marcado?: boolean; tMarca?: number }> = {};
    for (const c of abierto.cortes ?? []) {
      /* Con sus segundos y su marca de entonces: el editor marca sobre el vídeo en cualquier momento (02/12/2026). */
      tramos[claveCorte(c)] = { inicio: t, dura: c.dura, antes: c.antes, despues: c.despues, marcado: Boolean(c.marcado), tMarca: (c as { tMarca?: number }).tMarca };
      t += c.dura;
    }
    return { completo: abierto.url.replace(/^https?:\/\/[^/]+/, ""), tramos };
  }, [abierto]);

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
              lead="Cada jugador del rival por sus fortalezas (percentil de Opta contra los de su línea en la categoría) y por los rasgos de su puesto (cómo regatea, centra, remata, progresa, qué hace tras robo, si arriesga en su campo…), con sus acciones de los últimos 5 partidos en un vídeo de unos 2 minutos."
            />

            {error && <p className="mt-4 rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
            {!doc && !error && <div className="mt-6 h-40 animate-pulse rounded-2xl bg-white/[0.05]" />}
            {doc && !equipos.length && docHudl && (
              <p className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/70">
                Todavía no hay vídeos: se montan la noche del lunes para el rival de la próxima jornada (o a mano con <code>node scripts/opta-clips-jugador.mjs</code>).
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

                {/* Las dos subsecciones (11/12/2026): los vídeos de Opta y las listas de Hudl, con lo mismo. */}
                <div role="tablist" aria-label="Subsección" className="mt-4 inline-flex rounded-xl border border-white/10 bg-white/[0.03] p-1">
                  {(
                    [
                      ["opta", "Vídeos de Opta"],
                      ["hudl", `Listas de Hudl${listasHudl ? ` (${listasHudl})` : ""}`],
                    ] as const
                  ).map(([k, t]) => (
                    <button
                      key={k}
                      type="button"
                      role="tab"
                      aria-selected={vista === k}
                      onClick={() => setVista(k)}
                      className={`min-h-9 rounded-lg px-3 text-[12.5px] font-semibold transition ${vista === k ? "bg-[#C8A96B]/20 text-white" : "text-white/65 hover:text-white"}`}
                    >
                      {t}
                    </button>
                  ))}
                </div>

                {vista === "hudl" ? (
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
                ) : (
                <>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-white/55">
                  <span className="inline-flex items-center gap-1.5">
                    <Film className="h-3.5 w-3.5" /> {jugadores.con.length + jugadores.sueltos.length} jugadores con vídeo
                    {jugadores.con.some((x) => x.v2) || jugadores.sueltos.length ? ` · ${jugadores.con.filter((x) => x.v2).length + jugadores.sueltos.length} con versión 2 de Hudl` : ""}
                  </span>
                  {elegido.partidos.length > 0 && <span>Últimos partidos: {elegido.partidos.map((p) => `${p.rival} (${fechaCorta(p.fecha)})`).join(" · ")}</span>}
                  {doc?.actualizado && elegido.jugadores.length > 0 && <span>Montado el {new Date(doc.actualizado).toLocaleString("es-ES", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>}
                  <span className="ml-auto inline-flex items-center gap-2">
                    <span className="max-sm:hidden">Versión 2: un vídeo en Hudl titulado «RIVAL - JUGADOR»</span>
                    <BotonPedir faltan={0} />
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
                  {jugadores.con.map(({ id, j, v2 }) => (
                    <Tarjeta
                      key={id}
                      j={j}
                      escudo={escudoDe(j.equipo)}
                      edicion={ediciones.jugadores[id] ?? null}
                      onEditar={() => setEditando(id)}
                      onSubido={(s) => void apuntaSubida(id, s)}
                      v2={v2}
                      subidoV2={v2 ? ediciones.jugadores[`hudl:${v2.id}`]?.youtube : undefined}
                      onSubidoV2={(s) => v2 && void apuntaSubida(`hudl:${v2.id}`, s)}
                    />
                  ))}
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

                {abierto && editando && vistaAbierta && (
                  <EditorClips
                    key={editando}
                    seccion="rival"
                    clave={editando}
                    nombre={abierto.nombre}
                    subtitulo={`${abierto.equipo} · ${abierto.rol || abierto.puesto} · sus últimos partidos · unos 2 minutos`}
                    base={cortesBaseJugador(abierto)}
                    fotos={abierto.fotos ?? {}}
                    candidatos={abierto.candidatos ?? []}
                    edicion={ediciones.jugadores[editando] ?? null}
                    montaje={abierto.montaje}
                    vista={vistaAbierta}
                    onGuardado={(e) => guardaEdicion(editando, e)}
                    onMontado={recarga}
                    onCerrar={() => setEditando(null)}
                    extra={
                      abierto.ruta ? (
                        <SubirYoutubeRival
                          nombre={abierto.nombre}
                          equipo={abierto.equipo}
                          ruta={abierto.ruta}
                          segundos={abierto.segundos}
                          subido={ediciones.jugadores[editando]?.youtube}
                          onSubido={(s) => void apuntaSubida(editando, s)}
                        />
                      ) : null
                    }
                  />
                )}

                {jugadores.sin.length > 0 && (
                  <details className="mt-6 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
                    <summary className="cursor-pointer text-sm font-semibold text-white/75">
                      <Play className="mr-1 inline h-3.5 w-3.5" /> Sin vídeo ({jugadores.sin.length})
                    </summary>
                    <ul className="mt-2 space-y-1 text-[12px] text-white/60">
                      {jugadores.sin.map((j) => (
                        <li key={j.nombre}>
                          <span className="font-semibold text-white/80">{j.nombre}</span> · {j.puesto} · {j.sinVideo ?? "aún sin montar"}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                </>
                )}
              </>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
