"use client";

/**
 * ANÁLISIS VISUAL DEL VÍDEO (Laboratorio del Coding, sólo admin, 25/12/2026)
 *
 * Detecta a los jugadores en el fotograma que se ve, los reparte en dos
 * equipos por el color de la camiseta y pinta encima cajas, equipos, la línea
 * del último defensor y —si se calibra el campo con 4 puntos— metros,
 * velocidad aproximada y el bloque de cada equipo. Todo en el navegador
 * (WebGPU, o WASM si no hay): el vídeo no sale del aparato.
 *
 * Dos piezas: la capa (un <canvas> sobre el rectángulo de imagen, dentro del
 * marco del vídeo) y el panel de mandos, que va por portal al hueco que la
 * página deja debajo del vídeo. El estado vive aquí y no en la página: un
 * análisis cada pocas décimas re-renderizaría las 7.000 líneas del Coding.
 *
 * Sólo se enseña lo fiable: sin calibrar no hay metros ni bloque, y la línea
 * en imagen lleva su cartel; si la cámara se mueve la calibración se pone en
 * pausa sola; lo que viene de otro instante se pinta apagado.
 */

import { useCallback, useEffect, useRef, useState, type PointerEvent as PointerEventReact } from "react";
import { createPortal } from "react-dom";
import { Camera, Crosshair, ScanEye, X } from "lucide-react";
import { useEncaje } from "@/components/coding/PizarraVideo";
import { InfoTip, ORO_CP, ESTADO, Pastilla, Segmentos } from "@/components/ui/kit";
import { aviso } from "@/lib/avisos";
import { MODELO_VISION, type Finura } from "@/lib/coding/vision/deteccion";
import { hexARgb, rgbAHex, type Rgb } from "@/lib/coding/vision/color";
import { clasificaEquipos, rasgoDeCamiseta } from "@/lib/coding/vision/equipos";
import {
  anotaRastro,
  avanzaSeguimiento,
  pistasVisibles,
  SEGUIMIENTO_VACIO,
  type EstadoSeguimiento,
  type Pista,
} from "@/lib/coding/vision/seguimiento";
import {
  aplica,
  calibra,
  huellaDeEscena,
  MEDIDAS_REGLAMENTO,
  MINIMO_BLOQUE,
  PARECIDO_MINIMO,
  parecidoHuellas,
  PUNTOS_CONOCIDOS,
  type Calibracion,
  type Medidas,
  type Punto,
} from "@/lib/coding/vision/campo";
import { bloques, pintaEscena, type Capas, type Escena } from "@/lib/coding/vision/pinta";
import { cargaMotor, VideoProtegido, type Motor, type Proveedor } from "@/lib/coding/vision/motor";

type Fase = "apagado" | "cargando" | "listo" | "error";

type Resultado = {
  t: number;
  ms: number;
  inferencias: number;
  pistas: Pista[];
  centros: [Rgb, Rgb];
  parecido: number | null;
};

type PuntoCal = { id: string; imagen: Punto };

type Guardado = { puntos: PuntoCal[]; medidas: Medidas; huella: number[]; ancho: number; alto: number };

const CAPAS_INICIALES: Capas = { cajas: true, equipos: true, fuera: true, bloque: true, rayas: false };

const CENTROS_INICIALES: [Rgb, Rgb] = [[240, 240, 240], [200, 40, 40]];

/** Entre análisis seguidos con el vídeo en marcha (deja aire al decodificador). */
const PAUSA_REPRODUCIENDO_MS = 60;
/** Cada cuánto se mira si el vídeo parado ha cambiado de fotograma. */
const SONDEO_PARADO_MS = 150;
/** Más allá de esto (s) entre el vídeo y el análisis, se pinta apagado. */
const ATRASO_MAXIMO_S = 0.25;

function claveDe(fuente: string): string {
  let h = 0;
  for (let i = 0; i < fuente.length; i++) h = (h * 31 + fuente.charCodeAt(i)) | 0;
  return `coding:vision:calibracion:${(h >>> 0).toString(36)}`;
}

function leeGuardado(fuente: string): Guardado | null {
  try {
    const crudo = window.localStorage.getItem(claveDe(fuente));
    return crudo ? (JSON.parse(crudo) as Guardado) : null;
  } catch {
    return null;
  }
}

function guarda(fuente: string, g: Guardado | null) {
  try {
    if (g) window.localStorage.setItem(claveDe(fuente), JSON.stringify(g));
    else window.localStorage.removeItem(claveDe(fuente));
  } catch {
    /* sin almacenamiento: la calibración vive lo que la pestaña */
  }
}

/** Huella del fotograma que se ve ahora (para la calibración). */
function huellaAhora(video: HTMLVideoElement): number[] | null {
  const W = video.videoWidth;
  const H = video.videoHeight;
  if (!W || !H) return null;
  const c = document.createElement("canvas");
  c.width = 480;
  c.height = Math.round((480 * H) / W);
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  try {
    ctx.drawImage(video, 0, 0, c.width, c.height);
    return huellaDeEscena(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height, 4);
  } catch {
    return null;
  }
}

function recalibra(puntos: PuntoCal[], medidas: Medidas, video: HTMLVideoElement): Calibracion | null {
  const conId = puntos.filter((p) => p.id);
  if (conId.length < 4) return null;
  const huella = huellaAhora(video);
  if (!huella) return null;
  return calibra(conId, medidas, huella, video.videoWidth, video.videoHeight);
}

const m1 = (v: number) => v.toFixed(1).replace(".", ",");

export function AnalisisVisual({ video, fuente, panel }: { video: HTMLVideoElement | null; fuente: string; panel: HTMLElement | null }) {
  const encaje = useEncaje(video);
  const lienzoRef = useRef<HTMLCanvasElement>(null);
  const motorRef = useRef<Motor | null>(null);
  const seguimientoRef = useRef<EstadoSeguimiento>(SEGUIMIENTO_VACIO);
  const centrosRef = useRef<[Rgb, Rgb] | null>(null);

  const [fase, setFase] = useState<Fase>("apagado");
  const [progreso, setProgreso] = useState<{ fase: string; fraccion: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [protegido, setProtegido] = useState(false);
  const [proveedor, setProveedor] = useState<Proveedor | null>(null);
  const [activo, setActivo] = useState(false);
  const [finura, setFinura] = useState<Finura>("normal");
  const [capas, setCapas] = useState<Capas>(CAPAS_INICIALES);
  const [fijos, setFijos] = useState<[Rgb, Rgb] | null>(null);
  const [ladoDeA, setLadoDeA] = useState<"izquierda" | "derecha">("izquierda");
  const [lineaDe, setLineaDe] = useState<"A" | "B">("B");
  const [resultado, setResultado] = useState<Resultado | null>(null);

  const [calibrando, setCalibrando] = useState(false);
  const [puntos, setPuntos] = useState<PuntoCal[]>([]);
  const [medidas, setMedidas] = useState<Medidas>(MEDIDAS_REGLAMENTO);
  const [calibracion, setCalibracion] = useState<Calibracion | null>(null);
  const arrastreRef = useRef<number | null>(null);

  // Lo que el bucle de análisis y el de pintado leen sin re-armarse.
  const vivo = useRef({ fijos, calibracion, capas, ladoDeA, lineaDe, calibrando, puntos, resultado });
  useEffect(() => {
    vivo.current = { fijos, calibracion, capas, ladoDeA, lineaDe, calibrando, puntos, resultado };
  });

  /* ---------------- encender / apagar ---------------- */

  // La carga en curso se comparte: nunca hay dos cargaMotor a la vez.
  const cargaRef = useRef<Promise<Motor> | null>(null);
  const desmontado = useRef(false);
  const encendidoRef = useRef(false);
  const apagadoRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Tras ~10 s apagado se suelta la sesión de la GPU (se cancela si se vuelve a encender).
  const programaLiberar = useCallback(() => {
    if (apagadoRef.current) clearTimeout(apagadoRef.current);
    apagadoRef.current = setTimeout(() => {
      apagadoRef.current = null;
      const motor = motorRef.current;
      if (!motor || encendidoRef.current || desmontado.current) return;
      motorRef.current = null;
      motor.libera();
      setFase("apagado");
      setProveedor(null);
    }, 10_000);
  }, []);

  const enciende = useCallback(async () => {
    if (apagadoRef.current) {
      clearTimeout(apagadoRef.current);
      apagadoRef.current = null;
    }
    encendidoRef.current = true;
    setActivo(true);
    setError(null);
    const g = leeGuardado(fuente);
    if (g && video && g.ancho === video.videoWidth && g.alto === video.videoHeight) {
      setPuntos(g.puntos);
      setMedidas(g.medidas);
      const cal = calibra(g.puntos.filter((p) => p.id), g.medidas, g.huella, g.ancho, g.alto);
      setCalibracion(cal);
    }
    if (motorRef.current) {
      setFase("listo");
      return;
    }
    setFase("cargando");
    if (!cargaRef.current) {
      cargaRef.current = cargaMotor((f, x) => {
        if (!desmontado.current) setProgreso({ fase: f, fraccion: x });
      });
    }
    const carga = cargaRef.current;
    try {
      const motor = await carga;
      if (desmontado.current) {
        // Se cerró el Coding mientras cargaba: la sesión no se queda colgada en la GPU.
        if (cargaRef.current === carga) {
          cargaRef.current = null;
          motor.libera();
        }
        return;
      }
      if (cargaRef.current === carga) {
        cargaRef.current = null;
        motorRef.current = motor;
        // En WASM (sin tarjeta gráfica) un cuadrado cuesta ~1 s: de entrada, una pasada.
        if (motor.proveedor === "wasm") setFinura("rapida");
        // Si se apagó mientras cargaba, cuenta también el plazo para soltarla.
        if (!encendidoRef.current) programaLiberar();
      }
      setProveedor(motor.proveedor);
      setFase("listo");
    } catch (e) {
      if (cargaRef.current === carga) cargaRef.current = null;
      if (desmontado.current) return;
      setFase("error");
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (!desmontado.current) setProgreso(null);
    }
  }, [fuente, video, programaLiberar]);

  const apaga = useCallback(() => {
    encendidoRef.current = false;
    setActivo(false);
    setCalibrando(false);
    setResultado(null);
    seguimientoRef.current = SEGUIMIENTO_VACIO;
    programaLiberar();
  }, [programaLiberar]);

  // Al desmontar (otro vídeo, salir del Coding) se suelta la sesión de la GPU;
  // si aún cargaba, la suelta enciende al terminar (ve desmontado).
  useEffect(() => {
    desmontado.current = false;
    return () => {
      desmontado.current = true;
      if (apagadoRef.current) clearTimeout(apagadoRef.current);
      apagadoRef.current = null;
      motorRef.current?.libera();
      motorRef.current = null;
    };
  }, []);

  /* ---------------- bucle de análisis ---------------- */

  useEffect(() => {
    if (!activo || fase !== "listo" || !video) return;
    const motor = motorRef.current;
    if (!motor) return;
    let cancelado = false;
    let espera: ReturnType<typeof setTimeout> | null = null;
    let ultimoT = -1;

    const vuelta = async () => {
      if (cancelado) return;
      const t = video.currentTime;
      const hayQue = video.readyState >= 2 && !document.hidden && (t !== ultimoT || !video.paused);
      if (hayQue) {
        try {
          const f = await motor.analiza(video, finura);
          if (cancelado) return;
          ultimoT = f.t;
          const { fijos: colores, calibracion: cal } = vivo.current;
          const rasgos = f.personas.map((d) => rasgoDeCamiseta(d, f.pix, f.anchoPix, f.altoPix, f.cesped, 4, f.escala));
          const eq = clasificaEquipos(rasgos, colores ? { fijos: colores } : { previos: centrosRef.current ?? undefined });
          // Los centros automáticos se suavizan: un fotograma con medio equipo tapado no los arrastra.
          const previos = centrosRef.current;
          centrosRef.current = colores
            ? colores
            : previos
              ? ([0, 1].map((j) => previos[j].map((v, k) => v * 0.7 + eq.centros[j][k] * 0.3)) as [Rgb, Rgb])
              : eq.centros;
          let seg = avanzaSeguimiento(seguimientoRef.current, f.personas, eq.asignacion, f.t);
          const parecido = cal ? parecidoHuellas(cal.huella, f.huella) : null;
          const calValida = cal && parecido !== null && parecido >= PARECIDO_MINIMO ? cal : null;
          seg = anotaRastro(seg, calValida ? (x, y) => aplica(calValida.aCampo, x, y) : null, f.t);
          seguimientoRef.current = seg;
          setResultado({ t: f.t, ms: f.ms, inferencias: f.inferencias, pistas: pistasVisibles(seg), centros: centrosRef.current, parecido });
        } catch (e) {
          if (cancelado) return;
          const protegido = e instanceof VideoProtegido;
          setProtegido(protegido);
          setError(protegido ? e.message : `El análisis ha fallado: ${e instanceof Error ? e.message : String(e)}`);
          setActivo(false);
          return;
        }
      }
      if (cancelado) return;
      espera = setTimeout(() => void vuelta(), video.paused ? SONDEO_PARADO_MS : PAUSA_REPRODUCIENDO_MS);
    };
    void vuelta();
    return () => {
      cancelado = true;
      if (espera) clearTimeout(espera);
    };
  }, [activo, fase, video, finura]);

  /*
  | Un vídeo de otro origen (B2 tras el 302 de /api/video) se ve, pero sin
  | `crossorigin` el navegador no deja leer sus píxeles. Se vuelve a abrir
  | con permiso, en el mismo segundo; si el servidor no lo da (B2 sólo lo da a
  | orígenes https, no a localhost), se deshace para no dejar el vídeo negro.
  */
  const reabreConPermiso = useCallback(() => {
    if (!video) return;
    const t = video.currentTime;
    const enMarcha = !video.paused;
    const vuelve = () => {
      video.currentTime = t;
      if (enMarcha) void video.play().catch(() => undefined);
    };
    const falla = () => {
      video.removeEventListener("loadedmetadata", bien);
      video.removeAttribute("crossorigin");
      video.load();
      video.addEventListener("loadedmetadata", vuelve, { once: true });
      setError("Este vídeo no da permiso de lectura desde aquí: el análisis no puede usarlo.");
    };
    const bien = () => {
      video.removeEventListener("error", falla);
      vuelve();
      setError(null);
      setProtegido(false);
      setActivo(true);
    };
    video.addEventListener("loadedmetadata", bien, { once: true });
    video.addEventListener("error", falla, { once: true });
    video.setAttribute("crossorigin", "anonymous");
    video.load();
  }, [video]);

  /* ---------------- pintado (cada fotograma de pantalla) ---------------- */

  const escenaDe = useCallback(
    (enVivo: typeof vivo.current, t: number): Escena | null => {
      const r = enVivo.resultado;
      const cal = enVivo.calibracion;
      const suspendida = Boolean(cal && r && r.parecido !== null && r.parecido < PARECIDO_MINIMO);
      return {
        pistas: r?.pistas ?? [],
        centros: r?.centros ?? enVivo.fijos ?? CENTROS_INICIALES,
        ladoDeA: enVivo.ladoDeA,
        lineaDe: enVivo.lineaDe,
        calibracion: cal && !suspendida ? cal : null,
        calibracionSuspendida: suspendida,
        puntosCalibrando: enVivo.calibrando ? enVivo.puntos : [],
        atrasado: Boolean(r && Math.abs(t - r.t) > ATRASO_MAXIMO_S),
        sello: `Análisis visual · Laboratorio · ${MODELO_VISION.nombre}`,
      };
    },
    [],
  );

  useEffect(() => {
    if (!activo || !video) return;
    let id = 0;
    const dibuja = () => {
      id = requestAnimationFrame(dibuja);
      const lienzo = lienzoRef.current;
      if (!lienzo || !video.videoWidth) return;
      const dpr = window.devicePixelRatio || 1;
      const w = Math.max(1, Math.round(lienzo.clientWidth * dpr));
      const h = Math.max(1, Math.round(lienzo.clientHeight * dpr));
      if (lienzo.width !== w || lienzo.height !== h) {
        lienzo.width = w;
        lienzo.height = h;
      }
      const ctx = lienzo.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, w, h);
      const escena = escenaDe(vivo.current, video.currentTime);
      if (!escena) return;
      // Durante la calibración se ven siempre las rayas: es como se comprueba.
      const capasYa = vivo.current.calibrando ? { ...vivo.current.capas, rayas: true } : vivo.current.capas;
      pintaEscena(ctx, escena, capasYa, w / video.videoWidth, Math.max(11 * dpr, h / 34));
    };
    id = requestAnimationFrame(dibuja);
    return () => cancelAnimationFrame(id);
  }, [activo, video, escenaDe]);

  /* ---------------- calibración ---------------- */

  const aVideo = (e: PointerEventReact<HTMLCanvasElement>): Punto | null => {
    const lienzo = lienzoRef.current;
    if (!lienzo || !video?.videoWidth) return null;
    const r = lienzo.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * video.videoWidth, y: ((e.clientY - r.top) / r.height) * video.videoHeight };
  };

  const cambiaPuntos = useCallback(
    (nuevos: PuntoCal[], nuevasMedidas: Medidas = medidas) => {
      setPuntos(nuevos);
      if (!video) return;
      const cal = recalibra(nuevos, nuevasMedidas, video);
      setCalibracion(cal);
      guarda(fuente, cal ? { puntos: nuevos, medidas: nuevasMedidas, huella: cal.huella, ancho: video.videoWidth, alto: video.videoHeight } : null);
    },
    [fuente, medidas, video],
  );

  const alPulsar = (e: PointerEventReact<HTMLCanvasElement>) => {
    const p = aVideo(e);
    if (!p || !video) return;
    const r = lienzoRef.current!.getBoundingClientRect();
    const radio = (18 / r.width) * video.videoWidth;
    const cerca = puntos.findIndex((q) => Math.hypot(q.imagen.x - p.x, q.imagen.y - p.y) < radio);
    e.currentTarget.setPointerCapture(e.pointerId);
    if (cerca >= 0) {
      arrastreRef.current = cerca;
      return;
    }
    // Punto nuevo sin nombre: se dice cuál es en la lista del panel.
    arrastreRef.current = puntos.length;
    cambiaPuntos([...puntos, { id: "", imagen: p }]);
  };

  const alMover = (e: PointerEventReact<HTMLCanvasElement>) => {
    const i = arrastreRef.current;
    if (i === null) return;
    const p = aVideo(e);
    if (!p) return;
    setPuntos((ps) => ps.map((q, k) => (k === i ? { ...q, imagen: p } : q)));
  };

  const alSoltar = () => {
    if (arrastreRef.current === null) return;
    arrastreRef.current = null;
    cambiaPuntos(puntos);
  };

  /* ---------------- captura ---------------- */

  const captura = useCallback(() => {
    if (!video?.videoWidth) return;
    const W = video.videoWidth;
    const H = video.videoHeight;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, W, H);
    const escena = escenaDe(vivo.current, video.currentTime);
    if (escena) pintaEscena(ctx, { ...escena, puntosCalibrando: [] }, vivo.current.capas, 1, Math.max(14, H / 34));
    const seg = Math.floor(video.currentTime);
    const nombre = `analisis-visual-${String(Math.floor(seg / 60)).padStart(2, "0")}m${String(seg % 60).padStart(2, "0")}s.png`;
    try {
      c.toBlob((blob) => {
        if (!blob) {
          aviso.error("No se pudo sacar la captura");
          return;
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = nombre;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        aviso.exito("Captura con análisis descargada", nombre);
      }, "image/png");
    } catch {
      aviso.error("Este vídeo no deja sacar capturas", "Viene de otro sitio sin permiso de lectura (CORS).");
    }
  }, [video, escenaDe]);

  /* ---------------- vista ---------------- */

  const centros = resultado?.centros ?? fijos ?? CENTROS_INICIALES;
  const cuenta = { A: 0, B: 0, otro: 0 };
  for (const p of resultado?.pistas ?? []) if (p.equipo) cuenta[p.equipo]++;
  const suspendida = Boolean(calibracion && resultado?.parecido != null && resultado.parecido < PARECIDO_MINIMO);
  const bs =
    calibracion && !suspendida && resultado
      ? bloques({
          pistas: resultado.pistas,
          centros,
          ladoDeA,
          lineaDe,
          calibracion,
          calibracionSuspendida: false,
          puntosCalibrando: [],
          atrasado: false,
          sello: "",
        })
      : null;

  const capa =
    activo && video && encaje.ancho > 0 ? (
      <canvas
        ref={lienzoRef}
        aria-label="Análisis visual del fotograma"
        className={`absolute z-10 ${calibrando ? "pointer-events-auto cursor-crosshair touch-none" : "pointer-events-none"}`}
        style={{ left: encaje.izquierda, top: encaje.arriba, width: encaje.ancho, height: encaje.alto }}
        onPointerDown={calibrando ? alPulsar : undefined}
        onPointerMove={calibrando ? alMover : undefined}
        onPointerUp={calibrando ? alSoltar : undefined}
        onPointerCancel={calibrando ? alSoltar : undefined}
      />
    ) : null;

  const chip = (k: keyof Capas, t: string, off = false) => (
    <button
      key={k}
      type="button"
      aria-pressed={capas[k]}
      disabled={off}
      onClick={() => setCapas((c) => ({ ...c, [k]: !c[k] }))}
      className={`inline-flex min-h-[30px] shrink-0 items-center rounded-[10px] px-2.5 text-[11px] font-medium transition-colors disabled:opacity-35 ${
        capas[k] ? "bg-[#C8A96B]/20 text-white shadow-[inset_0_0_0_1px_rgba(200,169,107,0.55)]" : "text-white/60 hover:text-white"
      }`}
    >
      {t}
    </button>
  );

  const estadoPastilla =
    fase === "cargando" ? (
      <Pastilla color={ESTADO.medio}>{progreso ? `${progreso.fase} · ${Math.round(progreso.fraccion * 100)} %` : "Cargando…"}</Pastilla>
    ) : fase === "error" ? (
      <Pastilla color={ESTADO.mal}>No arranca</Pastilla>
    ) : proveedor ? (
      <Pastilla color={proveedor === "webgpu" ? ESTADO.bien : ESTADO.medio} titulo={proveedor === "webgpu" ? "Tarjeta gráfica del aparato" : "Sin WebGPU: procesador, más lento"}>
        {proveedor === "webgpu" ? "WebGPU" : "WASM (lento)"}
      </Pastilla>
    ) : null;

  const frase = !activo
    ? "Detecta jugadores y equipos sobre el vídeo, sin subir nada"
    : resultado
      ? `${resultado.pistas.length} en el campo · ${cuenta.A} contra ${cuenta.B}${cuenta.otro ? ` · ${cuenta.otro} otros` : ""} · ${Math.round(resultado.ms)} ms`
      : fase === "listo"
        ? "Analizando el fotograma…"
        : "Preparando el motor…";

  const panelVista = (
    <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-4" aria-label="Análisis visual (Laboratorio)">
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">Análisis visual</h3>
        <Pastilla color={ORO_CP}>Laboratorio</Pastilla>
        <InfoTip etiqueta="Cómo se lee: Análisis visual">
          <span className="block">
            {MODELO_VISION.nombre} ({MODELO_VISION.licencia}) detecta personas en el fotograma; se quedan las que pisan césped (el color del césped se mide en cada fotograma). Los equipos salen del color del torso con k-medias en dos grupos; lo que queda lejos de los dos (árbitro, porteros) es «otro» en amarillo. Los números siguen al jugador entre análisis (por solape), no un partido entero.
          </span>
          <span className="mt-1.5 block">
            Sin calibrar sólo hay cajas, equipos y una referencia vertical en la imagen. Calibrado (4 puntos del campo) hay metros: la línea del último defensor en perspectiva, la velocidad aproximada (sólo con la cámara quieta) y el bloque de cada equipo con al menos {MINIMO_BLOQUE} jugadores de campo a la vista. Si la cámara se mueve, la calibración se pone en pausa sola.
          </span>
          <span className="mt-1.5 block">Todo corre en este aparato: el vídeo no se sube. El modelo se baja una vez (Hugging Face) y queda en la caché del navegador.</span>
        </InfoTip>
        <div className="ml-auto flex items-center gap-2">{estadoPastilla}</div>
      </div>
      <p className="mt-1.5 break-words font-mono text-sm font-semibold tabular-nums text-white sm:text-base">{frase}</p>

      <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2">
        {activo ? (
          <button type="button" onClick={apaga} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[12px] font-semibold text-white/85 hover:text-white">
            <X className="h-3.5 w-3.5" aria-hidden /> Apagar
          </button>
        ) : (
          <button type="button" onClick={() => void enciende()} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#C8A96B] px-3 text-[12px] font-bold text-[#0B0F14] hover:brightness-110">
            <ScanEye className="h-3.5 w-3.5" aria-hidden /> Activar análisis
          </button>
        )}
        <button
          type="button"
          onClick={captura}
          disabled={!activo || !resultado}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[12px] font-semibold text-white/85 hover:text-white disabled:opacity-40"
          title="PNG del fotograma con lo pintado, al tamaño del vídeo"
        >
          <Camera className="h-3.5 w-3.5" aria-hidden /> Captura con análisis
        </button>
        <button
          type="button"
          onClick={() => setCalibrando((c) => !c)}
          disabled={!activo}
          aria-pressed={calibrando}
          className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-[12px] font-semibold disabled:opacity-40 ${calibrando ? "border-[#C8A96B]/70 bg-[#C8A96B]/15 text-white" : "border-white/15 text-white/85 hover:text-white"}`}
        >
          <Crosshair className="h-3.5 w-3.5" aria-hidden /> {calibrando ? "Terminar calibración" : "Calibrar el campo"}
        </button>
      </div>

      {error && (
        <p className="mt-2 flex min-w-0 flex-wrap items-center gap-2 text-[12px] leading-snug text-white/80">
          <span className="min-w-0">⚠ {error}</span>
          {protegido && (
            <button type="button" onClick={reabreConPermiso} className="rounded-lg border border-white/15 px-2 py-1 text-[11px] font-semibold text-white/85 hover:text-white">
              Volver a abrirlo con permiso de lectura
            </button>
          )}
        </p>
      )}

      {activo && (
        <div className="mt-3 grid min-w-0 gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <div role="group" aria-label="Qué se pinta" className="inline-flex max-w-full overflow-x-auto rounded-xl border border-white/10 bg-white/[0.03] p-0.5 [scrollbar-width:none]">
              {chip("cajas", "Cajas")}
              {chip("equipos", "Equipos")}
              {chip("fuera", "Último defensor")}
              {chip("bloque", "Bloque", !calibracion)}
              {chip("rayas", "Rayas del campo", !calibracion)}
            </div>
            <Segmentos<Finura>
              etiqueta="Finura de la detección"
              pequeño
              valor={finura}
              onCambia={setFinura}
              opciones={[
                { k: "rapida", t: "Rápida", n: 1 },
                { k: "normal", t: "Normal", n: 2 },
                { k: "fina", t: "Fina", n: 6 },
              ]}
            />
            <InfoTip etiqueta="Cómo se lee: finura">
              El modelo mira cuadrados de 384 px. «Rápida» aplasta el fotograma entero en uno (se pierden los jugadores lejanos); «Normal» lo trocea en 2 cuadrados del alto completo; «Fina», en 6. El número es cuántas pasadas por fotograma.
            </InfoTip>
          </div>

          <div className="flex min-w-0 flex-wrap items-center gap-2 text-[12px] text-white/75">
            {(["A", "B"] as const).map((e, j) => (
              <label key={e} className="inline-flex items-center gap-1.5">
                <input
                  type="color"
                  aria-label={`Color del equipo ${e}`}
                  value={rgbAHex(fijos?.[j] ?? centros[j])}
                  onChange={(ev) => {
                    const nuevo: [Rgb, Rgb] = [...(fijos ?? centros)] as [Rgb, Rgb];
                    nuevo[j] = hexARgb(ev.target.value);
                    setFijos(nuevo);
                  }}
                  className="h-7 w-9 cursor-pointer rounded border border-white/15 bg-transparent"
                />
                Equipo {e} <span className="font-mono tabular-nums text-white/50">{cuenta[e]}</span>
              </label>
            ))}
            {fijos ? (
              <button type="button" onClick={() => setFijos(null)} className="rounded-lg border border-white/15 px-2 py-1 text-[11px] text-white/75 hover:text-white">
                Colores automáticos
              </button>
            ) : (
              <span className="text-[11px] text-white/50">colores automáticos</span>
            )}
          </div>

          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Segmentos<"izquierda" | "derecha">
              etiqueta="Qué portería defiende A"
              pequeño
              valor={ladoDeA}
              onCambia={setLadoDeA}
              opciones={[
                { k: "izquierda", t: "A defiende ←" },
                { k: "derecha", t: "A defiende →" },
              ]}
            />
            <Segmentos<"A" | "B">
              etiqueta="Línea del último defensor de"
              pequeño
              valor={lineaDe}
              onCambia={setLineaDe}
              opciones={[
                { k: "A", t: "Línea de A" },
                { k: "B", t: "Línea de B" },
              ]}
            />
          </div>

          <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">Calibración</span>
              {calibracion ? (
                suspendida ? (
                  <Pastilla color={ESTADO.medio} titulo="La imagen ya no es la del momento de calibrar">En pausa · la cámara se ha movido</Pastilla>
                ) : (
                  <Pastilla color={calibracion.error <= 6 ? ESTADO.bien : ESTADO.medio} titulo="Error medio al volver a proyectar los puntos">
                    {`Calibrado · ${m1(calibracion.error)} px de error`}
                  </Pastilla>
                )
              ) : (
                <Pastilla color="#9AA4AE">{`Sin calibrar · ${puntos.filter((p) => p.id).length} de 4 puntos`}</Pastilla>
              )}
              <InfoTip etiqueta="Cómo se calibra">
                Pulsa «Calibrar el campo», pincha en el vídeo 4 o más puntos del campo que se vean (esquinas del área, medio campo con la banda, cortes del círculo…) y di en la lista qué punto es cada uno. Se arrastran para afinar. Las rayas punteadas tienen que caer sobre las del césped: si no, algún punto está mal nombrado. Se guarda en este navegador para este vídeo. Con la cámara de la tele, que se mueve, vale para el plano en que se calibró: úsalo en pausa.
              </InfoTip>
              {puntos.length > 0 && (
                <button type="button" onClick={() => cambiaPuntos([])} className="ml-auto rounded-lg border border-white/15 px-2 py-1 text-[11px] text-white/75 hover:text-white">
                  Quitar calibración
                </button>
              )}
            </div>
            {calibrando && (
              <div className="mt-2 grid min-w-0 gap-1.5">
                {puntos.length === 0 && <p className="text-[12px] text-white/70">Pincha en el vídeo el primer punto del campo.</p>}
                {puntos.map((p, i) => (
                  <div key={i} className="flex min-w-0 items-center gap-2">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-[#C8A96B]/60 font-mono text-[11px] text-white/85">{i + 1}</span>
                    <select
                      aria-label={`Qué punto del campo es el ${i + 1}`}
                      value={p.id}
                      onChange={(ev) => cambiaPuntos(puntos.map((q, k) => (k === i ? { ...q, id: ev.target.value } : q)))}
                      className="min-w-0 flex-1 rounded-lg border border-white/15 bg-[#121820] px-2 py-1.5 text-[12px] text-white"
                    >
                      <option value="">¿Qué punto es?</option>
                      {["Mitad izquierda", "Medio campo", "Mitad derecha"].map((g) => (
                        <optgroup key={g} label={g}>
                          {PUNTOS_CONOCIDOS.filter((k) => k.grupo === g).map((k) => (
                            <option key={k.id} value={k.id} disabled={k.id !== p.id && puntos.some((q) => q.id === k.id)}>
                              {k.nombre}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                    <button
                      type="button"
                      aria-label={`Quitar el punto ${i + 1}`}
                      onClick={() => cambiaPuntos(puntos.filter((_, k) => k !== i))}
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/15 text-white/70 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </div>
                ))}
                <div className="flex min-w-0 flex-wrap items-center gap-2 text-[12px] text-white/70">
                  Campo de
                  {(["largo", "ancho"] as const).map((k) => (
                    <label key={k} className="inline-flex items-center gap-1">
                      <input
                        type="number"
                        min={k === "largo" ? 90 : 45}
                        max={k === "largo" ? 120 : 90}
                        value={medidas[k]}
                        onChange={(ev) => {
                          const v = Number(ev.target.value);
                          if (!Number.isFinite(v) || v <= 0) return;
                          const nuevas = { ...medidas, [k]: v };
                          setMedidas(nuevas);
                          cambiaPuntos(puntos, nuevas);
                        }}
                        className="w-16 rounded-lg border border-white/15 bg-[#121820] px-2 py-1 font-mono text-[12px] tabular-nums text-white"
                      />
                      {k === "largo" ? "× " : "m"}
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>

          {calibracion && !suspendida && (
            <div className="grid min-w-0 gap-2 sm:grid-cols-2">
              {(["A", "B"] as const).map((e, j) => {
                const b = bs?.[e] ?? null;
                return (
                  <div key={e} className="min-w-0 rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: rgbAHex(centros[j]) }} aria-hidden />
                      <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">Bloque de {e}</span>
                    </div>
                    {b ? (
                      <dl className="mt-1.5 grid grid-cols-3 gap-2 text-center">
                        {[
                          ["Altura", b.alturaDefensa],
                          ["Largo", b.largo],
                          ["Ancho", b.ancho],
                        ].map(([t, v]) => (
                          <div key={t as string} className="min-w-0">
                            <dt className="text-[10px] uppercase tracking-[0.14em] text-white/50">{t}</dt>
                            <dd className="font-mono text-lg font-bold tabular-nums text-white">
                              {m1(v as number)}
                              <span className="text-[11px] font-normal text-white/50"> m</span>
                            </dd>
                          </div>
                        ))}
                        <p className="col-span-3 text-[11px] text-white/50">{`con ${b.jugadores} jugadores de campo a la vista`}</p>
                      </dl>
                    ) : (
                      <p className="mt-1.5 text-[12px] text-white/60">{`Faltan jugadores a la vista (${cuenta[e]} de ${MINIMO_BLOQUE})`}</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );

  return (
    <>
      {capa}
      {panel ? createPortal(panelVista, panel) : null}
    </>
  );
}
