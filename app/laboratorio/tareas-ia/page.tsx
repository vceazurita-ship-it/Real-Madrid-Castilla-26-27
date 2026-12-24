"use client";

/**
 * CREADOR DE TAREAS CON IA (24/12/2026).
 *
 * Petición del analista a partir de dos publicaciones de @ibonlanda: «Yo:
 * quiero atacar un bloque bajo. La IA: aquí tienes 3 ejercicios… Elijo uno,
 * ajusto detalles y listo» y «¿Y si pudieras hablar con tus ejercicios?».
 *
 * El recorrido es ése y nada más:
 *
 * 1. Se dice qué se quiere trabajar (una frase y/o los chips).
 * 2. «Proponer 3 tareas»: tres tareas distintas para elegir.
 * 3. La elegida se ve con su ficha y en el campo, animada por fases.
 * 4. Se le piden cambios en palabras («añade un comodín interno») y se
 *    deshacen si no convencen.
 * 5. Se guarda en este aparato, se copia como fila del registro del
 *    microciclo o se exporta en PNG / PDF.
 *
 * Motor: Gemini (`/api/laboratorio/tareas-ia`) y, si no hay cuota o falla, el
 * generador por reglas de `lib/laboratorio/tareas-ia.ts`. Una pastilla dice
 * siempre qué motor ha hecho lo que se ve. NO escribe en ninguna hoja: lo
 * guardado vive en el localStorage del aparato.
 */

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ChevronDown, Download, ListPlus, Send, Sparkles, Trash2, Undo2, Wand2 } from "lucide-react";
import { toast } from "sonner";

import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { AbpHeader, Button } from "@/components/abp/ui";
import { Bloque, Desplegable, ESTADO, InfoTip, ORO_CP, Pastilla, Segmentos } from "@/components/ui/kit";
import { CampoTareaAnimado } from "@/components/laboratorio/CampoTareaAnimado";
import { confirmar } from "@/lib/avisos";
import { capturaNodo } from "@/lib/export/captura";
import { descargaZona, fondoDe } from "@/lib/export/elige-zona";
import {
  GRUPOS_OBJETIVO,
  aplicaCambioPorReglas,
  filaParaMicrociclo,
  formato,
  m2PorJugador,
  minutosTexto,
  proponePorReglas,
  tiempoTotal,
  validaTarea,
  type ClaveGrupo,
  type Motor,
  type Objetivos,
  type Tarea,
} from "@/lib/laboratorio/tareas-ia";

/* ------------------------------------------------------------------ */
/*  Lo guardado en este aparato                                        */
/* ------------------------------------------------------------------ */

const CLAVE = "rmcf-tareas-ia-guardadas";
const EVENTO = "rmcf-tareas-ia";
type Guardada = Tarea & { guardadaEn: string };

const suscribe = (avisa: () => void) => {
  window.addEventListener("storage", avisa);
  window.addEventListener(EVENTO, avisa);
  return () => {
    window.removeEventListener("storage", avisa);
    window.removeEventListener(EVENTO, avisa);
  };
};
const leeCrudo = () => {
  try {
    return window.localStorage.getItem(CLAVE) ?? "[]";
  } catch {
    return "[]";
  }
};
function escribeGuardadas(lista: Guardada[]) {
  try {
    window.localStorage.setItem(CLAVE, JSON.stringify(lista.slice(0, 50)));
    window.dispatchEvent(new Event(EVENTO));
    return true;
  } catch {
    return false;
  }
}
function parseaGuardadas(crudo: string): Guardada[] {
  try {
    const lista = JSON.parse(crudo) as unknown[];
    return (Array.isArray(lista) ? lista : []).flatMap((x) => {
      const t = validaTarea(x, (x as { motor?: Motor })?.motor === "gemini" ? "gemini" : "reglas");
      return t ? [{ ...t, guardadaEn: String((x as { guardadaEn?: string }).guardadaEn ?? "") }] : [];
    });
  } catch {
    return [];
  }
}

/* ------------------------------------------------------------------ */

type Mensaje = { quien: "yo" | "ia"; texto: string; motor?: Motor };

const NOMBRE_MOTOR: Record<Motor, string> = { gemini: "Gemini 2.5 Flash", reglas: "Generador propio" };
const COLOR_MOTOR: Record<Motor, string> = { gemini: ORO_CP, reglas: ESTADO.neutro };
const ITEM_MENU = "flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] text-white/85 transition hover:bg-white/[0.07] hover:text-white";
const INICIALES = proponePorReglas({}, 0);

const fechaCorta = (iso: string) => (iso ? new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short" }) : "");

function Lista({ titulo, items }: { titulo: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="min-w-0">
      <h4 className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-white/55">{titulo}</h4>
      <ul className="mt-1 space-y-1 text-sm text-white/85">
        {items.map((x, i) => (
          <li key={i} className="flex gap-2">
            <span className="mt-[7px] inline-block h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: ORO_CP }} aria-hidden />
            <span className="min-w-0">{x}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Dato({ etiqueta, valor, pie }: { etiqueta: string; valor: string; pie?: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
      <div className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-white/50">{etiqueta}</div>
      <div className="truncate font-mono text-lg font-bold tabular-nums text-white">{valor}</div>
      {pie && <div className="truncate text-[11px] text-white/55">{pie}</div>}
    </div>
  );
}

export default function CreadorTareasPage() {
  const [objetivos, setObjetivos] = useState<Objetivos>({});
  const [propuestas, setPropuestas] = useState<Tarea[]>(INICIALES);
  const [motorPropuestas, setMotorPropuestas] = useState<Motor>("reglas");
  const [aviso, setAviso] = useState<string>("");
  const [tanda, setTanda] = useState(0);
  const [tarea, setTarea] = useState<Tarea>(INICIALES[0]);
  const [historial, setHistorial] = useState<Tarea[]>([]);
  const [conversacion, setConversacion] = useState<Mensaje[]>([]);
  const [pedido, setPedido] = useState("");
  const [trabajando, setTrabajando] = useState<"proponer" | "cambiar" | null>(null);
  const fichaRef = useRef<HTMLDivElement>(null);

  const crudo = useSyncExternalStore(suscribe, leeCrudo, () => "[]");
  const guardadas = useMemo(() => parseaGuardadas(crudo), [crudo]);

  const pedidos = GRUPOS_OBJETIVO.filter((g) => objetivos[g.clave]).length + (objetivos.texto?.trim() ? 1 : 0);

  /* ---------------- Proponer ---------------- */
  const proponer = async (otra: boolean) => {
    const siguiente = otra ? tanda + 1 : 0;
    setTrabajando("proponer");
    setAviso("");
    try {
      const r = await fetch("/api/laboratorio/tareas-ia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion: "proponer", objetivos, tanda: siguiente }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const datos = (await r.json()) as { tareas?: unknown[]; motor?: Motor; aviso?: string };
      const tareas = (datos.tareas ?? []).map((t, i) => validaTarea(t, (t as { motor?: Motor })?.motor === "gemini" ? "gemini" : "reglas", `t-${siguiente}-${i}`)).filter((t): t is Tarea => t !== null);
      if (!tareas.length) throw new Error("sin tareas válidas");
      /* Id propio de cada petición: el generador repite ids («reglas-rondo-0-0») entre objetivos distintos. */
      const sello = Date.now().toString(36);
      setPropuestas(tareas.map((t, i) => ({ ...t, id: `${sello}-${i}` })));
      setMotorPropuestas(datos.motor === "gemini" ? "gemini" : "reglas");
      setAviso(datos.aviso ?? "");
    } catch (error) {
      /* Sin servidor (o sin sesión): el mismo generador, aquí mismo. */
      console.warn("[tareas-ia] propuesta local", error);
      const sello = Date.now().toString(36);
      setPropuestas(proponePorReglas(objetivos, siguiente).map((t, i) => ({ ...t, id: `${sello}-${i}` })));
      setMotorPropuestas("reglas");
      setAviso("Hechas en este aparato con el generador propio: el servidor no ha contestado.");
    } finally {
      setTanda(siguiente);
      setTrabajando(null);
    }
  };

  const elige = (t: Tarea) => {
    /* Por referencia: tras un cambio por chat la tarea conserva el id, y volver a la tarjeta debe traer la original. */
    if (t === tarea) return;
    setTarea(t);
    setHistorial([]);
    setConversacion([]);
    document.getElementById("tarea-elegida")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  /* ---------------- Conversar ---------------- */
  const aplicaCambio = async () => {
    const texto = pedido.trim();
    if (!texto || trabajando) return;
    setTrabajando("cambiar");
    setConversacion((c) => [...c, { quien: "yo", texto }]);
    let nueva: Tarea;
    let hechos: string[] = [];
    let motor: Motor = "reglas";
    let nota = "";
    try {
      const r = await fetch("/api/laboratorio/tareas-ia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion: "cambiar", tarea, pedido: texto }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const datos = (await r.json()) as { tarea?: unknown; hechos?: string[]; motor?: Motor; aviso?: string };
      motor = datos.motor === "gemini" ? "gemini" : "reglas";
      const valida = validaTarea(datos.tarea, motor, tarea.id);
      if (!valida) throw new Error("tarea no válida");
      nueva = valida;
      hechos = datos.hechos ?? [];
      nota = datos.aviso ?? "";
    } catch (error) {
      console.warn("[tareas-ia] cambio local", error);
      const r = aplicaCambioPorReglas(tarea, texto);
      nueva = { ...r.tarea, motor: "reglas" };
      hechos = r.hechos;
      motor = "reglas";
      nota = "Hecho en este aparato: el servidor no ha contestado.";
    }
    setHistorial((h) => [...h, tarea].slice(-20));
    setTarea(nueva);
    setConversacion((c) => [
      ...c,
      {
        quien: "ia",
        motor,
        texto: hechos.length ? `${hechos.join(" · ")}${nota ? ` (${nota})` : ""}` : "No lo he sabido pasar a la ficha: queda apuntado en las reglas. Prueba con «comodín», «7v7», «más espacio», «dos toques» o «4 series de 5 minutos».",
      },
    ]);
    setPedido("");
    setTrabajando(null);
  };

  const deshacer = () => {
    const previa = historial[historial.length - 1];
    if (!previa) return;
    setTarea(previa);
    setHistorial((h) => h.slice(0, -1));
    setConversacion((c) => [...c, { quien: "ia", texto: "Deshecho el último cambio." }]);
  };

  /* ---------------- Guardar y exportar ---------------- */
  const guarda = () => {
    /* Cada guardado con su id: dos tareas distintas con el mismo id no se pisan. */
    const ahora = new Date();
    const lista = [{ ...tarea, id: `${tarea.id}-g${ahora.getTime().toString(36)}`, guardadaEn: ahora.toISOString() }, ...guardadas];
    if (escribeGuardadas(lista)) toast.success("Tarea guardada en este aparato", { description: tarea.titulo });
    else toast.error("No se ha podido guardar: el navegador no deja escribir");
  };

  const copiaFila = async () => {
    try {
      await navigator.clipboard.writeText(filaParaMicrociclo(tarea));
      toast.success("Fila copiada", { description: "Pégala en la hoja de registro o úsala en el editor del microciclo." });
    } catch {
      toast.error("No se ha podido copiar al portapapeles");
    }
  };

  const borra = async (g: Guardada) => {
    if (!(await confirmar({ titulo: "¿Borrar la tarea guardada?", texto: g.titulo }))) return;
    escribeGuardadas(guardadas.filter((x) => x.id !== g.id));
  };

  const exportaPng = () => {
    if (fichaRef.current) descargaZona(fichaRef.current);
  };

  const exportaPdf = async () => {
    const nodo = fichaRef.current;
    if (!nodo) return;
    const espera = toast.loading("Preparando el PDF…");
    try {
      const { dataUrl, ancho, alto } = await capturaNodo(nodo, { pixelRatio: 2, backgroundColor: fondoDe(nodo) });
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF({ orientation: ancho >= alto ? "landscape" : "portrait", unit: "pt", format: "a4" });
      const W = pdf.internal.pageSize.getWidth();
      const H = pdf.internal.pageSize.getHeight();
      const m = 24;
      const escala = Math.min((W - 2 * m) / ancho, (H - 2 * m) / alto);
      pdf.addImage(dataUrl, "PNG", (W - ancho * escala) / 2, m, ancho * escala, alto * escala);
      pdf.save(`tarea-${tarea.titulo.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").slice(0, 40)}.pdf`);
      toast.success("PDF descargado", { id: espera });
    } catch (error) {
      toast.error("No se ha podido hacer el PDF", { id: espera, description: (error as Error)?.message });
    }
  };

  const cambiaObjetivo = (clave: ClaveGrupo, valor: string) => setObjetivos((o) => ({ ...o, [clave]: valor || undefined }));

  const m2 = m2PorJugador(tarea);

  return (
    <main className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">
        <Sidebar />
        <section className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          <div id="x-idea-tareas-ia" className="min-w-0 space-y-5 pb-24 pl-4 pr-9 pt-6 sm:px-6 lg:px-10">
            <AbpHeader
              area="RMCF Castilla · Semana"
              title="Creador de tareas con IA"
              lead={
                <span className="inline-flex flex-wrap items-center gap-2">
                  <span>
                    3 propuestas · {pedidos ? `${pedidos} objetivo${pedidos > 1 ? "s" : ""} elegido${pedidos > 1 ? "s" : ""}` : "sin objetivos: tres de partida"}
                  </span>
                  <InfoTip etiqueta="Cómo funciona">
                    Elige qué trabajar (una frase y/o los chips) y pulsa «Proponer 3 tareas». Abre una, mírala animada por fases y pídele cambios en palabras. La hace Gemini 2.5 Flash; si su cuota gratis se agota, el generador propio (nueve moldes: rondo, juego de posición, bloque bajo, oleadas, asedio, salida, finalización, reducido y defensa del área). No escribe en ninguna hoja: lo guardado vive en este aparato.
                  </InfoTip>
                </span>
              }
              aside={<Pastilla color={COLOR_MOTOR[tarea.motor]}>{NOMBRE_MOTOR[tarea.motor]}</Pastilla>}
            />

            {/* 1. Qué trabajar */}
            <Bloque
              titulo="Qué quieres trabajar"
              frase={pedidos ? `${pedidos} objetivo${pedidos > 1 ? "s" : ""} para tres tareas distintas` : "Una frase o unos chips, y tres tareas para elegir"}
              info="Los chips afinan la propuesta: Táctico y Técnico eligen el tipo de tarea; Condicional fija series, minutos e intensidad; Jugadores cambia el formato manteniendo el espacio por jugador; Espacio lo reduce o amplía un 20 %. La frase se lee entera («quiero atacar un bloque bajo»)."
            >
              <label className="block min-w-0">
                <span className="sr-only">Qué quieres trabajar, en una frase</span>
                <input
                  value={objetivos.texto ?? ""}
                  onChange={(e) => setObjetivos((o) => ({ ...o, texto: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void proponer(false);
                  }}
                  placeholder="Quiero atacar un bloque bajo…"
                  className="w-full min-w-0 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-sm text-white placeholder:text-white/40 focus:border-[#C8A96B]/60 focus:outline-none"
                />
              </label>
              <div className="mt-3 grid min-w-0 gap-x-5 gap-y-2.5 lg:grid-cols-2">
                {GRUPOS_OBJETIVO.map((g) => (
                  <div key={g.clave} className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
                    <span className="w-28 shrink-0 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-white/55">{g.nombre}</span>
                    <div className="min-w-0">
                      <Segmentos<string>
                        etiqueta={g.nombre}
                        pequeño
                        valor={objetivos[g.clave] ?? ""}
                        onCambia={(v) => cambiaObjetivo(g.clave, v)}
                        opciones={[{ k: "", t: "Libre" }, ...g.opciones.map((o) => ({ k: o.k, t: o.t }))]}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button tone="primary" icon={Sparkles} onClick={() => void proponer(false)} disabled={trabajando !== null}>
                  {trabajando === "proponer" ? "Pensando…" : "Proponer 3 tareas"}
                </Button>
                <Button icon={Wand2} onClick={() => void proponer(true)} disabled={trabajando !== null} title="Otras tres para los mismos objetivos">
                  Otras tres
                </Button>
                {pedidos > 0 && (
                  <Button onClick={() => setObjetivos({})} disabled={trabajando !== null}>
                    Limpiar
                  </Button>
                )}
              </div>
            </Bloque>

            {/* 2. Las tres propuestas */}
            <Bloque
              titulo="Tres propuestas"
              frase={`Elige una: ${propuestas.map((p) => formato(p)).join(" · ")}`}
              info="Cada tarjeta resume formato, espacio y tiempo. Al abrirla se ve entera abajo, con el campo animado y la caja para pedir cambios."
              accion={<Pastilla color={COLOR_MOTOR[motorPropuestas]}>{NOMBRE_MOTOR[motorPropuestas]}</Pastilla>}
            >
              {aviso && <p className="mb-3 text-[12px] text-white/60">{aviso}</p>}
              <div className="grid min-w-0 gap-3 md:grid-cols-3">
                {propuestas.map((p, i) => {
                  const activa = p.id === tarea.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => elige(p)}
                      aria-pressed={activa}
                      className={`flex min-w-0 flex-col gap-2 rounded-xl border p-3 text-left transition ${activa ? "border-[#C8A96B]/70 bg-[#C8A96B]/10" : "border-white/10 bg-white/[0.02] hover:bg-white/[0.05]"}`}
                    >
                      <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-white/50">
                        {i + 1} · {p.tipo}
                      </span>
                      <span className="text-sm font-semibold leading-snug text-white">{p.titulo}</span>
                      <span className="flex flex-wrap gap-1.5 font-mono text-[11px] tabular-nums text-white/70">
                        <span>{formato(p)}</span>·<span>{p.largo}×{p.ancho} m</span>·<span>{p.series}×{minutosTexto(p.minutos)}</span>
                      </span>
                      <span className="line-clamp-3 text-[12px] text-white/60">{p.descripcion}</span>
                    </button>
                  );
                })}
              </div>
            </Bloque>

            {/* 3. La tarea elegida */}
            <div id="tarea-elegida" className="scroll-mt-28">
              <Bloque
                titulo="La tarea"
                frase={`${tarea.titulo} · ${formato(tarea)} en ${tarea.largo}×${tarea.ancho} m`}
                info="Coordenadas en metros dentro del espacio de la tarea; los blancos atacan hacia la derecha. m² por jugador = largo × ancho entre los jugadores de campo (sin porteros). Tiempo total = series × minutos + descansos entre series."
                accion={
                  <>
                    <Desplegable
                      etiqueta="Añadir la tarea a…"
                      ancho={300}
                      boton={
                        <>
                          <ListPlus size={14} aria-hidden /> Añadir a <ChevronDown size={13} aria-hidden />
                        </>
                      }
                    >
                      {(cierra) => (
                        <div role="none" className="flex flex-col gap-0.5">
                          <button type="button" role="menuitem" className={ITEM_MENU} onClick={() => (guarda(), cierra())}>
                            Mis tareas guardadas (este aparato)
                          </button>
                          <button type="button" role="menuitem" className={ITEM_MENU} onClick={() => (void copiaFila(), cierra())}>
                            Copiar como fila del registro del microciclo
                          </button>
                          <Link role="menuitem" href="/laboratorio/microciclo" className={ITEM_MENU} onClick={cierra}>
                            Abrir el editor del microciclo
                          </Link>
                        </div>
                      )}
                    </Desplegable>
                    <Desplegable
                      etiqueta="Exportar la tarea"
                      ancho={220}
                      boton={
                        <>
                          <Download size={14} aria-hidden /> <ChevronDown size={13} aria-hidden />
                        </>
                      }
                    >
                      {(cierra) => (
                        <div role="none" className="flex flex-col gap-0.5">
                          <button type="button" role="menuitem" className={ITEM_MENU} onClick={() => (exportaPng(), cierra())}>
                            PNG HD
                          </button>
                          <button type="button" role="menuitem" className={ITEM_MENU} onClick={() => (void exportaPdf(), cierra())}>
                            PDF (A4)
                          </button>
                        </div>
                      )}
                    </Desplegable>
                  </>
                }
              >
                <div ref={fichaRef} className="grid min-w-0 gap-4 lg:grid-cols-12">
                  <div className="min-w-0 lg:col-span-7">
                    <CampoTareaAnimado key={`${tarea.id}-${historial.length}`} tarea={tarea} />
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Pastilla color={ORO_CP}>Blancos · {tarea.jugadoresA}</Pastilla>
                      <Pastilla color="#2563EB">Azules · {tarea.jugadoresB}</Pastilla>
                      {tarea.comodines > 0 && <Pastilla color="#E5B23A">Comodines · {tarea.comodines}</Pastilla>}
                      {tarea.porteros > 0 && <Pastilla color="#1B9E77">Porteros · {tarea.porteros}</Pastilla>}
                    </div>
                  </div>
                  <div className="min-w-0 space-y-4 lg:col-span-5">
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      <Dato etiqueta="Jugadores" valor={formato(tarea)} pie={`${tarea.fichas.length} en total`} />
                      <Dato etiqueta="Medidas" valor={`${tarea.largo}×${tarea.ancho} m`} pie={`${tarea.largo * tarea.ancho} m²`} />
                      <Dato etiqueta="m² / jugador" valor={String(m2)} pie="de campo" />
                      <Dato etiqueta="Series" valor={`${tarea.series}×${minutosTexto(tarea.minutos)}`} pie={`${tiempoTotal(tarea)}′ en total`} />
                      <Dato etiqueta="Descanso" valor={minutosTexto(tarea.descanso)} pie="entre series" />
                      <Dato etiqueta="Intensidad" valor={`${tarea.intensidad}/5`} pie={`${tarea.tipo} · ${tarea.fase}`} />
                    </div>
                    {tarea.objetivos.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {tarea.objetivos.map((o) => (
                          <Pastilla key={o} color={ORO_CP}>
                            {o}
                          </Pastilla>
                        ))}
                      </div>
                    )}
                    {tarea.descripcion && <p className="text-sm leading-relaxed text-white/85">{tarea.descripcion}</p>}
                    {tarea.organizacion && (
                      <p className="text-sm leading-relaxed text-white/70">
                        <span className="font-semibold text-white/85">Organización. </span>
                        {tarea.organizacion}
                      </p>
                    )}
                  </div>
                  <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:col-span-12 lg:grid-cols-4">
                    <Lista titulo="Reglas" items={tarea.reglas} />
                    <Lista titulo="Puntos clave" items={tarea.puntosClave} />
                    <Lista titulo="Variantes" items={tarea.variantes} />
                    <Lista titulo="Errores habituales" items={tarea.errores} />
                  </div>
                </div>

                {/* 4. Conversar con la tarea */}
                <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.02] p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#C8A96B]">Pide un cambio</h4>
                    <InfoTip etiqueta="Qué se puede pedir">
                      Con Gemini, casi cualquier cosa en palabras. Con el generador propio entiende: comodín (interno o externo, añadir o quitar), «7v7» o más/menos jugadores, superioridad, con o sin porteros, «40x30», más o menos espacio, «dos toques» o toques libres, «5 series de 3 minutos», «descanso de 2 minutos», más o menos intensidad, miniporterías y carriles. Deshacer vuelve a la versión anterior (hasta 20).
                    </InfoTip>
                    <div className="ml-auto">
                      <Button icon={Undo2} onClick={deshacer} disabled={!historial.length || trabajando !== null}>
                        Deshacer{historial.length ? ` (${historial.length})` : ""}
                      </Button>
                    </div>
                  </div>
                  {conversacion.length > 0 && (
                    <ul className="mt-3 max-h-56 space-y-1.5 overflow-y-auto pr-1">
                      {conversacion.map((m, i) => (
                        <li key={i} className={`flex ${m.quien === "yo" ? "justify-end" : "justify-start"}`}>
                          <span className={`max-w-[85%] rounded-xl px-3 py-1.5 text-[13px] ${m.quien === "yo" ? "bg-[#C8A96B]/15 text-white" : "border border-white/10 bg-white/[0.04] text-white/85"}`}>
                            {m.motor && <span className="mr-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-white/50">{m.motor === "gemini" ? "IA" : "Reglas"}</span>}
                            {m.texto}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <form
                    className="mt-3 flex min-w-0 gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void aplicaCambio();
                    }}
                  >
                    <input
                      value={pedido}
                      onChange={(e) => setPedido(e.target.value)}
                      placeholder="Añade un comodín interno"
                      aria-label="Cambio que quieres en la tarea"
                      className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-white placeholder:text-white/40 focus:border-[#C8A96B]/60 focus:outline-none"
                    />
                    <Button type="submit" icon={Send} disabled={!pedido.trim() || trabajando !== null}>
                      {trabajando === "cambiar" ? "Aplicando…" : "Aplicar"}
                    </Button>
                  </form>
                </div>
              </Bloque>
            </div>

            {/* 5. Lo guardado */}
            <Bloque
              titulo="Mis tareas guardadas"
              frase={guardadas.length ? `${guardadas.length} tarea${guardadas.length > 1 ? "s" : ""} en este aparato` : "Aún no hay tareas guardadas en este aparato"}
              info="Se guardan en el navegador de este aparato (hasta 50), no en la hoja. Para llevar una al microciclo: «Añadir a → Copiar como fila del registro» y pegarla en la hoja o en el editor."
            >
              {guardadas.length > 0 && (
                <ul className="grid min-w-0 gap-2 md:grid-cols-2">
                  {guardadas.map((g) => (
                    <li key={g.id} className="flex min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
                      <button type="button" className="min-w-0 flex-1 text-left" onClick={() => elige(g)} title="Abrir esta tarea">
                        <span className="block truncate text-sm font-semibold text-white">{g.titulo}</span>
                        <span className="block truncate font-mono text-[11px] tabular-nums text-white/55">
                          {formato(g)} · {g.largo}×{g.ancho} m · {g.series}×{minutosTexto(g.minutos)} · {fechaCorta(g.guardadaEn)}
                        </span>
                      </button>
                      <button type="button" onClick={() => void borra(g)} aria-label={`Borrar ${g.titulo}`} className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-white/55 hover:bg-white/[0.06] hover:text-white">
                        <Trash2 size={15} aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Bloque>
          </div>
        </section>
      </div>
    </main>
  );
}
