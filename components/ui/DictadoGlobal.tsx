"use client";

/*
|--------------------------------------------------------------------------
| DICTADO POR VOZ EN CUALQUIER CAMPO DE TEXTO (26/12/2026)
|--------------------------------------------------------------------------
|
| El analista: «que la app tenga entrada de audio y en cada parte de
| inclusión de texto de la app se pueda hacer por audio (sobre todo para el
| uso desde el móvil será muy funcional)».
|
| Montado UNA vez en app/layout.tsx; no hay que tocar ninguna pantalla. Al
| enfocar un textarea, un input de texto/búsqueda o algo editable, sale un
| micro pegado a la esquina del campo (por fuera: no tapa lo escrito). Tocar
| = escuchar en es-ES; tocar otra vez, Esc o 5 s de silencio = parar.
|
|   · Lo dictado entra en el cursor con el setter nativo + evento `input`,
|     así lo recogen los campos de React y el autoguardado. Lo que había se
|     queda. «coma», «punto», «nueva línea»… se escriben como signo
|     (lib/dictado/texto.ts).
|   · Motor: el del navegador (Chrome, Edge, Safari). Sin él (Firefox, alguna
|     vista web de iPhone) se graba un clip ≤ 60 s y lo transcribe Gemini en
|     /api/dictado; sin clave en el servidor, el micro no sale.
|   · Fuera: contraseñas, números, fechas, /entrar y lo que lleve
|     `data-sin-dictado`. Se quita con «No mostrar el micro» (su ▾) y se
|     vuelve a poner en el menú ⋮ → «Dictado por voz» (BotonDictado.tsx).
*/

import { ChevronDown, Loader2, Mic, Square } from "lucide-react";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { useVoiceRecorder, type VoiceClip } from "@/hooks/useVoiceRecorder";
import { aviso } from "@/lib/avisos";
import { dictadoEncendido, ponDictado, suscribeDictado } from "@/lib/dictado/preferencia";
import { ERRORES_DE_MOTOR, MOTIVO_ERROR, consultaServidor, escucha, hayReconocimiento, transcribe, type SesionVoz } from "@/lib/dictado/navegador";
import { TIPOS_INPUT_DICTABLES, encaja, puntua } from "@/lib/dictado/texto";
import { canRecord } from "@/lib/voice/audio";

const sinCambios = () => () => {};
/** Silencio que para el dictado: antes de decir nada, y entre frase y frase. */
const ESPERA_INICIO_MS = 8_000;
const ESPERA_SILENCIO_MS = 5_000;
const MAX_CLIP_MS = 60_000;

/** ¿Se dicta en este elemento? */
function esDictable(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if (el.closest("[data-sin-dictado],[data-dictado-ui]")) return false;
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
  if (el instanceof HTMLInputElement) {
    if (!TIPOS_INPUT_DICTABLES.has(el.type) || el.readOnly || el.disabled) return false;
    if (/numeric|decimal|tel|email|url/.test(el.inputMode)) return false;
    if (/password|username|one-time-code|email|tel|cc-|postal|bday/.test(el.autocomplete)) return false;
    return true;
  }
  return el.isContentEditable;
}

type Pos = { top: number; right: number; abajo: boolean } | null;

/** Dónde va el micro: por fuera de la esquina de arriba a la derecha del campo (o de abajo, si arriba no cabe). */
function posicion(campo: HTMLElement): Pos {
  const r = campo.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  const vv = window.visualViewport;
  const vTop = vv?.offsetTop ?? 0;
  const vLeft = vv?.offsetLeft ?? 0;
  const vH = vv?.height ?? window.innerHeight;
  const vW = vv?.width ?? window.innerWidth;
  if (r.bottom < vTop || r.top > vTop + vH) return null;
  const alto = 36;
  let top = r.top - alto - 4;
  if (top < vTop + 4) top = r.bottom + 4;
  if (top + alto > vTop + vH - 4) {
    /* Campo más alto que lo visible (teclado del móvil fuera): dentro, en la esquina de abajo, sobre el teclado. */
    top = Math.max(vTop + 4, Math.min(r.bottom - alto - 4, vTop + vH - alto - 4));
  }
  const ancho = document.documentElement.clientWidth;
  const borde = Math.min(r.right, vLeft + vW - 4);
  /* `abajo`: el micro está en la mitad de abajo de lo visible y su menú se abre hacia arriba. */
  return { top, right: Math.max(4, ancho - borde), abajo: top - vTop > vH / 2 };
}

/** Escribe lo dictado en el campo, en el cursor, como si se hubiera tecleado. */
function inserta(campo: HTMLElement, crudo: string, ultimo: { current: { campo: HTMLElement; valor: string; cursor: number } | null }) {
  if (!campo.isConnected) return false;
  if (campo instanceof HTMLInputElement || campo instanceof HTMLTextAreaElement) {
    const texto = puntua(crudo, { unaLinea: campo instanceof HTMLInputElement });
    if (!texto) return true;
    const valor = campo.value;
    let ini = campo.selectionStart ?? valor.length;
    let fin = campo.selectionEnd ?? ini;
    const previo = ultimo.current;
    if (previo && previo.campo === campo && previo.valor === valor) ini = fin = previo.cursor;
    const e = encaja(valor.slice(0, ini), texto, valor.slice(fin));
    if (campo.maxLength > 0 && e.valor.length > campo.maxLength) {
      aviso.aviso("No cabe más texto en este campo.");
      return false;
    }
    const proto = campo instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(campo, e.valor);
    campo.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: e.insertado }));
    try {
      campo.setSelectionRange(e.cursor, e.cursor);
    } catch {
      /* algunos tipos no tienen cursor */
    }
    ultimo.current = { campo, valor: campo.value, cursor: e.cursor };
    return true;
  }
  /* contenteditable: execCommand respeta el cursor, el deshacer y dispara `input`. */
  const texto = puntua(crudo);
  if (!texto) return true;
  if (document.activeElement !== campo && !campo.contains(document.activeElement)) campo.focus({ preventScroll: true });
  const sel = window.getSelection();
  if (!sel) return false;
  if (!sel.rangeCount || !campo.contains(sel.anchorNode)) {
    const rango = document.createRange();
    rango.selectNodeContents(campo);
    rango.collapse(false);
    sel.removeAllRanges();
    sel.addRange(rango);
  }
  const rango = sel.getRangeAt(0);
  const antes = rango.cloneRange();
  antes.selectNodeContents(campo);
  antes.setEnd(rango.startContainer, rango.startOffset);
  const { insertado } = encaja(antes.toString(), texto, "");
  insertado.split("\n").forEach((trozo, i) => {
    if (i) document.execCommand("insertLineBreak");
    if (trozo && !document.execCommand("insertText", false, trozo)) {
      const r = sel.getRangeAt(0);
      r.deleteContents();
      const nodo = document.createTextNode(trozo);
      r.insertNode(nodo);
      r.setStartAfter(nodo);
      r.collapse(true);
      campo.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: trozo }));
    }
  });
  return true;
}

export function DictadoGlobal() {
  const ruta = usePathname();
  const encendido = useSyncExternalStore(suscribeDictado, dictadoEncendido, () => false);
  const vozNavegador = useSyncExternalStore(sinCambios, hayReconocimiento, () => false);
  const puedeGrabar = useSyncExternalStore(sinCambios, canRecord, () => false);

  const [campo, setCampo] = useState<HTMLElement | null>(null);
  const [pos, setPos] = useState<Pos>(null);
  const [escuchando, setEscuchando] = useState(false);
  const [parcial, setParcial] = useState("");
  const [menu, setMenu] = useState(false);
  /* null = sin preguntar; sólo se pregunta donde el navegador no dicta solo. */
  const [servidor, setServidor] = useState<boolean | null>(null);
  /* El navegador dice tener voz pero no le deja (vista web de iPhone, sin red de Google…). */
  const [vozRota, setVozRota] = useState(false);

  const destino = useRef<HTMLElement | null>(null);
  const sesion = useRef<SesionVoz | null>(null);
  const reloj = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ultimo = useRef<{ campo: HTMLElement; valor: string; cursor: number } | null>(null);
  const ocupado = useRef(false);
  const ruido = useRef({ hablado: false, ultimo: 0 });
  /* Sube al cambiar de campo con una grabación del servidor en marcha: lo que llegue de antes no se escribe. */
  const turno = useRef(0);

  const usaNavegador = vozNavegador && !vozRota;
  const usaServidor = !usaNavegador && puedeGrabar && servidor === true;

  /* ---------- Vía servidor: grabar y transcribir ---------- */
  const alClip = useCallback(async (clip: VoiceClip) => {
    const en = destino.current;
    const suTurno = turno.current;
    try {
      const texto = await transcribe(clip);
      if (suTurno !== turno.current || !en) return;
      if (!texto.trim()) aviso.info("No se ha entendido nada. Vuelve a tocar el micro y habla más cerca.");
      else inserta(en, texto, ultimo);
    } catch (e) {
      aviso.error(e instanceof Error ? e.message : "No se ha podido transcribir.");
    }
  }, []);
  const alErrorGrabar = useCallback((m: string) => {
    /* Sin permiso de micro la grabadora ni llega a empezar: se suelta aquí. */
    ocupado.current = false;
    aviso.error(m);
  }, []);
  const grabadora = useVoiceRecorder({ onClip: alClip, onError: alErrorGrabar, maxMs: MAX_CLIP_MS });
  const { state: estadoGrabadora, level: nivel, stop: paraGrabadora, start: empiezaGrabadora, cancel: cancelaGrabadora } = grabadora;

  /* Lo leen los oyentes de foco y teclado, que viven fuera del pintado. */
  const cancelaRef = useRef<() => void>(() => {});
  useEffect(() => {
    ocupado.current = escuchando || estadoGrabadora !== "idle";
    cancelaRef.current = estadoGrabadora === "recording" ? cancelaGrabadora : () => {};
  }, [escuchando, estadoGrabadora, cancelaGrabadora]);

  /* Sólo donde no hay voz del navegador: ¿puede el servidor transcribir? */
  useEffect(() => {
    if (usaNavegador || !puedeGrabar || !encendido) return;
    let cancelado = false;
    consultaServidor().then((si) => {
      if (!cancelado) setServidor(si);
    });
    return () => {
      cancelado = true;
    };
  }, [usaNavegador, puedeGrabar, encendido]);

  /* Silencio en la grabación (vía servidor): se para sola. */
  useEffect(() => {
    if (estadoGrabadora !== "recording") return;
    const ahora = performance.now();
    if (nivel > 0.08) {
      ruido.current = { hablado: true, ultimo: ahora };
      return;
    }
    const espera = ruido.current.hablado ? ESPERA_SILENCIO_MS : ESPERA_INICIO_MS;
    if (ahora - ruido.current.ultimo > espera) paraGrabadora();
  }, [nivel, estadoGrabadora, paraGrabadora]);

  /* ---------- Vía navegador ---------- */
  const limpiaReloj = () => {
    if (reloj.current) clearTimeout(reloj.current);
    reloj.current = null;
  };
  const armaReloj = useCallback((ms: number) => {
    if (reloj.current) clearTimeout(reloj.current);
    reloj.current = setTimeout(() => sesion.current?.para(), ms);
  }, []);

  const para = useCallback(() => {
    sesion.current?.para();
    if (estadoGrabadora === "recording") paraGrabadora();
  }, [estadoGrabadora, paraGrabadora]);

  const empiezaServidor = useCallback(
    (en: HTMLElement) => {
      destino.current = en;
      ultimo.current = null;
      ocupado.current = true;
      ruido.current = { hablado: false, ultimo: performance.now() };
      void empiezaGrabadora();
    },
    [empiezaGrabadora],
  );

  const empieza = useCallback(
    (en: HTMLElement) => {
      if (ocupado.current) return;
      setMenu(false);
      if (!usaNavegador) {
        empiezaServidor(en);
        return;
      }
      destino.current = en;
      ultimo.current = null;
      ocupado.current = true;
      setParcial("");
      setEscuchando(true);
      armaReloj(ESPERA_INICIO_MS);
      sesion.current = escucha({
        alParcial: (t) => {
          setParcial(t);
          if (t) armaReloj(ESPERA_SILENCIO_MS);
        },
        alFinal: (t) => {
          armaReloj(ESPERA_SILENCIO_MS);
          if (destino.current) inserta(destino.current, t, ultimo);
        },
        alAcabar: (error) => {
          limpiaReloj();
          sesion.current = null;
          ocupado.current = false;
          setEscuchando(false);
          setParcial("");
          if (!error) return;
          if (ERRORES_DE_MOTOR.has(error) && puedeGrabar) {
            /* El navegador no deja dictar aquí: se prueba a grabar y transcribir en el servidor. */
            setVozRota(true);
            consultaServidor().then((si) => {
              setServidor(si);
              if (si) aviso.info("Este navegador no dicta solo", "Se graba y se transcribe en el servidor: vuelve a tocar el micro.");
              else aviso.error(MOTIVO_ERROR[error] ?? "No se ha podido dictar.");
            });
            return;
          }
          aviso.error(MOTIVO_ERROR[error] ?? "No se ha podido dictar. Inténtalo otra vez.");
        },
      });
    },
    [usaNavegador, empiezaServidor, armaReloj, puedeGrabar],
  );

  const alterna = useCallback(() => {
    const en = campo;
    if (ocupado.current) para();
    else if (en) empieza(en);
  }, [campo, empieza, para]);

  /* ---------- Qué campo tiene el foco ---------- */
  useEffect(() => {
    const alEnfocar = (e: FocusEvent) => {
      const t = e.target as Element | null;
      if (t instanceof Element && t.closest("[data-dictado-ui]")) return;
      if (esDictable(t)) {
        if (ocupado.current && destino.current !== t) {
          sesion.current?.para();
          /* Vía servidor: se descarta lo grabado (o lo que se esté transcribiendo) para que no caiga en el campo de antes. */
          if (!sesion.current) {
            turno.current += 1;
            cancelaRef.current();
            destino.current = null;
            aviso.info("Dictado cancelado", "Has cambiado de campo: vuelve a tocar el micro en este.");
          }
        }
        setCampo(t);
        setMenu(false);
      } else if (!ocupado.current) setCampo(null);
    };
    const alSalir = () => {
      window.setTimeout(() => {
        if (ocupado.current) return;
        const a = document.activeElement;
        if (a instanceof Element && a.closest("[data-dictado-ui]")) return;
        if (!esDictable(a)) {
          setCampo(null);
          setMenu(false);
        }
      }, 150);
    };
    document.addEventListener("focusin", alEnfocar, true);
    document.addEventListener("focusout", alSalir, true);
    return () => {
      document.removeEventListener("focusin", alEnfocar, true);
      document.removeEventListener("focusout", alSalir, true);
    };
  }, []);

  /* ---------- Seguir al campo al desplazar, redimensionar o abrir el teclado ---------- */
  useEffect(() => {
    if (!campo) return;
    let marco = 0;
    const mide = () => {
      cancelAnimationFrame(marco);
      marco = requestAnimationFrame(() => {
        if (!campo.isConnected) {
          setCampo(null);
          return;
        }
        setPos(posicion(campo));
      });
    };
    mide();
    const vv = window.visualViewport;
    window.addEventListener("scroll", mide, true);
    window.addEventListener("resize", mide);
    vv?.addEventListener("resize", mide);
    vv?.addEventListener("scroll", mide);
    const obs = typeof ResizeObserver !== "undefined" ? new ResizeObserver(mide) : null;
    obs?.observe(campo);
    return () => {
      cancelAnimationFrame(marco);
      window.removeEventListener("scroll", mide, true);
      window.removeEventListener("resize", mide);
      vv?.removeEventListener("resize", mide);
      vv?.removeEventListener("scroll", mide);
      obs?.disconnect();
    };
  }, [campo]);

  /* ---------- Esc para, y Alt+M empieza o para desde el teclado ---------- */
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape" && ocupado.current) {
        e.preventDefault();
        e.stopPropagation();
        if (menu) setMenu(false);
        para();
        return;
      }
      if (e.key === "Escape" && menu) {
        e.stopPropagation();
        setMenu(false);
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === "m" || e.key === "M" || e.code === "KeyM") && campo && encendido) {
        e.preventDefault();
        alterna();
      }
    };
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, [para, alterna, menu, campo, encendido]);

  /* Al cambiar de pantalla se suelta el micro (lo grabado a medias no se manda). */
  useEffect(() => {
    return () => {
      sesion.current?.aborta();
      sesion.current = null;
      cancelaRef.current();
    };
  }, [ruta]);

  /*
  | Tocar el micro no puede quitarle el foco al campo (cerraría el teclado del
  | móvil) ni contar como «tocar fuera» del pop-up donde está el campo: los
  | modales de la app se cierran con un `pointerdown`/`mousedown` en el
  | documento. Se corta aquí, en nativo, antes de que llegue arriba; los
  | botones atienden el `click`, que sigue su camino.
  */
  const blinda = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const corta = (e: Event) => {
      e.stopPropagation();
      if (e.type === "mousedown") e.preventDefault();
    };
    const tipos = ["pointerdown", "mousedown", "touchstart"] as const;
    tipos.forEach((t) => el.addEventListener(t, corta));
    return () => tipos.forEach((t) => el.removeEventListener(t, corta));
  }, []);

  /* ---------- Pintado ---------- */
  const enEntrar = ruta === "/entrar" || ruta?.startsWith("/entrar/");
  const disponible = encendido && !enEntrar && (usaNavegador || usaServidor);
  const transcribiendo = estadoGrabadora === "encoding";
  const activo = escuchando || estadoGrabadora === "recording";

  if (!disponible || !campo || !pos || typeof document === "undefined") return null;

  const rotulo = transcribiendo ? "Transcribiendo…" : activo ? "Escuchando…" : null;

  return createPortal(
    <div
      ref={blinda}
      data-dictado-ui
      data-export-hide
      className="fixed z-[1000] flex max-w-[calc(100vw-8px)] items-center gap-1 print:hidden"
      style={{ top: pos.top, right: pos.right }}
    >
      {rotulo && (
        <div
          role="status"
          aria-live="polite"
          className="flex min-w-0 max-w-[min(320px,calc(100vw-96px))] items-center gap-2 rounded-full border border-white/15 bg-[#111827]/90 px-3 py-1.5 text-xs text-white shadow-lg backdrop-blur"
        >
          {transcribiendo ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#C8A96B]" aria-hidden />
          ) : (
            <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden>
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#D9534F] opacity-70" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#D9534F]" />
            </span>
          )}
          <span className="shrink-0 font-medium">{rotulo}</span>
          {parcial && <span className="min-w-0 truncate text-white/60">{parcial}</span>}
        </div>
      )}

      <button
        type="button"
        aria-label={activo ? "Parar el dictado" : "Dictar"}
        aria-pressed={activo}
        title={activo ? "Parar (Esc)" : "Dictar por voz (Alt+M) · di «coma», «punto» o «nueva línea»"}
        disabled={transcribiendo}
        onClick={alterna}
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border shadow-lg backdrop-blur transition sm:h-8 sm:w-8 ${
          activo ? "border-[#D9534F]/70 bg-[#D9534F] [color:#fff]" : "border-white/15 bg-[#111827]/90 text-[#C8A96B] hover:border-[#C8A96B]/60"
        } disabled:opacity-70`}
      >
        {activo ? <Square className="h-3.5 w-3.5 fill-current" aria-hidden /> : <Mic className="h-4 w-4" aria-hidden />}
      </button>

      {!rotulo && (
        <div className="relative">
          <button
            type="button"
            aria-label="Opciones del dictado"
            aria-expanded={menu}
                onClick={() => setMenu((v) => !v)}
            className="flex h-9 w-6 items-center justify-center rounded-full border border-white/15 bg-[#111827]/90 text-white/60 shadow-lg backdrop-blur transition hover:text-white sm:h-8 sm:w-5"
          >
            <ChevronDown className="h-3.5 w-3.5" aria-hidden />
          </button>
          {menu && (
            <div
              className={`absolute right-0 w-[240px] overflow-hidden rounded-xl border border-white/10 bg-[#121820]/95 text-left shadow-2xl backdrop-blur ${
                pos.abajo ? "bottom-full mb-1" : "top-full mt-1"
              }`}
            >
              <p className="px-3 py-2 text-[11px] leading-relaxed text-white/55">
                Toca el micro y habla. Di «coma», «punto» o «nueva línea» para los signos. Se para solo al callar, o con Esc.
              </p>
              <button
                type="button"
                        onClick={() => {
                  setMenu(false);
                  ponDictado(false);
                  aviso.info("Micro oculto", "Se vuelve a poner en el menú ⋮ → «Dictado por voz».");
                }}
                className="block w-full border-t border-white/10 px-3 py-2.5 text-left text-sm text-white transition hover:bg-white/10"
              >
                No mostrar el micro
              </button>
            </div>
          )}
        </div>
      )}
    </div>,
    document.body,
  );
}
