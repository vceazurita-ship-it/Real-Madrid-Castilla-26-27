"use client";

/**
 * CLIPS RIVAL · LISTAS DE HUDL (11/12/2026) · sólo administrador.
 *
 * El analista: «deben aparecer en Clips rival y que tengan exactamente la
 * misma funcionalidad que los clips rival que me das tú; crea una subsección».
 * Cada lista «RIVAL - JUGADOR» que deja en Hudl sale aquí como un vídeo montado
 * igual que los de Opta (scripts/hudl-montaje.mjs): carátula del club, rótulo
 * por clip, capítulos por etiqueta de Wyscout y la lista de clips (pinchar uno
 * salta a ese momento). Y los mismos botones:
 *   - «Editar clips»: el editor de siempre (components/laboratorio/EditorClips.tsx,
 *     sección «hudl»): quitar, poner, reordenar, segundos antes y después
 *     (con el margen que se baja de Hudl), cambiar capítulo y rótulo, marcar al
 *     jugador con la pausa y el haz, y «Volver a montar» (encargo `clips-video`).
 *   - «Subir a YouTube»: a la lista del rival y con el enlace en su ficha.
 *   - «Descargar clips»: los clips sueltos de Hudl en un .zip.
 * Las listas de rivales ya jugados que nunca se montaron salen con «Montar vídeo».
 */

import { useAdmin } from "@/hooks/useAdmin";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Crosshair, Download, Film, Loader2, Scissors } from "lucide-react";

import { EditorClips, type VistaClips } from "@/components/laboratorio/EditorClips";
import { MesaHudl } from "@/components/laboratorio/MesaHudl";
import { VideoConPortada } from "@/components/laboratorio/VideoConPortada";
import { equipoCorto } from "@/lib/clips-consigna";
import { SubirYoutubeRival } from "@/components/laboratorio/SubirYoutubeRival";
import { aqui, BotonPedir, descargaZip, pesoDe } from "@/components/rivals/ClipsDeHudl";
import { aviso } from "@/lib/avisos";
import { faltaMarcar, listaDeTrabajo, montajePendiente, normalizaDocEdicion, normalizaEdicion, type DocEdicionClips, type EdicionClips, type SubidaYoutube } from "@/lib/clips-edicion";
import { listasDelEquipo, pesoLegible, type DocHudlClips, type ListaConId } from "@/lib/hudl-clips";
import { cortesBaseLista, cortesDelMontaje, nombreDeLista, normalizaDocHudlMontaje, type CorteHudlMontado, type DocHudlMontaje, type MontajeLista } from "@/lib/hudl-montaje";

const duracion = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const fechaCorta = (iso?: string) => (iso ? iso.slice(5, 10).split("-").reverse().join("/") : "");
const enLaWeb = (url: string) => url.replace(/^https?:\/\/[^/]+/, "");

/* Un color por etiqueta de Wyscout, estable: el mismo en el capítulo y en su clip. */
const PALETA = ["#E8735F", "#A98BF0", "#C8A96B", "#4F8FE8", "#3FBF9B", "#6FC3E8", "#E8B44F", "#E85F8A", "#5FD0C8", "#F59A5F"];
const colorDe = (clave: string) => PALETA[[...clave].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) >>> 0, 7) % PALETA.length];

type Capitulo = { clave: string; titulo: string; desde: number; cortes: number };

function capitulosDe(cortes: CorteHudlMontado[]): Capitulo[] {
  const lista: Capitulo[] = [];
  cortes.forEach((c, i) => {
    const ultimo = lista[lista.length - 1];
    if (ultimo && ultimo.clave === c.fortaleza) ultimo.cortes++;
    else lista.push({ clave: c.fortaleza, titulo: c.titulo || c.que, desde: i, cortes: 1 });
  });
  return lista;
}

function TarjetaLista({
  lista,
  m,
  escudo,
  edicion,
  onEditar,
  onMontar,
  onSubido,
}: {
  lista: ListaConId;
  m: MontajeLista | null;
  escudo: string | null;
  edicion: EdicionClips | null;
  onEditar: () => void;
  onMontar: () => Promise<void>;
  onSubido: (s: Omit<SubidaYoutube, "en">) => void;
}) {
  /* Editar y lo pendiente de marcar, sólo el administrador (2.ª ronda de jueces, 11/12). */
  const { admin } = useAdmin();
  const video = useRef<HTMLVideoElement>(null);
  const [activo, setActivo] = useState(-1);
  const [pidiendo, setPidiendo] = useState(false);
  const nombre = m?.jugador || nombreDeLista(lista) || lista.titulo;
  const cortes = useMemo(() => m?.cortes ?? [], [m]);
  const portada = m?.portada ?? 0;
  const inicios = useMemo(() => cortes.reduce<number[]>((acc, c, n, todos) => [...acc, n === 0 ? portada : acc[n - 1] + todos[n - 1].dura], []), [cortes, portada]);
  const capitulos = useMemo(() => capitulosDe(cortes), [cortes]);
  const capituloActivo = capitulos.findIndex((c) => activo >= c.desde && activo < c.desde + c.cortes);
  const montando = montajePendiente(edicion, m?.montaje);
  const pendientesDeMarca = useMemo(() => faltaMarcar(listaDeTrabajo(m ? cortesDelMontaje(m) : cortesBaseLista(lista), edicion)).length, [m, lista, edicion]);
  const clips = lista.clips.length;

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
  const monta = async () => {
    setPidiendo(true);
    try {
      await onMontar();
    } finally {
      setPidiendo(false);
    }
  };

  return (
    <article className="group relative min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.05] to-white/[0.015] shadow-[0_20px_60px_-30px_rgba(0,0,0,0.8)]">
      <div className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full blur-3xl" style={{ background: colorDe(cortes[0]?.fortaleza ?? lista.titulo), opacity: 0.12 }} />

      <header className="relative flex items-center gap-3 px-4 pt-4">
        {escudo ? <img src={escudo} alt="" className="h-9 w-9 shrink-0 object-contain" /> : null}
        <div className="min-w-0">
          <h3 className="truncate text-lg font-black tracking-tight text-white">{nombre}</h3>
          <p className="text-[12px] text-white/55">
            {lista.rival} · lista de Hudl «{lista.titulo}» · {clips} {clips === 1 ? "clip" : "clips"}
          </p>
        </div>
        {m?.segundos ? <span className="ml-auto shrink-0 rounded-full border border-white/15 px-2 py-0.5 text-[11px] tabular-nums text-white/70">{duracion(m.segundos)}</span> : null}
      </header>

      {m?.url ? (
        <>
          <VideoConPortada
            src={enLaWeb(m.url)}
            videoRef={video}
            onTimeUpdate={alAvanzar}
            nombre={nombre}
            detalle={`${lista.rival} · lista de Hudl`}
            escudo={escudo}
            clips={cortes.length}
            segundos={m.segundos}
            acento={colorDe(cortes[0]?.fortaleza ?? lista.titulo)}
          />
          <div className="relative mt-2 flex flex-wrap items-center gap-2 px-4">
{admin && (
            <button type="button" onClick={onEditar} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#C8A96B]/50 bg-[#C8A96B]/10 px-3 text-[12.5px] font-semibold text-[#E2CB94] hover:bg-[#C8A96B]/20">
              <Scissors className="h-4 w-4" /> Editar clips
            </button>
            )}
            {m.ruta && <SubirYoutubeRival nombre={nombre} equipo={lista.rival} ruta={m.ruta} segundos={m.segundos} subido={edicion?.youtube} onSubido={onSubido} />}
            <button
              type="button"
              onClick={() => descargaZip([lista], lista.titulo, aqui())}
              title={`Los clips sueltos de Hudl en un .zip · ${pesoLegible(pesoDe([lista]))}`}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[12.5px] font-semibold text-white/80 hover:text-white"
            >
              <Download className="h-4 w-4" /> Descargar clips
            </button>
            {montando ? (
              <span className="text-[11.5px] text-white/55">Montaje pedido al ordenador del club</span>
            ) : pendientesDeMarca && admin ? (
              <button type="button" onClick={onEditar} className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-amber-200 hover:underline">
                <Crosshair className="h-3.5 w-3.5" /> Te falta indicar al jugador en {pendientesDeMarca === 1 ? "1 clip" : `${pendientesDeMarca} clips`}
              </button>
            ) : null}
          </div>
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
                    <span className="h-2 w-2 rounded-full" style={{ background: colorDe(c.clave) }} />
                    {c.titulo}
                    <span className="font-normal tabular-nums text-white/40">{c.cortes}</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
          <ol className="relative mt-2 flex flex-wrap gap-1.5 px-4 pb-4">
            {cortes.map((c, i) => (
              <li key={`${c.partido}-${i}`}>
                <button
                  type="button"
                  onClick={() => salta(i)}
                  title={[c.que, c.rival ? `vs ${c.rival}` : "", fechaCorta(c.fecha)].filter(Boolean).join(" · ")}
                  className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition max-sm:min-h-10 ${
                    activo === i ? "border-white/60 bg-white/15 text-white" : "border-white/10 bg-white/[0.03] text-white/70 hover:border-white/30 hover:text-white"
                  }`}
                >
                  <span className="h-2 w-2 rounded-full" style={{ background: colorDe(c.fortaleza) }} />
                  {c.titulo || c.que}
                  {c.fecha ? ` · ${fechaCorta(c.fecha)}` : ""}
                  <span className="text-white/40">{c.rival ? equipoCorto(c.rival) : ""}</span>
                </button>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <div className="relative flex flex-wrap items-center gap-2 px-4 pb-4 pt-3">
          {montando || m?.montaje?.ok === false ? (
            <p className="text-[12px] text-white/55">{montando ? "Montaje pedido al ordenador del club" : `El último montaje no salió: ${m?.montaje?.texto ?? ""}`}</p>
          ) : null}
          {!montando && (
            <button type="button" onClick={() => void monta()} disabled={pidiendo || !clips} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#C8A96B] px-3 text-[12.5px] font-bold text-[#0B0F14] disabled:opacity-45">
              {pidiendo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Film className="h-4 w-4" />} Montar vídeo
            </button>
          )}
          {clips > 0 && (
            <button type="button" onClick={() => descargaZip([lista], lista.titulo, aqui())} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[12.5px] font-semibold text-white/80 hover:text-white">
              <Download className="h-4 w-4" /> Descargar clips
            </button>
          )}
        </div>
      )}
    </article>
  );
}

/** La subsección entera para el rival elegido. */
export function ClipsHudlRival({
  equipo,
  docHudl,
  escudo,
  onAbrir,
  escudoDe,
}: {
  equipo: string;
  docHudl: DocHudlClips | null;
  escudo: string | null;
  /** La mesa de Hudl (11/12/2026): lleva a la pestaña del rival de esa lista. */
  onAbrir: (rival: string) => void;
  escudoDe: (equipo: string) => string | null;
}) {
  const [doc, setDoc] = useState<DocHudlMontaje | null>(null);
  const [error, setError] = useState("");
  const [ediciones, setEdiciones] = useState<DocEdicionClips>({ jugadores: {} });
  const [editando, setEditando] = useState<string | null>(null);
  const [testigo, setTestigo] = useState(0);

  useEffect(() => {
    let vivo = true;
    fetch("/api/opta/clips-jugador?hudl=1", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!vivo) return;
        if (j?.ok) setDoc(normalizaDocHudlMontaje(j.doc));
        else setError(j?.error ?? "No se ha podido leer.");
      })
      .catch(() => vivo && setError("No se ha podido leer."));
    fetch("/api/opta/clips-edicion?seccion=hudl", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => vivo && j?.ok && setEdiciones(normalizaDocEdicion(j.doc, "hudl")))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [testigo]);

  const recarga = useCallback(() => setTestigo((n) => n + 1), []);
  const guardaEdicion = useCallback((id: string, e: EdicionClips) => setEdiciones((d) => ({ jugadores: { ...d.jugadores, [id]: e } })), []);

  const manda = async (cuerpo: Record<string, unknown>) => {
    const r = await fetch("/api/opta/clips-edicion", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ seccion: "hudl", ...cuerpo }) });
    const j = (await r.json()) as { ok?: boolean; edicion?: EdicionClips; error?: string };
    if (!j.ok) throw new Error(j.error ?? "No se ha podido guardar.");
    const e = normalizaEdicion(j.edicion, "hudl");
    if (e && typeof cuerpo.clave === "string") guardaEdicion(cuerpo.clave, e);
    return e;
  };

  const listas = useMemo(() => listasDelEquipo(docHudl, equipo).filter((l) => l.clips.length), [docHudl, equipo]);

  /* Las montadas primero; dentro, la más reciente. */
  const ordenadas = useMemo(() => [...listas].sort((a, b) => Number(Boolean(doc?.listas[b.id]?.url)) - Number(Boolean(doc?.listas[a.id]?.url))), [listas, doc]);

  const abierta = editando ? (doc?.listas[editando] ?? null) : null;
  const listaAbierta = editando ? (listas.find((l) => l.id === editando) ?? null) : null;
  const vista = useMemo<VistaClips | null>(() => {
    if (!abierta?.url) return null;
    let t = abierta.portada ?? 0;
    const tramos: Record<string, { inicio: number; dura: number; antes?: number; despues?: number; marcado?: boolean; tMarca?: number }> = {};
    for (const c of abierta.cortes) {
      tramos[`${c.partido}|${c.parte}|${c.segundo}`] = { inicio: t, dura: c.dura, antes: c.antes, despues: c.despues, marcado: Boolean(c.marcado), tMarca: c.tMarca };
      t += c.dura;
    }
    return { completo: enLaWeb(abierta.url), tramos };
  }, [abierta]);

  const mesa = <MesaHudl docHudl={docHudl} montaje={doc} ediciones={ediciones} rivalElegido={equipo} onAbrir={onAbrir} escudoDe={escudoDe} />;

  if (!listas.length) {
    return (
      <>
      {mesa}
      <p id="clips-hudl-rival" className="scroll-mt-20 mt-5 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/70">
        De {equipo} todavía no hay listas en Hudl. Crea una titulada «RIVAL - JUGADOR» (por ejemplo «ZARAGOZA - JARDI») con sus clips de Wyscout: se corta y se monta sola cada noche o al pulsar «Pedir a Hudl».
      </p>
      </>
    );
  }

  return (
    <>
      {mesa}
      <div id="clips-hudl-rival" className="mt-5 flex scroll-mt-20 flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-white/55">
        <span className="inline-flex items-center gap-1.5">
          <Film className="h-3.5 w-3.5" /> {listas.length} {listas.length === 1 ? "lista" : "listas"} de Hudl · {listas.reduce((s, l) => s + l.clips.length, 0)} clips
        </span>
        {doc?.actualizado && <span>Montado el {new Date(doc.actualizado).toLocaleString("es-ES", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>}
        <span className="ml-auto inline-flex items-center gap-2">
          <span className="max-sm:hidden">Una lista en Hudl titulada «RIVAL - JUGADOR»</span>
          <BotonPedir faltan={0} />
        </span>
      </div>
      {error && <p className="mt-4 rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}

      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        {ordenadas.map((l) => (
          <TarjetaLista
            key={l.id}
            lista={l}
            m={doc?.listas[l.id] ?? null}
            escudo={escudo}
            edicion={ediciones.jugadores[l.id] ?? null}
            onEditar={() => setEditando(l.id)}
            onMontar={async () => {
              try {
                await manda({ clave: l.id, cortes: cortesBaseLista(l), pedir: true, nombre: nombreDeLista(l) || l.titulo, detalle: `${l.rival} · Hudl` });
                aviso.exito("Pedido al ordenador del club", "Te aviso al acabar (aquí y por correo); suele tardar unos minutos.");
              } catch (e) {
                aviso.error("No se ha podido pedir el montaje", e instanceof Error ? e.message : String(e));
              }
            }}
            onSubido={(s) =>
              void manda({ clave: l.id, youtube: s }).catch(() => {
                /* el enlace ya está en la ficha; aquí sólo no se enseña */
              })
            }
          />
        ))}
      </div>

      {abierta && listaAbierta && editando && vista && (
        <EditorClips
          key={editando}
          seccion="hudl"
          clave={editando}
          nombre={abierta.jugador || nombreDeLista(abierta) || abierta.titulo}
          subtitulo={`${abierta.rival} · lista de Hudl «${abierta.titulo}»`}
          base={(() => {
            /* Lo montado y, detrás, los clips de la lista que aún no están en el vídeo (quitados de entrada). */
            const montados = cortesDelMontaje(abierta);
            const ya = new Set(montados.map((c) => c.clave));
            return [...montados, ...cortesBaseLista(listaAbierta).filter((c) => !ya.has(c.clave)).map((c) => ({ ...c, fuera: true }))];
          })()}
          fotos={abierta.fotos ?? {}}
          candidatos={[]}
          edicion={ediciones.jugadores[editando] ?? null}
          montaje={abierta.montaje}
          vista={vista}
          onGuardado={(e) => guardaEdicion(editando, e)}
          onMontado={recarga}
          onCerrar={() => setEditando(null)}
          extra={
            abierta.ruta ? (
              <SubirYoutubeRival
                nombre={abierta.jugador || nombreDeLista(abierta) || abierta.titulo}
                equipo={abierta.rival}
                ruta={abierta.ruta}
                segundos={abierta.segundos}
                subido={ediciones.jugadores[editando]?.youtube}
                onSubido={(s) => void manda({ clave: editando, youtube: s }).catch(() => undefined)}
              />
            ) : null
          }
        />
      )}
    </>
  );
}
