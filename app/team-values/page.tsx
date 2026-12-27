"use client";
import { olvidaCsv, traeCsv } from "@/lib/hojaCsv";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Papa from "papaparse";
import { toast } from "sonner";
import { BookOpen, ChevronLeft, ChevronRight, ClipboardList, MoreHorizontal, SearchX } from "lucide-react";

import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { useSaveGuard } from "@/hooks/useSaveGuard";
import { useAutoSave } from "@/hooks/useAutoSave";
import { anotaEscritas, aplicaEscritas } from "@/lib/escriturasRecientes";
import {
  AVISO_TEXTO_LARGO,
  guardaTextoEnLaHoja,
} from "@/lib/guardaTextoHoja";
import { AvisoLargo } from "@/components/conocimiento/AvisoLargo";
import {
  AutoTextarea,
  EditToolbar,
  EmptyState,
  ErrorState,
  Highlight,
  LoadingState,
  SearchField,
  focusRing,
  matches,
  useEditShortcuts,
} from "@/components/ui/knowledge-kit";
import { cn } from "@/lib/utils";
import { HREF_SEGUIMIENTO, MAX_VOTOS, VALORES_INDICE, VotosValores, hrefConductas, hrefSeguimientoDe, valorNombradoEn } from "@/components/cultura/ValoresIndice";
/* 17/12/2026 (estilo visual común): Bloque, ⓘ, Anillo, Pastilla, Segmentos, «⋯» y fila con fundido del kit. */
import { Anillo, Bloque, Desplegable, ESTADO, FilaConFundido, InfoTip, ORO_CP, Pastilla, Segmentos } from "@/components/ui/kit";
import { TOTAL_VOTOS_VALORES, votosDe } from "@/components/cultura/ResumenValores";
import Link from "next/link";
import { confirmar } from "@/lib/avisos";

type CulturaItem = {
  ID: number;
  SECCION: string;
  TIPO: string;
  TITULO: string;
  CONTENIDO: string;
  ORDEN: number;
  /*
  | 30/10/2026: columnas opcionales de la hoja para las dinámicas de las
  | semanas. Si alguien las añade, cada dinámica dice cuánto dura, qué
  | material lleva y qué entrega el vestuario; FECHA es la semana real de la
  | etapa. Lo que no tenga texto no se pinta.
  */
  DURACION?: string;
  MATERIAL?: string;
  ENTREGA?: string;
  FECHA?: string;
  /*
  | 20/11/2026 (jueces, ronda 6): qué se hace con la plantilla en la semana
  | de esa etapa. Columna opcional («CON LA PLANTILLA»); hoy la hoja no la
  | trae y la línea no sale.
  */
  "CON LA PLANTILLA"?: string;
};

const limpio = (t?: unknown) => String(t ?? "").trim();

/** «2026-11-17», «17/11/2026» o «17/11» (de la temporada) → «2026-11-17»; si no se entiende, "". */
function fechaIso(texto: string, anio: number): string {
  const iso = texto.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);

  if (iso) return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;

  const dmy = texto.match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/);

  if (!dmy) return "";

  const a = dmy[3] ? (dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3]) : String(anio);

  return `${a}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
}

const CSV_URL =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vS3_1ScOV6sTyEpZSgLgCf2dKbwkLzb3zUEYM-7ZOoMbcFUTp7nvu1pBfGOP7EzppXXQYQhLeVa_SPr/pub?gid=1367356753&single=true&output=csv";

/** Nombre de las notas de lo recién escrito en `localStorage`. */
const ESPACIO_ESCRITAS = "team-values";

/** Descripción de cada etapa de la hoja de ruta: qué se hace con el vestuario. Las secciones nuevas caen al texto por defecto. */
const DESCRIPCIONES: Record<string, string> = {
  MARCO:
    "Antes del vestuario: qué cultura queremos y cómo la construimos.",
  PLANIFICACION:
    "Cómo se organiza el proceso: quién hace qué y en qué semana.",
  "SEMANA 1": "Con el vestuario: qué significa pertenecer a este grupo.",
  "SEMANA 2":
    "Con el vestuario: los valores y los comportamientos que se pueden ver.",
  "SEMANA 3": "Con el vestuario: los estándares y lo que no se negocia.",
  "SEMANA 4":
    "Con el vestuario: consolidar los hábitos y las herramientas de la cultura.",
};

/* 10/11/2026: el titular de cada etapa dice la idea; la etapa va encima. */
const TITULARES: Record<string, string> = {
  MARCO: "Los valores los vota la plantilla, no los impone el cuerpo técnico",
  PLANIFICACION: "Quién hace qué y en qué semana",
  "SEMANA 1": "Qué significa pertenecer a este grupo",
  "SEMANA 2": "Los valores, en conductas que se pueden ver",
  "SEMANA 3": "Los estándares y lo que no se negocia",
  "SEMANA 4": "Consolidar los hábitos de la cultura",
};

/** «Con el vestuario: los estándares y lo que no se negocia.» con ese mismo titular → «Con el vestuario.» */
function descripcionSinRepetir(descripcion: string, titular: string): string {
  const plano = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[.\s]+$/, "").trim();
  const [antes, ...resto] = descripcion.split(":");
  const despues = resto.join(":");

  if (titular && despues && plano(despues).includes(plano(titular))) return `${antes.trim()}.`;

  return descripcion;
}

const DESCRIPCION_POR_DEFECTO =
  "Contenidos culturales de esta etapa de la hoja de ruta.";

/** Palabras que la hoja trae sin tilde. */
const TILDES: Record<string, string> = {
  planificacion: "planificación",
  elite: "élite",
  evaluacion: "evaluación",
  comunicacion: "comunicación",
  formacion: "formación",
  accion: "acción",
  organizacion: "organización",
  reflexion: "reflexión",
};

/**
 * 14/12/2026 (guionista y fútbol: «¿qué es el castilla?»): la mayúscula de
 * inicio también tras «¿» o «¡» y en los nombres propios del club.
 */
function conMayusculas(frase: string): string {
  return frase
    .replace(/^(\P{L}*)(\p{L})/u, (_, antes: string, letra: string) => antes + letra.toUpperCase())
    .replace(/([¿¡])(\p{Ll})/gu, (_, signo: string, letra: string) => signo + letra.toUpperCase())
    .replace(/\b(castilla|madrid|valdebebas)\b/giu, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
}

/** «PLANIFICACION» → «Planificación»; «ENFOQUE ELITE» → «Enfoque élite». Sólo para pintar. */
function rotuloSeccion(s: string): string {
  const palabras = s
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((w) => TILDES[w] ?? w);

  const frase = palabras.join(" ");

  return conMayusculas(frase);
}

/** Títulos de la hoja que van mejor dichos de otra forma. */
const TITULOS: Record<string, string> = {
  "rol del staff": "Papel del cuerpo técnico",
  /* 17/11/2026 (fútbol): sin rótulos de analista. */
  "enfoque elite": "Cómo trabaja un profesional",
  "enfoque élite": "Cómo trabaja un profesional",
  "mecanica inversa": "Empezar por lo que no queremos",
  "mecánica inversa": "Empezar por lo que no queremos",
  autogestion: "El vestuario se organiza solo",
  "autogestión": "El vestuario se organiza solo",
};

/** «Quién Queremos Ser» → «Quién queremos ser»; «Rol del Staff» → «Papel del cuerpo técnico». Sólo para pintar. */
function tituloElemento(t: string): string {
  const limpio = t.trim();
  const mapa = TITULOS[limpio.toLowerCase()];

  if (mapa) return mapa;

  const frase = limpio
    .toLowerCase()
    .split(/\s+/)
    .map((w) => (w === "staff" ? "cuerpo técnico" : (TILDES[w] ?? w)))
    .join(" ");

  return conMayusculas(frase);
}


/* 17/12/2026 (estilo visual común; los tres jueces): el tipo es una `Pastilla` (el color
   en el punto, el texto en tinta); antes, texto azul o naranja sobre fondo pastel. */
const COLOR_TIPO: Record<string, string> = {
  VALOR: ESTADO.bien,
  ANTIVALOR: ESTADO.mal,
  INNEGOCIABLE: ESTADO.bajo,
  INTOLERABLE: ESTADO.mal,
};

const colorTipo = (t: string) => COLOR_TIPO[t] ?? ORO_CP;

/** Una fila del menú «⋯». */
const ITEM_MENU = "block rounded-lg px-2.5 py-2 text-[13px] text-white/85 transition-colors hover:bg-white/[0.06] hover:text-white";

export default function TeamValuesPage() {
  const [data, setData] = useState<CulturaItem[]>([]);
  const [originalData, setOriginalData] = useState<CulturaItem[]>([]);

  const [seccion, setSeccion] = useState("");
  const [query, setQuery] = useState("");
  const [tipoFiltro, setTipoFiltro] = useState<string | null>(null);

  const [editing, setEditing] = useState(false);

  const [saving, setSaving] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [recarga, setRecarga] = useState(0);
  /** La etapa en la que está hoy la plantilla, si la hoja trae fechas. */
  const [etapaHoy, setEtapaHoy] = useState("");
  /** La última etapa que se sabe hecha cuando la hoja no trae fechas (la de la votación). */
  const [hechaPorVotacion, setHechaPorVotacion] = useState("");

  /* Deja rescatar el texto de los cambios que el servidor no acepte. */
  const { reportarRechazo, dialogo: avisoGuardado } = useSaveGuard();

  /* ------------------------------------------------------------ carga */

  useEffect(() => {
    let cancelado = false;

    (async () => {
      try {
        const csv = await traeCsv(CSV_URL, { forzar: recarga > 0 });

        const parsed = Papa.parse<CulturaItem>(csv, {
          header: true,
          skipEmptyLines: true,
        });

        /* Lo guardado hace poco va encima: el CSV publicado tarda minutos en
           enterarse (`lib/escriturasRecientes.ts`). */
        const rows = aplicaEscritas(
          ESPACIO_ESCRITAS,
          parsed.data.filter((r) => r?.SECCION),
          "CONTENIDO",
        );

        if (cancelado) return;

        setData(rows);
        setOriginalData(structuredClone(rows));

        const hash = decodeURIComponent(
          window.location.hash.replace("#", ""),
        ).toUpperCase();

        /* 17/11/2026 (fútbol): si la hoja trae FECHA, la etapa de hoy es la
           última que ya ha empezado; la pantalla abre en ella. */
        const hoy = new Date();
        const hoyIso = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;
        const empiezan = [...new Set(rows.map((r) => r.SECCION))].flatMap((s) => {
          const iso = rows.filter((r) => r.SECCION === s).map((r) => fechaIso(limpio(r.FECHA), hoy.getFullYear())).find(Boolean);

          return iso ? [{ s, iso }] : [];
        });
        const porFecha = empiezan.filter((e) => e.iso <= hoyIso).sort((a, b) => a.iso.localeCompare(b.iso)).pop()?.s ?? "";

        /* 27/11/2026 (jueces, ronda 9): la hoja no trae FECHA, pero la
           votación de los valores ya está hecha (el documento de valores
           tiene su recuento). La etapa que trae los VALOR y las de antes salen
           hechas, y la siguiente es la que toca ahora. */
        const ordenSecciones = [...new Set(rows.map((r) => r.SECCION))];
        const iValores = ordenSecciones.findIndex((s) =>
          rows.some((r) => r.SECCION === s && limpio(r.TIPO).toUpperCase() === "VALOR"),
        );
        const votada = !porFecha && VALORES_INDICE.length > 0 && iValores >= 0 ? ordenSecciones[iValores] : "";
        const deHoy = porFecha || (votada ? (ordenSecciones[iValores + 1] ?? "") : "");

        setEtapaHoy(deHoy);
        setHechaPorVotacion(votada);

        const inicial =
          rows.find((r) => r.SECCION.toUpperCase() === hash)?.SECCION ??
          (deHoy || rows[0]?.SECCION) ??
          "";

        setSeccion((actual) => actual || inicial);
        setError(null);
      } catch (err) {
        if (cancelado) return;

        setError(
          err instanceof Error
            ? err.message
            : "Error desconocido al leer la hoja de cálculo.",
        );
      } finally {
        if (!cancelado) setLoading(false);
      }
    })();

    return () => {
      cancelado = true;
    };
  }, [recarga]);

  const recargar = useCallback(() => {
    setLoading(true);
    setError(null);
    setRecarga((n) => n + 1);
  }, []);

  /* ------------------------------------------------------------ derivados */

  const secciones = useMemo(
    () => [...new Set(data.map((r) => r.SECCION))],
    [data],
  );

  /** Solo los tipos presentes en la etapa actual: filtrar por uno vacío no aporta nada. */
  const tipos = useMemo(
    () =>
      [
        ...new Set(
          data
            .filter((r) => r.SECCION === seccion)
            .map((r) => r.TIPO)
            .filter(Boolean),
        ),
      ].sort(),
    [data, seccion],
  );

  // Al cambiar de etapa, un filtro de tipo que ya no existe dejaría la lista vacía sin motivo.
  const tipoActivo =
    tipoFiltro && tipos.includes(tipoFiltro) ? tipoFiltro : null;

  /** Filtros de búsqueda: se desactivan durante la edición para no ocultar lo que se escribe. */
  const visibles = useMemo(() => {
    if (editing) return data;

    return data.filter(
      (r) =>
        (!tipoActivo || r.TIPO === tipoActivo) &&
        matches(query, r.TITULO, r.CONTENIDO, r.TIPO),
    );
  }, [data, editing, query, tipoActivo]);

  const contenidos = useMemo(
    () =>
      visibles
        .filter((r) => r.SECCION === seccion)
        .sort((a, b) => Number(a.ORDEN) - Number(b.ORDEN)),
    [visibles, seccion],
  );

  const totalSeccion = useMemo(
    () => data.filter((r) => r.SECCION === seccion).length,
    [data, seccion],
  );

  const etapaIndex = secciones.indexOf(seccion);
  /* 27/12/2026: sin FECHA en la hoja (la etapa sale de la votación) no se dice «Hoy» ni «Toca ahora». */
  const sinFecha = Boolean(hechaPorVotacion);
  const hechas = etapaHoy ? secciones.indexOf(etapaHoy) : -1;

  /* 10/12/2026: el primer contenido de la etapa, para la entradilla «Qué hacer hoy». */
  const primeroHoy = useMemo(() => {
    const r = data
      .filter((x) => x.SECCION === seccion)
      .sort((a, b) => Number(a.ORDEN) - Number(b.ORDEN))[0];
    return r ? tituloElemento(r.TITULO) : "";
  }, [data, seccion]);

  /* La semana real de la etapa, si la hoja la trae en FECHA. */
  const fechaEtapa = useMemo(
    () =>
      data
        .filter((r) => r.SECCION === seccion)
        .map((r) => limpio(r.FECHA))
        .find(Boolean) ?? "",
    [data, seccion],
  );
  const filtrando = !editing && (query.trim() !== "" || tipoActivo !== null);

  /* 17/12/2026 (estilo visual común; guionista y marketing): en el móvil la línea de
     etapas es una sola fila que se desliza; la etapa elegida se centra en ella (sólo
     se mueve la fila, no la página). */
  const lineaEtapas = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const ol = lineaEtapas.current;
    const fila = ol?.parentElement;
    const activa = ol?.querySelector<HTMLElement>("[data-activa]");
    if (!fila || !activa || fila.scrollWidth <= fila.clientWidth) return;
    const a = activa.getBoundingClientRect();
    const f = fila.getBoundingClientRect();
    fila.scrollLeft += a.left + a.width / 2 - (f.left + f.width / 2);
  }, [seccion, secciones.length]);

  /* ------------------------------------------------------------ navegación */

  const irASeccion = useCallback((valor: string) => {
    setSeccion(valor);
    window.history.replaceState(null, "", `#${encodeURIComponent(valor)}`);
  }, []);

  const saltarEtapa = (delta: number) => {
    const destino = secciones[etapaIndex + delta];
    if (destino) {
      irASeccion(destino);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  /* ------------------------------------------------------------ edición */

  /*
  | Foto del contenido al entrar en edición. No es `originalData`, que el
  | autoguardado va adelantando conforme se escribe: ésta se queda quieta y es
  | a la que vuelve «Deshacer».
  */
  const [alEntrar, setAlEntrar] = useState<CulturaItem[]>([]);

  const entrarEnEdicion = () => {
    setAlEntrar(structuredClone(data));

    setQuery("");
    setTipoFiltro(null);
    setEditing(true);
  };

  const tocados = useMemo(
    () =>
      editing
        ? data.filter((item) => {
            const inicial = alEntrar.find((o) => o.ID === item.ID);
            return inicial && inicial.CONTENIDO !== item.CONTENIDO;
          }).length
        : 0,
    [data, editing, alEntrar],
  );

  /*
  |--------------------------------------------------------------------------
  | AUTOGUARDADO
  |--------------------------------------------------------------------------
  |
  | En edición no hay botón de guardar: cada contenido sale hacia la hoja unos
  | segundos después de dejar de escribirlo. Sólo viajan los que han cambiado
  | respecto a la última versión confirmada.
  */

  const baseRef = useRef(originalData);

  useEffect(() => {
    baseRef.current = originalData;
  });

  /* Huella del último fallo que ya se enseñó; se borra con un guardado bueno. */
  const rechazoAvisado = useRef<string | null>(null);

  const escribirCambios = useCallback(
    async (actual: CulturaItem[]) => {
      const pendientes = actual.filter((item) => {
        const original = baseRef.current.find((o) => o.ID === item.ID);

        return original && original.CONTENIDO !== item.CONTENIDO;
      });

      if (pendientes.length === 0) return true;

      /* Un texto largo no cabe en la dirección del GET: ver
         `lib/guardaTextoHoja.ts` (19/10/2026). */
      const resultados = await Promise.allSettled(
        pendientes.map((p) =>
          guardaTextoEnLaHoja("guardarCultura", {
            ID: p.ID,
            CONTENIDO: p.CONTENIDO,
          }),
        ),
      );

      /* Una respuesta de error también es un cambio perdido: contarla como
         éxito solo porque la petición llegó a completarse es justo lo que
         hace que el texto desaparezca sin avisar. */
      const fallidos = pendientes.filter((_, indice) => {
        const resultado = resultados[indice];

        return resultado.status === "rejected" || !resultado.value.ok;
      });

      const porLargo = resultados.some(
        (r) => r.status === "fulfilled" && !r.value.ok && r.value.largo,
      );

      /* Lo que sí ha llegado se apunta, para que una recarga no enseñe el
         CSV de antes. */
      anotaEscritas(
        ESPACIO_ESCRITAS,
        Object.fromEntries(
          pendientes
            .filter((p) => !fallidos.includes(p))
            .map((p) => [String(p.ID), p.CONTENIDO]),
        ),
      );

      if (fallidos.length > 0) {
        const campos = Object.fromEntries(
          fallidos.map((p) => [
            `${p.SECCION} · ${p.TITULO || p.ID}`,
            p.CONTENIDO,
          ]),
        );

        /* El autoguardado reintenta solo: el aviso sale una vez por fallo
           distinto, no en cada reintento ni en cada tecla (07/10/2026). Se
           mira qué contenidos fallan, no lo que dicen. */
        const huella = JSON.stringify(Object.keys(campos).sort());

        if (rechazoAvisado.current !== huella) {
          rechazoAvisado.current = huella;

          reportarRechazo({
            titulo: "Valores de equipo · cambios sin guardar",
            campos,
          });

          if (porLargo) {
            toast.error(AVISO_TEXTO_LARGO.titulo, {
              description: AVISO_TEXTO_LARGO.descripcion,
              duration: 12000,
            });
          }
        }

        return false;
      }

      rechazoAvisado.current = null;

      /* La copia de la hoja en esta pestaña ya no vale: sin tirarla, al
         volver a la pantalla se leía el texto de antes, y la siguiente
         edición partía de él y machacaba lo guardado. */
      olvidaCsv(CSV_URL);

      setOriginalData(structuredClone(actual));

      return true;
    },
    [reportarRechazo],
  );

  const auto = useAutoSave<CulturaItem[]>({
    value: data,
    enabled: editing,
    debounce: 1500,
    save: escribirCambios,
  });

  const salirDeEdicion = useCallback(async () => {
    if (tocados === 0) {
      setEditing(false);
      return;
    }

    if (
      !(await confirmar(
        "¿Deshacer todo lo escrito desde que entraste en edición? Ya está guardado, así que esto lo revierte en la hoja.",
      ))
    ) {
      return;
    }

    setData(structuredClone(alEntrar));

    toast.info("Cambios deshechos");
  }, [tocados, alEntrar]);

  const terminarEdicion = useCallback(async () => {
    setSaving(true);

    try {
      await auto.flush();
    } finally {
      setSaving(false);
    }

    setEditing(false);
  }, [auto]);

  useEditShortcuts({
    editing,
    onSave: terminarEdicion,
    onCancel: salirDeEdicion,
  });

  /* ------------------------------------------------------------ render */

  const toolbar = (
    <EditToolbar
      editing={editing}
      dirtyCount={tocados}
      saving={saving}
      onEdit={entrarEnEdicion}
      onCancel={salirDeEdicion}
      onSave={terminarEdicion}
      autoSave={{
        estado: auto.status,
        guardadoEn: auto.lastSavedAt,
        onReintentar: () => void auto.flush(),
      }}
    />
  );

  /*
  | 20/11/2026 (jueces, ronda 6): vuelve el gráfico. Lo primero bajo el titular
  | son las barras de la votación (la versión reducida del de
  | /identidad-cultura), con el más votado y su base; en todas las etapas.
  */
  /*
  | 05/12/2026 (marketing): la votación vive en /identidad-cultura. Aquí, una
  | línea con el dato y el enlace; las barras, plegadas para quien las quiera.
  */
  const masVotado = [...VALORES_INDICE].sort((a, b) => votosDe(b) - votosDe(a))[0];
  /*
  | 17/12/2026 (estilo visual común; los tres jueces): la votación es un `Bloque`
  | con el titular UNA vez, la base al ⓘ, un solo botón en oro (Seguimiento) y el
  | resto de enlaces en «⋯». Las barras, plegadas: el gráfico entero vive en
  | /identidad-cultura y aquí se repetía.
  */
  const votacion = !editing && masVotado ? (
    <Bloque
      className="mt-6"
      titulo="La votación de los valores"
      frase={
        <>
          {masVotado.titulo} encabeza: <span className="tabular-nums">{votosDe(masVotado)} de {TOTAL_VOTOS_VALORES}</span> votos
        </>
      }
      info={
        <>
          Base: {TOTAL_VOTOS_VALORES} votos de la plantilla a los cinco valores; cada barra, contra el más votado ({MAX_VOTOS}). Pulsa un valor para ver sus
          conductas. La votación entera, con lo que destruye cada valor, está en Cultura.
        </>
      }
      accion={
        <>
          <Link
            href={HREF_SEGUIMIENTO}
            title="Seguimiento de los jugadores"
            className={cn("inline-flex min-h-[36px] items-center rounded-lg bg-[#C8A96B] px-3 text-xs font-semibold text-[#0B0F14] transition hover:brightness-110", focusRing)}
          >
            Seguimiento →
          </Link>
          <Desplegable etiqueta="Más: conductas y documento" boton={<MoreHorizontal className="h-4 w-4" aria-hidden />}>
            {(cierra) => (
              <div role="none" className="flex flex-col">
                <Link role="menuitem" href="/identidad-cultura#indice-valores" onClick={cierra} className={ITEM_MENU}>
                  Conductas de cada valor y la votación entera →
                </Link>
                {/* 27/12/2026 (marketing): una sola entrada para el documento (antes eran dos al mismo sitio). */}
                <Link role="menuitem" href="/identidad-cultura#diapo-1" onClick={cierra} className={ITEM_MENU}>
                  Documento para la charla (PDF / PPT) →
                </Link>
              </div>
            )}
          </Desplegable>
        </>
      }
    >
      {/* 27/12/2026 (guionista): el único gráfico del bloque, abierto de entrada; se puede plegar. */}
      <details className="group" open>
        <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded text-xs font-semibold text-white/60 hover:text-white [&::-webkit-details-marker]:hidden">
          <span className="group-open:hidden">Ver las barras de los cinco ▾</span>
          <span className="hidden group-open:inline">Ocultar las barras ▴</span>
        </summary>
        <div className="mt-3">
          <VotosValores soloBarras />
        </div>
      </details>
    </Bloque>
  ) : null;

  /* Lo que se hace con la plantilla en la etapa elegida: sólo si la hoja lo trae. */
  const conLaPlantilla = data
    .filter((r) => r.SECCION === seccion)
    .map((r) => limpio(r["CON LA PLANTILLA"]))
    .find(Boolean);

  /*
  | 20/11/2026 (fútbol, marketing y guionista): las etapas salían tres veces
  | (rail, línea de pasos y la rejilla «Lo que trae cada una de las etapas»).
  | Queda una sola navegación: la línea de pasos, con el estado de cada etapa
  | (si la hoja trae FECHA) y sus contenidos.
  */


  return (
    <div className="flex min-h-screen bg-[#0B0F14]">
      <Sidebar />

      <div className="flex-1 min-w-0">
        <Topbar />

        {/* 20/11/2026 (guionista, ronda 5): sin la columna izquierda, que en
            escritorio sólo tenía el buscador; el buscador va con los filtros. */}
        <div className="flex flex-col">
          {/* ---------------------------------------------- contenido */}

          {/* 07/11/2026: sin el pr-12 del móvil (descentraba las tarjetas
              frente al selector de etapas); pb-24 para que el ⋮ flotante no
              tape la última. */}
          <main
            className={cn(
              "min-w-0 flex-1 p-4 pb-24 lg:p-8 lg:pb-24",
              editing && "pb-32 lg:pb-32",
            )}
          >
            {/* Título + acciones */}
            <div className="flex flex-row items-start justify-between gap-4">
              <div className="min-w-0">
                {/* 10/11/2026: la etapa como antetítulo y un titular con la idea. */}
                {/* 20/11/2026 (marketing): sin el antetítulo suelto («MARCO»): la etapa ya va en oro en la línea de pasos. */}
                {/* 27/11/2026 (fútbol y guionista, ronda 9): en qué etapa está el
                    proceso y qué toca ahora, antes del titular de la etapa que se ve. */}
                {etapaHoy && !editing && (
                  <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#C8A96B]">
                    {/* 27/12/2026 (fútbol y guionista): sin FECHA en la hoja la etapa se deduce de la
                        votación y no avanza con el calendario: «Siguiente etapa», no «Toca ahora». */}
                    {seccion === etapaHoy
                      ? `${sinFecha ? "Siguiente etapa" : "Toca ahora"} · ${rotuloSeccion(etapaHoy)}`
                      : `${sinFecha ? "La siguiente etapa es" : "El proceso está en"} ${rotuloSeccion(etapaHoy)}`}
                    {seccion !== etapaHoy && (
                      <button
                        type="button"
                        onClick={() => irASeccion(etapaHoy)}
                        className={cn("ml-2 rounded font-bold normal-case tracking-normal text-white/80 underline-offset-2 hover:text-white hover:underline", focusRing)}
                      >
                        Ir a la etapa →
                      </button>
                    )}
                  </p>
                )}
                {/* 17/12/2026 (estilo visual común; los tres jueces): un `Anillo` con la
                    etapa (5/6), el titular en una línea y, debajo, UNA frase con la cifra
                    («Hoy: Puntualidad absoluta, 1 de 6»). La descripción y «qué hacer
                    hoy / ya hecho», al ⓘ; con quién («Con el vestuario»), en `Pastilla`. */}
                <div className="mt-1.5 flex min-w-0 items-center gap-3">
                  {/* 27/12/2026 (fútbol y guionista): el anillo cuenta las etapas hechas (las de antes de la
                      actual), como las pastillas de la línea de pasos; sin etapa actual, la que se ve. */}
                  {secciones.length > 1 && !editing && (etapaHoy ? hechas >= 0 : etapaIndex >= 0) && (
                    <Anillo
                      pct={((etapaHoy ? hechas : etapaIndex + 1) / secciones.length) * 100}
                      color={ORO_CP}
                      dentro={`${etapaHoy ? hechas : etapaIndex + 1}/${secciones.length}`}
                      tam={48}
                      grosor={5}
                      etiqueta={
                        etapaHoy
                          ? `${hechas} de ${secciones.length} etapas hechas`
                          : `Etapa ${etapaIndex + 1} de ${secciones.length} de la hoja de ruta`
                      }
                    />
                  )}
                  <h1 className="min-w-0 text-2xl font-bold leading-tight text-white sm:text-3xl">
                    {seccion ? TITULARES[seccion] ?? rotuloSeccion(seccion) : ""}
                  </h1>
                  {seccion && (
                    <InfoTip etiqueta="Qué se hace en esta etapa">
                      <span className="block">{DESCRIPCIONES[seccion] ?? DESCRIPCION_POR_DEFECTO}</span>
                      {hechaPorVotacion && !editing && (
                        <span className="mt-1.5 block">
                          {/* 10/12/2026 (marketing): qué hacer hoy (el primer contenido de la etapa) y lo hecho después. */}
                          {seccion === etapaHoy
                            ? `${primeroHoy ? `${sinFecha ? "Se empieza" : "Qué hacer hoy: empezar"} por «${primeroHoy}», ${totalSeccion > 1 ? `el primero de los ${totalSeccion} contenidos de la etapa (en orden, debajo)` : "el contenido de la etapa"}. ` : ""}Ya hecho: hasta ${rotuloSeccion(hechaPorVotacion)}, con la votación de los valores (${TOTAL_VOTOS_VALORES} votos de la plantilla).`
                            : secciones.indexOf(seccion) <= secciones.indexOf(hechaPorVotacion)
                              ? "Etapa hecha: la votación de los valores ya cerró."
                              : "Etapa por hacer."}
                        </span>
                      )}
                    </InfoTip>
                  )}
                </div>

                {!editing && seccion && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {seccion === etapaHoy && primeroHoy && (
                      <p className="mr-1 text-base font-semibold text-white">
                        {sinFecha ? "Empezamos por" : "Hoy"}: {primeroHoy}
                        {totalSeccion > 1 && <span className="font-normal tabular-nums text-white/55"> · 1 de {totalSeccion}</span>}
                      </p>
                    )}
                    {/* 05/12/2026 (marketing): de la descripción, sólo con quién («Con el vestuario»). */}
                    {DESCRIPCIONES[seccion]?.includes(":") && (
                      <Pastilla color={ORO_CP} titulo={descripcionSinRepetir(DESCRIPCIONES[seccion], TITULARES[seccion] ?? "")}>
                        {DESCRIPCIONES[seccion].split(":")[0]}
                      </Pastilla>
                    )}
                    {fechaEtapa && <Pastilla color={ESTADO.neutro}>{fechaEtapa}</Pastilla>}
                  </div>
                )}
              </div>

              {!editing && !loading && !error && toolbar}
            </div>

            {votacion}

            {/* 16/11/2026: la hoja de ruta como línea de proceso: las seis
                etapas en orden, con su fecha si la hoja la trae; la que se ve,
                en oro. En el móvil sustituye a la rejilla del rail. */}
            {/* 17/12/2026 (estilo visual común; los tres jueces): en el móvil, una sola fila
                que se desliza (`FilaConFundido`) con la etapa elegida centrada; antes, 3 + 3
                en dos filas sin conexión. El estado de cada etapa, en `Pastilla`. */}
            {secciones.length > 1 && (
              <FilaConFundido etiqueta="Hoja de ruta de la cultura" className="mt-6 pb-1">
              <ol
                ref={lineaEtapas}
                aria-label="Hoja de ruta de la cultura"
                className="flex w-full min-w-max sm:min-w-0"
              >
                {secciones.map((s, i) => {
                  const activa = s === seccion;
                  const hecha = (etapaHoy ? secciones.indexOf(etapaHoy) : etapaIndex) > i;
                  const fecha = data
                    .filter((r) => r.SECCION === s)
                    .map((r) => limpio(r.FECHA))
                    .find(Boolean);
                  const n = visibles.filter((r) => r.SECCION === s).length;
                  /* El estado sólo cuando la hoja dice en qué etapa estamos (FECHA): sin fecha, no se nombra. */
                  const estadoEtapa = etapaHoy ? (s === etapaHoy ? (hechaPorVotacion ? "Siguiente" : "En curso") : hecha ? "Hecha" : "Por hacer") : "";
                  /* 27/11/2026 (marketing, ronda 9): el primer contenido de la etapa, no sólo «2 contenidos». */
                  const deLaEtapa = visibles
                    .filter((r) => r.SECCION === s)
                    .sort((a, b) => Number(a.ORDEN) - Number(b.ORDEN));
                  const primero = deLaEtapa[0] ? tituloElemento(deLaEtapa[0].TITULO) : "";

                  return (
                    <li key={s} data-activa={activa ? "1" : undefined} className="relative w-32 shrink-0 sm:w-auto sm:min-w-0 sm:flex-1">
                      {i > 0 && (
                        <span
                          aria-hidden
                          className={cn(
                            "absolute right-1/2 top-4 h-0.5 w-full -translate-y-1/2",
                            hecha || activa ? "bg-[#C8A96B]" : "bg-white/15",
                          )}
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => irASeccion(s)}
                        aria-current={activa ? "step" : undefined}
                        className={cn("relative z-10 flex w-full flex-col items-center gap-1 px-1 text-center", focusRing)}
                      >
                        <span
                          className={cn(
                            "flex h-8 w-8 items-center justify-center rounded-full font-mono text-sm font-bold tabular-nums",
                            activa
                              ? "bg-[#C8A96B] text-black shadow-[0_6px_18px_-8px_rgba(200,169,107,0.9)]"
                              : hecha
                                ? "bg-[#C8A96B]/25 text-white"
                                : "bg-[#121820] text-white/70 ring-1 ring-white/15",
                          )}
                        >
                          {i + 1}
                        </span>
                        <span className={cn("text-sm leading-tight", activa ? "font-semibold text-white" : "text-white/75")}>
                          {rotuloSeccion(s)}
                        </span>
                        {fecha && <span className="font-mono text-[11px] tabular-nums text-white/50">{fecha}</span>}
                        {primero ? (
                          <>
                            <span className="line-clamp-2 max-w-full break-words text-[12px] leading-snug text-white/55">{primero}</span>
                            {/* 27/12/2026 (marketing): «y 5 más» seguía sin unidad: bajo el primer título, «6 contenidos». */}
                            {n > 1 && <span className="text-[11px] tabular-nums text-white/45">{n} contenidos</span>}
                          </>
                        ) : (
                          <span className={cn("font-mono text-[11px] tabular-nums", filtrando ? "text-white/40" : "text-white/55")}>
                            {n} contenido{n === 1 ? "" : "s"}
                          </span>
                        )}
                        {estadoEtapa && (
                          <Pastilla
                            color={estadoEtapa === "Hecha" ? ESTADO.bien : estadoEtapa === "Por hacer" ? ESTADO.neutro : ORO_CP}
                            fuerte={estadoEtapa === "Siguiente" || estadoEtapa === "En curso"}
                          >
                            {estadoEtapa}
                          </Pastilla>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ol>
              </FilaConFundido>
            )}

            {!editing && conLaPlantilla && (
              <p className="mt-4 rounded-xl border-l-2 border-[#C8A96B]/60 bg-white/[0.03] px-3 py-2 text-sm leading-relaxed text-gray-200">
                <span className="font-semibold text-white">Esta semana con la plantilla:</span> {conLaPlantilla}
              </p>
            )}

            {/* Buscador y filtros por tipo */}
            {!editing && (
              <SearchField
                value={query}
                onChange={setQuery}
                placeholder="Buscar valor o conducta…"
                label="Buscar en los contenidos culturales"
                className="mt-6 max-w-md"
              />
            )}
            {/* 17/12/2026 (estilo visual común; los tres jueces): el filtro por tipo con
                `Segmentos` (antes, texto azul y naranja sobre fondo pastel); el color, en el punto. */}
            {!editing && tipos.length > 1 && (
              <div className="mt-3">
                <Segmentos
                  etiqueta="Filtrar por tipo"
                  valor={tipoActivo ?? ""}
                  onCambia={(k) => setTipoFiltro(k || null)}
                  opciones={[
                    { k: "", t: "Todos" },
                    ...tipos.map((t) => {
                      const total = data.filter((r) => r.SECCION === seccion && r.TIPO === t).length;

                      return {
                        k: t,
                        n: total > 0 ? total : undefined,
                        t: (
                          <>
                            <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: colorTipo(t) }} />
                            {t.charAt(0) + t.slice(1).toLowerCase()}
                          </>
                        ),
                      };
                    }),
                  ]}
                />
              </div>
            )}

            {/* Lista */}
            <div className="mt-6">
              {loading ? (
                <LoadingState />
              ) : error ? (
                <ErrorState message={error} onRetry={recargar} />
              ) : contenidos.length === 0 ? (
                filtrando ? (
                  <EmptyState
                    icon={<SearchX className="h-6 w-6" aria-hidden />}
                    title="Sin resultados en esta etapa"
                    hint={
                      totalSeccion > 0
                        ? `«${rotuloSeccion(seccion)}» tiene ${totalSeccion} contenidos, pero ninguno coincide con el filtro. Prueba en otra etapa de la hoja de ruta.`
                        : "Prueba con otra búsqueda o cambia de etapa."
                    }
                    action={
                      <button
                        type="button"
                        onClick={() => {
                          setQuery("");
                          setTipoFiltro(null);
                        }}
                        className={cn(
                          "rounded-xl border border-white/15 px-4 py-2.5 text-sm text-white transition-colors hover:bg-white/10",
                          focusRing,
                        )}
                      >
                        Limpiar filtros
                      </button>
                    }
                  />
                ) : (
                  <EmptyState
                    title="Esta etapa aún no tiene contenidos"
                    hint="Añádelos desde la hoja de cálculo de la hoja de ruta de la cultura."
                  />
                )
              ) : (
                <>
                  {filtrando && (
                    <p className="mb-3 text-xs text-gray-500">
                      {contenidos.length} de {totalSeccion} contenidos
                    </p>
                  )}

                  {/* 20/11/2026 (tres expertos, ronda 5): la etapa elegida enseña siempre
                      sus contenidos; el Marco ya no los pliega bajo «El método». */}
                  <ul className={cn("grid gap-3", !editing && "lg:grid-cols-2")}>
                    {contenidos.map((p) => (
                      <li
                        key={p.ID}
                        className="group rounded-2xl border border-white/10 bg-white/[0.03] p-3 transition-all hover:border-[#C8A96B]/40 sm:p-4"
                      >
                        {/* 17/12/2026 (estilo visual común; los tres jueces): tarjeta compacta. El
                            número es una marca en mono (antes, cuadrado oro grande), el tipo una
                            `Pastilla` y los enlaces, iconos en la esquina. */}
                        <div className="flex min-w-0 items-start gap-3">
                          <span className="w-6 shrink-0 pt-0.5 font-mono text-sm font-bold tabular-nums text-white/45">
                            {String(p.ORDEN).padStart(2, "0")}
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                              <h3 className="min-w-0 break-words text-base font-semibold text-white">
                                <Highlight text={tituloElemento(p.TITULO)} query={query} />
                              </h3>

                              {p.TIPO && tipos.length > 1 && (
                                <Pastilla color={colorTipo(p.TIPO)}>{p.TIPO.charAt(0) + p.TIPO.slice(1).toLowerCase()}</Pastilla>
                              )}

                            </div>

                            {editing ? (
                              <>
                                <AutoTextarea
                                  value={p.CONTENIDO}
                                  aria-label={`Contenido de ${tituloElemento(p.TITULO)}`}
                                  onChange={(e) =>
                                    setData((prev) =>
                                      prev.map((item) =>
                                        item.ID === p.ID
                                          ? { ...item, CONTENIDO: e.target.value }
                                          : item,
                                      ),
                                    )
                                  }
                                />
                                <AvisoLargo texto={p.CONTENIDO} />
                              </>
                            ) : (
                              <>
                                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-white/70">
                                  <Highlight text={p.CONTENIDO} query={query} />
                                </p>

                                {/* Ficha de la dinámica: sólo lo que la hoja traiga. */}
                                {(limpio(p.DURACION) || limpio(p.MATERIAL) || limpio(p.ENTREGA)) && (
                                  <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
                                    {([
                                      ["Duración", p.DURACION],
                                      ["Material", p.MATERIAL],
                                      ["Entrega el vestuario", p.ENTREGA],
                                    ] as const)
                                      .filter(([, v]) => limpio(v))
                                      .map(([k, v]) => (
                                        <div key={k} className="min-w-0">
                                          <dt className="text-xs text-gray-500">{k}</dt>
                                          <dd className="break-words text-gray-200">{limpio(v)}</dd>
                                        </div>
                                      ))}
                                  </dl>
                                )}
                                {/* 14/12/2026 (fútbol y marketing): los estándares (innegociables e
                                    intolerables) llevan a su seguimiento y a sus conductas en Cultura.
                                    27/12/2026 (marketing y guionista): al pie, botones con texto de 40 px
                                    (antes, dos iconos de 32 px sin rótulo) y margen a la derecha para
                                    que el ⋮ flotante no tape el segundo. */}
                                {(p.TIPO === "INNEGOCIABLE" || p.TIPO === "INTOLERABLE") && (
                                  <div className="mt-3 flex flex-wrap items-center gap-2 lg:pr-14">
                                    <Link
                                      href={hrefSeguimientoDe(tituloElemento(p.TITULO))}
                                      title={`Seguimiento de los jugadores filtrado por «${tituloElemento(p.TITULO).toLowerCase()}»`}
                                      className={cn("inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/10 px-3 text-sm font-medium text-white/75 transition hover:border-[#C8A96B]/50 hover:text-white", focusRing)}
                                    >
                                      <ClipboardList className="h-4 w-4" aria-hidden />
                                      Seguimiento
                                    </Link>
                                    {(() => {
                                      const v = valorNombradoEn(`${tituloElemento(p.TITULO)} ${p.CONTENIDO ?? ""}`);
                                      return (
                                        <Link
                                          href={v ? hrefConductas(v) : "/identidad-cultura#indice-valores"}
                                          title={v ? `Conductas de ${v.titulo}` : "Las conductas de cada valor"}
                                          className={cn("inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/10 px-3 text-sm font-medium text-white/75 transition hover:border-[#C8A96B]/50 hover:text-white", focusRing)}
                                        >
                                          <BookOpen className="h-4 w-4" aria-hidden />
                                          Conductas
                                        </Link>
                                      );
                                    })()}
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>

            {/* Etapa anterior / siguiente */}
            {!loading && !error && secciones.length > 1 && (
              <div className="mt-8 flex items-center justify-between gap-3 border-t border-white/10 pt-6">
                <button
                  type="button"
                  onClick={() => saltarEtapa(-1)}
                  disabled={etapaIndex <= 0}
                  className={cn(
                    "inline-flex min-w-0 items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm text-gray-300 transition-colors hover:bg-white/[0.06] hover:text-white disabled:invisible",
                    focusRing,
                  )}
                >
                  <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden />
                  <span className="flex min-w-0 flex-col items-start text-left">
                    <span className="text-[11px] uppercase tracking-wider text-gray-500">
                      Etapa anterior
                    </span>
                    <span className="max-w-full truncate">
                      {rotuloSeccion(secciones[etapaIndex - 1] ?? "")}
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => saltarEtapa(1)}
                  disabled={etapaIndex >= secciones.length - 1}
                  className={cn(
                    "inline-flex min-w-0 items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm text-gray-300 transition-colors hover:bg-white/[0.06] hover:text-white disabled:invisible",
                    focusRing,
                  )}
                >
                  <span className="flex min-w-0 flex-col items-end text-right">
                    <span className="text-[11px] uppercase tracking-wider text-gray-500">
                      Siguiente etapa
                    </span>
                    <span className="max-w-full truncate font-semibold text-white">
                      {rotuloSeccion(secciones[etapaIndex + 1] ?? "")}
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />
                </button>
              </div>
            )}

          </main>
        </div>
      </div>

      {/* Barra de guardado siempre accesible durante la edición */}
      {editing && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#0B0F14]/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-xl lg:px-8">
          <div className="mx-auto flex max-w-5xl items-center justify-end">
            {toolbar}
          </div>
        </div>
      )}

      {avisoGuardado}
    </div>
  );
}
