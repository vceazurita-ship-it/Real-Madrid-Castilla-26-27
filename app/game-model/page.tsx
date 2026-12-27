"use client";
import { olvidaCsv, traeCsv, traeJson } from "@/lib/hojaCsv";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import Papa from "papaparse";
import { toast } from "sonner";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Lock,
  SearchX,
  Shield,
  Swords,
  Target,
} from "lucide-react";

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
  SectionLabel,
  focusRing,
  matches,
  useEditShortcuts,
} from "@/components/ui/knowledge-kit";
import { cn } from "@/lib/utils";
import { confirmar } from "@/lib/avisos";
import {
  MINUTOS_CONTENIDO,
  cifrasDelModelo,
  medidaDelPrincipio,
  type CifraDelPrincipio,
} from "@/lib/identidad/campo";
import { esNuestro, puestoDe, universoDe, valorDe } from "@/lib/data-analisis/individual";
import { mismaPersona } from "@/lib/data-analisis/nombres";
import { usePlayers } from "@/hooks/usePlayers";
import { hrefJugador } from "@/components/individual/EnlacesJugador";
import { formatea } from "@/lib/data-analisis/metricas";
import { cargaCalendario } from "@/hooks/useCalendario";
import type { FilaJugador, FilaPartido } from "@/lib/data-analisis/leer";
import { urlPostDelPartido } from "@/lib/post-partido";

import { useTextosEntrenar } from "@/components/ui/textos-analisis";
/* 17/12/2026 (estilo visual común): titulares de una línea, ⓘ, Héroe, Pastilla y «Ir a ▾» del kit. */
import { Anillo, Delta, Desplegable, ESTADO, FilaConFundido, Heroe, InfoTip, ORO_CP, Pastilla, Segmentos } from "@/components/ui/kit";
type Principio = {
  ID: number;
  FASE: string;
  BLOQUE: string;
  APARTADO: string;
  PRINCIPIO: string;
  ORDEN: number;
  /*
  | 30/10/2026: columnas opcionales de la hoja. Hoy existen OBSERVACIONES y
  | VIDEO (vacías) y ACTIVO; DESCRIPCION, QUE_SE_VE y CRITERIO se leen si
  | alguien las añade. El texto es del cuerpo técnico: aquí no se escribe
  | ninguna definición, sólo se enseña lo que la hoja traiga.
  */
  DESCRIPCION?: string;
  OBSERVACIONES?: string;
  QUE_SE_VE?: string;
  CRITERIO?: string;
  VIDEO?: string;
  ACTIVO?: string;
};

/** Lo que se despliega bajo un principio; sólo lo que tiene texto. */
const detalle = (p: Principio) => {
  const limpio = (t?: string) => (t ?? "").trim();

  return {
    definicion: limpio(p.DESCRIPCION) || limpio(p.OBSERVACIONES),
    queSeVe: limpio(p.QUE_SE_VE),
    criterio: limpio(p.CRITERIO),
    video: /^https?:\/\//i.test(limpio(p.VIDEO)) ? limpio(p.VIDEO) : "",
  };
};

const tieneDetalle = (p: Principio) =>
  Object.values(detalle(p)).some(Boolean);

const CSV_URL =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vS3_1ScOV6sTyEpZSgLgCf2dKbwkLzb3zUEYM-7ZOoMbcFUTp7nvu1pBfGOP7EzppXXQYQhLeVa_SPr/pub?gid=1322156567&single=true&output=csv";

/** Nombre de las notas de lo recién escrito en `localStorage`. */
const ESPACIO_ESCRITAS = "game-model";

/** Lo más que se enseña el esqueleto antes de pasar al aviso con «Reintentar». */
const ESPERA_MAXIMA_MS = 12_000;

/** Orden preferido de las fases; cualquier otra se añade detrás en el orden de la hoja. */
const ORDEN_FASES = ["ATAQUE", "DEFENSA"];

const ICONO_FASE: Record<string, typeof Swords> = {
  ATAQUE: Swords,
  DEFENSA: Shield,
};

type Ruta = { bloque: string; apartado: string };

const primerBloque = (rows: Principio[], fase: string) =>
  rows.find((r) => r?.FASE === fase)?.BLOQUE ?? "";

const primerApartado = (rows: Principio[], fase: string, bloque: string) =>
  rows.find((r) => r?.FASE === fase && r?.BLOQUE === bloque)?.APARTADO ?? "";

const RE_CLAVE = /\s*CLAVE\.?\s*$/i;
const esClave = (t: string) => RE_CLAVE.test(t);
const quitaClave = (t: string) => t.replace(RE_CLAVE, "").trim();

export default function GameModelPage() {
  const [data, setData] = useState<Principio[]>([]);
  const [originalData, setOriginalData] = useState<Principio[]>([]);

  const [fase, setFase] = useState("");
  const [bloque, setBloque] = useState("");
  const [apartado, setApartado] = useState("");

  const [query, setQuery] = useState("");

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [recarga, setRecarga] = useState(0);

  /* Deja rescatar el texto de los principios que el servidor no acepte. */
  const { reportarRechazo, dialogo: avisoGuardado } = useSaveGuard();

  /* ------------------------------------------------------------ carga */

  useEffect(() => {
    let cancelado = false;

    /*
    | 10/11/2026: tope al esqueleto. Sin copia en el aparato, la hoja publicada
    | puede no contestar en mucho rato y la pantalla se quedaba en «Cargando
    | principios…» mientras la cabecera ya decía que no se había podido
    | actualizar. A los 12 s sale el aviso con «Reintentar»; la descarga sigue
    | por detrás y, si llega, pinta los principios sola.
    */
    const tope = setTimeout(() => {
      if (cancelado) return;

      setError(
        "La hoja del modelo de juego no contesta. Si es la primera vez que se abre en este aparato, el servidor de Google puede tardar hasta un minuto: los principios aparecen solos en cuanto lleguen.",
      );
      setLoading(false);
    }, ESPERA_MAXIMA_MS);

    (async () => {
      try {
        const csv = await traeCsv(CSV_URL, { forzar: recarga > 0 });

        const parsed = Papa.parse<Principio>(csv, {
          header: true,
          skipEmptyLines: true,
        });

        /* Lo guardado hace poco va encima: el CSV publicado tarda minutos en
           enterarse (`lib/escriturasRecientes.ts`). */
        const rows = aplicaEscritas(
          ESPACIO_ESCRITAS,
          /* Un principio con ACTIVO = FALSE en la hoja está retirado. */
          parsed.data.filter(
            (r) =>
              r?.FASE &&
              r?.BLOQUE &&
              String(r.ACTIVO ?? "").trim().toUpperCase() !== "FALSE",
          ),
          "PRINCIPIO",
        );

        if (cancelado) return;

        setData(rows);
        setOriginalData(structuredClone(rows));

        // Enlace profundo: #FASE, o #FASE|BLOQUE|APARTADO
        const [hFase = "", hBloque = "", hApartado = ""] = decodeURIComponent(
          window.location.hash.replace("#", ""),
        ).split("|");

        const faseInicial =
          rows.find((r) => r.FASE === hFase.toUpperCase())?.FASE ??
          rows.find((r) => r.FASE === "ATAQUE")?.FASE ??
          rows[0]?.FASE ??
          "";

        const bloqueInicial =
          rows.find((r) => r.FASE === faseInicial && r.BLOQUE === hBloque)
            ?.BLOQUE ?? primerBloque(rows, faseInicial);

        const apartadoInicial =
          rows.find(
            (r) =>
              r.FASE === faseInicial &&
              r.BLOQUE === bloqueInicial &&
              r.APARTADO === hApartado,
          )?.APARTADO ?? primerApartado(rows, faseInicial, bloqueInicial);

        setFase(faseInicial);
        setBloque(bloqueInicial);
        setApartado(apartadoInicial);
        setError(null);
      } catch (err) {
        if (cancelado) return;

        setError(
          err instanceof Error
            ? err.message
            : "Error desconocido al leer la hoja de cálculo.",
        );
      } finally {
        clearTimeout(tope);
        if (!cancelado) setLoading(false);
      }
    })();

    return () => {
      cancelado = true;
      clearTimeout(tope);
    };
  }, [recarga]);

  const recargar = useCallback(() => {
    setLoading(true);
    setError(null);
    setRecarga((n) => n + 1);
  }, []);

  /* ------------------------------------------------------------ derivados */

  const fases = useMemo(() => {
    const encontradas = [...new Set(data.map((r) => r.FASE))];

    return encontradas.sort((a, b) => {
      const ia = ORDEN_FASES.indexOf(a);
      const ib = ORDEN_FASES.indexOf(b);

      if (ia === -1 && ib === -1) return 0;
      if (ia === -1) return 1;
      if (ib === -1) return -1;

      return ia - ib;
    });
  }, [data]);

  /** Los filtros de texto se desactivan al editar para no ocultar lo que se escribe. */
  const visibles = useMemo(
    /* 30/10/2026: el buscador mira también la definición, qué se ve y el criterio. */
    () =>
      editing
        ? data
        : data.filter((r) => {
            const d = detalle(r);

            return matches(query, [r.PRINCIPIO, d.definicion, d.queSeVe, d.criterio].filter(Boolean).join(" · "));
          }),
    [data, editing, query],
  );

  const bloques = useMemo(
    () => [...new Set(data.filter((r) => r.FASE === fase).map((r) => r.BLOQUE))],
    [data, fase],
  );

  const apartados = useMemo(
    () => [
      ...new Set(
        data
          .filter((r) => r.FASE === fase && r.BLOQUE === bloque)
          .map((r) => r.APARTADO),
      ),
    ],
    [data, fase, bloque],
  );

  const principios = useMemo(
    () =>
      visibles
        .filter(
          (r) =>
            r.FASE === fase && r.BLOQUE === bloque && r.APARTADO === apartado,
        )
        .sort((a, b) => Number(a.ORDEN) - Number(b.ORDEN)),
    [visibles, fase, bloque, apartado],
  );

  const totalApartado = useMemo(
    () =>
      data.filter(
        (r) => r.FASE === fase && r.BLOQUE === bloque && r.APARTADO === apartado,
      ).length,
    [data, fase, bloque, apartado],
  );

  /** Recorrido plano bloque → apartado de la fase actual, para navegar con anterior/siguiente. */
  const ruta = useMemo(() => {
    const out: Ruta[] = [];
    const vistos = new Set<string>();

    data
      .filter((r) => r.FASE === fase)
      .forEach((r) => {
        const clave = `${r.BLOQUE}|${r.APARTADO}`;
        if (vistos.has(clave)) return;

        vistos.add(clave);
        out.push({ bloque: r.BLOQUE, apartado: r.APARTADO });
      });

    return out;
  }, [data, fase]);

  /* 29/10/2026: si el bloque sólo tiene un apartado («GENÉRICO»), repetirlo en el botón no aporta nada. */
  const normaliza = (t: string) =>
    t
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .trim()
      .toLowerCase();

  /* 29/10/2026: «GENÉRICO» (o un apartado igual al bloque) tampoco se repite en el botón aunque el bloque tenga varios. */
  const esGenerico = (a?: string, b?: string) =>
    !!a && (normaliza(a) === "generico" || normaliza(a) === normaliza(b ?? ""));

  const sinRotuloApartado = (i: number) =>
    apartadoUnico(ruta[i]?.bloque) || esGenerico(ruta[i]?.apartado, ruta[i]?.bloque);

  const apartadoUnico = (b?: string) => ruta.filter((x) => x.bloque === b).length === 1;

  const rutaIndex = ruta.findIndex(
    (r) => r.bloque === bloque && r.apartado === apartado,
  );

  const filtrando = !editing && query.trim() !== "";

  /** «Genérico» (o un apartado que repite el bloque) no es un titular: se usa fase y bloque. */
  const titular = (() => {
    const norm = (t: string) =>
      t
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .trim()
        .toLowerCase();
    const generico =
      norm(apartado) === "generico" || norm(apartado) === norm(bloque);

    if (!generico || !bloque) return apartado;

    return [fase, bloque].filter(Boolean).join(" · ");
  })();

  /*
  | 16/11/2026: los principios que sólo son un título (ni innegociables, ni
  | texto en la hoja, ni medida) no pesan lo mismo que los que sí: van al pie,
  | en una rejilla compacta «Otros principios del bloque».
  */
  /* 17/11/2026 (fútbol y marketing): un innegociable sin texto y sin cifra
     (Amenazar la profundidad) también va a la rejilla compacta, con su
     candado: una tarjeta vacía junto a dos con gráfico parecía un hueco. */
  const cifrasModelo = useCifras();
  const tieneCifra = (p: Principio) => {
    const m = medidaDe(p);

    if (!m) return false;
    if (typeof cifrasModelo === "string") return true;

    return (cifrasModelo.get(m.ancla)?.length ?? 0) > 0;
  };
  /* 20/11/2026 (jueces, ronda 6): los innegociables salen UNA vez, los tres
     como tarjeta en la misma lista y con la misma forma: con cifra, su gráfico;
     mientras carga, un esqueleto de su altura; sin cifra, la tarjeta compacta.
     Sin la caja de chips de arriba ni la fila pequeña del pie. */
  const soloTitulo = (p: Principio) =>
    !editing && !filtrando && !tieneDetalle(p) && !tieneCifra(p);
  /* 14/12/2026 (marketing, 2.ª vuelta): un innegociable sin texto ni cifra ya
     no sale como tarjeta grande vacía: con las cifras llegadas, va con los
     demás sin cifra, en tarjetas compactas a la vista. Mientras cargan, arriba
     (con su esqueleto). */
  const cifrasListas = typeof cifrasModelo !== "string";
  const principales = principios.filter((p) => !soloTitulo(p) || (esClave(p.PRINCIPIO) && !cifrasListas));
  const otros = principios.filter((p) => soloTitulo(p) && (!esClave(p.PRINCIPIO) || cifrasListas));
  const sostenidosApartado = cuentaSostenidos(principios, cifrasModelo);

  /* ------------------------------------------------------------ navegación */

  const sincronizarHash = useCallback((f: string, b: string, a: string) => {
    window.history.replaceState(
      null,
      "",
      `#${encodeURIComponent([f, b, a].join("|"))}`,
    );
  }, []);

  const seleccionarFase = useCallback(
    (f: string) => {
      const b = primerBloque(data, f);
      const a = primerApartado(data, f, b);

      setFase(f);
      setBloque(b);
      setApartado(a);
      sincronizarHash(f, b, a);
    },
    [data, sincronizarHash],
  );

  const seleccionarBloque = useCallback(
    (b: string) => {
      const a = primerApartado(data, fase, b);

      setBloque(b);
      setApartado(a);
      sincronizarHash(fase, b, a);
    },
    [data, fase, sincronizarHash],
  );

  const seleccionarApartado = useCallback(
    (a: string) => {
      setApartado(a);
      sincronizarHash(fase, bloque, a);
    },
    [fase, bloque, sincronizarHash],
  );

  const saltar = (delta: number) => {
    const destino = ruta[rutaIndex + delta];
    if (!destino) return;

    setBloque(destino.bloque);
    setApartado(destino.apartado);
    sincronizarHash(fase, destino.bloque, destino.apartado);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  /* ------------------------------------------------------------ edición */

  /*
  | Foto de los principios al entrar en edición. No es `originalData`, que el
  | autoguardado va adelantando conforme se escribe: ésta se queda quieta y es
  | a la que vuelve «Deshacer».
  */
  const [alEntrar, setAlEntrar] = useState<Principio[]>([]);

  const entrarEnEdicion = () => {
    setAlEntrar(structuredClone(data));

    setQuery("");
    setEditing(true);
  };

  const tocados = useMemo(
    () =>
      editing
        ? data.filter((item) => {
            const inicial = alEntrar.find((o) => o.ID === item.ID);
            return inicial && inicial.PRINCIPIO !== item.PRINCIPIO;
          }).length
        : 0,
    [data, editing, alEntrar],
  );

  /*
  |--------------------------------------------------------------------------
  | AUTOGUARDADO
  |--------------------------------------------------------------------------
  |
  | En edición no hay botón de guardar: cada principio sale hacia la hoja unos
  | segundos después de dejar de escribirlo. Sólo viajan los que han cambiado
  | respecto a la última versión confirmada, así que tocar uno no reenvía los
  | doscientos que hay en el modelo.
  */

  const baseRef = useRef(originalData);

  useEffect(() => {
    baseRef.current = originalData;
  });

  /* Huella del último fallo que ya se enseñó; se borra con un guardado bueno. */
  const rechazoAvisado = useRef<string | null>(null);

  const escribirCambios = useCallback(
    async (actual: Principio[]) => {
      const pendientes = actual.filter((item) => {
        const original = baseRef.current.find((o) => o.ID === item.ID);

        return original && original.PRINCIPIO !== item.PRINCIPIO;
      });

      if (pendientes.length === 0) return true;

      /* Un texto largo no cabe en la dirección del GET: ver
         `lib/guardaTextoHoja.ts` (19/10/2026). */
      const resultados = await Promise.allSettled(
        pendientes.map((p) =>
          guardaTextoEnLaHoja("guardarPrincipio", {
            ID: p.ID,
            PRINCIPIO: p.PRINCIPIO,
          }),
        ),
      );

      /* Una respuesta de error también es un principio perdido: darla por
         buena porque la petición se completó es lo que hace que el texto
         desaparezca sin avisar. */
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
            .map((p) => [String(p.ID), p.PRINCIPIO]),
        ),
      );

      if (fallidos.length > 0) {
        const campos = Object.fromEntries(
          fallidos.map((p) => [
            `${p.FASE} · ${p.BLOQUE} · ${p.APARTADO || p.ID}`,
            p.PRINCIPIO,
          ]),
        );

        /* El autoguardado reintenta solo: el aviso sale una vez por fallo
           distinto, no en cada reintento ni en cada tecla (07/10/2026). Se
           mira qué principios fallan, no lo que dicen. */
        const huella = JSON.stringify(Object.keys(campos).sort());

        if (rechazoAvisado.current !== huella) {
          rechazoAvisado.current = huella;

          reportarRechazo({
            titulo: "Modelo de juego · principios sin guardar",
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

  const auto = useAutoSave<Principio[]>({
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

  return (
    <div className="flex min-h-screen bg-[#0B0F14]">
      <Sidebar />

      <div className="flex-1 min-w-0">
        <Topbar />

        <div className="flex flex-col lg:flex-row">
          {/* ---------------------------------------------- rail izquierdo */}

          <aside
            aria-label="Estructura del modelo de juego"
            className="w-full border-white/10 p-4 lg:w-[300px] lg:shrink-0 lg:border-r lg:p-6 xl:w-[340px]"
          >
            {/* Fase. 17/12/2026 (estilo visual común): `Segmentos` del kit, el único estilo de selector.
                10/11/2026: las fases son fijas; mientras llega la hoja se pintan ya (sin pulsar). */}
            <div className="[&>div]:flex [&>div]:w-full [&_button]:flex-1 [&_button]:justify-center">
              <Segmentos
                etiqueta="Fase del juego"
                valor={fase || ORDEN_FASES[0]}
                onCambia={seleccionarFase}
                opciones={(fases.length ? fases : ORDEN_FASES).map((f) => {
                  const Icono = ICONO_FASE[f] ?? Target;

                  return {
                    k: f,
                    off: !fases.length,
                    t: (
                      <>
                        <Icono className="h-4 w-4" aria-hidden />
                        {f}
                      </>
                    ),
                  };
                })}
              />
            </div>

            <SearchField
              value={query}
              onChange={setQuery}
              placeholder="Buscar principio…"
              label="Buscar en los principios del modelo"
              className={cn("mt-4", editing && "pointer-events-none opacity-40")}
            />

            {/* Bloques */}
            <SectionLabel className="mt-4 mb-2 text-xs text-gray-400 lg:mt-6 lg:mb-3">Bloques</SectionLabel>

            {/*
            | 30/10/2026: en el móvil la tira horizontal cortaba el nombre
            | («Progresión desde campo pr…») sin decir que se podía deslizar.
            | Ahora es una rejilla de dos columnas con el nombre entero en
            | varias líneas, y el contador dice qué cuenta («6 principios»).
            */}
            {/* 14/12/2026 (marketing, 2.ª vuelta): en el móvil, tira horizontal de una
                fila (el nombre entero, en dos líneas si hace falta) para que el
                primer gráfico asome sin bajar; en escritorio, la columna. */}
            {/* 17/12/2026 (estilo visual común; los tres jueces): en el móvil la tira
                salía letra a letra («G-E-N-E-R-A-L»): la cuenta «2/6 con cifra · 0 se
                sostienen» iba con shrink-0 y aplastaba el nombre. Por debajo de lg,
                una `FilaConFundido` de pastillas de una línea (nombre + «0/2» en mono);
                en escritorio, la columna de siempre. */}
            <FilaConFundido etiqueta="Bloques del modelo" className="gap-2 lg:hidden">
              {bloques.map((b) => {
                const delBloque = visibles.filter((r) => r.FASE === fase && r.BLOQUE === b);
                const total = delBloque.length;
                const sost = cuentaSostenidos(delBloque, cifrasModelo);

                if (!editing && !filtrando && total === 0) return null;

                const activo = bloque === b;

                return (
                  <button
                    key={b}
                    type="button"
                    onClick={() => seleccionarBloque(b)}
                    aria-current={activo ? "true" : undefined}
                    title={sost ? `${total} principios · ${sost.medidos} con cifra · ${sost.sostienen} se sostiene${sost.sostienen === 1 ? "" : "n"}` : `${total} principios`}
                    className={cn(
                      "inline-flex min-h-[36px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border px-3 text-[13px] font-medium transition-colors",
                      focusRing,
                      activo
                        ? "border-[#C8A96B]/60 bg-[#C8A96B]/20 text-white"
                        : "border-white/10 text-white/70 hover:text-white",
                      filtrando && total === 0 && !activo && "opacity-40",
                    )}
                  >
                    {b}
                    <span className="font-mono text-[11px] tabular-nums text-white/50">
                      {/* 27/12/2026 (marketing): sin ✓ junto a un cero; el detalle, en el title. */}
                      {sost ? `${sost.sostienen}/${sost.medidos}` : total}
                    </span>
                  </button>
                );
              })}
            </FilaConFundido>

            <nav className="hidden lg:grid lg:grid-cols-1 lg:gap-2">
              {bloques.map((b) => {
                const delBloque = visibles.filter(
                  (r) => r.FASE === fase && r.BLOQUE === b,
                );
                const total = delBloque.length;
                const sost = cuentaSostenidos(delBloque, cifrasModelo);

                if (!editing && !filtrando && total === 0) return null;

                const activo = bloque === b;

                return (
                  <button
                    key={b}
                    type="button"
                    onClick={() => seleccionarBloque(b)}
                    aria-current={activo ? "true" : undefined}
                    className={cn(
                      "flex min-w-0 items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-all",
                      focusRing,
                      activo
                        ? "border-[#C8A96B]/60 bg-[#C8A96B]/15 text-white shadow-[inset_0_0_0_1px_rgba(200,169,107,0.35)]"
                        : "border-white/10 text-white/80 hover:border-[#C8A96B]/40 hover:bg-white/[0.04] hover:text-white",
                      filtrando && total === 0 && !activo && "opacity-40",
                    )}
                  >
                    <span className="min-w-0 break-words text-sm font-medium leading-snug">
                      {b}
                    </span>

                    {/* 17/12/2026 (estilo visual común): la cuenta en mono, corta; el detalle, en el title. */}
                    <span
                      className="shrink-0 text-right font-mono text-[11px] tabular-nums text-white/50"
                      title={sost ? `${total} principios; ${sost.medidos} tienen cifra y ${sost.sostienen} se sostiene${sost.sostienen === 1 ? "" : "n"}` : `${total} principios`}
                    >
                      {total}
                      {sost ? <span className="block">{sost.sostienen} de {sost.medidos} se sostiene{sost.sostienen === 1 ? "" : "n"}</span> : null}
                    </span>
                  </button>
                );
              })}

              {loading &&
                [0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-12 w-full animate-pulse rounded-2xl bg-white/[0.04]"
                  />
                ))}
            </nav>

            {/* 30/10/2026: el balón parado no está en la hoja del modelo; vive
                en la pizarra de ABP, y desde aquí se llega en un toque. */}
            {!loading && (
              <Link
                href="/abp-pizarra"
                className={cn(
                  "mt-3 flex items-center justify-between gap-3 rounded-xl border border-dashed border-white/15 px-3 py-2 text-sm text-gray-300 transition-colors hover:border-[#C8A96B]/50 hover:text-white lg:rounded-2xl lg:px-4 lg:py-3",
                  focusRing,
                )}
              >
                <span>Balón parado</span>
                <span className="text-xs text-[#C8A96B]">Pizarra de ABP →</span>
              </Link>
            )}

            {/* Apartados */}
            {apartados.length > 1 && (
              <>
                <SectionLabel className="mt-6 mb-3 text-xs text-gray-400">Apartados</SectionLabel>

                <nav className="flex snap-x snap-mandatory gap-2 overflow-x-auto pb-2 scrollbar-none lg:block lg:space-y-2 lg:overflow-visible">
                  {apartados.map((a) => {
                    const total = visibles.filter(
                      (r) =>
                        r.FASE === fase &&
                        r.BLOQUE === bloque &&
                        r.APARTADO === a,
                    ).length;

                    const activo = apartado === a;

                    return (
                      <button
                        key={a}
                        type="button"
                        onClick={() => seleccionarApartado(a)}
                        aria-current={activo ? "true" : undefined}
                        className={cn(
                          "flex w-auto min-w-[150px] max-w-[75%] shrink-0 snap-start items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-left text-sm transition-all lg:w-full lg:min-w-0 lg:max-w-none",
                          focusRing,
                          activo
                            ? "border-[#C8A96B] bg-[#C8A96B]/10 text-[#C8A96B]"
                            : "border-white/10 text-gray-400 hover:border-white/25 hover:text-white",
                          filtrando && total === 0 && !activo && "opacity-40",
                        )}
                      >
                        <span className="truncate">{a}</span>

                        <span className="shrink-0 text-[11px] tabular-nums opacity-70">
                          {total}
                        </span>
                      </button>
                    );
                  })}
                </nav>
              </>
            )}
          </aside>

          {/* ---------------------------------------------- contenido */}

          {/* 30/10/2026: pb-24 para que el botón flotante de herramientas no
              tape la última tarjeta ni el botón de «Siguiente bloque». */}
          <main
            className={cn("min-w-0 flex-1 p-4 pb-24 lg:p-8 lg:pb-24", editing && "pb-32")}
          >
            {/* Cabecera */}
            <div className="flex flex-row items-start justify-between gap-4">
              <div className="min-w-0">
                {/* 30/10/2026: la miga «ATAQUE / GENERAL» repetía el titular
                    «ATAQUE · GENERAL». Sólo sale cuando el titular es un
                    apartado y hace falta saber de qué fase y bloque es. */}
                {titular !== apartado || !bloque ? null : (
                  <nav
                    aria-label="Ubicación"
                    className="mb-3 flex flex-wrap items-center gap-2 text-xs font-medium uppercase tracking-[0.2em]"
                  >
                    {fase && <span className="text-[#C8A96B]">{fase}</span>}
                    <span aria-hidden className="text-gray-600">
                      /
                    </span>
                    <span className="text-gray-400">{bloque}</span>
                  </nav>
                )}

                <h1 className="break-words text-2xl font-semibold text-white sm:text-3xl lg:text-4xl">
                  {titular}
                </h1>

                {!loading && !error && (
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-white/55">
                    {/* 14/12/2026 (marketing, 2.ª vuelta): cuántos de los que tienen cifra se sostienen.
                        17/12/2026 (estilo visual común; guionista): un `Anillo` con «se sostienen / con
                        cifra» y la frase de una línea, en tinta (antes, chapa de texto ámbar). */}
                    {!filtrando && sostenidosApartado ? (
                      <span className="inline-flex min-w-0 items-center gap-2.5">
                        <Anillo
                          pct={(sostenidosApartado.sostienen / sostenidosApartado.medidos) * 100}
                          color={sostenidosApartado.sostienen * 2 >= sostenidosApartado.medidos ? ESTADO.bien : ESTADO.alto}
                          dentro={`${sostenidosApartado.sostienen}/${sostenidosApartado.medidos}`}
                          tam={44}
                          grosor={5}
                          etiqueta={`${sostenidosApartado.sostienen} de ${sostenidosApartado.medidos} principios con cifra se sostienen`}
                        />
                        <span className="text-base font-semibold text-white">
                          {sostenidosApartado.medidos} {sostenidosApartado.medidos === 1 ? "medido" : "medidos"},{" "}
                          {sostenidosApartado.sostienen === 0
                            ? "ninguno se sostiene"
                            : `${sostenidosApartado.sostienen} ${sostenidosApartado.sostienen === 1 ? "se sostiene" : "se sostienen"}`}
                        </span>
                        <InfoTip etiqueta="Cómo se cuenta: se sostiene">
                          Un principio con cifra se sostiene si la mayoría de sus partidos queda del lado bueno de la mediana del grupo y los 3 últimos aguantan (si no, «a vigilar»). {sostenidosApartado.medidos} de los {totalApartado} principios del bloque tienen cifra de partido.
                        </InfoTip>
                      </span>
                    ) : null}
                    <span className="font-mono text-xs tabular-nums">
                      {filtrando
                        ? `${principios.length} de ${totalApartado} principios`
                        : `${totalApartado} principio${totalApartado === 1 ? "" : "s"}`}
                    </span>
                    {/* 07/11/2026: era texto dorado que no parecía enlace. */}
                    <Link
                      href="/identidad-campo"
                      className={cn(
                        "inline-flex items-center gap-1 rounded-lg border border-[#C8A96B]/40 px-2.5 py-1 text-xs font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] transition-colors hover:bg-[#C8A96B]/10",
                        focusRing,
                      )}
                    >
                      Ver en el campo →
                    </Link>
                  </div>
                )}
              </div>

              {!editing && !loading && !error && toolbar}
            </div>

            {/* Lista */}
            <div className="mt-6">
              {loading ? (
                <LoadingState label="Cargando principios…" />
              ) : error ? (
                <ErrorState message={error} onRetry={recargar} />
              ) : principios.length === 0 ? (
                filtrando ? (
                  <EmptyState
                    icon={<SearchX className="h-6 w-6" aria-hidden />}
                    title="Sin principios que coincidan"
                    hint={`Este apartado tiene ${totalApartado} principios, pero ninguno contiene «${query.trim()}». Los contadores del rail izquierdo indican dónde sí hay coincidencias.`}
                    action={
                      <button
                        type="button"
                        onClick={() => setQuery("")}
                        className={cn(
                          "rounded-xl border border-white/15 px-4 py-2.5 text-sm text-white transition-colors hover:bg-white/10",
                          focusRing,
                        )}
                      >
                        Limpiar búsqueda
                      </button>
                    }
                  />
                ) : (
                  <EmptyState
                    title="Este apartado aún no tiene principios"
                    hint="Añádelos desde la hoja de cálculo del modelo de juego."
                  />
                )
              ) : (
                <>
                <ul className="space-y-3">
                  {principales.map((p) => (
                    <li
                      key={p.ID}
                      id={`principio-${p.ID}`}
                      className={cn(
                        "scroll-mt-24 rounded-2xl border bg-white/[0.03] transition-colors hover:border-[#C8A96B]/30",
                        /* 07/11/2026: la tarjeta de una sola línea va compacta
                           para que el apartado entero quepa en la primera pantalla. */
                        editing || tieneDetalle(p) || tieneCifra(p)
                          ? "p-3 sm:p-5"
                          : "px-4 py-3 lg:px-5",
                        !editing && esClave(p.PRINCIPIO)
                          ? "border-[#C8A96B]/50"
                          : "border-white/10",
                      )}
                    >
                      <div className="flex min-w-0 items-start gap-3 lg:gap-4">
                        {/* 17/11/2026 (marketing): en edición, el número de la hoja; fuera,
                            un candado en los innegociables y nada más (los números saltaban: 2, 5, 6). */}
                        {editing ? (
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#C8A96B] text-xs font-bold tabular-nums text-black lg:text-sm">
                            {p.ORDEN}
                          </div>
                        ) : null}

                        <div className="min-w-0 flex-1">
                          {editing ? (
                            <>
                              <AutoTextarea
                                value={p.PRINCIPIO}
                                aria-label={`Principio ${p.ORDEN} de ${apartado}`}
                                onChange={(e) =>
                                  setData((prev) =>
                                    prev.map((item) =>
                                      item.ID === p.ID
                                        ? { ...item, PRINCIPIO: e.target.value }
                                        : item,
                                    ),
                                  )
                                }
                              />
                              <AvisoLargo texto={p.PRINCIPIO} />
                            </>
                          ) : (
                            <>
                              {/* Además del color, un icono y una palabra (30/10/2026):
                                  el borde dorado solo no se distingue en modo día. */}
                              {/* 17/12/2026 (estilo visual común; marketing): la tarjeta anidada con
                                  candado se aplana; lo innegociable es una `Pastilla` oro. */}
                              {esClave(p.PRINCIPIO) && (
                                <p className="mb-1.5">
                                  <Pastilla color={ORO_CP} titulo="Principio innegociable del modelo (CLAVE en la hoja)">
                                    <Lock className="mr-0.5 inline h-3 w-3 align-[-2px]" aria-hidden />
                                    innegociable
                                  </Pastilla>
                                </p>
                              )}
                              <FichaPrincipio
                                p={p}
                                query={query}
                                enlaceCampo={esClave(p.PRINCIPIO) && !tieneDetalle(p) && typeof cifrasModelo !== "string" && !tieneCifra(p)}
                              />
                            </>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
                {otros.length > 0 && (
                  /* 17/11/2026 (marketing y guionista): sin dato no compiten con las
                     cifras y se pliegan en una línea que dice cuántos son. Los
                     innegociables ya no bajan aquí (20/11, ronda 6): van arriba. */
                  <section aria-label="Otros principios del bloque" className="mt-5 space-y-2">
                    {/* 14/12/2026 (marketing, 2.ª vuelta): a la vista, sin plegar, en
                        tarjetas compactas; cada una lleva a verlo dibujado en el campo. */}
                    {/* 14/12/2026 (marketing, 3.ª vuelta): dice por qué no llevan gráfico.
                        17/12/2026 (estilo visual común): el porqué, al ⓘ. */}
                    <h2 className="flex flex-wrap items-center gap-x-2 font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">
                      {/* 27/12/2026 (marketing): no se nombra lo que falta; el porqué, al ⓘ. */}
                      {otros.length === 1 ? "Otro principio del bloque" : `Otros ${otros.length} principios del bloque`}
                      <InfoTip etiqueta="Por qué no llevan cifra">
                        Wyscout no los mide: se trabajan en el campo y en vídeo. Cada uno lleva a verlo dibujado en Identidad en el campo.
                      </InfoTip>
                    </h2>
                    <ul className="grid gap-2 sm:grid-cols-2">
                      {otros.map((p) => (
                        <li
                          key={p.ID}
                          id={`principio-${p.ID}`}
                          className={cn(
                            "flex min-w-0 scroll-mt-24 flex-wrap items-center gap-2 rounded-xl border bg-white/[0.02] px-3 py-2.5",
                            esClave(p.PRINCIPIO) ? "border-[#C8A96B]/40" : "border-white/10",
                          )}
                        >
                          <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-[#C8A96B]/60" />
                          <span className="min-w-0 flex-1 break-words text-sm text-white/85">
                            {quitaClave(p.PRINCIPIO).replace(/\.$/, "")}
                          </span>
                          {esClave(p.PRINCIPIO) && <Pastilla color={ORO_CP}>innegociable</Pastilla>}
                          {/* 17/12/2026 (estilo visual común; fútbol): una `Pastilla` gris «en el campo» que lleva a verlo dibujado. */}
                          <Link
                            href={medidaDe(p) ? `/identidad-campo#${medidaDe(p)!.ancla}` : "/identidad-campo"}
                            className={cn("shrink-0 rounded-full hover:opacity-80", focusRing)}
                            title="Verlo dibujado en Identidad en el campo"
                          >
                            <Pastilla color={ESTADO.neutro}>en el campo →</Pastilla>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                </>
              )}
            </div>

            {/* Apartado anterior / siguiente. 30/10/2026: «Siguiente» es el
                botón principal y dice adónde lleva. */}
            {!loading && !error && ruta.length > 1 && (
              <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/10 pt-4">
                <button
                  type="button"
                  onClick={() => saltar(-1)}
                  disabled={rutaIndex <= 0}
                  className={cn(
                    "inline-flex min-w-0 items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-left text-sm text-gray-300 transition-colors hover:bg-white/[0.06] hover:text-white disabled:invisible",
                    focusRing,
                  )}
                >
                  <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden />

                  <span className="min-w-0">
                    <span className="block text-xs text-gray-400">
                      {ruta[rutaIndex - 1]?.bloque}
                    </span>
                    {!sinRotuloApartado(rutaIndex - 1) && (
                      <span className="block truncate">
                        {ruta[rutaIndex - 1]?.apartado}
                      </span>
                    )}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => saltar(1)}
                  disabled={rutaIndex < 0 || rutaIndex >= ruta.length - 1}
                  className={cn(
                    "inline-flex min-w-0 items-center gap-2 rounded-xl bg-[#C8A96B] px-4 py-2.5 text-right text-sm font-semibold text-black transition-colors hover:bg-[#d6ba80] disabled:invisible",
                    focusRing,
                  )}
                >
                  <span className="min-w-0">
                    <span className="block text-xs font-medium text-black/70">
                      {ruta[rutaIndex + 1]?.bloque === bloque
                        ? "Siguiente apartado"
                        : "Siguiente bloque"}
                    </span>
                    <span className="block break-words">
                      {ruta[rutaIndex + 1]?.bloque}
                    </span>
                    {!sinRotuloApartado(rutaIndex + 1) && (
                      <span className="block truncate text-xs font-medium text-black/70">
                        {ruta[rutaIndex + 1]?.apartado}
                      </span>
                    )}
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

/*
|--------------------------------------------------------------------------
| UN PRINCIPIO (30/10/2026)
|--------------------------------------------------------------------------
|
| Si la hoja trae definición, qué se ve, criterio o clip, el principio se
| despliega y enseña sólo eso. Sin nada de eso es una línea sin flecha: no se
| promete un desplegable vacío.
*/
/**
 * 07/11/2026: con qué se mide el principio en el partido (lib/identidad/campo.ts)
 * y el salto a su fila en /identidad-campo. Null si no tiene indicador.
 */
const medidaDe = (p: Principio) =>
  medidaDelPrincipio(p.FASE ?? "", p.BLOQUE ?? "", p.PRINCIPIO ?? "");

/*
| 08/11/2026: la cifra de cada principio medible (último partido, temporada y
| mediana de la categoría), del mismo cálculo que /identidad-campo. Se pide una
| vez para toda la pantalla; si la lectura falla, se enseña sólo con qué se
| mide; si llega y el principio no tiene dato, la línea no sale.
*/
type EstadoCifras = "cargando" | "error" | Map<string, CifraDelPrincipio[]>;

/*
| 14/12/2026 (marketing, 2.ª vuelta): el veredicto de una cifra con la misma
| regla que su gráfico (mayoría de partidos del lado bueno de la mediana; «a
| vigilar» si los 3 últimos no aguantan), para contar «N de M se sostienen»
| en la cabecera y en el menú de bloques.
*/
function veredictoDe(c: CifraDelPrincipio): "sostiene" | "vigilar" | "entrenar" {
  const serie = c.serie?.length ? c.serie : [{ valor: c.ultimo.valor }];
  const buenos = serie.filter((x) => ladoBueno(c, x.valor)).length;
  const mayoria = buenos * 2 >= serie.length;
  const ultimos3 = serie.slice(-3);
  const vigilar = mayoria && ultimos3.length === 3 && ultimos3.filter((x) => ladoBueno(c, x.valor)).length <= 1;

  return vigilar ? "vigilar" : mayoria ? "sostiene" : "entrenar";
}

/** De unos principios, cuántos tienen cifra y cuántos se sostienen (por su primera cifra). Null sin cifras. */
function cuentaSostenidos(ps: Principio[], cifras: EstadoCifras): { medidos: number; sostienen: number } | null {
  if (typeof cifras === "string") return null;
  let medidos = 0;
  let sostienen = 0;
  for (const p of ps) {
    const m = medidaDe(p);
    const c = m ? cifras.get(m.ancla)?.[0] : undefined;
    if (!c) continue;
    medidos += 1;
    if (veredictoDe(c) === "sostiene") sostienen += 1;
  }

  return medidos ? { medidos, sostienen } : null;
}

let promesaCifras: Promise<Map<string, CifraDelPrincipio[]>> | null = null;
/* 14/12/2026 (marketing, 3.ª vuelta): los jugadores de la misma lectura, para «Quién más pesa». */
let jugadoresDelModelo: FilaJugador[] = [];

/* 10/11/2026: con el calendario, para decir la jornada de verdad del último
   partido (como /identidad-campo) y no el número de partidos jugados. */
const pideCifras = () =>
  (promesaCifras ??= Promise.all([
    traeJson<{ ok: boolean; partidos?: FilaPartido[]; jugadores?: FilaJugador[] }>("/api/data-analisis"),
    cargaCalendario().catch(() => []),
  ]).then(([r, calendario]) => {
    if (!r.ok || !r.partidos) throw new Error("Sin partidos");
    jugadoresDelModelo = r.jugadores ?? [];
    return cifrasDelModelo(r.partidos, calendario);
  }));

function useCifras(): EstadoCifras {
  const [estado, setEstado] = useState<EstadoCifras>("cargando");

  useEffect(() => {
    let vivo = true;

    pideCifras().then(
      (m) => vivo && setEstado(m),
      () => {
        promesaCifras = null;
        if (vivo) setEstado("error");
      },
    );

    return () => {
      vivo = false;
    };
  }, []);

  return estado;
}

/** «Duelos ofensivos ganados %» → «% de duelos ofensivos ganados». */
const enEspanol = (nombre: string) => {
  const m = nombre.match(/^(.*?)\s*%\s*(\(.*\))?$/);

  return m ? `% de ${m[1].charAt(0).toLowerCase()}${m[1].slice(1)}${m[2] ? ` ${m[2]}` : ""}` : nombre;
};

/*
| 16/11/2026: cada medida es un gráfico con su conclusión en el título: una
| barra por partido de la temporada, la raya de la mediana del grupo y el
| último partido destacado. Barra en oro si quedó del lado bueno de la
| mediana; apagada si no. Debajo, la cifra del último partido con su base y
| los dos enlaces que la completan (partido a partido y el análisis del
| partido). Antes era una línea de texto larga.
*/
const ladoBueno = (c: CifraDelPrincipio, v: number) => (c.mejorAlto ? v >= c.mediana : v <= c.mediana);

/*
| 17/11/2026 (fútbol y guionista): la distancia a la mediana se resta con las
| cifras ya redondeadas que se leen (15,4 y 16,1 dan 0,7), y en una métrica
| que ya es un % son puntos, no un porcentaje.
*/
const redondea = (v: number, c: CifraDelPrincipio) =>
  c.unidad === "entero" ? Math.round(v) : Number(v.toFixed(Math.abs(v) >= 1 || c.unidad !== "decimal" ? 1 : 2));
const distancia = (v: number, c: CifraDelPrincipio) => {
  const d = Math.abs(redondea(v, c) - redondea(c.mediana, c));

  if (c.unidad === "porcentaje") {
    const t = d.toFixed(1).replace(".", ",");

    return `${t} ${t === "1,0" ? "punto" : "puntos"}`;
  }

  return formatea(d, c.unidad);
};

/*
| 17/11/2026 (marketing): a qué puesto de Identidad posicional lleva cada
| métrica de equipo cuando toca entrenarla («¿Quién lo ejecuta mejor?»).
*/
const PUESTO_DE_LA_METRICA: [RegExp, string][] = [
  [/a[eé]re/i, "central"],
  [/intercep|recuper|defensiv/i, "central"],
  [/centro/i, "lateral"],
  [/regate|duelos? (de )?ataque|ofensiv|atacante/i, "extremo"],
  [/remate|tiro|xg|[aá]rea|profundidad/i, "delantero"],
  [/pase|progres|conducc|carrera/i, "medio"],
];
const puestoDeLaMetrica = (c: CifraDelPrincipio) =>
  PUESTO_DE_LA_METRICA.find(([re]) => re.test(enEspanol(c.nombre)))?.[1] ?? null;

const nombreCorto = (c: CifraDelPrincipio) => enEspanol(c.nombre).replace(/\s*\(.*\)$/, "");

/*
| 17/11/2026 (fútbol y marketing): cada barra se toca. Las de debajo de la
| mediana en ámbar (no gris), y la elegida dice su cifra y lleva al análisis
| de ese partido y a los goles del rival en vídeo. Sin tocar, la elegida es
| la del último partido, con su base («82 de 534»).
*/
/*
| 17/12/2026 (estilo visual común; los tres jueces, /game-model era la peor
| pantalla de la app, 5,5): cada cifra es un bloque del kit. Titular en
| versalitas mono oro + ⓘ (más es mejor, raya, media, leyenda oro/ámbar y
| «toca una barra» salen del flujo) + `Pastilla` de estado (antes texto ámbar o
| verde sobre claro) + «Ir a ▾» con los siete enlaces que eran texto suelto +
| UNA frase con la cifra + `Heroe` del partido elegido con su `Delta` frente a
| la mediana, al lado del gráfico de barras (que sigue siendo tocable).
*/
const ESTADO_CIFRA = {
  sostiene: { color: ESTADO.bien, texto: "se sostiene" },
  vigilar: { color: ESTADO.medio, texto: "a vigilar" },
  entrenar: { color: ESTADO.alto, texto: "toca entrenarlo" },
} as const;

/** Una fila del menú «Ir a ▾». */
function IrA({ href, cierra, children }: { href: string; cierra: () => void; children: ReactNode }) {
  return (
    <Link
      href={href}
      role="menuitem"
      onClick={cierra}
      className={cn("block rounded-lg px-2.5 py-2 text-[13px] text-white/85 transition-colors hover:bg-white/[0.06] hover:text-white", focusRing)}
    >
      {children}
    </Link>
  );
}

function GraficoCifra({ c, principio, ancla }: { c: CifraDelPrincipio; principio: string; ancla?: string }) {
  /* 13/12/2026: «Qué entrenamos», sólo con el interruptor de Ajustes encendido. */
  const verEntrenar = useTextosEntrenar();
  const pesa = useQuienPesa(c);
  const serie = c.serie?.length
    ? c.serie
    : [{ valor: c.ultimo.valor, rival: c.ultimo.rival, fecha: c.ultimo.fecha, jornada: c.ultimo.jornada }];
  const [elegida, setElegida] = useState(serie.length - 1);
  const buenos = serie.filter((x) => ladoBueno(c, x.valor)).length;
  const tope = Math.max(c.mediana, ...serie.map((x) => x.valor)) * 1.12 || 1;
  const alto = (v: number) => `${Math.max(3, (v / tope) * 100)}%`;
  const mayoria = buenos * 2 >= serie.length;
  const x = serie[Math.min(elegida, serie.length - 1)];
  const esUltimo = elegida >= serie.length - 1;
  const baseX = ("base" in x ? x.base : null) ?? (esUltimo ? c.ultimo.base : null);
  const igual = formatea(x.valor, c.unidad) === formatea(c.mediana, c.unidad);
  const bien = ladoBueno(c, x.valor);
  /* 20/11/2026 (marketing, ronda 5): la tendencia de los 3 últimos al lado del
     veredicto, para que «0 de 12» no choque con «a 0,9 puntos de la mediana». */
  const ultimos3 = serie.slice(-3);
  const buenos3 = ultimos3.filter((s) => ladoBueno(c, s.valor)).length;
  /* 14/12/2026 (fútbol): la serie entera aguanta pero los 3 últimos no (0 o 1
     de 3): no se lee «se sostiene» sino «a vigilar». */
  const vigilar = mayoria && ultimos3.length === 3 && buenos3 <= 1;
  const estado = ESTADO_CIFRA[vigilar ? "vigilar" : mayoria ? "sostiene" : "entrenar"];
  /* La mediana se rotula en el lado contrario a la barra elegida: tapaba su cifra. */
  const rotuloIzq = elegida >= serie.length * (2 / 3);
  const hrefQuien = `/identidad-posicional?vista=quien${puestoDeLaMetrica(c) ? `&puesto=${puestoDeLaMetrica(c)}` : ""}`;
  const partidoX = x.jornada ? `J${x.jornada}` : `${elegida + 1}.º partido`;
  const fechaX = x.fecha ? `${x.fecha.slice(8, 10)}/${x.fecha.slice(5, 7)}` : "";
  const frente = igual
    ? "en la mediana"
    : bien
      ? `${distancia(x.valor, c)} ${c.mejorAlto ? "por encima de" : "por debajo de"} la mediana`
      : `a ${distancia(x.valor, c)} de la mediana`;
  /* El cambio frente a la mediana: en puntos si la cifra ya es un %; si no, en %. Verde/naranja: aquí más (o menos) sí es mejor. */
  const sentido = c.mejorAlto ? "mas" : "menos";
  const delta =
    c.unidad === "porcentaje" ? (
      <Delta puntos={redondea(x.valor, c) - redondea(c.mediana, c)} sentido={sentido} sufijo=" vs mediana" decimales={1} />
    ) : c.mediana ? (
      <Delta pct={(x.valor / c.mediana - 1) * 100} sentido={sentido} sufijo=" vs mediana" />
    ) : null;

  return (
    <figure className="min-w-0">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <figcaption className="min-w-0 font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">{nombreCorto(c)}</figcaption>
        <InfoTip etiqueta={`Cómo se lee: ${nombreCorto(c)}`}>
          <span className="block">
            {c.mejorAlto ? "Más es mejor" : "Menos es mejor"}. Raya azul: mediana de los {c.equipos} equipos del grupo ({formatea(c.mediana, c.unidad)}). Nuestra media:{" "}
            {formatea(c.temporada, c.unidad)} en {c.partidos} partidos.
          </span>
          <span className="mt-1.5 block">Barra en oro: del lado bueno de la mediana; en ámbar claro, del lado malo. Toca una barra para ver su partido.</span>
          <span className="mt-1.5 block">«Se sostiene»: la mayoría de los partidos del lado bueno. «A vigilar»: se sostiene, pero sólo 0 o 1 de los 3 últimos aguantan.</span>
        </InfoTip>
        <Pastilla color={estado.color}>{estado.texto}</Pastilla>
        {/* Los siete enlaces que eran texto suelto bajo el gráfico (análisis, rival, partido a partido, quién lo ejecuta, 3 × seguimiento). */}
        <div className="ml-auto">
          <Desplegable
            etiqueta={`Ir a: ${nombreCorto(c)}`}
            boton={
              <>
                Ir a <ChevronDown className="h-3.5 w-3.5" aria-hidden />
              </>
            }
          >
            {(cierra) => (
              <div className="flex flex-col">
                <IrA href={urlPostDelPartido(x.fecha, x.rival)} cierra={cierra}>
                  Análisis del partido {x.jornada ? `J${x.jornada} ` : ""}ante {x.rival}
                </IrA>
                {/* 20/11/2026 (fútbol y guionista, ronda 5): sin «Goles del rival en vídeo». */}
                <IrA href={`/rivals?equipo=${encodeURIComponent(x.rival)}`} cierra={cierra}>
                  Ficha de {x.rival}
                </IrA>
                {ancla && (
                  <IrA href={`/identidad-campo#${ancla}`} cierra={cierra}>
                    Partido a partido (Identidad en el campo)
                  </IrA>
                )}
                {/* 14/12/2026 (marketing, 2.ª vuelta): de la cifra a los jugadores que más la ejecutan. */}
                <IrA href={hrefQuien} cierra={cierra}>
                  Quién lo ejecuta mejor
                </IrA>
                {pesa?.top.map((j) => (
                  <IrA key={j.nombre} href={hrefJugador("seguimiento", { nombre: j.nombre })} cierra={cierra}>
                    Seguimiento de {j.corto}
                  </IrA>
                ))}
              </div>
            )}
          </Desplegable>
        </div>
      </div>

      {/* 27/12/2026 (guionista): el titular es la conclusión, por veredicto; la cuenta, detrás. */}
      {vigilar ? (
        <p className="mt-1.5 text-base font-semibold leading-snug text-white sm:text-lg">
          Lo teníamos y se nos cae: <span className="font-mono tabular-nums">{buenos3} de los 3</span> últimos
          <span className="block text-sm font-normal text-white/60">
            <span className="font-mono tabular-nums">
              {buenos} de {serie.length}
            </span>{" "}
            partidos del lado bueno de la mediana
          </span>
        </p>
      ) : (
        <p className="mt-1.5 text-base font-semibold leading-snug text-white sm:text-lg">
          {mayoria ? "Lo sostenemos" : "No nos sale"}:{" "}
          <span className="font-mono tabular-nums">
            {buenos} de {serie.length}
          </span>{" "}
          partidos del lado bueno de la mediana
          {/* 27/11/2026 (guionista, ronda 9): «últimos 3», aparte de la frase. */}
          {ultimos3.length === 3 && (
            <span className="font-normal text-white/55">
              {" · "}
              <span className="font-mono tabular-nums">{buenos3} de 3</span> últimos
            </span>
          )}
        </p>
      )}

      <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-[minmax(0,210px)_minmax(0,1fr)] sm:items-end">
        <Heroe
          etiqueta={`${partidoX} · ${x.rival}`}
          valor={formatea(x.valor, c.unidad)}
          delta={
            /* 27/12/2026 (fútbol, marketing y guionista): la base de cada partido, no sólo del último;
               el pie «a 7,3 puntos de la mediana» repetía la chapa y pasa al title. */
            <span className="inline-flex flex-wrap items-center gap-1.5" title={`${partidoX}${fechaX ? `, ${fechaX}` : ""} · ${frente}`}>
              {delta}
              {baseX && (
                <span className="font-mono text-[11px] tabular-nums text-white/55">
                  {baseX.de} de {baseX.total}
                </span>
              )}
            </span>
          }
        />

        <div className="min-w-0">
          {/* 20/11/2026 (jueces): la mediana rotulada sobre su raya y la cifra encima de la barra elegida; el eje empieza en 0. */}
          <div className="relative mt-6 h-24 border-b border-white/15">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 z-10 h-0.5 translate-y-1/2 bg-sky-400"
              style={{ bottom: alto(c.mediana) }}
            />
            <span
              aria-hidden
              className={cn(
                "pointer-events-none absolute z-10 -translate-y-1 rounded px-1 font-mono text-[11px] font-semibold tabular-nums text-white/80",
                rotuloIzq ? "left-0" : "right-0",
              )}
              style={{ bottom: alto(c.mediana), background: "color-mix(in srgb, var(--background) 85%, transparent)" }}
            >
              mediana {formatea(c.mediana, c.unidad)}
            </span>
            <div className="flex h-full items-end gap-[3px] sm:gap-1" role="group" aria-label={`${nombreCorto(c)} partido a partido`}>
              {serie.map((p, i) => {
                const ok = ladoBueno(c, p.valor);
                const activa = i === elegida;

                return (
                  <button
                    key={`${p.fecha}-${i}`}
                    type="button"
                    onClick={() => setElegida(i)}
                    aria-pressed={activa}
                    aria-label={`${p.jornada ? `J${p.jornada} · ` : ""}${p.rival}: ${formatea(p.valor, c.unidad)}`}
                    title={`${p.jornada ? `J${p.jornada} · ` : ""}${p.rival}: ${formatea(p.valor, c.unidad)}`}
                    className={cn(
                      /* 01/12/2026 (S23): `tactil-libre`; la regla táctil de 36 px de ancho mínimo por botón sacaba las 13 barras de la tarjeta. */
                      "tactil-libre relative min-w-0 flex-1 rounded-t-sm transition-opacity hover:opacity-80",
                      ok ? "bg-[#C8A96B]" : "bg-amber-500/45",
                      activa && "outline outline-2 outline-offset-1 outline-sky-400",
                    )}
                    style={{ height: alto(p.valor) }}
                  >
                    {/* 10/12/2026 (marketing): la cifra de la barra elegida, en su chapa por encima de la raya. */}
                    {activa ? (
                      <span
                        className={cn(
                          "pointer-events-none absolute -top-5 z-20 whitespace-nowrap rounded px-1 font-mono text-[11px] font-semibold tabular-nums text-white",
                          i >= serie.length - 2 ? "right-0" : i <= 1 ? "left-0" : "left-1/2 -translate-x-1/2",
                        )}
                        style={{ background: "color-mix(in srgb, var(--background) 85%, transparent)" }}
                      >
                        {formatea(p.valor, c.unidad)}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="mt-1 flex gap-[3px] font-mono text-[10px] tabular-nums text-white/50 sm:gap-1" aria-hidden>
            {serie.map((p, i) => (
              /* 20/11/2026 (jueces): a 390 px salían «J…»; en estrecho, sólo el número y una de cada dos (la última siempre). */
              <span
                key={`${p.fecha}-e-${i}`}
                className={cn(
                  "min-w-0 flex-1 overflow-visible whitespace-nowrap text-center",
                  i === elegida && "font-semibold text-white",
                  serie.length > 8 && i !== serie.length - 1 && i !== elegida && (serie.length - 1 - i) % 2 === 1 && "max-sm:invisible",
                )}
              >
                {p.jornada ? (
                  <>
                    <span className="sm:hidden">{p.jornada}</span>
                    <span className="max-sm:hidden">J{p.jornada}</span>
                  </>
                ) : (
                  i + 1
                )}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* La frase entera del partido elegido, para el lector de pantalla (a la vista va en el Héroe). */}
      <p className="sr-only" aria-live="polite">
        {formatea(x.valor, c.unidad)}
        {baseX ? ` (${baseX.de} de ${baseX.total})` : ""} ante {x.rival} ({partidoX}
        {fechaX ? `, ${fechaX}` : ""}) · {frente}
      </p>

      {pesa && <QuienPesa columna={pesa.columna} top={pesa.top} />}

      {/* 17/11/2026 (fútbol y marketing): si toca entrenarlo, qué tarea, qué se cuenta y el objetivo. */}
      {(!mayoria || vigilar) && verEntrenar && (
        <div className="mt-3 rounded-lg border-l-2 border-amber-500/70 bg-amber-500/[0.06] px-3 py-2 text-[13px] leading-relaxed text-white/85">
          <span className="font-semibold text-white">Qué entrenamos:</span> tarea de «{principio}»; contar{" "}
          {c.ultimo.base ? `${nombreCorto(c).replace(/^% de /, "")} sobre el total (como ${c.ultimo.base.de} de ${c.ultimo.base.total} ante ${c.ultimo.rival})` : nombreCorto(c).toLowerCase()}; objetivo de partido{" "}
          {c.mejorAlto ? "llegar a" : "bajar de"} <b className="font-mono text-white">{formatea(c.mediana, c.unidad)}</b>, la mediana de los {c.equipos} equipos del grupo.{" "}
          <Link href="/microcycles" className="font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] hover:underline">
            Al microciclo de la semana →
          </Link>{" "}
          <Link href={hrefQuien} className="font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] hover:underline">
            Jugadores que lo ejecutan mejor →
          </Link>
        </div>
      )}
      {/* 20/11/2026 (fútbol, ronda 5): lo que se sostiene también acaba en el plan, como refuerzo. */}
      {mayoria && !vigilar && verEntrenar && (
        <p className="mt-3 rounded-lg border-l-2 border-emerald-500/60 bg-emerald-500/[0.05] px-3 py-2 text-[13px] leading-relaxed text-white/85">
          <span className="font-semibold text-white">Refuerzo:</span> mantener «{principio}» en las tareas de la semana; listón,{" "}
          {c.mejorAlto ? "no bajar de" : "no pasar de"} <b className="font-mono text-white">{formatea(c.mediana, c.unidad)}</b>.{" "}
          <Link href="/microcycles" className="font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] hover:underline">
            Al microciclo de la semana →
          </Link>{" "}
          {/* 05/12/2026 (marketing): también en lo que se sostiene, quién lo ejecuta mejor. */}
          <Link href={hrefQuien} className="font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] hover:underline">
            Jugadores que lo ejecutan mejor →
          </Link>
        </p>
      )}
    </figure>
  );
}

/*
| 14/12/2026 (marketing, 3.ª vuelta): bajo cada cifra de equipo, los tres
| jugadores de la plantilla que más pesan en ella: la misma métrica, pero por
| jugador (Wyscout, liga, 450′ o más). Sólo sale con métrica de jugador que
| case y sólo con nombres de la plantilla; si no, no se nombra.
| 17/12/2026 (estilo visual común; fútbol): fichas con el nombre a su ficha y
| la cifra a un decimal con su base («≈ N en M′»); el seguimiento, en «Ir a ▾».
*/
const COLUMNA_JUGADOR: [RegExp, string][] = [
  [/duelos? (ofensiv|atacante)/i, "Duelos atacantes ganados, %"],
  [/duelos? defensiv/i, "Duelos defensivos ganados, %"],
  [/a[eé]re/i, "Duelos aéreos ganados, %"],
  [/progresiv/i, "Pases progresivos/90"],
  [/toques.*[aá]rea/i, "Toques en el área de penalti/90"],
  [/recuperac|intercep/i, "Interceptaciones/90"],
];

/* 27/12/2026 (fútbol, marketing y guionista): de cuántos intentos sale cada %:
   el volumen por 90′ de la misma acción × minutos / 90. Menos de 15, tendencia. */
const VOLUMEN_DE: Record<string, string> = {
  "Duelos atacantes ganados, %": "Duelos atacantes/90",
  "Duelos defensivos ganados, %": "Duelos defensivos/90",
  "Duelos aéreos ganados, %": "Duelos aéreos en los 90",
};
const MINIMO_INTENTOS = 15;

type Pesa = { nombre: string; corto: string; valor: number; minutos: number; intentos?: number };
const esTendenciaPesa = (j: Pesa) => j.intentos !== undefined && j.intentos < MINIMO_INTENTOS;

function useQuienPesa(c: CifraDelPrincipio): { columna: string; top: Pesa[] } | null {
  const { players } = usePlayers();
  const columna = COLUMNA_JUGADOR.find(([re]) => re.test(c.nombre))?.[1];

  if (!columna || !c.mejorAlto || !jugadoresDelModelo.length) return null;

  const plantilla = players.filter((j) => j.esCastilla);
  const top = universoDe(jugadoresDelModelo, "liga")
    .filter((j) => esNuestro(j) && j.minutos >= MINUTOS_CONTENIDO && puestoDe(j.posicion) !== "POR")
    .flatMap((j) => {
      const v = valorDe(j, columna);
      const vol = VOLUMEN_DE[columna] ? valorDe(j, VOLUMEN_DE[columna]) : null;
      const intentos = vol !== null && Number.isFinite(vol) ? Math.round(((vol as number) * j.minutos) / 90) : undefined;
      const suyo = plantilla.find((q) => mismaPersona(j.jugador, q.nombre ?? "") || (q.apodo ? mismaPersona(j.jugador, q.apodo) : false));

      return v !== null && Number.isFinite(v) && suyo
        ? [{ nombre: suyo.nombre ?? "", corto: suyo.apodo || suyo.nombre || "", valor: v as number, minutos: j.minutos, intentos }]
        : [];
    })
    /* Los de tendencia, detrás: fuera del trío mientras haya firmes. */
    .sort((a, b) => Number(esTendenciaPesa(a)) - Number(esTendenciaPesa(b)) || b.valor - a.valor)
    .slice(0, 3);

  return top.length ? { columna, top } : null;
}

function QuienPesa({ columna, top }: { columna: string; top: Pesa[] }) {
  const pct = columna.includes("%");
  const coma = (v: number) => v.toFixed(1).replace(".", ",");
  const miles = (v: number) => Math.round(v).toLocaleString("es-ES");

  return (
    <div className="mt-4">
      {/* 27/12/2026 (fútbol): en los % se ordena por acierto, no por volumen: el rótulo lo dice. */}
      <p className="flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">
        {pct ? "Mejor porcentaje" : "Quién más lo hace"}
        <InfoTip etiqueta={`Cómo se lee: ${pct ? "mejor porcentaje" : "quién más lo hace"}`}>
          {columna.replace(/\/90$/, " por 90′").replace(/, %$/, " (%)")} · Wyscout, liga, {MINUTOS_CONTENIDO}′ o más. Los tres de la plantilla con la cifra más alta; el nombre lleva a su
          ficha y su seguimiento está en «Ir a ▾».
          {pct && VOLUMEN_DE[columna]
            ? ` Base: «≈ ganados de intentos», con los intentos sacados de «${VOLUMEN_DE[columna]}» × minutos / 90. Con menos de ${MINIMO_INTENTOS} intentos es tendencia y va detrás.`
            : ""}
        </InfoTip>
      </p>
      <ul className="mt-1.5 grid grid-cols-1 gap-2 min-[420px]:grid-cols-3">
        {top.map((j) => (
          <li key={j.nombre} className="min-w-0 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
            <Link href={hrefJugador("ficha", { nombre: j.nombre })} className="block truncate text-sm font-semibold text-white hover:underline">
              {j.corto}
            </Link>
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-base font-bold tabular-nums text-white">{pct ? `${coma(j.valor)} %` : `${coma(j.valor)}/90′`}</span>
              {pct && esTendenciaPesa(j) && <Pastilla color={ESTADO.neutro}>tendencia</Pastilla>}
            </span>
            <span className="block font-mono text-[10px] tabular-nums text-white/50">
              {pct
                ? j.intentos !== undefined
                  ? `≈ ${miles((j.valor * j.intentos) / 100)} de ${miles(j.intentos)} · ${miles(j.minutos)}′`
                  : `en ${miles(j.minutos)}′`
                : `≈ ${miles((j.valor * j.minutos) / 90)} en ${miles(j.minutos)}′`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MedidaPrincipio({ p }: { p: Principio }) {
  const m = medidaDe(p);
  const cifras = useCifras();

  if (!m) return null;

  /* 20/11/2026 (jueces, ronda 6): mientras llegan las cifras, un esqueleto con
     la altura del gráfico (antes la tarjeta se quedaba con el título solo). */
  if (cifras === "cargando") {
    return (
      <div role="status" aria-label="Cargando la cifra del principio" className="mt-3">
        <div className="h-4 w-2/3 animate-pulse rounded bg-white/[0.08]" />
        <div className="mt-2 h-3 w-5/6 animate-pulse rounded bg-white/[0.05]" />
        <div className="mt-6 flex h-24 items-end gap-[3px] border-b border-white/15 sm:gap-1" aria-hidden>
          {[55, 70, 40, 80, 60, 45, 75, 65, 50, 85].map((h, i) => (
            <div key={i} className="flex-1 animate-pulse rounded-t-sm bg-white/[0.07]" style={{ height: `${h}%` }} />
          ))}
        </div>
        <div className="mt-3 h-3 w-1/2 animate-pulse rounded bg-white/[0.05]" />
      </div>
    );
  }

  const suyas = cifras === "error" ? null : cifras.get(m.ancla);

  /* 16/11/2026: lo que no tiene medida no se nombra (antes decía «Wyscout no
     trae una medida para este principio»). */
  if (cifras !== "error" && !suyas?.length) return null;

  /* 17/12/2026 (estilo visual común; marketing): sin tarjeta dentro de tarjeta. Los
     enlaces «Partido a partido» y «Quién lo ejecuta mejor» van en el «Ir a ▾» de cada cifra. */
  if (suyas) {
    return (
      <div className="mt-3 space-y-6">
        {suyas.map((c) => (
          <GraficoCifra key={c.nombre} c={c} ancla={m.ancla} principio={quitaClave(p.PRINCIPIO).replace(/[.\s]+$/, "")} />
        ))}
      </div>
    );
  }

  return (
    <div className="mt-3">
      <p className="text-[13px] text-white/80">
        <span className="font-semibold text-white">Se mide con:</span> {m.metricas.map(enEspanol).join(" · ")}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Link
          href={`/identidad-campo#${m.ancla}`}
          className={cn(
            "inline-flex items-center rounded-lg border border-[#C8A96B]/40 px-2.5 py-1 text-xs font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] transition-colors hover:bg-[#C8A96B]/10",
            focusRing,
          )}
        >
          Partido a partido →
        </Link>
      </div>
    </div>
  );
}

function FichaPrincipio({ p, query, enlaceCampo = false }: { p: Principio; query: string; enlaceCampo?: boolean }) {
  const titulo = (
    <Highlight text={quitaClave(p.PRINCIPIO).replace(/\.$/, "")} query={query} />
  );

  if (!tieneDetalle(p)) {
    return (
      <>
        {/* 20/11/2026 (jueces): el principio es el titular de la tarjeta y pesa más que la etiqueta «Innegociable». */}
        <p className="whitespace-pre-wrap break-words text-base font-semibold leading-snug text-white lg:text-lg">
          {titulo}
        </p>
        {/* 14/12/2026 (fútbol y marketing): el innegociable sin texto ni cifra
            («Amenazar la profundidad») quedaba como una tarjeta vacía; lleva a
            verlo en el campo, que es donde está dibujado. */}
        {enlaceCampo && (
          <Link
            href="/identidad-campo"
            className="mt-2 inline-flex items-center gap-1 rounded-lg border border-[#C8A96B]/40 px-2.5 py-1 text-xs font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] transition-colors hover:bg-[#C8A96B]/10"
          >
            Ver en el campo →
          </Link>
        )}
        <MedidaPrincipio p={p} />
      </>
    );
  }

  const d = detalle(p);

  /* 07/11/2026: lo innegociable con texto se lee abierto, sin un clic más. */
  return (
    <>
    <details className="group" open={esClave(p.PRINCIPIO) || undefined}>
      <summary className="flex cursor-pointer list-none items-start justify-between gap-3 text-base font-semibold leading-snug text-white lg:text-lg [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 break-words">{titulo}</span>
        <ChevronDown
          className="mt-0.5 h-4 w-4 shrink-0 text-[#C8A96B] transition-transform group-open:rotate-180"
          aria-hidden
        />
      </summary>

      <div className="mt-3 space-y-2 text-sm leading-relaxed text-gray-300">
        {d.definicion && <p className="whitespace-pre-wrap">{d.definicion}</p>}

        {d.queSeVe && (
          <p className="whitespace-pre-wrap">
            <span className="font-semibold text-white">Qué se ve: </span>
            {d.queSeVe}
          </p>
        )}

        {d.criterio && (
          <p className="whitespace-pre-wrap">
            <span className="font-semibold text-white">
              Criterio de éxito en la tarea:{" "}
            </span>
            {d.criterio}
          </p>
        )}

        {d.video && (
          <a
            href={d.video}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-[#C8A96B] hover:underline"
          >
            Ver clip →
          </a>
        )}
      </div>
    </details>
    <MedidaPrincipio p={p} />
    </>
  );
}
