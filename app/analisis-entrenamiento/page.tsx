"use client";

/**
 * ANÁLISIS DE ENTRENAMIENTO (16/10/2026 en obras; terminado el 19/10/2026).
 *
 * Se elige el día, se definen objetivos —uno o varios jugadores, qué se
 * busca, cómo reconocerlos en el vídeo, qué es correcto o mejorable, en qué
 * tarea mirarlo y qué porcentaje se pide— y se pide el análisis al ordenador
 * del club (encargo `entreno`). Vuelve con las acciones de cada objetivo, su
 * veredicto y clips de ejemplo; el cuerpo técnico valida o corrige cada una y
 * los números salen de lo validado. El modelo, en lib/entreno/modelo.ts; la
 * vista por jugador y «Tu sesión», en lib/entreno/jugador.ts; el análisis, en
 * scripts/entreno/analiza-entreno.mjs. El candado, en ./layout.tsx.
 *
 * Revisión del 17/10/2026: antes de pedir el análisis se guarda lo escrito
 * (el ordenador del club lee el documento, no la pantalla), el análisis de
 * otro día ya no asoma al cambiar de fecha, validar en bloque, resumen del
 * día y semanas anterior/siguiente.
 *
 * Terminada el 19/10/2026 (Paquete D del plan de los expertos): la cuenta
 * siempre igual («9 de 14 correctas (11 validadas)»), porcentaje sólo con
 * `MINIMO_PORCENTAJE` acciones o más (15 desde el 16/11/2026), tarea, meta y origen por objetivo, vista por jugador y
 * «Tu sesión», y el día, la vista y el jugador en la dirección.
 *
 * REVISIÓN DEL 30/10/2026 (el analista: «debe mejorar mucho, visual,
 * funcional —mucho más fiable— y usablemente»):
 *
 *   Fiabilidad
 *   - El análisis se lee saneado y sin acciones repetidas (`normalizaAnalisis`):
 *     un documento a medias ya no rompe la página y la misma jugada contada
 *     en el corte entre dos partes cuenta una vez.
 *   - Cada validación lleva el sello del análisis en el que se hizo: al volver
 *     a analizar, una acción nueva ya no hereda el veredicto de otra que caía
 *     en el mismo segundo.
 *   - Una sola regla de qué acciones cuentan (objetivos con texto y medidos)
 *     para la cabecera, el panel, la revisión y la tarea del día.
 *   - Lo que se escribe mientras se lee el documento del día ya no se pierde
 *     en silencio: no se deja escribir hasta que llega (useRemoteDoc no lo
 *     guarda en ese rato).
 *   - El estado del ordenador se lee ANTES que el análisis: si terminaba entre
 *     las dos lecturas, la pantalla dejaba de releer con el análisis viejo.
 *   - Lo validado en otro día de esta misma visita cuenta en la evolución
 *     (antes salía la foto del servidor del momento de entrar).
 *   - Elegir un día a mano mientras carga el registro ya no lo pisa el salto
 *     automático al último día con sesión.
 *
 *   Uso
 *   - Cabecera con la sesión, su estado, cuatro pasos y UN botón con el
 *     siguiente paso (./CabeceraSesion.tsx).
 *   - Pestañas por paso: Resumen · Revisar · Objetivos · Por jugador.
 *   - Revisar con el visor y el teclado (./VisorClips.tsx): 1 / 2 / 3, flechas
 *     y salto solo a la siguiente sin validar.
 */

import { hrefJugador } from "@/components/individual/EnlacesJugador";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, ClipboardCheck, Copy, ListChecks, Loader2, Plus, RefreshCw, Target, TrendingUp, UserRound } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

import { usePestanaUrl } from "@/components/analisis/Pestanas";
import { ESTADO, FilaConFundido, InfoTip, Pastilla, Segmentos } from "@/components/ui/kit";
import { AbpHeader, Button, Notice, SaveState } from "@/components/abp/ui";
import { Explicativo } from "@/components/ui/textos-analisis";
import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { usePlayers } from "@/hooks/usePlayers";
import { useAdmin } from "@/hooks/useAdmin";
import { nombreCanonico } from "@/lib/data-analisis/nombres";
import { nombreDePlantilla } from "@/lib/rivals/nombre-jugador";
import { useRemoteDoc } from "@/hooks/useRemoteDoc";
import { loadRegistro, type RegistroTarea } from "@/lib/abp/registro";
import { ultimoDiaConObjetivos, type DiaEntreno } from "@/lib/entreno/jugador";
import {
  KIND_ENTRENO,
  MINIMO_PORCENTAJE,
  SESION_VACIA,
  accionesQueCuentan,
  claveAnalisis,
  claveSesion,
  cuentas,
  cuentasDe,
  huellaObjetivo,
  normalizaAnalisis,
  normalizaSesion,
  nuevoId,
  objetivoMedido,
  sesionVigente,
  sinMotores,
  validacionesAnteriores,
  validacionesVigentes,
  type AnalisisEntreno,
  type SesionEntreno,
  type Validacion,
} from "@/lib/entreno/modelo";
import { estadoEncargo, vigiaVivo, type EstadoEncargo, type Encargo, type Vigia } from "@/lib/mantenimiento";
import { duracion, vistaProgreso, type VistaProgreso } from "@/lib/progreso";
import { fechaIsoDeHoja } from "@/lib/registro/hoja";

import { useDiasConectados } from "@/hooks/useDiasConectados";
import { planDeRegistro, sesionDeFecha } from "@/lib/sesion-dia/conexion";

import { CabeceraSesion, SelectorDia, type Paso, type Siguiente } from "./CabeceraSesion";
import { CAMPO, ObjetivoEditor, type TareaDelDia } from "./ObjetivoEditor";
import { PanelVisual, nombreCortoObjetivo } from "./PanelVisual";
import { QueTocaDelPost } from "./QueTocaDelPost";
import { RevisarAcciones } from "./RevisarAcciones";
import { SesionDelDia } from "./SesionDelDia";
import { COLOR_BIEN, COLOR_MEJORABLE, VisorClips, type PeticionVisor, type Pieza } from "./VisorClips";
import { VistaJugador } from "./VistaJugador";

const isoDe = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const hoy = () => isoDe(new Date());

/** Mueve una fecha `dias` días (con mediodía para no tropezar con el cambio de hora). */
const mueve = (fecha: string, dias: number) => {
  const d = new Date(`${fecha}T12:00:00`);

  d.setDate(d.getDate() + dias);

  return isoDe(d);
};

/** Los días de la semana de una fecha (lunes a domingo), para saltar rápido. */
function semanaDe(fecha: string) {
  const d = new Date(`${fecha}T12:00:00`);
  const lunes = mueve(fecha, -((d.getDay() + 6) % 7));

  return Array.from({ length: 7 }, (_, i) => mueve(lunes, i));
}

const ddmm = (f: string) => f.split("-").reverse().slice(0, 2).join("/");

/** «16, 18 y 19/11»: los días de una lista, con el mes del último. */
const listaDias = (fs: string[]) => {
  const n = fs.map((f) => String(Number(f.slice(8))));
  const mes = fs.length ? `/${fs[fs.length - 1].slice(5, 7)}` : "";

  return (n.length > 1 ? `${n.slice(0, -1).join(", ")} y ${n.at(-1)}` : n.join("")) + mes;
};

type Vista = "resumen" | "revisar" | "objetivos" | "jugador";

/** Un parámetro de la dirección al montar (el mismo patrón que `usePestanaUrl`: una vez, sin efectos). */
function deLaDireccion(nombre: string) {
  if (typeof window === "undefined") return null;

  return new URLSearchParams(window.location.search).get(nombre);
}

/** Reescribe un parámetro de la dirección sin recargar ni añadir historial. */
function ponEnDireccion(nombre: string, valor: string | null) {
  try {
    const url = new URL(window.location.href);

    if (valor) url.searchParams.set(nombre, valor);
    else url.searchParams.delete(nombre);

    window.history.replaceState(window.history.state, "", url);
  } catch {
    /* Sin dirección que tocar: basta con el estado. */
  }
}

/** Lo que dice el ordenador del club, leído junto con el análisis (con la hora de la lectura: nada de relojes en el render). */
type Ordenador = { encargo: Encargo | null; estado: EstadoEncargo; vivo: boolean; progreso: VistaProgreso | null };

/** El análisis leído de un día. Se guarda por día: volver a uno ya visto lo enseña al momento mientras se relee. */
type Leido = { analisis: AnalisisEntreno | null; error: boolean };

/**
 * Qué hacer cuando el análisis ha fallado, según lo que contestó el script
 * (scripts/entreno/analiza-entreno.mjs, sus `fin(...)`). Lo que el cuerpo
 * técnico puede arreglar, dicho; lo demás, a quien lleva el ordenador.
 */
function queHacer(resultado: string) {
  if (/no hay v[ií]deo/i.test(resultado))
    return {
      titulo: "No se ha encontrado el vídeo de este día",
      texto: "Sube el entrenamiento a Hudl con la fecha en el título («DDMMAAAA RM CASTILLA…») o deja la grabación de la cámara táctica en la carpeta SESIONES del ordenador del club, y vuelve a pedir el análisis.",
    };

  if (/no tiene objetivos/i.test(resultado)) return { titulo: "El día no tenía objetivos guardados", texto: "Escribe al menos un objetivo con su jugador y vuelve a pedir el análisis." };

  if (/sesi[oó]n de hudl|login/i.test(resultado)) return { titulo: "La sesión de Hudl del ordenador del club ha caducado", texto: "Avisa al administrador para que vuelva a entrar en Hudl en ese ordenador; después, vuelve a pedir el análisis." };

  if (/cuota|quota|429|gemini|api.?key/i.test(resultado)) return { titulo: "El análisis automático no ha contestado", texto: "Suele ser la cuota del día. Vuelve a pedirlo dentro de un rato." };

  return { titulo: "El análisis no ha salido", texto: "Vuelve a pedirlo; si se repite, avisa al administrador con el detalle de abajo." };
}

export default function AnalisisEntrenamientoPage() {
  const [hoyDia] = useState(hoy);
  const [fecha, setFechaEstado] = useState(() => {
    /* ?fecha= o ?dia= (19/11/2026: así enlazan el microciclo y el calendario). */
    const pedida = deLaDireccion("fecha") ?? deLaDireccion("dia");

    return pedida && /^\d{4}-\d{2}-\d{2}$/.test(pedida) ? pedida : hoyDia;
  });
  const [pestana, setPestana] = usePestanaUrl<Vista>("vista", ["resumen", "revisar", "objetivos", "jugador"], "resumen");
  const [jugador, setJugadorEstado] = useState<string | null>(() => deLaDireccion("jugador"));
  const setJugador = (clave: string) => {
    setJugadorEstado(clave);
    ponEnDireccion("jugador", clave);
  };

  const { players } = usePlayers();
  /* 11/12/2026 (jueces de fútbol): lo que queda por revisar es trabajo del analista; al cuerpo técnico no se le nombra. */
  const { admin } = useAdmin();
  const jugadores = useMemo(
    () =>
      players
        .filter((p) => p.esCastilla && p.activo !== false)
        .map((p) => ({ id: p.id, nombre: p.apodo || p.nombre, foto: p.foto, posicion: p.posicion }))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
    [players],
  );

  const { value, setValue, status, localOnly, lastSavedAt, sinGuardar, guardaYa, reload: recargaSesion } = useRemoteDoc<SesionEntreno>({ key: claveSesion(fecha), kind: KIND_ENTRENO, fallback: SESION_VACIA });
  const sesion = useMemo(() => normalizaSesion(value), [value]);
  /* Mientras llega el documento del día, useRemoteDoc no guarda lo que se escriba (la carga lo pisaría): se dice en vez de perderlo callando. */
  const bloqueado = status === "loading";
  const cambia = (f: (s: SesionEntreno) => SesionEntreno) => {
    if (bloqueado) {
      toast.info("Un momento: se están leyendo los objetivos del día", { id: "entreno-cargando" });

      return;
    }

    setValue((actual) => f(normalizaSesion(actual)));
  };

  /* ---------------- el análisis y el ordenador del club ---------------- */

  const [leidos, setLeidos] = useState<Record<string, Leido>>({});
  const [ordenador, setOrdenador] = useState<Ordenador | null>(null);
  const [pidiendo, setPidiendo] = useState(false);
  const leido = leidos[fecha] ?? null;
  const analisis = leido?.analisis ?? null;
  const cargando = leido === null;

  /* La lectura va dentro del efecto y se relee subiendo el testigo (la forma que pasa el linter de React). */
  const [testigo, setTestigo] = useState(0);
  const relee = useCallback(() => setTestigo((n) => n + 1), []);
  /** El día que el ordenador tenía en marcha en la lectura anterior: para avisar al terminar. */
  const enMarchaAntes = useRef<string | null>(null);

  useEffect(() => {
    let cancelado = false;

    const lee = async () => {
      /*
      | Primero el ordenador y DESPUÉS el análisis (30/10/2026). Leídos a la vez,
      | si el análisis se escribía justo entre las dos respuestas llegaba «ya no
      | está en marcha» con el análisis de antes, la pantalla dejaba de releer y
      | se quedaba con el viejo hasta pulsar «Releer».
      */
      const m = (await fetch("/api/mantenimiento", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)) as { estado?: { entreno?: Encargo }; vigia?: Vigia | null } | null;
      const a: Leido = await fetch(`/api/docs?key=${encodeURIComponent(claveAnalisis(fecha))}`, { cache: "no-store" })
        .then(async (r) => {
          if (!r.ok) throw new Error(String(r.status));

          return { analisis: normalizaAnalisis(((await r.json()) as { data?: unknown })?.data ?? null), error: false };
        })
        .catch(() => ({ analisis: null, error: true }));

      if (cancelado) return;

      const ahora = Date.now();
      const encargo = m?.estado?.entreno ?? null;
      const estado = encargo ? estadoEncargo("entreno", encargo, ahora) : "libre";
      const deQue = (encargo?.datos as { fecha?: string } | undefined)?.fecha ?? null;
      const enMarcha = estado === "pedido" || estado === "en-marcha" ? deQue : null;

      /* Aviso al terminar el análisis que se estaba siguiendo desde aquí. */
      if (enMarchaAntes.current && !enMarcha && m) {
        if (encargo?.ok === false) toast.error(`El análisis del ${ddmm(enMarchaAntes.current)} no ha salido`, { description: "Mira el aviso en la cabecera." });
        else toast.success(`Análisis del ${ddmm(enMarchaAntes.current)} listo`, { description: "Ya se puede revisar." });
      }

      enMarchaAntes.current = enMarcha;

      /* Si falla la lectura, se queda lo último que se leyó de ese día (con el error dicho). */
      setLeidos((l) => ({ ...l, [fecha]: a.error ? { analisis: l[fecha]?.analisis ?? null, error: true } : a }));
      setOrdenador({
        encargo,
        estado,
        vivo: vigiaVivo(m?.vigia, ahora),
        progreso: estado === "en-marcha" ? vistaProgreso("entreno", m?.vigia?.progreso?.entreno, encargo?.empezadoEn, ahora) : null,
      });
    };

    void lee();

    return () => {
      cancelado = true;
    };
  }, [fecha, testigo]);

  const encargo = ordenador?.encargo ?? null;
  const estado = ordenador?.estado ?? "libre";
  const fechaEncargo = (encargo?.datos as { fecha?: string } | undefined)?.fecha;
  const deEsteDia = fechaEncargo === fecha;
  const enCurso = deEsteDia && (estado === "pedido" || estado === "en-marcha");
  /* El ordenador del club hace un análisis cada vez: si está con otro día, se avisa en vez de dejar el botón muerto sin explicación. */
  const ocupadoConOtro = !deEsteDia && (estado === "pedido" || estado === "en-marcha");
  const fallo = deEsteDia && estado === "libre" && encargo?.ok === false && encargo.resultado ? encargo.resultado : null;
  const cortado = deEsteDia && estado === "cortado";
  const futuro = fecha > hoyDia;

  useEffect(() => {
    if (!enCurso && !ocupadoConOtro) return;

    const reloj = window.setInterval(relee, 10_000);

    return () => window.clearInterval(reloj);
  }, [enCurso, ocupadoConOtro, relee]);

  /* ---------------- el historial (sesión anterior, copiar, evolución, por jugador) ---------------- */

  const [historial, setHistorial] = useState<{ dias: DiaEntreno[]; error: boolean } | null>(null);
  const [testigoHistorial, setTestigoHistorial] = useState(0);

  useEffect(() => {
    let cancelado = false;

    fetch("/api/entreno/historial", { cache: "no-store" })
      .then(async (r) => {
        const j = (await r.json()) as { ok?: boolean; sesiones?: { fecha: string; data: unknown }[]; analisis?: { fecha: string; data: unknown }[] };

        if (!r.ok || !j.ok) throw new Error(String(r.status));

        const fechas = new Set([...(j.sesiones ?? []).map((s) => s.fecha), ...(j.analisis ?? []).map((a) => a.fecha)]);

        return [...fechas].map((f) => ({
          fecha: f,
          sesion: normalizaSesion(j.sesiones?.find((s) => s.fecha === f)?.data ?? null),
          analisis: normalizaAnalisis(j.analisis?.find((a) => a.fecha === f)?.data ?? null),
        }));
      })
      .then((dias) => {
        if (!cancelado) setHistorial({ dias, error: false });
      })
      .catch(() => {
        if (!cancelado) setHistorial((h) => ({ dias: h?.dias ?? [], error: true }));
      });

    return () => {
      cancelado = true;
    };
  }, [testigoHistorial]);

  /*
  | Lo escrito en otros días durante esta visita (30/10/2026). El historial es
  | la foto del servidor al entrar: validar el martes y pasar al miércoles
  | dejaba la evolución con el martes de antes. Al cambiar de día se apunta
  | cómo quedó el que se deja.
  */
  const [editadas, setEditadas] = useState<Record<string, SesionEntreno>>({});

  /* Elegir un día a mano manda: el salto automático al último día con sesión ya no lo pisa. */
  const [saltoHecho, setSaltoHecho] = useState(() => (deLaDireccion("fecha") ?? deLaDireccion("dia")) !== null);
  /* Se abrió en otro día porque hoy no tiene objetivos: se dice junto a la tira, con el porqué de ese día. */
  const [saltoDesdeHoy, setSaltoDesdeHoy] = useState(false);
  const [motivoSalto, setMotivoSalto] = useState<"validado" | "pendiente" | "analizado" | "objetivos" | "proxima" | "ultimaSesion">("analizado");
  const setFecha = (f: string) => {
    if (f === fecha) return;

    if (!bloqueado) setEditadas((e) => ({ ...e, [fecha]: sesion }));

    setSaltoHecho(true);
    setSaltoDesdeHoy(false);
    setFechaEstado(f);
    ponEnDireccion("fecha", f === hoyDia ? null : f);
  };

  /* El día abierto, con sólo las validaciones de ESTE análisis (las de uno anterior no cuentan). */
  const servidorDelDia = historial?.dias.find((d) => d.fecha === fecha) ?? null;
  const analisisParaCuentas = cargando ? (servidorDelDia?.analisis ?? null) : analisis;
  const sesionV = useMemo(() => sesionVigente(sesion, analisisParaCuentas), [sesion, analisisParaCuentas]);

  const dias = useMemo<DiaEntreno[]>(() => {
    const otros = (historial?.dias ?? [])
      .filter((d) => d.fecha !== fecha)
      .map((d) => {
        const s = editadas[d.fecha] ?? d.sesion;
        const a = leidos[d.fecha]?.analisis ?? d.analisis;

        return { fecha: d.fecha, sesion: sesionVigente(s, a), analisis: a };
      });

    return [...otros, { fecha, sesion: sesionV, analisis: analisisParaCuentas }];
  }, [historial, fecha, sesionV, analisisParaCuentas, editadas, leidos]);

  /* ---------------- las tareas del registro ---------------- */

  const [registro, setRegistro] = useState<RegistroTarea[] | "error" | null>(null);

  useEffect(() => {
    let cancelado = false;

    loadRegistro()
      .then((r) => {
        if (!cancelado) setRegistro(r.tareas);
      })
      .catch(() => {
        if (!cancelado) setRegistro("error");
      });

    return () => {
      cancelado = true;
    };
  }, []);

  const tareasDelDia = useMemo<TareaDelDia[]>(() => {
    if (!Array.isArray(registro)) return [];

    const vistas = new Map<string, TareaDelDia>();

    for (const t of registro)
      if (fechaIsoDeHoja(t.fecha) === fecha && !vistas.has(t.tarea))
        vistas.set(t.tarea, { codigo: t.tarea, texto: [t.tipoTarea, t.formato].filter(Boolean).join(" ") || t.contenidoPrincipal });

    return [...vistas.values()];
  }, [registro, fecha]);


  /*
  | ENTRENOS SIN ANALIZAR (20/11/2026, jueces). Se abría en el último día
  | analizado (el 04/11) sin decir que el 16, el 18 y el 19 ya estaban
  | entrenados y sin mirar. Son los días del registro con tareas, hasta hoy y
  | posteriores al último análisis, que no tienen análisis: se avisan arriba con
  | su botón y llevan su marca en la tira.
  */
  const sinAnalizar = useMemo(() => {
    if (!Array.isArray(registro) || historial === null) return [];

    const analizadosTodos = new Set(dias.filter((d) => d.analisis).map((d) => d.fecha));
    const ultimo = [...analizadosTodos].reduce<string | null>((a, f) => (!a || f > a ? f : a), null);
    const desde = ultimo ?? mueve(hoyDia, -14);
    const candidatas = new Set<string>();

    for (const t of registro) {
      const f = fechaIsoDeHoja(t.fecha);

      if (f && f > desde && f <= hoyDia) candidatas.add(f);
    }

    return [...candidatas].filter((f) => !analizadosTodos.has(f) && planDeRegistro(registro, f).length > 0).sort();
  }, [registro, historial, dias, hoyDia]);
  const pendientesTira = useMemo(() => new Set(sinAnalizar), [sinAnalizar]);
  const masReciente = sinAnalizar.at(-1) ?? null;
  const masRecienteConObjetivos = masReciente ? dias.some((d) => d.fecha === masReciente && d.sesion.objetivos.some((o) => o.objetivo.trim())) : false;

  /*
  | ABRE EN EL ÚLTIMO DÍA CON TRABAJO (26/10/2026; 30/10/2026; 27/11/2026).
  | Si no se pidió un día en la dirección y hoy no tiene objetivos, salta, sin
  | pasar de hoy y por este orden: al último día con acciones VALIDADAS (sus
  | cifras ya cuentan); si no hay ninguno, al entreno más reciente sin
  | analizar (con su botón para pedirlo: los jueces, 21/11, no querían abrir en
  | una pantalla de propuestas rayadas que no cuentan); si tampoco, al último
  | analizado o al último con objetivos. Una sola vez, y nunca encima de un día
  | elegido a mano. Espera al registro para saber qué hay sin analizar.
  */
  useEffect(() => {
    if (saltoHecho || historial === null || registro === null) return;

    const id = setTimeout(() => {
      setSaltoHecho(true);

      const conObjetivos = (d: DiaEntreno) => d.sesion.objetivos.some((o) => o.objetivo.trim());
      const conValidadas = (d: DiaEntreno) => {
        if (!d.analisis) return false;
        const v = sesionVigente(d.sesion, d.analisis);

        return accionesQueCuentan(v, d.analisis).some((a) => v.validaciones?.[a.id]);
      };
      /* 05/12/2026 (jueces): primero el último día con muestra (15 validadas o más); un día con 1 de 125 revisadas no abre la pantalla si hay otro mejor. */
      const conMuestra = (d: DiaEntreno) => {
        if (!d.analisis) return false;
        const v = sesionVigente(d.sesion, d.analisis);

        return accionesQueCuentan(v, d.analisis).filter((a) => v.validaciones?.[a.id] && v.validaciones[a.id] !== "descartada").length >= MINIMO_PORCENTAJE;
      };
      const pasados = historial.dias.filter((d) => d.fecha <= hoyDia);

      if (pasados.some((d) => d.fecha === hoyDia && (conObjetivos(d) || d.analisis))) return;

      const ultimo = (lista: DiaEntreno[]) => lista.reduce<string | null>((a, d) => (!a || d.fecha > a ? d.fecha : a), null);
      const conMuestraUltimo = ultimo(pasados.filter(conMuestra));
      /*
      | 10/12/2026 (jueces de fútbol): abría en el 04/11 (1 de 125 revisadas)
      | aunque hoy se entrena. Si ningún día tiene muestra (15 validadas o más)
      | y hoy hay sesión en el registro, se queda en HOY con su paso «Poner los
      | objetivos de hoy»; el último analizado queda como enlace del resumen.
      */
      if (!conMuestraUltimo && Array.isArray(registro) && planDeRegistro(registro, hoyDia).length > 0) return;
      /*
      | 27/12/2026 (jueces de fútbol): el 27/12 abría en el 04/11 por UNA acción
      | validada de 125. Un día con menos de 15 revisadas ya no gana: sin día con
      | muestra, se abre la próxima sesión planificada (siete días como mucho) o,
      | si no hay, la última hecha, con «Poner objetivos» de acción principal; el
      | último día analizado queda como enlace del resumen.
      */
      if (!conMuestraUltimo && Array.isArray(registro)) {
        const desplaza = (n: number) => new Date(Date.parse(`${hoyDia}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
        const proxima = Array.from({ length: 7 }, (_, i) => desplaza(i + 1)).find((f) => planDeRegistro(registro, f).length > 0);
        const ultimaHecha = proxima ? null : Array.from({ length: 60 }, (_, i) => desplaza(-(i + 1))).find((f) => planDeRegistro(registro, f).length > 0);
        const sesionDestino = proxima ?? ultimaHecha;

        if (sesionDestino) {
          setFechaEstado(sesionDestino);
          setMotivoSalto(proxima ? "proxima" : "ultimaSesion");
          setSaltoDesdeHoy(true);

          return;
        }
      }
      const validado = conMuestraUltimo ?? ultimo(pasados.filter(conValidadas));
      /*
      | 27/11/2026 (jueces, ronda 9): el entreno sin analizar más reciente solía
      | ser HOY mismo (tiene tareas en el registro), y el salto acababa en hoy,
      | vacío y con un solo botón. Ahora sólo se salta a uno sin analizar que
      | ya tenga sus objetivos escritos (su paso es pedir el análisis) y que no
      | sea hoy; si no, a la última sesión analizada, con sus resultados. Hoy y
      | los que faltan quedan en la franja de arriba con su botón.
      */
      const conObjetivosEn = (f: string) => pasados.some((d) => d.fecha === f && conObjetivos(d));
      const pendiente = [...sinAnalizar].reverse().find((f) => f !== hoyDia && conObjetivosEn(f)) ?? null;
      const analizado = ultimo(pasados.filter((d) => d.analisis));
      const [destino, motivo] = validado
        ? [validado, "validado" as const]
        : pendiente
          ? [pendiente, "pendiente" as const]
          : analizado
            ? [analizado, "analizado" as const]
            : [ultimo(pasados.filter(conObjetivos)), "objetivos" as const];

      if (!destino || destino === hoyDia) return;

      setFechaEstado(destino);
      setMotivoSalto(motivo);
      setSaltoDesdeHoy(true);
    }, 0);

    return () => clearTimeout(id);
  }, [historial, registro, saltoHecho, hoyDia, sinAnalizar]);

  /* Los días con objetivos o análisis, para el punto de la tira. */
  const diasConObjetivos = useMemo(() => new Set(dias.filter((d) => d.analisis || d.sesion.objetivos.some((o) => o.objetivo.trim())).map((d) => d.fecha)), [dias]);

  /*
  | LA SEMANA DE UN VISTAZO (11/12/2026, jueces de marketing): sobre la tira,
  | por cada día con objetivos, cuántos se fijaron y, si hay análisis, cuántas
  | acciones se revisaron y cuántas salieron correctas (lo sin revisar no
  | cuenta, la misma regla de lib/entreno/modelo.ts). Sin días con objetivos
  | en la semana, no sale.
  */
  const semanaResumen = useMemo(
    () =>
      semanaDe(fecha)
        .map((f) => {
          const d = dias.find((x) => x.fecha === f);
          const fijados = d ? d.sesion.objetivos.filter((o) => o.objetivo.trim()).length : 0;
          const c = d?.analisis ? cuentasDe(accionesQueCuentan(d.sesion, d.analisis), d.sesion.validaciones) : null;

          return { fecha: f, fijados, revisadas: c?.total ?? 0, correctas: c?.correctas ?? 0 };
        })
        .filter((x) => x.fijados > 0),
    [dias, fecha],
  );

  /* El plan del día y los equipos de Jugadores sesión (24/10/2026): ver ./SesionDelDia.tsx y lib/sesion-dia/conexion.ts. */
  const planDelDia = useMemo(() => (Array.isArray(registro) ? planDeRegistro(registro, fecha) : []), [registro, fecha]);
  const fechasDelDia = useMemo(() => [fecha], [fecha]);
  const { almacen: almacenEquipos } = useDiasConectados(fechasDelDia, { entreno: false });
  const equiposDelDia = sesionDeFecha(almacenEquipos?.sesiones, fecha);
  /* 27/11/2026 (jueces): el apodo del objetivo («Meso») con el nombre de la plantilla, para la vista y para el enlace a su ficha. */
  /*
  | 05/12/2026 (jueces, tercera ronda): «Lamini», «Rachad», «Á. Leiva» seguían
  | saliendo con el apodo guardado en el objetivo. Los ID de la hoja se
  | renumeran, así que manda el NOMBRE: primero las equivalencias de la
  | plantilla (lib/data-analisis/nombres.ts), luego el apodo o el nombre tal
  | cual, luego el cruce con el nombre completo («Á. Leiva» → ÁLVARO LEIVA,
  | lib/rivals/nombre-jugador.ts); sólo si nada casa, el ID guardado.
  */
  const nombreCompleto = useCallback(
    (id: string, apodo: string) => {
      const llano = (t: string) => String(t ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      const canon = nombreCanonico(apodo);
      const clave = llano(canon);
      const castilla = players.filter((p) => p.esCastilla && p.activo !== false);
      const iguales = castilla.filter((p) => llano(p.apodo ?? "") === clave || llano(p.nombre) === clave);
      if (clave && iguales.length === 1) return iguales[0].nombre.trim();
      const cruce = clave ? nombreDePlantilla(canon, castilla.map((p) => ({ nombre: p.nombre, completo: p.nombre }))) : canon;
      if (cruce !== canon) return cruce.trim();
      return players.find((p) => p.id === id)?.nombre?.trim() || apodo;
    },
    [players],
  );
  const plantillaCastilla = useMemo(() => players.filter((p) => p.esCastilla && p.activo !== false).map((p) => ({ id: p.id, nombre: p.nombre, apodo: p.apodo })), [players]);
  /*
  | EL NOMBRE LARGO, EL DE LA LISTA DEL DÍA (10/12/2026, jueces de fútbol).
  | La hoja JUGADORES escribe el nombre deportivo («Lamini», «Rachad», «Óscar
  | Nassei»); la lista de Jugadores sesión, el completo («LAMINI FATI», «RACHAD
  | FETTAL», «OSCAR NAASEI»). Para LEER se usa el de la lista: todas las
  | palabras del nombre deportivo en él (o su inicial: «Á. Leiva»), y si no,
  | el mismo nombre de pila con el apellido a una o dos letras («Nassei» →
  | «Naasei»). Sólo si casa UNA persona. Los enlaces a la ficha siguen con el
  | nombre deportivo, que es con el que /individual la encuentra.
  */
  const nombresLista = useMemo(() => {
    const vistos = new Map<string, string>();

    for (const s of almacenEquipos?.sesiones ?? []) for (const j of s.jugadores ?? []) if (j.nombre?.trim() && !j.etiqueta) vistos.set(j.nombre.trim().toUpperCase(), j.nombre.trim());

    return [...vistos.values()];
  }, [almacenEquipos]);
  const nombreLargo = useCallback(
    (id: string, apodo: string) => {
      const corto = nombreCompleto(id, apodo);
      const palabras = (t: string) => String(t ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
      const titulo = (t: string) => t.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase()).replace(/\b(De|Del|La|Las|Los|Y)\b/g, (m) => m.toLowerCase());
      const distancia = (a: string, b: string) => {
        const fila = Array.from({ length: b.length + 1 }, (_, k) => k);
        for (let i = 1; i <= a.length; i++) {
          let previo = fila[0];
          fila[0] = i;
          for (let k = 1; k <= b.length; k++) {
            const guardado = fila[k];
            fila[k] = Math.min(fila[k] + 1, fila[k - 1] + 1, previo + (a[i - 1] === b[k - 1] ? 0 : 1));
            previo = guardado;
          }
        }
        return fila[b.length];
      };
      const suyas = palabras(corto);
      if (!suyas.length || !nombresLista.length) return corto;
      const casan = nombresLista.filter((n) => {
        const largas = palabras(n);
        return suyas.every((p) => largas.includes(p) || (p.length === 1 && largas.some((l) => l.startsWith(p)))) && suyas.some((p) => p.length >= 3);
      });
      if (casan.length === 1) return titulo(casan[0]);
      if (casan.length > 1 || suyas.length < 2) return corto;
      const parecidos = nombresLista.filter((n) => {
        const largas = palabras(n);
        return largas.length >= 2 && largas[0] === suyas[0] && distancia(largas[largas.length - 1], suyas[suyas.length - 1]) <= 2;
      });
      return parecidos.length === 1 ? titulo(parecidos[0]) : corto;
    },
    [nombreCompleto, nombresLista],
  );

  const anteriorConObjetivos = ultimoDiaConObjetivos(dias, fecha);

  /*
  | LO QUE SE COPIARÍA (27/11/2026, jueces ronda 9). Un día sin objetivos ya no
  | es una caja con un botón: enseña los objetivos del último día que los tuvo,
  | cada uno con su cuenta de lo revisado (o las propuestas que quedan por
  | revisar), sus jugadores con su nombre de la plantilla y su meta. Copiarlos
  | es la acción principal.
  */
  const propuestaCopia = anteriorConObjetivos
    ? {
        fecha: anteriorConObjetivos.fecha,
        analizado: Boolean(anteriorConObjetivos.analisis),
        objetivos: anteriorConObjetivos.sesion.objetivos
          .filter((o) => o.objetivo.trim())
          .map((o) => {
            const a = anteriorConObjetivos.analisis;
            const v = sesionVigente(anteriorConObjetivos.sesion, a);

            return {
              id: o.id,
              texto: o.objetivo.trim(),
              meta: o.meta,
              tarea: o.tarea,
              /* 11/12/2026 (jueces): se LEE el nombre de la plantilla («Lamini» → Lamini Fati, «Óscar Nassei» → Oscar Naasei); el enlace va con el deportivo, que es con el que /individual lo encuentra. */
              jugadores: o.jugadores.map((j) => ({ nombre: nombreCompleto(j.id, j.nombre), largo: nombreLargo(j.id, j.nombre) })),
              cuenta: a && objetivoMedido(o, a) ? cuentas(o.id, a.acciones, v.validaciones) : null,
            };
          }),
      }
    : null;

  /* El último día anterior con análisis: el resumen de un día vacío ofrece abrirlo (30/10/2026). */
  const ultimoAnalizado = dias
    .filter((d) => d.fecha < fecha && d.analisis)
    .reduce<string | null>((a, d) => (!a || d.fecha > a ? d.fecha : a), null);

  /* ---------------- acciones ---------------- */

  const nuevoObjetivo = () => cambia((s) => ({ ...s, objetivos: [...s.objetivos, { id: nuevoId(), objetivo: "", jugadores: [] }] }));

  const copiaObjetivos = () => {
    if (!anteriorConObjetivos || bloqueado) return;

    /* Con el mismo texto, para que la vista por jugador los empareje; la tarea no se copia (cada día tiene las suyas). */
    cambia((s) => ({
      ...s,
      objetivos: [
        ...s.objetivos,
        ...anteriorConObjetivos.sesion.objetivos.filter((o) => o.objetivo.trim()).map((o) => ({ ...o, id: nuevoId(), tarea: undefined, tareaTexto: undefined })),
      ],
    }));
    toast.success(`Copiados los objetivos del ${ddmm(anteriorConObjetivos.fecha)}`);
  };

  const conTexto = sesion.objetivos.filter((o) => o.objetivo.trim());
  const sinJugador = conTexto.filter((o) => !o.jugadores.length);

  const pide = async () => {
    if (!conTexto.length) {
      toast.error("Define al menos un objetivo con su jugador");
      setPestana("objetivos");

      return;
    }

    if (sinJugador.length) {
      toast.error(sinJugador.length === 1 ? "Un objetivo no tiene jugador" : `${sinJugador.length} objetivos no tienen jugador`, { description: "Elige a quién se mira en cada uno." });
      setPestana("objetivos");

      return;
    }

    setPidiendo(true);

    try {
      /* El ordenador del club lee el documento guardado: lo último escrito tiene que estar ya en el servidor. */
      if (!(await guardaYa())) throw new Error("los objetivos no se han podido guardar; revisa la conexión y vuelve a intentarlo");

      const r = await fetch("/api/mantenimiento", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tarea: "entreno", fecha }) });
      const j = (await r.json().catch(() => null)) as { ok?: boolean; error?: string } | null;

      if (!r.ok || !j?.ok) throw new Error(j?.error ?? `HTTP ${r.status}`);

      toast.success("Pedido: el ordenador del club lo empieza en unos segundos");
      relee();
    } catch (error) {
      toast.error("No se ha podido pedir", { description: error instanceof Error ? sinMotores(error.message) : "" });
    } finally {
      setPidiendo(false);
    }
  };

  /* Cada validación con el sello del análisis que se está mirando (lib/entreno/modelo.ts, `validadoEn`). */
  const valida = (id: string, v: Validacion | null) =>
    cambia((s) => {
      const validaciones = { ...(s.validaciones ?? {}) };
      const validadoEn = { ...(s.validadoEn ?? {}) };

      if (v) {
        validaciones[id] = v;
        if (analisis?.hechoEn) validadoEn[id] = analisis.hechoEn;
        else delete validadoEn[id];
      } else {
        delete validaciones[id];
        delete validadoEn[id];
      }

      return { ...s, validaciones, validadoEn };
    });

  /* Dar por buenas, de una vez, las que quedan sin validar de un objetivo (con el veredicto propuesto). */
  const validaResto = (objetivoId: string) => {
    if (!analisis) return;

    cambia((s) => {
      const vigentes = validacionesVigentes(s, analisis);
      const validaciones = { ...(s.validaciones ?? {}) };
      const validadoEn = { ...(s.validadoEn ?? {}) };

      for (const a of analisis.acciones)
        if (a.objetivoId === objetivoId && !vigentes[a.id]) {
          validaciones[a.id] = a.veredicto;
          if (analisis.hechoEn) validadoEn[a.id] = analisis.hechoEn;
        }

      return { ...s, validaciones, validadoEn };
    });
  };

  /* ---------------- el visor (uno para toda la página) ---------------- */

  const [visor, setVisor] = useState<PeticionVisor | null>(null);
  /* La última versión de abreRevision, para el efecto de «Revisar clips» (se pone tras pintar, como pide el linter). */
  const abreRevisionRef = useRef<() => void>(() => {});
  const validacionesDe = (f: string) => dias.find((d) => d.fecha === f)?.sesion.validaciones;

  /* ---------------- las cuentas del día (una sola regla: lib/entreno/modelo.ts) ---------------- */

  const analizados = new Set(analisis?.objetivosAnalizados ?? []);
  const cambiados = analisis ? conTexto.filter((o) => !analizados.has(huellaObjetivo(o))).length : 0;
  const vivas = !cargando ? accionesQueCuentan(sesionV, analisis) : [];
  const sinValidar = vivas.filter((a) => !sesionV.validaciones?.[a.id]);
  const anteriores = !cargando ? validacionesAnteriores(sesion, analisis) : 0;
  const numeroDe = new Map(sesion.objetivos.map((o, i) => [o.id, { numero: i + 1, texto: o.objetivo }]));
  const piezasDelDia: Pieza[] = vivas.map((a) => ({ accion: a, fecha, objetivo: `${numeroDe.get(a.objetivoId)?.numero ?? ""}. ${numeroDe.get(a.objetivoId)?.texto ?? ""}`, fuenteUrl: analisis?.fuente.url ?? null }));
  const abreRevision = () => {
    if (!piezasDelDia.length) return;

    setVisor({ titulo: "Revisar las acciones del día", piezas: piezasDelDia, filtro: sinValidar.length ? "sin-validar" : "todas", orden: "minuto" });
  };

  /*
  | «REVISAR CLIPS» DESDE UN DÍA SIN OBJETIVOS (11/12/2026, jueces de
  | marketing: «62 por revisar» no llevaba a ninguna parte). Se salta al día de
  | esas propuestas y, en cuanto su análisis está leído, se abre el visor con la
  | primera sin revisar. Sólo se valida en el día abierto: por eso se salta.
  */
  const [revisarAlLlegar, setRevisarAlLlegar] = useState<string | null>(null);
  const listoParaRevisar = revisarAlLlegar !== null && revisarAlLlegar === fecha && !cargando && piezasDelDia.length > 0;

  useEffect(() => {
    if (!listoParaRevisar) return;

    const id = setTimeout(() => {
      abreRevisionRef.current();
      setRevisarAlLlegar(null);
    }, 0);

    return () => clearTimeout(id);
  }, [listoParaRevisar]);

  useEffect(() => {
    abreRevisionRef.current = abreRevision;
  });

  /* ---------------- la cabecera: estado, pasos y siguiente paso ---------------- */

  const plan = planDelDia[0];
  const textoSesion = plan ? [`Micro ${plan.micro}`, plan.md, plan.rival ? `Rival: ${plan.rival}` : "", planDelDia.length ? `${planDelDia.length} ${planDelDia.length === 1 ? "tarea" : "tareas"}` : ""].filter(Boolean).join(" · ") : undefined;
  const textoFuente = analisis
    ? [
        analisis.fuente.tipo === "camara" ? "Cámara táctica" : "Hudl",
        analisis.fuente.duracion ? `${Math.round(analisis.fuente.duracion / 60)} min de vídeo` : "",
        analisis.hechoEn ? `analizado el ${new Date(analisis.hechoEn).toLocaleString("es-ES", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })}` : "",
      ]
        .filter(Boolean)
        .join(" · ")
    : undefined;

  const objetivosListos = conTexto.length > 0 && sinJugador.length === 0;
  const pasos: Paso[] = [
    {
      nombre: "Objetivos",
      estado: objetivosListos ? "hecho" : !analisis ? "ahora" : "pendiente",
      detalle: !conTexto.length ? "Sin objetivos" : sinJugador.length ? `${sinJugador.length} sin jugador` : `${conTexto.length} ${conTexto.length === 1 ? "objetivo" : "objetivos"}`,
      onClick: () => setPestana("objetivos"),
    },
    {
      nombre: "Análisis",
      estado: enCurso ? "ahora" : fallo || cortado ? "error" : analisis ? (cambiados ? "ahora" : "hecho") : objetivosListos ? "ahora" : "pendiente",
      detalle: enCurso
        ? estado === "pedido"
          ? "Pedido"
          : `Analizando${ordenador?.progreso ? ` · ${ordenador.progreso.porcentaje} %` : ""}`
        : fallo || cortado
          ? "No ha salido"
          : analisis
            ? cambiados
              ? `${cambiados} sin medir`
              : `${vivas.length} ${vivas.length === 1 ? "acción" : "acciones"}`
            : futuro
              ? "El día del entrenamiento"
              : "Sin pedir",
    },
    {
      nombre: "Revisión",
      estado: !analisis || !vivas.length ? "pendiente" : sinValidar.length ? "ahora" : "hecho",
      detalle: analisis && vivas.length ? `${vivas.length - sinValidar.length} de ${vivas.length} revisadas` : undefined,
      onClick: analisis && vivas.length ? () => setPestana("revisar") : undefined,
    },
    {
      nombre: "Evolución",
      estado: analisis && vivas.length && !sinValidar.length ? "ahora" : "pendiente",
      detalle: "Por jugador",
      onClick: () => setPestana("jugador"),
    },
  ];

  const estadoChip: { texto: string; tono: "neutro" | "oro" | "aviso" | "bien" } = enCurso
    ? { texto: estado === "pedido" ? "Análisis pedido" : "Analizando", tono: "oro" }
    : fallo || cortado
      ? { texto: "El análisis no ha salido", tono: "aviso" }
      : analisis && vivas.length
        ? sinValidar.length
          ? /* 27/12/2026 (jueces): el «124 por revisar» queda en el botón y en la pestaña; aquí, el estado. */ { texto: "En revisión", tono: "oro" }
          : { texto: "Revisado", tono: "bien" }
        : analisis
          ? { texto: "Analizado", tono: "neutro" }
          : bloqueado
            ? { texto: "Leyendo…", tono: "neutro" }
            : conTexto.length
              ? { texto: futuro ? "Preparado" : "Sin analizar", tono: "neutro" }
              : { texto: "Sin objetivos", tono: "neutro" };

  /*
  | EL TITULAR CON LA CIFRA (27/12/2026, jueces de fútbol y marketing). Era
  | «Análisis del entreno», una etiqueta. Ahora la conclusión con su base:
  | con 15 revisadas o más, «04/11: 40 de 62 correctas en Bloque bajo»; con
  | menos, «Hércules, 04/11: 125 acciones medidas, 1 revisada»; sin análisis,
  | «Mar 29/12 · MD-4: 3 tareas, objetivos por poner».
  */
  const titularPagina = (() => {
    const cuenta = analisis && vivas.length ? cuentasDe(vivas, sesionV.validaciones) : null;
    const rivalCorto = plan?.rival && !/^\s*(no|sin)\s+competici/i.test(plan.rival) ? plan.rival.trim() : "";

    if (cuenta && cuenta.total >= MINIMO_PORCENTAJE) {
      const medidos = conTexto.filter((o) => vivas.some((a) => a.objetivoId === o.id));

      return `${ddmm(fecha)}: ${cuenta.correctas} de ${cuenta.total} correctas${medidos.length === 1 ? ` en ${nombreCortoObjetivo(medidos[0].objetivo)}` : ""}`;
    }
    if (cuenta) return `${rivalCorto ? `${rivalCorto}, ` : ""}${ddmm(fecha)}: ${vivas.length} ${vivas.length === 1 ? "acción medida" : "acciones medidas"}, ${cuenta.total} ${cuenta.total === 1 ? "revisada" : "revisadas"}`;
    if (planDelDia.length) {
      const dia = new Date(`${fecha}T12:00:00`).toLocaleDateString("es-ES", { weekday: "short" }).replace(".", "");

      return `${dia.charAt(0).toUpperCase()}${dia.slice(1)} ${ddmm(fecha)}${plan?.md ? ` · ${plan.md}` : ""}: ${planDelDia.length} ${planDelDia.length === 1 ? "tarea" : "tareas"}, ${conTexto.length ? `${conTexto.length} ${conTexto.length === 1 ? "objetivo puesto" : "objetivos puestos"}` : "objetivos por poner"}`;
    }

    return "Análisis del entreno";
  })();

  const pedir = (texto: string): Siguiente => ({
    texto,
    icono: ClipboardCheck,
    onClick: () => void pide(),
    ocupado: pidiendo,
    disabled: ocupadoConOtro || bloqueado,
    detalle: ocupadoConOtro ? `El ordenador del club está con el ${fechaEncargo ? ddmm(fechaEncargo) : "otro día"}: hace uno cada vez.` : "Lo hace el ordenador del club: suele tardar entre media hora y una hora y se puede cerrar la pantalla.",
  });

  const siguiente: Siguiente | null = bloqueado && !sesion.objetivos.length
    ? null
    : !conTexto.length
      ? {
          texto: futuro ? "Preparar los objetivos" : "Añadir los objetivos",
          icono: Plus,
          onClick: () => {
            setPestana("objetivos");
            if (!sesion.objetivos.length) nuevoObjetivo();
          },
          detalle: anteriorConObjetivos ? `O cópialos del ${ddmm(anteriorConObjetivos.fecha)} en «Objetivos» para seguir midiendo lo mismo.` : "Qué se busca, de quién y cómo reconocerlo en el vídeo.",
        }
      : sinJugador.length
        ? { texto: "Completar los objetivos", icono: Target, onClick: () => setPestana("objetivos"), detalle: `${sinJugador.length === 1 ? "Un objetivo no tiene" : `${sinJugador.length} objetivos no tienen`} jugador.` }
        : enCurso
          ? {
              texto: estado === "pedido" ? (ordenador?.vivo ? "Pedido: empieza en unos segundos" : "Pedido: empezará al encenderse el ordenador del club") : `Analizando${ordenador?.progreso ? ` · ${ordenador.progreso.porcentaje} %` : "…"}`,
              icono: Loader2,
              ocupado: true,
              detalle: "Puedes cerrar la pantalla: el análisis sigue y aparece aquí al terminar.",
            }
          : futuro && !analisis
            ? { texto: "Objetivos listos", icono: Target, detalle: "El día del entrenamiento, con el vídeo ya subido, pide el análisis." }
            : !analisis
              ? pedir(fallo || cortado ? "Volver a pedir el análisis" : "Pedir el análisis")
              : sinValidar.length
                ? { texto: `Revisar ${sinValidar.length} ${sinValidar.length === 1 ? "acción" : "acciones"}`, icono: ListChecks, onClick: abreRevision, detalle: (
                    <>
                      {/* 20/11/2026 (fútbol, ronda 5): el teclado sólo en escritorio con ratón; en móvil y tableta, tocar. */}
                      <span className="hidden lg:pointer-fine:inline">Con su clip y con el teclado: 1 correcta, 2 mejorable, 3 descartar.</span>
                      <span className="lg:pointer-fine:hidden">Toca Correcta, Mejorable o Descartar en cada clip.</span>
                    </>
                  ) }
                : cambiados
                  ? { ...pedir("Volver a analizar"), detalle: `${cambiados === 1 ? "Un objetivo es nuevo o ha cambiado" : `${cambiados} objetivos son nuevos o han cambiado`} desde el análisis.` }
                  : vivas.length
                    ? { texto: "Ver la evolución por jugador", icono: TrendingUp, onClick: () => setPestana("jugador"), detalle: "Todo revisado: los números del día ya son los del cuerpo técnico." }
                    : { ...pedir("Volver a analizar"), detalle: "El vídeo no dio acciones: añade peto o dorsal en «Cómo reconocerlo» antes de repetirlo." };

  /*
  | DÍA VACÍO (30/10/2026). Sin objetivos ni análisis, la pantalla repetía
  | «Sin objetivos» en el chip, en el paso 1 y en el aviso, con cuatro pasos y
  | cuatro pestañas sobre nada, y dos veces «Añadir los objetivos» y «Copiar».
  | Ahora: la fecha, una pregunta y los dos botones. Al añadir el primero,
  | vuelve todo lo demás.
  */
  const diaVacio = !bloqueado && !cargando && !sesion.objetivos.length && !analisis && !enCurso && !fallo && !cortado;

  return (
    <main className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">
        <Sidebar />

        <section className="flex min-w-0 flex-1 flex-col">
          <Topbar />

          <div className="min-w-0 space-y-5 px-4 py-6 sm:px-6 lg:px-10">
            {/* 17/12/2026 (estilo visual común): la entradilla, al ⓘ. */}
            <AbpHeader
              area="RMCF Castilla · Entrenamiento"
              title={titularPagina}
              aside={<InfoTip etiqueta="Qué es el análisis del entreno">Objetivos por jugador medidos en el vídeo de la sesión, con clips de lo que se hizo bien y de lo que hay que mejorar, y su evolución.</InfoTip>}
            />

            {semanaResumen.length ? (
              /* 17/12/2026 (estilo visual común): fila que se desliza con fundido; cifras en Geist Mono. */
              <div className="flex min-w-0 items-center gap-2">
                <span className="shrink-0 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">La semana</span>
                <FilaConFundido etiqueta="La semana: objetivos fijados, acciones revisadas y correctas por día">
                  {semanaResumen.map((d) => (
                    <button
                      key={d.fecha}
                      type="button"
                      onClick={() => setFecha(d.fecha)}
                      aria-pressed={d.fecha === fecha}
                      title={d.revisadas && d.revisadas < MINIMO_PORCENTAJE ? `Menos de ${MINIMO_PORCENTAJE} revisadas: tendencia` : undefined}
                      className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[11px] tabular-nums ${d.fecha === fecha ? "border-[#C8A96B]/60 bg-[#C8A96B]/15 text-white" : "border-white/10 text-white/70 hover:text-white"}`}
                    >
                      <span className="font-semibold">{ddmm(d.fecha)}</span>
                      {/* 27/12/2026 (jueces): «04/11 · 2 obj. · 1/1 ✓ ·t» no se entendía sin pasar el ratón; ahora en palabras. */}
                      {` · ${d.fijados} ${d.fijados === 1 ? "objetivo" : "objetivos"}`}
                      {d.revisadas ? (d.revisadas < MINIMO_PORCENTAJE ? ` · ${d.revisadas} ${d.revisadas === 1 ? "revisada" : "revisadas"}` : ` · ${d.correctas} de ${d.revisadas} bien`) : ""}
                    </button>
                  ))}
                </FilaConFundido>
              </div>
            ) : null}

            <SelectorDia
              fecha={fecha}
              hoy={hoyDia}
              semana={semanaDe(fecha)}
              onFecha={setFecha}
              mueve={mueve}
              conObjetivos={diasConObjetivos}
              pendientes={pendientesTira}
              derecha={<SaveState status={status} localOnly={localOnly} savedAt={lastSavedAt} sinGuardar={sinGuardar} onGuardar={() => void guardaYa()} />}
            />

            {masReciente && fecha < masReciente ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2.5 sm:px-4">
                {/* 20/11/2026 (fútbol y marketing, ronda 5): un contador y la lista a un toque, no diez fechas seguidas. */}
                {/* 01/12/2026 (S23): el aviso a todo el ancho y el botón debajo, también a todo el ancho. */}
                <div className="min-w-0 basis-full text-sm text-white/85 sm:flex-1 sm:basis-auto">
                  <details className="group">
                    <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                      {/* 17/12/2026 (jueces de marketing): el aviso, una Pastilla; no una barra ancha. */}
                      <Pastilla color={ESTADO.medio}>
                        <span className="font-mono tabular-nums">{sinAnalizar.length}</span> {sinAnalizar.length === 1 ? "entrenamiento sin analizar" : "entrenamientos sin analizar"}
                      </Pastilla>
                      {sinAnalizar.length > 1 ? (
                        <span className="ml-2 text-[13px] font-semibold text-[#C8A96B] group-open:hidden">Ver cuáles</span>
                      ) : (
                        <span className="text-white/60"> · {listaDias(sinAnalizar)}</span>
                      )}
                      {saltoDesdeHoy ? (
                        <span className="text-white/55">
                          {" "}
                          · ahora se ve el {ddmm(fecha)},{" "}
                          {motivoSalto === "validado"
                            ? "el último con acciones validadas"
                            : motivoSalto === "pendiente"
                              ? "con sus objetivos listos para analizar"
                              : motivoSalto === "objetivos"
                                ? "el último con objetivos"
                                : motivoSalto === "proxima"
                                  ? "la próxima sesión"
                                  : motivoSalto === "ultimaSesion"
                                    ? "la última sesión"
                                    : "el último analizado"}
                        </span>
                      ) : null}
                    </summary>
                    {sinAnalizar.length > 1 && (
                      /* 05/12/2026 (marketing): una lista corta de días, cada uno abre su sesión; los más recientes primero. */
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {[...sinAnalizar].reverse().slice(0, 6).map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setFecha(f)}
                            className="min-h-9 rounded-lg border border-[#C8A96B]/35 px-2.5 py-1 text-[13px] font-semibold tabular-nums text-[#C8A96B] hover:bg-[#C8A96B]/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C8A96B]"
                          >
                            {ddmm(f)} →
                          </button>
                        ))}
                        {sinAnalizar.length > 6 ? <span className="self-center text-[12px] text-white/55">y {sinAnalizar.length - 6} más en la tira de días (aro naranja)</span> : null}
                      </div>
                    )}
                  </details>
                </div>
                {/* 27/11/2026: si el más reciente aún no tiene objetivos (hoy, normalmente), el botón dice lo que toca de verdad. */}
                <div className="w-full sm:w-auto [&>button]:w-full [&>button]:justify-center sm:[&>button]:w-auto">
                  {/* 17/12/2026: secundario; el botón en oro de la pantalla es el siguiente paso de la cabecera. */}
                  <Button icon={masRecienteConObjetivos ? ClipboardCheck : Target} onClick={() => setFecha(masReciente)}>
                    {masRecienteConObjetivos ? `Analizar el ${ddmm(masReciente)}` : masReciente === hoyDia ? "Poner los objetivos de hoy" : `Poner objetivos al ${ddmm(masReciente)}`}
                  </Button>
                </div>
              </div>
            ) : saltoDesdeHoy && fecha !== hoyDia ? (
              <p className="-mt-2 text-xs text-white/55">
                {motivoSalto === "validado"
                  ? `Último día con acciones validadas: ${ddmm(fecha)}.`
                  : motivoSalto === "pendiente"
                    ? `${ddmm(fecha)}: el entrenamiento más reciente, aún sin analizar; ningún día tiene todavía acciones validadas.`
                    : motivoSalto === "objetivos"
                      ? `Último día con objetivos: ${ddmm(fecha)}.`
                      : motivoSalto === "proxima"
                        ? `${ddmm(fecha)}: la próxima sesión; ningún día tiene todavía ${MINIMO_PORCENTAJE} acciones revisadas.`
                        : motivoSalto === "ultimaSesion"
                          ? `${ddmm(fecha)}: la última sesión; ningún día tiene todavía ${MINIMO_PORCENTAJE} acciones revisadas.`
                          : `Último día analizado: ${ddmm(fecha)}.`}{" "}
                <button type="button" onClick={() => setFecha(hoyDia)} className="font-semibold text-[#C8A96B] underline-offset-2 hover:underline">
                  Ir a hoy
                </button>
              </p>
            ) : null}

            <CabeceraSesion
              fecha={fecha}
              sesion={textoSesion}
              fuente={textoFuente}
              estado={diaVacio ? null : estadoChip}
              pasos={diaVacio ? [] : pasos}
              siguiente={diaVacio ? null : siguiente}
              enlaces={[
                ...(plan?.micro ? [{ href: `/microcycles?micro=${plan.micro}`, texto: `Ver micro ${plan.micro}` }] : []),
                ...(planDelDia.length ? [{ href: `/jugadores-sesion?fecha=${fecha}`, texto: "Jugadores sesión" }] : []),
              ]}
              rival={plan?.rival && !/^\s*(no|sin)\s+competici/i.test(plan.rival) ? plan.rival : undefined}
              secundario={<Button icon={RefreshCw} onClick={relee} title="Releer el análisis y el estado del ordenador del club" aria-label="Releer el análisis" />}
            >
              {enCurso && ordenador?.progreso ? (
                <div className="space-y-1.5" aria-live="polite">
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden>
                    <div className="h-full transition-all" style={{ width: `${ordenador.progreso.porcentaje}%`, background: "var(--rmcf-gold-ink)" }} />
                  </div>
                  <p className="text-xs text-white/60">
                    {ordenador.progreso.etapas.find((e) => e.estado === "ahora")?.nombre ?? "Analizando"} · quedan unos {duracion(ordenador.progreso.quedan)}
                  </p>
                </div>
              ) : null}
              {!enCurso && ocupadoConOtro ? <Notice title={`El ordenador del club está analizando el ${fechaEncargo ? ddmm(fechaEncargo) : "otro día"}`}>Hace uno cada vez: cuando termine, podrás pedir este.</Notice> : null}
              {cortado ? (
                <Notice tone="warn" title="El análisis de este día se cortó a medias">
                  El ordenador del club se apagó o se quedó colgado. Vuelve a pedirlo.
                </Notice>
              ) : fallo ? (
                <Notice tone="warn" title={queHacer(fallo).titulo}>
                  <p>{queHacer(fallo).texto}</p>
                  <details className="mt-1.5">
                    <summary className="cursor-pointer text-white/50">Detalle para el administrador</summary>
                    <p className="mt-1 break-words font-mono text-[11px]">{sinMotores(fallo)}</p>
                  </details>
                </Notice>
              ) : null}
              {leido?.error ? (
                <Notice tone="warn" title={analisis ? "No se ha podido releer el análisis" : "No se ha podido leer el análisis de este día"}>
                  {analisis ? "Se ve la última lectura. " : ""}Comprueba la conexión y pulsa la flecha circular para releer.
                </Notice>
              ) : null}
            </CabeceraSesion>

            {diaVacio ? (
              <DiaSinObjetivos
                futuro={futuro}
                admin={admin === true}
                fecha={fecha}
                propuesta={propuestaCopia}
                tareas={planDelDia.map((t) => ({ codigo: t.codigo, texto: [t.tipo, t.formato].filter(Boolean).join(" ") || t.contenidoPrincipal }))}
                micro={plan?.micro ? String(plan.micro) : null}
                onAnadir={() => {
                  setPestana("objetivos");
                  nuevoObjetivo();
                }}
                onCopia={() => {
                  copiaObjetivos();
                  setPestana("objetivos");
                }}
                onAbre={(f) => {
                  setFecha(f);
                  setPestana("resumen");
                }}
                onRevisar={(f) => {
                  setRevisarAlLlegar(f);
                  setFecha(f);
                  setPestana("revisar");
                }}
              />
            ) : (
            <>
            {/* 17/12/2026 (estilo visual común): las pestañas, con Segmentos del kit; siguen pegadas arriba al bajar. */}
            <div style={{ top: "var(--alto-cabecera, 0px)" }} className="sticky z-20 -mx-4 bg-[#0B0F14] px-4 py-2 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
              <Segmentos
                etiqueta="Pasos del análisis de entrenamiento"
                valor={pestana}
                onCambia={setPestana}
                opciones={[
                  { k: "resumen" as const, t: <><BarChart3 size={14} aria-hidden /> Resumen</> },
                  { k: "revisar" as const, t: <><ListChecks size={14} aria-hidden /> Revisar</>, n: sinValidar.length || undefined },
                  { k: "objetivos" as const, t: <><Target size={14} aria-hidden /> Objetivos</>, n: conTexto.length || undefined },
                  { k: "jugador" as const, t: <><UserRound size={14} aria-hidden /> <span className="sm:hidden">Jugador</span><span className="max-sm:hidden">Por jugador</span></> },
                ]}
              />
            </div>

            {pestana === "jugador" ? (
              historial === null ? (
                <Cargando key="historial" texto="Leyendo las sesiones guardadas" onReintentar={() => setTestigoHistorial((n) => n + 1)} />
              ) : (
                <div className="space-y-4">
                  {historial.error ? (
                    <Notice tone="warn" title="No se han podido leer las sesiones anteriores">
                      Sólo se ve el día abierto.{" "}
                      <button type="button" onClick={() => setTestigoHistorial((n) => n + 1)} className="font-semibold text-[#C8A96B] underline-offset-2 hover:underline">
                        Volver a intentarlo
                      </button>
                    </Notice>
                  ) : null}
                  <VistaJugador
                    dias={dias}
                    fecha={fecha}
                    jugador={jugador}
                    onJugador={setJugador}
                    nombreCompleto={nombreCompleto}
                    onIrAlDia={(f) => {
                      setFecha(f);
                      setPestana("revisar");
                    }}
                  />
                </div>
              )
            ) : pestana === "revisar" ? (
              cargando ? (
                <Cargando key={`revisar-${fecha}-${testigo}`} texto="Leyendo el análisis del día" onReintentar={relee} />
              ) : analisis && vivas.length ? (
                <RevisarAcciones
                  fecha={fecha}
                  sesion={sesionV}
                  analisis={analisis}
                  dias={dias}
                  bloqueado={bloqueado}
                  anteriores={anteriores}
                  cambiados={cambiados}
                  onValida={valida}
                  onValidaResto={validaResto}
                  onAbre={setVisor}
                />
              ) : (
                <Vacio
                  titulo={analisis ? (cambiados ? "Los objetivos han cambiado desde el análisis" : "El vídeo no ha dado ninguna acción") : "Todavía no hay nada que revisar"}
                  texto={
                    analisis && cambiados
                      ? "Las acciones que hay son de otra versión de los objetivos: vuelve a analizar para medir lo que piden ahora."
                      : analisis
                      ? "Lo normal es que el análisis no reconozca a los jugadores: añade su peto o su dorsal en «Cómo reconocerlo» y vuelve a analizar."
                      : "Cuando el análisis del día esté hecho, aquí salen sus acciones con su clip para validarlas."
                  }
                  /* Cada vacío con su salida (10/11/2026): no se queda en un mensaje sin acción. */
                  acciones={[
                    { texto: analisis ? "Revisar cómo reconocerlo" : "Ver los objetivos del día", icono: Target, onClick: () => setPestana("objetivos") },
                    ...(!analisis && ultimoAnalizado ? [{ texto: `Abrir el ${ddmm(ultimoAnalizado)}, último día analizado`, icono: BarChart3, onClick: () => setFecha(ultimoAnalizado) }] : []),
                  ]}
                />
              )
            ) : pestana === "objetivos" ? (
              <div className="space-y-5">
                <SesionDelDia
                  fecha={fecha}
                  plan={planDelDia}
                  equipos={equiposDelDia}
                  entreno={sesionV}
                  analisis={analisisParaCuentas}
                  plantilla={plantillaCastilla}
                  nombreDe={(id) => jugadores.find((j) => j.id === id)?.nombre ?? ""}
                  onObjetivo={(o) => {
                    if (bloqueado) return;
                    cambia((s) => ({ ...s, objetivos: [...s.objetivos, { ...o, id: nuevoId() }] }));
                    toast.success("Objetivo creado", { description: `${o.jugadores.length} jugadores · ${o.tarea}. Escribe qué se busca.` });
                  }}
                />

                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold">Objetivos de la sesión</h2>
                    {/* Mientras llega el documento no se ofrece crear ni copiar: se escribiría encima de lo que hay. */}
                    {!bloqueado ? (
                      <>
                        <Button icon={Plus} onClick={nuevoObjetivo}>
                          Objetivo
                        </Button>
                        <QueTocaDelPost
                          yaEstan={sesion.objetivos.map((o) => o.origen ?? "").filter(Boolean)}
                          jugadores={jugadores}
                          tareas={tareasDelDia}
                          onAnade={(objetivo) => cambia((s) => ({ ...s, objetivos: [...s.objetivos, { ...objetivo, id: nuevoId() }] }))}
                        />
                        {anteriorConObjetivos && sesion.objetivos.length ? (
                          <Button icon={Copy} onClick={copiaObjetivos} title="Añade los objetivos de ese día con el mismo texto, para seguir su evolución">
                            Copiar los del {ddmm(anteriorConObjetivos.fecha)}
                          </Button>
                        ) : null}
                      </>
                    ) : null}
                  </div>

                  {bloqueado && sesion.objetivos.length === 0 ? (
                    <Cargando key={`objetivos-${fecha}`} texto="Leyendo los objetivos del día" onReintentar={recargaSesion} />
                  ) : sesion.objetivos.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/12 px-5 py-8 text-center">
                      <p className="text-sm font-medium text-white/75">Marca qué se busca, de quién y cómo se ve en el vídeo</p>
                      <div className="mt-3 flex flex-wrap justify-center gap-2">
                        <Button icon={Plus} tone="primary" onClick={nuevoObjetivo}>
                          Añadir objetivo
                        </Button>
                        {anteriorConObjetivos ? (
                          <Button icon={Copy} onClick={copiaObjetivos}>
                            Copiar los del {ddmm(anteriorConObjetivos.fecha)} ({anteriorConObjetivos.sesion.objetivos.filter((o) => o.objetivo.trim()).length})
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="grid gap-3 xl:grid-cols-2">
                        {sesion.objetivos.map((o, i) => (
                          <ObjetivoEditor
                            key={o.id}
                            objetivo={o}
                            numero={i + 1}
                            jugadores={jugadores}
                            tareas={tareasDelDia}
                            onCambia={(nuevo) => cambia((s) => ({ ...s, objetivos: s.objetivos.map((x) => (x.id === o.id ? nuevo : x)) }))}
                            onQuita={() => cambia((s) => ({ ...s, objetivos: s.objetivos.filter((x) => x.id !== o.id) }))}
                          />
                        ))}
                      </div>
                      {registro === "error" ? (
                        <p className="text-[11px] text-white/45">No se ha podido leer el registro de tareas: escribe la tarea a mano (L-T1, L-T2…).</p>
                      ) : Array.isArray(registro) && !tareasDelDia.length ? (
                        <p className="text-[11px] text-white/45">El registro de tareas todavía no tiene este día: la tarea se puede escribir a mano (L-T1, L-T2…).</p>
                      ) : null}
                    </>
                  )}
                </div>

                <Explicativo>
                  <p className="text-xs text-white/50">
                    El vídeo sale de la cámara táctica si hay una grabación de ese día en la carpeta SESIONES del ordenador del club; si no, del entrenamiento subido a Hudl con la fecha en el título («16102026 RM CASTILLA…»). Cada acción y su veredicto se proponen solos; se corta un clip de ejemplo correcto y otro mejorable por objetivo. Lo que valides manda en los números.
                  </p>
                </Explicativo>

                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-white/75">Notas de la sesión</h2>
                  <textarea value={sesion.notas ?? ""} onChange={(e) => cambia((s) => ({ ...s, notas: e.target.value }))} rows={3} placeholder="Lo que quieras apuntar del entrenamiento" aria-label="Notas de la sesión" className={`${CAMPO} resize-y`} />
                </div>
              </div>
            ) : /* ---------------- resumen ---------------- */
            cargando ? (
              <Cargando key={`resumen-${fecha}-${testigo}`} texto="Leyendo el análisis del día" onReintentar={relee} />
            ) : analisis && vivas.length ? (
              <div className="space-y-4">
                {/* 17/12/2026 (jueces de fútbol: tres «Revisar» repetidos): «Las cifras salen de…» y su «Revisar ahora» se van; lo explica el ⓘ del panel y revisar es el botón en oro de la cabecera. */}
                <PanelVisual dias={dias} fecha={fecha} onAbre={setVisor} onIrAlDia={(f) => setFecha(f)} nombreCompleto={nombreCompleto} nombreLargo={nombreLargo} />
              </div>
            ) : (
              <ResumenSinAnalisis
                objetivos={conTexto.map((o) => ({ id: o.id, numero: numeroDe.get(o.id)?.numero ?? 0, texto: o.objetivo, jugadores: o.jugadores.map((j) => nombreLargo(j.id, j.nombre)).join(", "), tarea: o.tarea }))}
                analizado={Boolean(analisis) && !cambiados}
                sinMedir={analisis ? cambiados : 0}
                futuro={futuro}
                onObjetivos={() => setPestana("objetivos")}
                onAnadir={
                  bloqueado
                    ? undefined
                    : () => {
                        setPestana("objetivos");
                        if (!sesion.objetivos.length) nuevoObjetivo();
                      }
                }
                copiarDe={!bloqueado && anteriorConObjetivos ? { fecha: anteriorConObjetivos.fecha, onCopia: () => { copiaObjetivos(); setPestana("objetivos"); } } : null}
                ultimoAnalizado={ultimoAnalizado ? { fecha: ultimoAnalizado, onAbre: () => setFecha(ultimoAnalizado) } : null}
              />
            )}

            {/* La nota de método sólo cuando hay porcentajes que leer (30/10/2026): en un día vacío no explicaba nada. */}
            {analisis && vivas.length && (pestana === "resumen" || pestana === "revisar") ? (
              <p className="flex items-center gap-1 text-[11px] text-white/45">
                Cómo se cuenta
                <InfoTip etiqueta="Cómo se cuenta" lado="arriba">
                  Porcentaje con {MINIMO_PORCENTAJE} acciones o más; por debajo se da la cuenta. Lo validado manda sobre lo propuesto.
                </InfoTip>
              </p>
            ) : null}
            </>
            )}
          </div>
        </section>
      </div>

      {visor ? <VisorClips peticion={visor} onClose={() => setVisor(null)} validacionesDe={validacionesDe} fechaEditable={fecha} onValida={valida} bloqueado={bloqueado} /> : null}
    </main>
  );
}

/**
 * Mientras llega algo: la forma de lo que viene, no un texto suelto, y a los
 * 15 s un aviso con «Reintentar» (30/10/2026). Se monta con `key` por día e
 * intento, así el reloj vuelve a empezar en cada lectura.
 */
function Cargando({ texto, onReintentar }: { texto: string; onReintentar?: () => void }) {
  const [tarda, setTarda] = useState(false);

  useEffect(() => {
    const reloj = setTimeout(() => setTarda(true), 15_000);

    return () => clearTimeout(reloj);
  }, []);

  if (tarda) {
    return (
      <Notice tone="warn" title="Está tardando más de la cuenta">
        <span className="flex flex-wrap items-center gap-2">
          <span>{texto} no ha terminado en 15 segundos. Comprueba la conexión.</span>
          {onReintentar ? (
            <Button icon={RefreshCw} onClick={onReintentar}>
              Reintentar
            </Button>
          ) : null}
        </span>
      </Notice>
    );
  }

  return (
    <div className="space-y-3" aria-live="polite" aria-busy="true">
      <span className="sr-only">{texto}</span>
      <div className="h-24 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]" />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="h-40 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]" />
        <div className="h-40 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]" />
      </div>
    </div>
  );
}

function Vacio({ titulo, texto, acciones = [] }: { titulo: string; texto: string; acciones?: { texto: string; icono: typeof Target; onClick: () => void }[] }) {
  return (
    <div className="rounded-xl border border-dashed border-white/12 px-5 py-8 text-center">
      <p className="text-sm font-medium text-white/75">{titulo}</p>
      <p className="mx-auto mt-1.5 max-w-lg text-xs leading-relaxed text-white/55">{texto}</p>
      {acciones.length ? (
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {acciones.map((a, i) => (
            <Button key={a.texto} icon={a.icono} tone={i === 0 ? "primary" : undefined} onClick={a.onClick}>
              {a.texto}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** El resumen de un día sin acciones todavía: lo que se va a medir y cómo seguir. */
function ResumenSinAnalisis({
  objetivos,
  analizado,
  sinMedir,
  futuro,
  onObjetivos,
  onAnadir,
  copiarDe,
  ultimoAnalizado,
}: {
  objetivos: { id: string; numero: number; texto: string; jugadores: string; tarea?: string }[];
  /** Crear el primer objetivo desde el cuerpo, no sólo desde la cabecera. */
  onAnadir?: () => void;
  copiarDe?: { fecha: string; onCopia: () => void } | null;
  ultimoAnalizado?: { fecha: string; onAbre: () => void } | null;
  analizado: boolean;
  /** Objetivos nuevos o cambiados después del análisis. */
  sinMedir: number;
  futuro: boolean;
  onObjetivos: () => void;
}) {
  /* Día sin objetivos (30/10/2026): la pantalla quedaba casi vacía y mandaba a la cabecera. Ahora la acción va aquí, y el último día analizado a un toque. */
  if (!objetivos.length)
    return (
      <div className="rounded-xl border border-dashed border-white/12 px-5 py-8 text-center">
        <p className="text-sm font-medium text-white/75">Marca qué se busca, de quién y cómo se ve en el vídeo</p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {onAnadir ? (
            <Button icon={Plus} tone="primary" onClick={onAnadir}>
              {futuro ? "Preparar los objetivos" : "Añadir los objetivos"}
            </Button>
          ) : null}
          {copiarDe ? (
            <Button icon={Copy} onClick={copiarDe.onCopia}>
              Copiar los del {ddmm(copiarDe.fecha)}
            </Button>
          ) : null}
          {ultimoAnalizado ? (
            <Button icon={BarChart3} onClick={ultimoAnalizado.onAbre}>
              Ver el {ddmm(ultimoAnalizado.fecha)}, último día analizado
            </Button>
          ) : null}
        </div>
      </div>
    );

  return (
    <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-white">Lo que se va a medir</h2>
        <button type="button" onClick={onObjetivos} className="rounded text-xs font-semibold text-[#C8A96B] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C8A96B]">
          Editar los objetivos
        </button>
      </div>
      <ol className="space-y-2">
        {objetivos.map((o) => (
          <li key={o.id} className="flex min-w-0 gap-2.5">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#C8A96B]/15 text-[11px] font-semibold text-[#C8A96B]">{o.numero}</span>
            <span className="min-w-0">
              <span className="block text-sm text-white/90">{o.texto}</span>
              {o.jugadores || o.tarea ? <span className="block text-[11px] text-white/50">{[o.jugadores, o.tarea ? `Tarea ${o.tarea}` : ""].filter(Boolean).join(" · ")}</span> : null}
            </span>
          </li>
        ))}
      </ol>
      <p className="text-xs text-white/55">
        {sinMedir
          ? `${sinMedir === 1 ? "Un objetivo es nuevo o ha cambiado" : `${sinMedir} objetivos son nuevos o han cambiado`} desde el análisis: vuelve a analizar para medirlos.`
          : analizado
          ? "El vídeo no ha dado acciones de estos objetivos: con peto o dorsal en «Cómo reconocerlo» se reconoce mejor a cada jugador."
          : futuro
            ? "El día del entrenamiento, con el vídeo ya subido, pide el análisis desde la cabecera."
            : "Cuando pidas el análisis, aquí sale el resumen del día con sus gráficos y sus clips."}
      </p>
    </div>
  );
}

type ObjetivoPropuesto = { id: string; texto: string; meta?: number; tarea?: string; jugadores: { nombre: string; largo: string }[]; cuenta: ReturnType<typeof cuentas> | null };

/**
 * DÍA SIN OBJETIVOS (27/11/2026, jueces ronda 9: «abre vacío con un solo
 * botón»). Enseña lo que se copiaría —los objetivos del último día que los
 * tuvo, cada uno con su cuenta de lo revisado, su meta y sus jugadores
 * enlazados a su ficha—, con «Copiar» como acción principal, y las tareas del
 * día para elegir dónde mirarlo. Lo que no tiene dato no sale.
 */
function DiaSinObjetivos({
  futuro,
  admin,
  fecha,
  propuesta,
  tareas,
  micro,
  onAnadir,
  onCopia,
  onAbre,
  onRevisar,
}: {
  futuro: boolean;
  /** Sólo el administrador ve lo que queda por revisar y el botón para revisarlo (11/12/2026, jueces de fútbol). */
  admin: boolean;
  fecha: string;
  propuesta: { fecha: string; analizado: boolean; objetivos: ObjetivoPropuesto[] } | null;
  tareas: { codigo: string; texto: string }[];
  micro: string | null;
  onAnadir: () => void;
  onCopia: () => void;
  onAbre: (fecha: string) => void;
  onRevisar: (fecha: string) => void;
}) {
  if (!propuesta || !propuesta.objetivos.length)
    return (
      <div className="rounded-xl border border-dashed border-white/12 px-5 py-8 text-center">
        <p className="text-sm font-medium text-white/80">Marca qué se busca, de quién y cómo se ve en el vídeo</p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          <Button icon={Plus} tone="primary" onClick={onAnadir}>
            {futuro ? "Preparar los objetivos" : "Añadir los objetivos"}
          </Button>
        </div>
        {tareas.length ? <TareasDelDia tareas={tareas} micro={micro} fecha={fecha} /> : null}
      </div>
    );

  const n = propuesta.objetivos.length;
  const porRevisar = propuesta.objetivos.reduce((t, o) => t + (o.cuenta?.porValidar ?? 0), 0);

  return (
    <div className="min-w-0 space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-white">
            {futuro ? "Prepara los objetivos del día" : "Este día aún no tiene objetivos"}: seguir con {n === 1 ? "el" : `los ${n}`} del {ddmm(propuesta.fecha)}
          </h2>
          <p className="mt-0.5 text-xs text-white/60">Se copian con el mismo texto y los mismos jugadores, para que su evolución siga en la misma línea; la tarea se elige otra vez, porque cada día tiene las suyas.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button icon={Copy} tone="primary" onClick={onCopia}>
            Copiar {n === 1 ? "este objetivo" : `estos ${n}`}
          </Button>
          <Button icon={Plus} onClick={onAnadir}>
            Empezar de cero
          </Button>
        </div>
      </div>

      <ol className="space-y-3">
        {propuesta.objetivos.map((o, i) => {
          const c = o.cuenta;
          /*
          | 11/12/2026 (jueces): una barra por objetivo con lo REVISADO —verde
          | correctas, rojo mejorables— y su base al lado («1 de 1 · tendencia»).
          | El objetivo sin nada revisado no lleva línea de resultado para el
          | cuerpo técnico; el administrador ve lo pendiente.
          */
          const pendientes = admin && c?.porValidar ? ` · ${c.porValidar} por revisar` : "";

          return (
            <li key={o.id} className="flex min-w-0 gap-2.5">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#C8A96B]/15 text-[11px] font-semibold" style={{ color: "var(--rmcf-gold-ink)" }}>
                {i + 1}
              </span>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm text-white/90">{o.texto}</p>
                {o.jugadores.length || o.tarea || o.meta ? (
                  <p className="text-xs leading-relaxed text-white/60">
                    {o.jugadores.map((j, k) => (
                      <span key={`${j.nombre}-${k}`} className="whitespace-nowrap">
                        {k ? ", " : ""}
                        <Link href={hrefJugador("ficha", { nombre: j.nombre })} title={`Ficha de ${j.largo}`} className="font-medium underline-offset-2 hover:underline" style={{ color: "var(--rmcf-gold-ink)" }}>
                          {j.largo}
                        </Link>
                        <Link href={hrefJugador("seguimiento", { nombre: j.nombre })} title={`Seguimiento de ${j.largo}`} aria-label={`Seguimiento de ${j.largo}`} className="ml-0.5 text-[10px] text-white/45 underline-offset-2 hover:text-white hover:underline">
                          (seg.)
                        </Link>
                      </span>
                    ))}
                    {[o.tarea ? `${o.jugadores.length ? " · " : ""}Tarea ${o.tarea} el ${ddmm(propuesta.fecha)}` : "", o.meta ? `${o.jugadores.length || o.tarea ? " · " : ""}meta ${o.meta} %` : ""].join("")}
                  </p>
                ) : null}
                {c && c.total ? (
                  <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                    <div className="relative flex h-2.5 w-40 max-w-full shrink-0 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`${c.correctas} correctas y ${c.mejorables} mejorables de ${c.total} revisadas`}>
                      <div className="h-full" style={{ width: `${(100 * c.correctas) / c.total}%`, background: COLOR_BIEN, opacity: c.muestraCorta ? 0.6 : 1 }} />
                      <div className="h-full" style={{ width: `${(100 * c.mejorables) / c.total}%`, background: COLOR_MEJORABLE, opacity: c.muestraCorta ? 0.6 : 1 }} />
                      {o.meta ? <div className="absolute inset-y-0 w-0.5 bg-white/80" style={{ left: `${o.meta}%` }} title={`Meta ${o.meta} %`} /> : null}
                    </div>
                    <span className="text-xs tabular-nums text-white/70">
                      {ddmm(propuesta.fecha)}: <span className="font-semibold text-white/90">{c.correctas} de {c.total}</span> correctas
                      {c.mejorables ? ` · ${c.mejorables} ${c.mejorables === 1 ? "mejorable" : "mejorables"}` : ""}
                      {c.pct !== null ? ` · ${c.pct} %` : " · tendencia"}
                      {pendientes}
                    </span>
                  </div>
                ) : admin && c?.porValidar ? (
                  <p className="text-xs tabular-nums text-white/60">
                    {ddmm(propuesta.fecha)}: {c.porValidar} {c.porValidar === 1 ? "acción propuesta" : "acciones propuestas"} por revisar; cuentan cuando se revisan.
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>

      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/10 pt-3 text-xs">
        {admin && propuesta.analizado && porRevisar ? (
          <Button icon={ListChecks} onClick={() => onRevisar(propuesta.fecha)} title={`Abre el visor del ${ddmm(propuesta.fecha)} con la primera acción sin revisar`}>
            Revisar clips ({porRevisar})
          </Button>
        ) : null}
        {propuesta.analizado ? (
          <button type="button" onClick={() => onAbre(propuesta.fecha)} className="font-semibold underline-offset-2 hover:underline" style={{ color: "var(--rmcf-gold-ink)" }}>
            Ver los resultados del {ddmm(propuesta.fecha)} →
          </button>
        ) : null}
        {tareas.length ? <TareasDelDia tareas={tareas} micro={micro} fecha={fecha} enLinea /> : null}
      </div>
    </div>
  );
}

/** Las tareas del día en el registro, para saber en cuál mirar cada objetivo (con el micro a un toque). */
function TareasDelDia({ tareas, micro, fecha, enLinea = false }: { tareas: { codigo: string; texto: string }[]; micro: string | null; fecha: string; enLinea?: boolean }) {
  return (
    <p className={`min-w-0 text-xs text-white/60 ${enLinea ? "" : "mt-4"}`}>
      <span className="font-semibold text-white/75">Tareas del día:</span> {tareas.map((t) => `${t.codigo}${t.texto ? ` ${t.texto}` : ""}`).join(" · ")}
      {/* 11/12/2026 (jueces de marketing): los equipos de cada tarea están en Jugadores sesión, con el día ya elegido. */}{" "}
      <Link href={`/jugadores-sesion?fecha=${fecha}`} className="font-semibold underline-offset-2 hover:underline" style={{ color: "var(--rmcf-gold-ink)" }}>
        Equipos de cada tarea →
      </Link>
      {micro ? (
        <>
          {" "}
          <Link href={`/microcycles?micro=${micro}`} className="font-semibold underline-offset-2 hover:underline" style={{ color: "var(--rmcf-gold-ink)" }}>
            Ver el micro {micro} →
          </Link>
        </>
      ) : null}
    </p>
  );
}
