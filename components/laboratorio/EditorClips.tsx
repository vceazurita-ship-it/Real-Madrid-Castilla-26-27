"use client";

/**
 * EL EDITOR DEL VÍDEO POR CLIPS (29/11/2026) · sólo administrador.
 *
 * Lo comparten /laboratorio/jugadores-rival y /laboratorio/clips-propios. El
 * analista: «que cada clip que compone el vídeo completo pueda quitarse o
 * añadirse, acortarse o alargarse de manera independiente; que se pueda pedir
 * algún clip más y ofrezca varios de Opta para elegir», y de la lupa: «si en
 * algún vídeo no eres capaz, prefiero que no lo hagas y me pidas que yo te lo
 * indique».
 *
 * - La lista de clips en orden: miniatura (el fotograma del instante de la
 *   acción), rótulo, «Ver» (en el vídeo montado), subir/bajar, quitar o volver
 *   a poner y los segundos antes y después de la acción.
 * - El capítulo y el rótulo de cada clip, editables con el lápiz (30/11/2026);
 *   «Por defecto» vuelve a los del montaje.
 * - «Marcar al jugador»: el clip en vídeo (02/12/2026: se para en cualquier
 *   momento) o la foto; se toca al jugador y se guardan el
 *   punto y el instante. «No se le ve» lo saca de los pendientes sin marca.
 * - «Pedir más clips»: candidatos de Opta que no entraron, para elegir.
 * - Se guarda solo (en /api/opta/clips-edicion) y «Volver a montar» deja el
 *   encargo al ordenador del club; avisa al acabar (AvisoEncargos) y aquí se
 *   vuelve a leer el vídeo.
 * Las reglas (topes, duración, firma) están en lib/clips-edicion.ts.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Check, Crosshair, EyeOff, ImageOff, Loader2, Minus, Pencil, Play, Plus, RotateCcw, Sparkles, Trash2, Undo2, X } from "lucide-react";

import { aviso, enPalabras } from "@/lib/avisos";
import { marcaAvisoVisto } from "@/lib/aviso-hecho";
import { claveVisto } from "@/lib/clips-avisos";
import { enApp } from "@/lib/opta-clips-castilla";
import { estadoEncargo, type Mantenimiento } from "@/lib/mantenimiento";
import {
  anadeCandidatos,
  cambiaCorte,
  candidatosLibres,
  duracionPrevista,
  faltaMarcar,
  LIMITES,
  listaDeTrabajo,
  montajePendiente,
  mueve,
  PORTADA_CASTILLA,
  PORTADA_HUDL,
  PORTADA_RIVAL,
  reloj,
  sobraDelTope,
  textoFaltaMarcar,
  TOPE_RIVAL_SEGUNDOS,
  type CandidatoClip,
  type CorteEditado,
  type EdicionClips,
  type MontajeHecho,
  type EfectosCorte,
  type MedidaMontada,
  type PuntoJugador,
  type SeccionClips,
  tDesdeVisto,
  vistoDesdeT,
} from "@/lib/clips-edicion";

/** Cómo se ve cada clip montado: un trozo del vídeo completo (rival) o su propio fichero (los nuestros). */
/* 02/12/2026: con lo que se montó de cada clip (segundos y si llevaba marca), para marcar en cualquier momento del vídeo. */
/* tMarca: el t de la marca con la que se MONTÓ el clip (03/12/2026); sin él, 0 (las marcas de antes eran en el instante de la acción). */
export type MedidaVista = { antes?: number; despues?: number; marcado?: boolean; tMarca?: number };
export type VistaClips =
  | { completo: string; tramos: Record<string, { inicio: number; dura: number } & MedidaVista> }
  | { clips: Record<string, string>; medidas?: Record<string, MedidaVista & { dura?: number }> };

const minuto = (segundo: number) => `${Math.floor(segundo / 60) + 1}'`;
const fechaCorta = (iso?: string) => (iso ? iso.slice(5, 10).split("-").reverse().join("/") : "");
const seg = (n: number) => `${String(n).replace(".", ",")} s`;

/** Los efectos del vídeo del canal que se pueden apagar en cada clip (lib/clips-edicion.ts, scripts/vision/marca-jugador.py). */
const EFECTOS_CLIP = [
  { clave: "pausa", nombre: "Pausa con lupa y franja", ayuda: "Como el vídeo del canal: se congela, se apaga la imagen, se abre una caja con lupa sobre el jugador y una franja con el rótulo." },
  { clave: "haz", nombre: "Haz de luz a cámara lenta", ayuda: "Antes de la pausa, un cono de luz baja hasta sus pies y el vídeo va a la mitad de velocidad." },
] as const;

export function EditorClips({
  seccion,
  clave,
  nombre,
  subtitulo,
  base,
  fotos,
  candidatos,
  edicion,
  montaje,
  vista,
  onGuardado,
  onMontado,
  onCerrar,
  extra,
}: {
  seccion: SeccionClips;
  /** La entrada en el documento de edición (rival: playerId; nuestros: `partido|playerId`). */
  clave: string;
  nombre: string;
  subtitulo: string;
  base: CorteEditado[];
  fotos: Record<string, string>;
  candidatos: CandidatoClip[];
  edicion: EdicionClips | null;
  montaje: MontajeHecho | null | undefined;
  vista: VistaClips;
  onGuardado: (e: EdicionClips) => void;
  /** El ordenador del club ha acabado de montar: hay que volver a leer el vídeo. */
  onMontado: () => void;
  onCerrar: () => void;
  extra?: ReactNode;
}) {
  const [lista, setLista] = useState<CorteEditado[]>(() => listaDeTrabajo(base, edicion));
  const [guardando, setGuardando] = useState<"" | "pendiente" | "guardando" | "error">("");
  const [pidiendo, setPidiendo] = useState(false);
  const [pedidoEn, setPedidoEn] = useState(edicion?.pedidoEn ?? "");
  const [marcando, setMarcando] = useState<string | null>(null);
  const [eligiendo, setEligiendo] = useState(false);
  const [viendo, setViendo] = useState<string | null>(null);
  const reloj_ = useRef<number | undefined>(undefined);
  const ultima = useRef<CorteEditado[] | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const finTramo = useRef<number | null>(null);

  const portada = seccion === "rival" ? PORTADA_RIVAL : seccion === "hudl" ? PORTADA_HUDL : PORTADA_CASTILLA;
  const total = duracionPrevista(lista, portada);
  const sobra = sobraDelTope(lista, seccion);
  const faltan = faltaMarcar(lista);
  const libres = useMemo(() => candidatosLibres(candidatos, lista), [candidatos, lista]);
  const lim = LIMITES[seccion];
  /* El encargo acabó sin contestar a este pedido (sin el Chrome de Opta, por ejemplo): se dice y se puede volver a pedir. */
  const [cerrado, setCerrado] = useState<{ pedidoEn: string; ok: boolean; texto: string } | null>(null);
  const pendiente = montajePendiente(pedidoEn ? { cortes: [], actualizado: "", pedidoEn } : null, montaje) && cerrado?.pedidoEn !== pedidoEn;

  /* ---------------- guardar (solo, medio segundo después del último cambio) ---------------- */

  const manda = useCallback(
    async (cortes: CorteEditado[], pedir = false) => {
      const r = await fetch("/api/opta/clips-edicion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seccion, clave, cortes, ...(pedir ? { pedir: true, nombre, detalle: subtitulo } : {}) }),
      });
      const j = (await r.json().catch(() => null)) as { ok?: boolean; error?: string; edicion?: EdicionClips } | null;
      if (!r.ok || !j?.ok || !j.edicion) throw new Error(j?.error ?? `El servidor respondió ${r.status}`);
      onGuardado(j.edicion);
      return j.edicion;
    },
    [clave, nombre, onGuardado, seccion, subtitulo],
  );

  const guardaYa = useCallback(async () => {
    window.clearTimeout(reloj_.current);
    const cortes = ultima.current;
    if (!cortes) return true;
    ultima.current = null;
    setGuardando("guardando");
    try {
      await manda(cortes);
      setGuardando("");
      return true;
    } catch (error) {
      ultima.current = ultima.current ?? cortes;
      setGuardando("error");
      aviso.error("No se ha guardado lo editado", enPalabras(error));
      return false;
    }
  }, [manda]);

  const cambia = (nueva: CorteEditado[]) => {
    setLista(nueva);
    ultima.current = nueva;
    setGuardando("pendiente");
    window.clearTimeout(reloj_.current);
    reloj_.current = window.setTimeout(() => void guardaYa(), 700);
  };

  /* Al cerrar con algo sin mandar, se manda. */
  const cierra = async () => {
    if (ultima.current) await guardaYa();
    onCerrar();
  };

  /* ---------------- volver a montar ---------------- */

  const monta = async () => {

    if (!lista.some((c) => !c.fuera)) {
      aviso.aviso("No queda ningún clip en el vídeo");
      return;
    }
    setPidiendo(true);
    window.clearTimeout(reloj_.current);
    ultima.current = null;
    try {
      const e = await manda(lista, true);
      setGuardando("");
      setPedidoEn(e.pedidoEn ?? "");
      /* Ya lo sabe: el aviso de «pendiente» no le vuelve a salir al entrar (04/12/2026). */
      if (e.pedidoEn) marcaAvisoVisto(claveVisto({ seccion, clave, estado: "pendiente", pedidoEn: e.pedidoEn }));
      aviso.exito("Pedido al ordenador del club", faltan.length ? `${textoFaltaMarcar(faltan.length)}: esos salen sin marca. Te aviso al acabar.` : "Te aviso al acabar (aquí y por correo); suele tardar unos minutos.");
    } catch (error) {
      aviso.error("No se ha podido pedir el montaje", enPalabras(error));
    } finally {
      setPidiendo(false);
    }
  };

  /* Mientras se monta, se mira cada 20 s si el ordenador del club ya ha acabado. */
  useEffect(() => {
    if (!pendiente) return;
    let parado = false;
    const mira = async () => {
      try {
        const r = await fetch("/api/mantenimiento", { cache: "no-store" });
        const j = (await r.json()) as { ok?: boolean; estado?: Mantenimiento };
        const e = j.estado?.["clips-video"];
        if (!parado && e?.hechoEn && Date.parse(e.hechoEn) > Date.parse(pedidoEn) && estadoEncargo("clips-video", e) === "libre") {
          setCerrado({ pedidoEn, ok: e.ok !== false, texto: (e.resultado ?? "").replace(/^RESUMEN:\s*/i, "") });
          onMontado();
        }
      } catch {
        /* se vuelve a mirar */
      }
    };
    const id = window.setInterval(() => void mira(), 20_000);
    return () => {
      parado = true;
      window.clearInterval(id);
    };
  }, [onMontado, pedidoEn, pendiente]);

  /* ---------------- ver un clip ---------------- */

  const ver = (c: CorteEditado) => {
    setViendo(c.clave);
    const v = video.current;
    if (!v) return;
    if ("tramos" in vista) {
      const t = vista.tramos[c.clave];
      if (!t) return;
      finTramo.current = t.inicio + t.dura;
      v.currentTime = t.inicio + 0.05;
      void v.play().catch(() => undefined);
    }
  };
  const srcVista = "completo" in vista ? vista.completo : viendo ? vista.clips[viendo] : undefined;

  /* El clip montado de un corte, para marcar sobre el vídeo (02/12/2026). */
  const clipDe = (c: CorteEditado): ClipParaMarcar | null => {
    if ("tramos" in vista) {
      const t = vista.tramos[c.clave];
      if (!t) return null;
      return { src: vista.completo, inicio: t.inicio, dura: t.dura, antes: t.antes ?? c.antes, despues: t.despues ?? c.despues, marcado: Boolean(t.marcado), tMarca: t.tMarca ?? 0 };
    }
    const src = vista.clips[c.clave];
    if (!src) return null;
    const m = vista.medidas?.[c.clave];
    return { src, inicio: 0, dura: m?.dura, antes: m?.antes ?? c.antes, despues: m?.despues ?? c.despues, marcado: Boolean(m?.marcado), tMarca: m?.tMarca ?? 0 };
  };
  const enMontaje = (c: CorteEditado) => ("tramos" in vista ? Boolean(vista.tramos[c.clave]) : Boolean(vista.clips[c.clave]));

  const corteMarcando = lista.find((c) => c.clave === marcando) ?? null;

  /*
  | LAS ETIQUETAS DE CADA CLIP (30/11/2026, el analista: «las etiquetas que pones
  | en cada clip que también sean editables si quiero, aunque por defecto ya lo
  | tengan»). El capítulo (arriba, en dorado) y el rótulo (qué hace) se cambian
  | aquí; «Por defecto» vuelve a lo que puso el montaje. Salen en el vídeo al
  | volver a montarlo (la firma de lib/clips-edicion.ts cuenta los textos).
  */
  const [editandoTexto, setEditandoTexto] = useState<string | null>(null);
  const porDefecto = useMemo(() => new Map(base.map((c) => [c.clave, c])), [base]);

  return (
    <div className="modal-veil fixed inset-0 z-[80] flex items-stretch justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={`Editar el vídeo de ${nombre}`}>
      <div className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden border border-white/10 bg-[#0B0F14] text-white shadow-2xl sm:max-h-[94vh] sm:rounded-2xl">
        {/* Cabecera */}
        <header className="flex flex-wrap items-start gap-3 border-b border-white/10 px-4 py-3">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-black tracking-tight">Editar el vídeo de {nombre}</h2>
            <p className="truncate text-[12px] text-white/55">{subtitulo}</p>
          </div>
          <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[12px] font-semibold tabular-nums border-white/15 text-white/75`}>
            {reloj(total)}
            {sobra > 0 ? ` · ${seg(sobra)} más de ${reloj(TOPE_RIVAL_SEGUNDOS)}` : ""}
          </span>
          <button type="button" onClick={() => void cierra()} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/15 text-white/70 hover:text-white" aria-label="Cerrar">
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {/* Avisos: lo que falta por marcar (el tope de 2 min ya no bloquea: 01/12/2026) */}
          {faltan.length > 0 && (
            <div className="mx-4 mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-amber-300/40 bg-amber-400/10 px-3 py-2 text-[13px] text-amber-100">
              <Crosshair className="h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1">
                {textoFaltaMarcar(faltan.length)}. Esos clips salen sin marca: la lupa automática está apagada porque se equivocaba de jugador.
              </span>
              {faltan.some((c) => fotos[c.clave]) && (
                <button type="button" onClick={() => setMarcando(faltan.find((c) => fotos[c.clave])!.clave)} className="min-h-9 rounded-lg border border-amber-200/50 px-3 font-semibold hover:bg-amber-400/10">
                  Marcar ahora
                </button>
              )}
            </div>
          )}
          {cerrado && cerrado.pedidoEn === pedidoEn && montajePendiente({ cortes: [], actualizado: "", pedidoEn }, montaje) && (
            <p className={`mx-4 mt-3 rounded-xl border px-3 py-2 text-[12px] ${cerrado.ok ? "border-white/15 bg-white/[0.04] text-white/75" : "border-red-400/40 bg-red-500/10 text-red-100"}`}>
              El ordenador del club ha terminado sin montar este vídeo{cerrado.texto ? `: ${cerrado.texto}` : ""}. Puedes volver a pedirlo.
            </p>
          )}
          {montaje && !pendiente && montaje.pedidoEn && (
            <p className={`mx-4 mt-3 rounded-xl border px-3 py-2 text-[12px] ${montaje.ok ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-100" : "border-red-400/40 bg-red-500/10 text-red-100"}`}>
              Último montaje ({new Date(montaje.en).toLocaleString("es-ES", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}): {montaje.texto ?? (montaje.ok ? "hecho" : "no ha salido")}
            </p>
          )}

          {/* El vídeo montado, para ver cada clip */}
          <div className="mx-4 mt-3 overflow-hidden rounded-xl border border-white/10 bg-black">
            {srcVista ? (
              <video
                ref={video}
                key={"completo" in vista ? vista.completo : srcVista}
                src={srcVista}
                controls
                playsInline
                preload="metadata"
                autoPlay={!("completo" in vista)}
                className="aspect-video max-h-[38vh] w-full"
                onTimeUpdate={(e) => {
                  if (finTramo.current != null && e.currentTarget.currentTime >= finTramo.current) {
                    e.currentTarget.pause();
                    finTramo.current = null;
                  }
                }}
              />
            ) : (
              <div className="grid aspect-video max-h-[38vh] w-full place-items-center text-[13px] text-white/50">Pulsa «Ver» en un clip.</div>
            )}
          </div>
          <p className="mx-4 mt-1 text-[11px] text-white/40">Lo que se ve es el vídeo montado ahora; los cambios salen al volver a montarlo.</p>

          {/* Los efectos del canal, para todos los clips marcados de una vez */}
          {lista.some((c) => c.punto && !c.fuera) && (
            <div className="mx-4 mt-3 flex flex-wrap items-center gap-1.5 text-[12px] text-white/60">
              <span>Efectos del vídeo del canal en los clips marcados:</span>
              {EFECTOS_CLIP.map((ef) => {
                const marcados = lista.filter((c) => c.punto && !c.fuera);
                const todos = marcados.every((c) => c.efectos?.[ef.clave] !== false);
                return (
                  <button
                    key={ef.clave}
                    type="button"
                    aria-pressed={todos}
                    title={ef.ayuda}
                    onClick={() =>
                      cambia(
                        marcados.reduce(
                          (acc, c) => cambiaCorte(acc, c.clave, { efectos: { ...c.efectos, [ef.clave]: todos ? false : undefined } }, seccion),
                          lista,
                        ),
                      )
                    }
                    className={`inline-flex h-7 items-center rounded-full border px-2.5 text-[11.5px] ${todos ? "border-[#C8A96B]/60 bg-[#C8A96B]/10 text-[#E2CB94]" : "border-white/15 text-white/50"}`}
                  >
                    {ef.nombre}: {todos ? "sí" : "no"}
                  </button>
                );
              })}
            </div>
          )}

          {/* La lista */}
          <ol className="mt-3 space-y-1.5 px-4 pb-4">
            {lista.map((c, i) => {
              const foto = fotos[c.clave];
              return (
                <li key={c.clave} className={`rounded-xl border px-2 py-2 ${c.fuera ? "border-white/[0.06] bg-white/[0.01] opacity-55" : viendo === c.clave ? "border-[#C8A96B]/60 bg-[#C8A96B]/10" : "border-white/10 bg-white/[0.025]"}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex flex-col">
                      <button type="button" aria-label="Subir" disabled={i === 0} onClick={() => cambia(mueve(lista, c.clave, -1))} className="grid h-6 w-7 place-items-center text-white/60 hover:text-white disabled:opacity-25">
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" aria-label="Bajar" disabled={i === lista.length - 1} onClick={() => cambia(mueve(lista, c.clave, 1))} className="grid h-6 w-7 place-items-center text-white/60 hover:text-white disabled:opacity-25">
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => foto && setMarcando(c.clave)}
                      disabled={!foto}
                      title={foto ? "Marcar al jugador en esta imagen" : "La imagen llega con el próximo montaje"}
                      className="relative h-[54px] w-24 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-black/60"
                    >
                      {foto ? (
                        <>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={enApp(foto)} alt="" loading="lazy" className="h-full w-full object-cover" />
                          {c.punto && <span className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#C8A96B] bg-black/40" style={{ left: `${c.punto.x * 100}%`, top: `${c.punto.y * 100}%` }} />}
                        </>
                      ) : (
                        <ImageOff className="mx-auto h-4 w-4 text-white/30" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1 basis-40">
                      {editandoTexto === c.clave ? (
                        <div className="space-y-1">
                          <label className="flex items-center gap-1.5 text-[11px] text-white/45">
                            <span className="w-14 shrink-0">Capítulo</span>
                            <input
                              value={c.titulo ?? ""}
                              maxLength={80}
                              onChange={(e) => cambia(cambiaCorte(lista, c.clave, { titulo: e.target.value }, seccion))}
                              placeholder="Remate · de cabeza"
                              className="h-8 min-w-0 flex-1 rounded-md border border-[#C8A96B]/40 bg-black/40 px-2 text-[13px] font-semibold text-[#E2CB94] outline-none focus:border-[#C8A96B]"
                            />
                          </label>
                          <label className="flex items-center gap-1.5 text-[11px] text-white/45">
                            <span className="w-14 shrink-0">Rótulo</span>
                            <input
                              value={c.que}
                              maxLength={120}
                              onChange={(e) => cambia(cambiaCorte(lista, c.clave, { que: e.target.value }, seccion))}
                              onKeyDown={(e) => e.key === "Enter" && setEditandoTexto(null)}
                              placeholder="Gol de cabeza al segundo palo tras centro"
                              className="h-8 min-w-0 flex-1 rounded-md border border-white/20 bg-black/40 px-2 text-[13px] text-white outline-none focus:border-white/50"
                            />
                          </label>
                          <div className="flex gap-1.5 pl-[3.875rem]">
                            <button type="button" onClick={() => setEditandoTexto(null)} className="inline-flex h-7 items-center gap-1 rounded-md border border-white/15 px-2 text-[11.5px] text-white/80 hover:text-white">
                              <Check className="h-3 w-3" /> Hecho
                            </button>
                            {porDefecto.has(c.clave) && (porDefecto.get(c.clave)!.titulo !== c.titulo || porDefecto.get(c.clave)!.que !== c.que) && (
                              <button
                                type="button"
                                onClick={() => cambia(cambiaCorte(lista, c.clave, { titulo: porDefecto.get(c.clave)!.titulo, que: porDefecto.get(c.clave)!.que }, seccion))}
                                className="inline-flex h-7 items-center gap-1 rounded-md border border-white/15 px-2 text-[11.5px] text-white/70 hover:text-white"
                              >
                                <RotateCcw className="h-3 w-3" /> Por defecto
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setEditandoTexto(c.clave)}
                          title="Cambiar el capítulo y el rótulo de este clip"
                          className="group flex w-full min-w-0 items-center gap-1 text-left text-[13px] font-semibold text-white"
                        >
                          <span className="mr-0.5 tabular-nums text-white/40">{i + 1}.</span>
                          <span className="truncate">
                            {c.titulo ? <span className="text-[#E2CB94]">{c.titulo} · </span> : null}
                            {c.que || <span className="font-normal italic text-white/45">sin rótulo</span>}
                          </span>
                          <Pencil className="h-3 w-3 shrink-0 text-white/35 group-hover:text-white/80" />
                        </button>
                      )}
                      <p className="truncate text-[11.5px] text-white/55">
                        {[c.rival ? `vs ${c.rival}` : "", fechaCorta(c.fecha), seccion === "hudl" ? "" : `${minuto(c.segundo)}`].filter(Boolean).join(" · ")}
                        {c.nuevo && !enMontaje(c) ? <span className="ml-1.5 rounded-full border border-sky-300/40 px-1.5 text-[11px] text-sky-200">nuevo: se corta al montar</span> : null}
                        {c.punto ? <span className="ml-1.5 text-[#E2CB94]">· jugador marcado</span> : c.sinJugador ? <span className="ml-1.5 text-white/45">· no se le ve</span> : !c.fuera ? <span className="ml-1.5 text-amber-200/90">· sin marcar</span> : null}
                      </p>
                      {/* Los efectos del vídeo del canal, sólo en los clips con el jugador marcado */}
                      {c.punto && !c.fuera && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {EFECTOS_CLIP.map((ef) => {
                            const puesto = c.efectos?.[ef.clave] !== false;
                            return (
                              <button
                                key={ef.clave}
                                type="button"
                                aria-pressed={puesto}
                                title={ef.ayuda}
                                onClick={() => cambia(cambiaCorte(lista, c.clave, { efectos: { ...c.efectos, [ef.clave]: puesto ? false : undefined } }, seccion))}
                                className={`inline-flex h-6 items-center rounded-full border px-2 text-[10.5px] ${puesto ? "border-[#C8A96B]/60 bg-[#C8A96B]/10 text-[#E2CB94]" : "border-white/10 text-white/40 line-through"}`}
                              >
                                {ef.nombre}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    {/* Segundos antes y después de la acción */}
                    {(["antes", "despues"] as const).map((lado) => (
                      <div key={lado} className="flex items-center gap-0.5 text-[11.5px]" title={lado === "antes" ? "Segundos antes de la acción" : "Segundos después de la acción"}>
                        <span className="w-11 text-right text-white/45">{lado === "antes" ? "antes" : "después"}</span>
                        <button type="button" aria-label={`Menos ${lado}`} disabled={c.fuera || c[lado] <= lim[lado][0]} onClick={() => cambia(cambiaCorte(lista, c.clave, { [lado]: c[lado] - 0.5 }, seccion))} className="grid h-8 w-7 place-items-center rounded-md border border-white/10 text-white/70 hover:text-white disabled:opacity-30">
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-12 text-center tabular-nums text-white/85">{seg(c[lado])}</span>
                        <button type="button" aria-label={`Más ${lado}`} disabled={c.fuera || c[lado] >= lim[lado][1]} onClick={() => cambia(cambiaCorte(lista, c.clave, { [lado]: c[lado] + 0.5 }, seccion))} className="grid h-8 w-7 place-items-center rounded-md border border-white/10 text-white/70 hover:text-white disabled:opacity-30">
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                    <div className="ml-auto flex items-center gap-1">
                      <button type="button" disabled={!enMontaje(c)} onClick={() => ver(c)} title={enMontaje(c) ? "Ver este clip en el vídeo montado" : "Aún no está en el vídeo"} className="inline-flex h-8 items-center gap-1 rounded-md border border-white/10 px-2 text-[12px] text-white/75 hover:text-white disabled:opacity-30">
                        <Play className="h-3 w-3" /> Ver
                      </button>
                      <button type="button" disabled={!foto} onClick={() => setMarcando(c.clave)} title={foto ? "Marcar al jugador" : "La imagen llega con el próximo montaje"} className="inline-flex h-8 items-center gap-1 rounded-md border border-white/10 px-2 text-[12px] text-white/75 hover:text-white disabled:opacity-30">
                        <Crosshair className="h-3 w-3" /> Marcar
                      </button>
                      <button
                        type="button"
                        onClick={() => cambia(cambiaCorte(lista, c.clave, { fuera: !c.fuera }, seccion))}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-white/10 px-2 text-[12px] text-white/75 hover:text-white"
                      >
                        {c.fuera ? <Undo2 className="h-3 w-3" /> : <Trash2 className="h-3 w-3" />} {c.fuera ? "Poner" : "Quitar"}
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        {/* Pie: guardar, pedir más, montar */}
        <footer className="flex flex-wrap items-center gap-2 border-t border-white/10 px-4 py-3">
          <span className="text-[12px] text-white/50">
            {guardando === "pendiente" || guardando === "guardando" ? (
              <>
                <Loader2 className="mr-1 inline h-3 w-3 animate-spin" /> Guardando…
              </>
            ) : guardando === "error" ? (
              <button type="button" onClick={() => void guardaYa()} className="font-semibold text-red-200 underline">
                No se ha guardado: reintentar
              </button>
            ) : (
              `${lista.filter((c) => !c.fuera).length} clips en el vídeo${lista.some((c) => c.fuera) ? ` · ${lista.filter((c) => c.fuera).length} quitados` : ""}`
            )}
          </span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {extra}
            <button type="button" onClick={() => setEligiendo(true)} disabled={!libres.length} title={seccion === "hudl" ? "Los clips salen de tu lista de Hudl: añade el clip a la lista en Hudl y entra solo en la próxima pasada" : libres.length ? "Acciones de Opta que no entraron" : "No quedan candidatos de Opta para este vídeo"} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-white/20 px-3 text-sm font-semibold disabled:opacity-40">
              <Sparkles className="h-4 w-4" /> Pedir más clips {libres.length ? `(${libres.length})` : ""}
            </button>
            <button type="button" onClick={() => void monta()} disabled={pidiendo || pendiente} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#C8A96B] px-3.5 text-sm font-bold text-[#0B0F14] disabled:opacity-45">
              {pidiendo || pendiente ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
              {pendiente ? "Montando en el ordenador del club…" : "Volver a montar"}
            </button>
          </div>
        </footer>
      </div>

      {corteMarcando && fotos[corteMarcando.clave] && (
        <MarcaJugador
          key={corteMarcando.clave}
          corte={corteMarcando}
          foto={fotos[corteMarcando.clave]}
          clip={clipDe(corteMarcando)}
          nombre={nombre}
          quedan={faltan.filter((c) => c.clave !== corteMarcando.clave && fotos[c.clave]).length}
          onCerrar={() => setMarcando(null)}
          onGuarda={(punto, sinJugador, siguiente, efectos) => {
            const nueva = cambiaCorte(lista, corteMarcando.clave, { punto, sinJugador, ...(efectos ? { efectos } : {}) }, seccion);
            cambia(nueva);
            const otro = siguiente ? faltaMarcar(nueva).find((c) => fotos[c.clave]) : null;
            setMarcando(otro ? otro.clave : null);
          }}
        />
      )}

      {eligiendo && (
        <EligeCandidatos
          candidatos={libres}
          onCerrar={() => setEligiendo(false)}
          onAnade={(elegidos) => {
            const nueva = anadeCandidatos(lista, elegidos, seccion);
            cambia(nueva);
            setEligiendo(false);
            const extraSeg = elegidos.reduce((s, c) => s + c.antes + c.despues, 0);
            const pasa = sobraDelTope(nueva, seccion);
            aviso.info(`${elegidos.length === 1 ? "Añadido 1 clip" : `Añadidos ${elegidos.length} clips`} (+${seg(extraSeg)})`, pasa > 0 ? `Dura ${seg(pasa)} más de ${reloj(TOPE_RIVAL_SEGUNDOS)}; se cortan de Opta al volver a montar.` : "Se cortan de Opta al volver a montar.");
          }}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  MARCAR AL JUGADOR                                                  */
/* ------------------------------------------------------------------ */

/** El clip montado sobre el que se marca: un trozo del completo (rival) o su fichero (los nuestros). */
type ClipParaMarcar = { src: string; inicio: number; dura?: number; antes: number; despues: number; marcado: boolean; tMarca: number };

/** Los tres estilos de marca: los dos efectos del canal o el de antes (congelado con aro y nombre). */
const ESTILOS_MARCA: { clave: string; nombre: string; efectos: EfectosCorte | undefined }[] = [
  { clave: "canal", nombre: "Haz a cámara lenta + pausa con lupa", efectos: undefined },
  { clave: "pausa", nombre: "Sólo pausa con lupa", efectos: { haz: false } },
  { clave: "antes", nombre: "Como antes (aro y nombre)", efectos: { pausa: false, haz: false } },
];
const estiloDe = (e?: EfectosCorte) => (e?.pausa === false ? "antes" : e?.haz === false ? "pausa" : "canal");

const conSigno = (t: number) => `${t > 0 ? "+" : t < 0 ? "−" : ""}${Math.abs(t).toFixed(1).replace(".", ",")} s`;

function MarcaJugador({
  corte,
  foto,
  clip,
  nombre,
  quedan,
  onCerrar,
  onGuarda,
}: {
  corte: CorteEditado;
  foto: string;
  clip: ClipParaMarcar | null;
  nombre: string;
  quedan: number;
  onCerrar: () => void;
  onGuarda: (punto: PuntoJugador | null, sinJugador: boolean, siguiente: boolean, efectos?: EfectosCorte) => void;
}) {
  const [punto, setPunto] = useState<PuntoJugador | null>(corte.punto ?? null);
  const [estilo, setEstilo] = useState(estiloDe(corte.efectos));
  /* Con vídeo (02/12/2026): se para donde se quiera y se toca al jugador en ese instante. */
  const [conVideo, setConVideo] = useState(Boolean(clip));
  const video = useRef<HTMLVideoElement>(null);
  const [visto, setVisto] = useState(0);
  const [dura, setDura] = useState(clip?.dura ?? 0);
  const [enMarcha, setEnMarcha] = useState(false);

  /* Lo que se montó (con su marca de entonces) para pasar del segundo que se ve a `t` y al revés. */
  const medida: MedidaMontada | null = clip ? { antes: clip.antes, despues: clip.despues, dura: dura || clip.antes + clip.despues, marcado: clip.marcado, tMarca: clip.tMarca } : null;
  const tMin = -corte.antes + 0.2;
  const tMax = corte.despues - 0.2;
  const tVisto = medida ? Math.round(tDesdeVisto(visto, medida) * 10) / 10 : 0;
  const fueraDelClip = tVisto < tMin || tVisto > tMax;

  const ve = (s: number) => {
    const v = video.current;
    if (!v || !clip) return;
    const limite = dura || v.duration - clip.inicio || 0;
    const x = Math.min(Math.max(0, s), Math.max(0, limite - 0.05));
    v.currentTime = clip.inicio + x;
    setVisto(x);
  };

  const alCargar = () => {
    const v = video.current;
    if (!v || !clip) return;
    const d = clip.dura ?? Math.max(0, v.duration - clip.inicio);
    setDura(d);
    const m = { antes: clip.antes, despues: clip.despues, dura: d, marcado: clip.marcado, tMarca: clip.tMarca };
    const s = vistoDesdeT(corte.punto?.t ?? 0, m);
    v.currentTime = clip.inicio + s;
    setVisto(s);
  };

  const marcha = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => undefined);
    else v.pause();
  };

  const toca = (e: React.MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * 1000) / 1000;
    const y = Math.round(Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) * 1000) / 1000;
    if (conVideo && clip) {
      const v = video.current;
      if (v && !v.paused) v.pause();
      const t = Math.min(tMax, Math.max(tMin, tVisto));
      setPunto({ x, y, t });
      return;
    }
    /* La foto es el fotograma del instante de la acción: t = 0 (no el t que se marcó antes en el vídeo). */
    setPunto({ x, y, t: 0 });
  };

  const efectos = ESTILOS_MARCA.find((e) => e.clave === estilo)?.efectos;
  const guarda = (siguiente: boolean) => onGuarda(punto, false, siguiente, efectos ?? {});
  /* El aro se ve en el instante marcado (con vídeo) o siempre (con la foto). */
  const aroVisible = punto && (!conVideo || Math.abs(tVisto - punto.t) < 0.15);

  return (
    <div className="modal-veil fixed inset-0 z-[90] flex items-center justify-center p-2 sm:p-6" role="dialog" aria-modal="true" aria-label={`Marcar a ${nombre}`}>
      <div className="max-h-[96vh] w-full max-w-4xl overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-[#0B0F14] p-3 text-white shadow-2xl sm:p-4">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-black">Toca a {nombre}</h3>
            <p className="text-[12px] text-white/55">
              {corte.titulo ? `${corte.titulo} · ` : ""}
              {corte.que} · {corte.tipo === "Hudl" ? "" : `${minuto(corte.segundo)} · `}
              {conVideo ? "para el vídeo donde quieras y tócalo: la marca sale en ese instante." : "el instante de la acción."}
            </p>
          </div>
          <button type="button" onClick={onCerrar} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/15 text-white/70" aria-label="Cerrar">
            <X className="h-4 w-4" />
          </button>
        </div>

        {clip && (
          <div className="mt-2 inline-flex rounded-lg border border-white/15 p-0.5 text-[12px]">
            <button type="button" onClick={() => setConVideo(true)} className={`min-h-8 rounded-md px-2.5 font-semibold ${conVideo ? "bg-[#C8A96B] text-[#0B0F14]" : "text-white/70"}`}>
              En el vídeo
            </button>
            <button type="button" onClick={() => setConVideo(false)} className={`min-h-8 rounded-md px-2.5 font-semibold ${!conVideo ? "bg-[#C8A96B] text-[#0B0F14]" : "text-white/70"}`}>
              En la foto
            </button>
          </div>
        )}

        <div className="relative mt-2 overflow-hidden rounded-xl border border-white/10 bg-black">
          {conVideo && clip ? (
            <video
              ref={video}
              src={clip.src}
              playsInline
              muted
              preload="auto"
              className="aspect-video w-full select-none object-contain"
              onLoadedMetadata={alCargar}
              onPlay={() => setEnMarcha(true)}
              onPause={() => setEnMarcha(false)}
              onTimeUpdate={(e) => {
                const v = e.currentTarget;
                const s = v.currentTime - clip.inicio;
                if (dura && s >= dura - 0.05 && !v.paused) {
                  v.pause();
                  ve(dura - 0.05);
                  return;
                }
                setVisto(s);
              }}
            />
          ) : (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={enApp(foto)} alt="" className="aspect-video w-full select-none object-contain" draggable={false} />
          )}
          <button type="button" onClick={toca} className="absolute inset-0 block cursor-crosshair" aria-label="Toca al jugador" />
          {aroVisible && (
            <span className="pointer-events-none absolute" style={{ left: `${punto.x * 100}%`, top: `${punto.y * 100}%` }}>
              <span className="absolute h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-[#C8A96B] shadow-[0_0_0_2px_rgba(0,0,0,0.6)]" />
              <span className="absolute -translate-x-1/2 -translate-y-[2.6rem] whitespace-nowrap rounded border border-[#C8A96B] bg-[#0B0F14] px-1.5 py-0.5 text-[11px] font-bold uppercase text-white">{nombre}</span>
            </span>
          )}
        </div>

        {conVideo && clip && (
          <div className="mt-2 space-y-1.5">
            <input
              type="range"
              min={0}
              max={Math.max(0.1, dura)}
              step={0.04}
              value={Math.min(visto, dura || visto)}
              onChange={(e) => ve(Number(e.target.value))}
              className="w-full accent-[#C8A96B]"
              aria-label="Momento del clip"
            />
            <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
              <button type="button" onClick={marcha} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-white/20 px-2.5 font-semibold">
                {enMarcha ? "Pausa" : <><Play className="h-3.5 w-3.5" /> Ver</>}
              </button>
              {[-1, -0.1, 0.1, 1].map((d) => (
                <button key={d} type="button" onClick={() => ve(visto + d)} className="min-h-9 rounded-lg border border-white/15 px-2 font-semibold tabular-nums text-white/80" aria-label={`${d > 0 ? "Adelantar" : "Atrasar"} ${Math.abs(d)} s`}>
                  {d > 0 ? "+" : "−"}
                  {String(Math.abs(d)).replace(".", ",")}
                </button>
              ))}
              <button type="button" onClick={() => medida && ve(vistoDesdeT(0, medida))} className="min-h-9 rounded-lg border border-white/15 px-2.5 font-semibold text-white/80">
                Instante de la acción
              </button>
              {punto && (
                <button type="button" onClick={() => medida && ve(vistoDesdeT(punto.t, medida))} className="min-h-9 rounded-lg border border-[#C8A96B]/50 px-2.5 font-semibold text-[#E2CB94]">
                  Ir a la marca
                </button>
              )}
              <span className={`ml-auto tabular-nums ${fueraDelClip ? "text-amber-200" : "text-white/60"}`}>
                {fueraDelClip ? "fuera del clip: se marca en el borde" : `${conSigno(tVisto)} desde la acción`}
                {punto ? ` · marca en ${conSigno(punto.t)}` : ""}
              </span>
            </div>
            {clip.marcado && <p className="text-[11px] text-white/40">El vídeo trae la marca de antes (cámara lenta y pausa); el instante se cuenta sin ellas.</p>}
          </div>
        )}

        {/* Cómo sale la marca en el vídeo */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[12px]">
          <span className="text-white/55">Cómo sale:</span>
          {ESTILOS_MARCA.map((e) => (
            <button
              key={e.clave}
              type="button"
              onClick={() => setEstilo(e.clave)}
              className={`min-h-9 rounded-lg border px-2.5 font-semibold ${estilo === e.clave ? "border-[#C8A96B] bg-[#C8A96B]/15 text-[#E2CB94]" : "border-white/15 text-white/70"}`}
              aria-pressed={estilo === e.clave}
            >
              {e.nombre}
            </button>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => onGuarda(null, true, quedan > 0)} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-white/20 px-3 text-sm font-semibold text-white/80">
            <EyeOff className="h-4 w-4" /> No se le ve
          </button>
          {corte.punto && (
            <button type="button" onClick={() => onGuarda(null, false, false)} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-white/20 px-3 text-sm font-semibold text-white/80">
              <Trash2 className="h-4 w-4" /> Quitar la marca
            </button>
          )}
          <div className="ml-auto flex flex-wrap gap-2">
            <button type="button" disabled={!punto} onClick={() => guarda(false)} className="inline-flex min-h-10 items-center rounded-lg border border-[#C8A96B]/60 px-3 text-sm font-bold text-[#E2CB94] disabled:opacity-40">
              Guardar
            </button>
            {quedan > 0 && (
              <button type="button" disabled={!punto} onClick={() => guarda(true)} className="inline-flex min-h-10 items-center rounded-lg bg-[#C8A96B] px-3.5 text-sm font-bold text-[#0B0F14] disabled:opacity-40">
                Guardar y siguiente ({quedan})
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  PEDIR MÁS CLIPS                                                    */
/* ------------------------------------------------------------------ */

function EligeCandidatos({ candidatos, onCerrar, onAnade }: { candidatos: CandidatoClip[]; onCerrar: () => void; onAnade: (elegidos: CandidatoClip[]) => void }) {
  const [elegidos, setElegidos] = useState<Set<string>>(new Set());
  const cambia = (clave: string) =>
    setElegidos((s) => {
      const n = new Set(s);
      if (n.has(clave)) n.delete(clave);
      else n.add(clave);
      return n;
    });

  return (
    <div className="modal-veil fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Pedir más clips">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-t-2xl border border-white/10 bg-[#0B0F14] text-white shadow-2xl sm:rounded-2xl">
        <header className="flex items-start gap-3 border-b border-white/10 px-4 py-3">
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-black">Pedir más clips</h3>
            <p className="text-[12px] text-white/55">Acciones de Opta que no entraron en el vídeo. Elige las que quieras: se añaden al final y se cortan al volver a montar.</p>
          </div>
          <button type="button" onClick={onCerrar} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/15 text-white/70" aria-label="Cerrar">
            <X className="h-4 w-4" />
          </button>
        </header>
        <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain p-3">
          {candidatos.map((c) => {
            const on = elegidos.has(c.clave);
            return (
              <li key={c.clave}>
                <label className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2 ${on ? "border-[#C8A96B]/60 bg-[#C8A96B]/10" : "border-white/10 bg-white/[0.025] hover:border-white/25"}`}>
                  <input type="checkbox" checked={on} onChange={() => cambia(c.clave)} className="mt-1 h-4 w-4 accent-[#C8A96B]" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold text-white">
                      {c.que} · {minuto(c.segundo)}
                      {c.rival || c.fecha ? <span className="font-normal text-white/55"> · {[c.rival ? `vs ${c.rival}` : "", fechaCorta(c.fecha)].filter(Boolean).join(" · ")}</span> : null}
                    </span>
                    <span className="block text-[12px] text-white/60">{c.porque}</span>
                  </span>
                  <span className="shrink-0 text-[11px] tabular-nums text-white/45">{seg(c.antes + c.despues)}</span>
                </label>
              </li>
            );
          })}
        </ul>
        <footer className="flex items-center gap-2 border-t border-white/10 px-4 py-3">
          <span className="text-[12px] text-white/50">{elegidos.size} elegidos</span>
          <button
            type="button"
            disabled={!elegidos.size}
            onClick={() => onAnade(candidatos.filter((c) => elegidos.has(c.clave)))}
            className="ml-auto inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#C8A96B] px-3.5 text-sm font-bold text-[#0B0F14] disabled:opacity-40"
          >
            <Plus className="h-4 w-4" /> Añadir {elegidos.size || ""}
          </button>
        </footer>
      </div>
    </div>
  );
}
