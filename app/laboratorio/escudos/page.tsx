"use client";

import Link from "next/link";
import { BotonGolesEnVideo } from "@/components/rivals/BotonGolesEnVideo";
import { enlacesDelRival, useJornadasRivales } from "@/components/rivals/EnlacesDelRival";

/**
 * En obras · Escudos de la liga.
 *
 * Para qué sirve: bajarse los veinte escudos del grupo en un .pptx del que se
 * pueden sacar de uno en uno. Cada escudo es un objeto suelto de PowerPoint con
 * su PNG transparente dentro, así que se pincha, se copia y se pega en una
 * portada, en una convocatoria o en una pizarra sin recortar nada a mano.
 *
 * De dónde salen: de los escudos de BeSoccer que ya se bajan para el informe
 * del rival, así que se ponen al día solos con la jornada. Llegan en PNG de
 * 640×640 con canal alfa —el fondo ya viene quitado de origen— y aquí sólo se
 * les recorta el aire de los márgenes. El trabajo de verdad está en
 * `lib/laboratorio/escudos-liga.ts`.
 *
 * Está en obras porque la lista depende de que el documento del informe esté
 * bajado: si una jornada no se ha traído, puede faltar algún equipo. La
 * pantalla dice siempre cuántos ha encontrado.
 */

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Check, Copy, Download, RefreshCw, Search, X } from "lucide-react";

import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { AbpHeader } from "@/components/abp/ui";
/* 17/12/2026 (estilo visual común): Bloque, ⓘ, Pastilla y Segmentos del kit. */
import { Bloque, ESTADO, InfoTip, Pastilla, Segmentos } from "@/components/ui/kit";
import { descargaEnMarcha, descargas, encargaDescarga } from "@/lib/trabajos/descargas";
import {
  creaPptEscudos,
  nombreDelFichero,
  preparaEscudo,
  sinRepetidos,
  urlDeEscudo,
  type EscudoLiga,
  type EscudoListo,
} from "@/lib/laboratorio/escudos-liga";
import { nombreOficial } from "@/lib/equipos/nombres";
import { mismoEquipo } from "@/lib/abp/jornada";
import { nombreCorto as nombreCortoEquipo } from "@/lib/abp/informe-graficos";
import { aviso } from "@/lib/avisos";
import { useAhora } from "@/hooks/useQuinielaDoc";
import { hoyMadrid } from "@/lib/apuestas/modelo";
import { jornadaDeHoy, partidosDe } from "@/lib/quiniela/modelo";

type Estado = "cargando" | "listo" | "vacio" | "error";

/** La lista de la última visita en este aparato, para decir al entrar qué escudos han cambiado. */
const CLAVE_ULTIMA_LISTA = "escudos:ultima-lista";

/*
| 20/11/2026 (jueces, ronda 6): las iniciales del club para la tarjeta sin
| escudo. «Real Zaragoza» → RZ, «SD Huesca» → SH, «Villarreal B» → VB,
| «Torremolinos» → TO. Sin las partículas (de, del, la…).
*/
const PARTICULAS = new Set(["de", "del", "la", "las", "los", "el", "y", "d'"]);

function inicialesDe(equipo: string) {
  const palabras = equipo
    .replace(/[.,'’()]/g, " ")
    .split(/\s+/)
    .filter((p) => p && !PARTICULAS.has(p.toLowerCase()));

  if (palabras.length === 0) return "";
  if (palabras.length === 1) return palabras[0].slice(0, 2).toUpperCase();

  return palabras
    .slice(0, 3)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
}

/*
| COPIAR UN ESCUDO SUELTO (07/11/2026, marketing). La cabecera promete que se
| copia y se pega; ahora cada tarjeta lo hace sin pasar por el .pptx. Se pinta
| en un lienzo (mismo origen, por el proxy) y se copia en PNG con su
| transparencia. El ClipboardItem recibe la promesa para que Safari no pierda
| el gesto del clic mientras se dibuja.
*/
async function pngDelEscudo(url: string): Promise<Blob> {
  const img = new Image();

  img.crossOrigin = "anonymous";
  img.src = urlDeEscudo(url);
  await img.decode();

  const lienzo = document.createElement("canvas");

  lienzo.width = img.naturalWidth || 640;
  lienzo.height = img.naturalHeight || 640;
  lienzo.getContext("2d")?.drawImage(img, 0, 0, lienzo.width, lienzo.height);

  return new Promise((listo, falla) =>
    lienzo.toBlob((blob) => (blob ? listo(blob) : falla(new Error("No se ha podido preparar el PNG."))), "image/png"),
  );
}

async function copiaEscudo(url: string, equipo: string): Promise<"copiado" | "descargado" | "fallo"> {
  try {
    if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) throw new Error("sin portapapeles");

    await navigator.clipboard.write([new ClipboardItem({ "image/png": pngDelEscudo(url) })]);
    aviso.exito(`Copiado: ${equipo}`, "Pégalo donde haga falta: va en PNG transparente.");

    return "copiado";
  } catch {
    /* Sin permiso de portapapeles (o navegador viejo): se descarga el PNG. */
    try {
      const blob = await pngDelEscudo(url);
      const enlace = URL.createObjectURL(blob);
      const a = document.createElement("a");

      a.href = enlace;
      a.download = `${equipo}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(enlace), 5_000);
      aviso.info(`Escudo de ${equipo} descargado`, "Este navegador no deja copiar imágenes: va en PNG transparente.");

      return "descargado";
    } catch {
      aviso.error(`No se ha podido copiar el escudo de ${equipo}`);

      return "fallo";
    }
  }
}

const TITULO_PPT = "Escudos de la liga · .pptx";

/** Por dónde va la descarga en segundo plano con este título (null si no hay ninguna en marcha). */
function useTrabajoEnMarcha(titulo: string) {
  return useSyncExternalStore(
    descargas.suscribe,
    () => descargas.foto().trabajos.find((t) => t.titulo === titulo && (t.estado === "esperando" || t.estado === "en-marcha"))?.texto ?? null,
    () => null,
  );
}

/** Nuestro escudo va con borde oro para encontrarlo de un vistazo (08/11/2026). */
const esNuestro = (equipo: string) => /castilla/i.test(equipo);

/*
| UNA IMAGEN QUE NO LLEGA NO PUEDE DEJAR LA PANTALLA COLGADA (08/11/2026). La
| captura sin ventana se quedó una noche entera en la vista móvil: el botón de
| descarga espera a que lleguen TODAS las imágenes, y una petición al proxy que
| no contesta (o un `onLoad` que se dispara antes de hidratar y React no ve)
| dejaba la página «Preparando escudos…» para siempre. Ahora la lista tiene un
| tope de 20 s, cada imagen otro de 15 s (pasado, cuenta como «no llega» y el
| .pptx sale sin ella), al montar se mira si la imagen ya estaba completa, y el
| esqueleto de carga pinta 10 tarjetas animadas en vez de 40.
*/
const TOPE_LISTA_MS = 20_000;
const TOPE_IMAGEN_MS = 15_000;

/*
| ¿TRAE FONDO? (30/10/2026, expertos). En vez de pedir «revisa que ninguno
| traiga recuadro», se mira: si las cuatro esquinas del PNG son opacas, el
| escudo trae fondo y se marca con un borde ámbar. Va por el proxy de la casa
| (mismo origen), así que el lienzo se deja leer.
*/
function traeFondo(img: HTMLImageElement) {
  try {
    const lado = 32;
    const lienzo = document.createElement("canvas");

    lienzo.width = lado;
    lienzo.height = lado;

    const ctx = lienzo.getContext("2d", { willReadFrequently: true });

    if (!ctx) return false;

    ctx.drawImage(img, 0, 0, lado, lado);

    const esquinas = [
      [0, 0],
      [lado - 1, 0],
      [0, lado - 1],
      [lado - 1, lado - 1],
    ];

    return esquinas.every(([x, y]) => ctx.getImageData(x, y, 1, 1).data[3] > 240);
  } catch {
    return false;
  }
}

/** «2026-11-08T…» → «08/11/2026». */
function fechaLarga(iso: string | null) {
  const d = iso ? new Date(iso) : null;

  return d && !Number.isNaN(d.getTime())
    ? `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`
    : "";
}

export default function EscudosPage() {
  const [escudos, setEscudos] = useState<EscudoLiga[]>([]);
  const [estado, setEstado] = useState<Estado>("cargando");

  /* Qué le ha pasado a cada imagen: sin entrada = aún llegando. */
  const [imagenes, setImagenes] = useState<Record<string, "listo" | "fallo">>(
    {},
  );

  /** Los que traen fondo (las cuatro esquinas opacas). */
  const [conFondo, setConFondo] = useState<Record<string, true>>({});
  /** Cuándo se bajaron los escudos de BeSoccer por última vez. */
  const [alDia, setAlDia] = useState<string | null>(null);

  const [aviso, setAviso] = useState<string | null>(null);
  /** La tarjeta que acaba de copiar dice «Copiado» durante 2 s. */
  const [copiado, setCopiado] = useState<string | null>(null);

  /*
  | El testigo es lo que dispara la recarga.
  |
  | El linter marca un efecto que llame a una función que haga `setState`,
  | aunque sea después de un `await`: traza la función, no el momento. Así que
  | el fetch vive DENTRO del efecto y el botón sólo sube el contador. Es la
  | forma de `hooks/useRemoteDoc.ts`.
  */
  const [testigo, setTestigo] = useState(0);

  /*
  | 17/11/2026 (marketing): «Actualizar escudos» dice qué ha hecho. Se guarda
  | la lista anterior y, al volver, se cuentan los escudos nuevos o cambiados.
  */
  const anterior = useRef<Map<string, string>>(new Map());
  const [comprobacion, setComprobacion] = useState<{ hora: string; total: number; cambiados: string[]; desde: string | null } | null>(null);

  /* 17/11/2026 (marketing): los equipos que juegan la jornada de la quiniela. */
  const ahora = useAhora(10 * 60_000);
  const jornada = useMemo(() => {
    const numero = jornadaDeHoy(hoyMadrid(ahora));
    const dias = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
    const partidos = new Map<string, { rival: string; cuando: string }>();

    for (const p of partidosDe(numero)) {
      const d = new Date(`${p.fecha}T12:00:00`);
      const cuando = `${dias[d.getDay()]} ${d.getDate()}`;

      partidos.set(nombreOficial(p.local), { rival: nombreOficial(p.visitante), cuando });
      partidos.set(nombreOficial(p.visitante), { rival: nombreOficial(p.local), cuando });
    }

    return { numero, partidos };
  }, [ahora]);

  /* Con «Pidiendo…» a la vista: antes el botón no daba ninguna señal y la
     lista vieja se quedaba igual hasta que llegase la nueva (19/10/2026). */
  const pideLista = useCallback(() => {
    setEstado("cargando");
    setAviso(null);
    setImagenes({});
    setTestigo((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelado = false;

    (async () => {
      try {
        const corte = new AbortController();
        const tope = setTimeout(() => corte.abort(), TOPE_LISTA_MS);
        const respuesta = await fetch("/api/data-analisis?escudos=1", { signal: corte.signal }).finally(() =>
          clearTimeout(tope),
        );

        /* Un 500 con cuerpo de error se leía como «lista vacía» y mandaba a
           bajar un documento que a lo mejor ya estaba bajado. */
        if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);

        const datos = await respuesta.json();

        const lista = sinRepetidos(
          (Array.isArray(datos?.escudos) ? datos.escudos : []).map(
            (uno: { equipo?: string; escudo?: string }) => ({
              /* El mismo nombre que en la quiniela (07/11/2026): lib/equipos/nombres.ts. */
              equipo: nombreOficial(uno.equipo ?? ""),
              url: uno.escudo ?? "",
            }),
          ),
        );

        if (cancelado) return;

        /*
        | 14/12/2026 (marketing, 2.ª vuelta): el resultado de la comprobación sale
        | siempre bajo el sello, también al entrar: con el botón se compara con la
        | lista de antes; al abrir la pantalla, con la de la última visita en este
        | aparato (localStorage). Sin referencia, no se dice que nada cambió.
        */
        let desde: string | null = null;
        if (testigo === 0 && !anterior.current.size) {
          try {
            const guardada = JSON.parse(window.localStorage.getItem(CLAVE_ULTIMA_LISTA) ?? "null") as { cuando?: string; lista?: [string, string][] } | null;
            if (guardada && Array.isArray(guardada.lista)) {
              anterior.current = new Map(guardada.lista);
              desde = typeof guardada.cuando === "string" ? guardada.cuando : null;
            }
          } catch {
            /* Sin copia legible: no hay con qué comparar. */
          }
        }
        {
          const cambiados = lista
            .filter((e: EscudoLiga) => anterior.current.get(e.equipo) !== e.url)
            .map((e: EscudoLiga) => e.equipo);
          const d = new Date();
          const conReferencia = anterior.current.size > 0;

          setComprobacion({
            hora: `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`,
            total: lista.length,
            cambiados: conReferencia ? cambiados : [],
            desde: conReferencia ? (testigo > 0 ? null : desde) : "sin-referencia",
          });
          try {
            window.localStorage.setItem(
              CLAVE_ULTIMA_LISTA,
              JSON.stringify({ cuando: `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`, lista: lista.map((e: EscudoLiga) => [e.equipo, e.url]) }),
            );
          } catch {
            /* Sin almacenamiento: la próxima vez no habrá referencia. */
          }
        }

        anterior.current = new Map(lista.map((e: EscudoLiga) => [e.equipo, e.url]));
        setAlDia(typeof datos?.alDia === "string" ? datos.alDia : null);
        setEscudos(lista);
        setEstado(lista.length ? "listo" : "vacio");
      } catch (error) {
        console.error("[escudos] lista", error);

        if (!cancelado) setEstado("error");
      }
    })();

    return () => {
      cancelado = true;
    };
  }, [testigo]);

  const miraFondo = useCallback((url: string, img: HTMLImageElement) => {
    if (traeFondo(img)) setConFondo((previo) => (previo[url] ? previo : { ...previo, [url]: true }));
  }, []);

  const marca = useCallback((url: string, como: "listo" | "fallo") => {
    setImagenes((previo) =>
      previo[url] === como ? previo : { ...previo, [url]: como },
    );
  }, []);

  /* Tope por imagen: la que no ha llegado en 15 s cuenta como «no llega». */
  useEffect(() => {
    if (estado !== "listo" || !escudos.length) return;

    const reloj = setTimeout(() => {
      setImagenes((previo) => {
        const sinLlegar = escudos.filter((e) => !previo[e.url]);

        if (!sinLlegar.length) return previo;

        const siguiente = { ...previo };

        for (const e of sinLlegar) siguiente[e.url] = "fallo";

        return siguiente;
      });
    }, TOPE_IMAGEN_MS);

    return () => clearTimeout(reloj);
  }, [estado, escudos]);

  /* Si la imagen ya estaba completa antes de hidratar, su `onLoad` no llega. */
  const yaCargada = useCallback(
    (url: string, img: HTMLImageElement | null) => {
      if (!img || !img.complete) return;

      if (img.naturalWidth > 0) {
        marca(url, "listo");
        miraFondo(url, img);
      } else {
        marca(url, "fallo");
      }
    },
    [marca, miraFondo],
  );

  const copia = useCallback(async (url: string, equipo: string) => {
    if ((await copiaEscudo(url, equipo)) === "fallo") return;

    setCopiado(url);
    setTimeout(() => setCopiado((actual) => (actual === url ? null : actual)), 2_000);
  }, []);

  const faltan = escudos.filter((e) => imagenes[e.url] === "fallo");
  const conImagen = escudos.filter((e) => imagenes[e.url] === "listo").length;
  const pendientes = escudos.length - conImagen - faltan.length;
  const fondos = escudos.filter((e) => conFondo[e.url]);

  const hojas = useMemo(() => Math.max(1, Math.ceil(escudos.length / 20)), [
    escudos.length,
  ]);

  /* Buscador sobre la parrilla (10/11/2026, marketing): quien quiere un solo escudo no recorre 40 tarjetas. */
  const [busca, setBusca] = useState("");
  const plano = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const consulta = plano(busca.trim());
  /*
  | 20/11/2026 (ronda 4, marketing): dos atajos junto al buscador —los que
  | juegan la jornada y nuestro próximo rival— para llegar en un toque a los
  | que tienen partido, con sus accesos.
  */
  const [filtro, setFiltro] = useState<"todos" | "jornada" | "rival">("todos");
  /* El Plan de partido sólo existe contra nuestros rivales: con su ID de la hoja RIVALES. */
  const jornadasRivales = useJornadasRivales();
  const planDeGrupo = (equipo: string, fecha?: string) => {
    const href = enlacesDelRival(jornadasRivales, equipo, fecha).find((e) => e.texto === "Plan de partido")?.href ?? "";
    return href.includes("?rival=") ? href : "";
  };
  /*
  | 05/12/2026 (marketing): la quiniela va sin el partido del Castilla, así
  | que nuestro rival de la jornada no salía en ella y su tarjeta quedaba sin
  | píldora ni «Quiniela», como si fallase. Con la jornada completa (9
  | partidos, 18 equipos), el único equipo de nuestro grupo (con fila en
  | RIVALES) que no la juega es el que juega contra nosotros; si hay más de
  | uno (aplazados), no se adivina.
  */
  const partidosJornada = partidosDe(jornada.numero);
  const fechaJornada = partidosJornada[0]?.fecha ?? "";
  const nuestroNombre = [...jornada.partidos.keys()].find(esNuestro) ?? "";
  const deducido = (() => {
    if (nuestroNombre || partidosJornada.length !== 9) return "";
    const fuera = escudos.filter((e) => !esNuestro(e.equipo) && !jornada.partidos.has(e.equipo) && planDeGrupo(e.equipo));
    return fuera.length === 1 ? fuera[0].equipo : "";
  })();
  const proximoRival = nuestroNombre ? jornada.partidos.get(nuestroNombre)?.rival ?? "" : deducido;
  const enJornada = escudos.filter((e) => jornada.partidos.has(e.equipo));
  const filtrados =
    filtro === "jornada" ? enJornada : filtro === "rival" ? escudos.filter((e) => e.equipo === proximoRival) : escudos;
  const encontrados = consulta ? filtrados.filter((e) => plano(`${e.equipo} ${nombreOficial(e.equipo)}`).includes(consulta)) : filtrados;
  const conFiltro = Boolean(consulta) || filtro !== "todos";

  /* El plan del próximo rival, el de la fila de esta jornada (por su fecha), no la de la otra vuelta. */
  const hrefPlan = proximoRival ? planDeGrupo(proximoRival, fechaJornada || undefined) || planDeGrupo(proximoRival) || "/match-preparation" : "";
  /* 20/11/2026 (ronda 5): el plan de cualquier rival de nuestro grupo (el que tiene fila en la hoja RIVALES, con su ?rival=ID). */
  const planDe = (equipo: string) => (equipo === proximoRival ? hrefPlan : planDeGrupo(equipo));
  /*
  | 17/12/2026 (guionista): la ficha del próximo rival decía «J17 · vs Castilla» sin
  | día, y las demás «dom 20». El día sale de su fila de la hoja RIVALES (la de esta
  | jornada) con la misma plantilla; sin fila, se queda sin día.
  */
  const diaNuestro = (() => {
    const fila = proximoRival ? jornadasRivales.find((j) => j.jornada === String(jornada.numero) && mismoEquipo(j.equipo, proximoRival) && j.fecha) : undefined;
    if (!fila) return "";
    const d = new Date(`${fila.fecha}T12:00:00`);
    return Number.isNaN(d.getTime()) ? "" : `${["dom", "lun", "mar", "mié", "jue", "vie", "sáb"][d.getDay()]} ${d.getDate()}`;
  })();

  /**
   * Arma el documento.
   *
   * Los escudos se preparan **de uno en uno y en el navegador**: hay que leer
   * los píxeles de cada uno en un lienzo para recortarlo, y veinte lienzos de
   * 640×640 a la vez es pedirle al móvil que se caiga. De paso el contador va
   * diciendo por dónde va, que con veinte imágenes se nota la espera.
   */
  /*
  | En segundo plano (08/11/2026), como las de ABP: el clic deja el encargo
  | con la lista de escudos de ese momento y el anfitrión del layout lo arma,
  | enseña por dónde va y baja el .pptx aunque se cambie de pantalla.
  */
  const haciendo = useTrabajoEnMarcha(TITULO_PPT);

  const descargaPpt = useCallback(() => {
    if (!escudos.length || descargaEnMarcha(TITULO_PPT)) return;

    setAviso(null);

    const lista = escudos;

    encargaDescarga({
      titulo: TITULO_PPT,
      vuelta: "/laboratorio/escudos",
      tarea: async ({ avanza, senal }) => {
        const listos: EscudoListo[] = [];
        const fallidos: string[] = [];

        for (const uno of lista) {
          if (senal.aborted) throw new Error("Cancelado");

          try {
            listos.push(await preparaEscudo(uno));
          } catch (error) {
            console.error("[escudos] preparar", uno.equipo, error);
            fallidos.push(uno.equipo);
          }

          const hechos = listos.length + fallidos.length;

          avanza(`Preparando ${hechos} de ${lista.length}…`, hechos / lista.length);
        }

        if (!listos.length) {
          setAviso("No se ha podido preparar ningún escudo.");

          throw new Error("No se ha podido preparar ningún escudo.");
        }

        /* Si se sigue en la pantalla, el resumen queda escrito debajo del botón. */
        setAviso(
          fallidos.length
            ? `Documento con ${listos.length} escudos. Se han quedado fuera: ${fallidos.join(", ")}.`
            : `Documento con ${listos.length} escudos, listo.`,
        );

        return { blob: creaPptEscudos(listos), nombre: nombreDelFichero() };
      },
    });
  }, [escudos]);

  return (
    <main className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">
        <Sidebar />

        <section className="flex min-w-0 flex-1 flex-col">
          <Topbar />

          <div className="min-w-0 px-4 py-6 sm:px-6 lg:px-10">
            {/*
            | 17/12/2026 (estilo visual común; marketing y guionista): la cabecera es
            | un titular de una línea con la cifra («40 escudos · 14 con partido la
            | J17»); la intro, de dónde salen y qué hace «Actualizar escudos», al ⓘ.
            | Un solo botón oro (Descargar .pptx); actualizar es un ↻ con su estado
            | en pastillas (al día de…, cambios desde la última visita).
            */}
            <AbpHeader area="RMCF Castilla · Laboratorio" title="Escudos de la liga" />

            <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <p className="min-w-0 text-base font-semibold leading-snug text-white sm:text-lg">
                {estado === "listo" && escudos.length > 0 ? (
                  <>
                    <span className="font-mono tabular-nums">{escudos.length - faltan.length}</span> escudos
                    {enJornada.length > 0 ? (
                      <>
                        {" · "}
                        <span className="font-mono tabular-nums">{enJornada.length}</span> con partido la J{jornada.numero}
                      </>
                    ) : null}
                  </>
                ) : estado === "cargando" ? (
                  "Pidiendo los escudos…"
                ) : (
                  "Escudos de la categoría en un .pptx"
                )}
              </p>
              <InfoTip etiqueta="Qué es y de dónde salen los escudos">
                {/* Desde el 13/10/2026 la lista trae los dos grupos de la categoría (`escudos:categoria`), no sólo el nuestro. */}
                Los escudos de la categoría en un .pptx, por orden alfabético: cada uno es un objeto suelto con su PNG transparente, que se copia y se pega donde
                haga falta. Salen de BeSoccer (los mismos del informe del rival). «Actualizar escudos» (↻) vuelve a pedir la lista y dice cuáles han cambiado.
                {comprobacion && estado === "listo" ? ` Comprobado a las ${comprobacion.hora}: ${comprobacion.total} escudos.` : ""}
              </InfoTip>
            </div>

            {/* ---------------- mandos ---------------- */}
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
              <button
                type="button"
                onClick={descargaPpt}
                disabled={estado !== "listo" || haciendo !== null || pendientes > 0}
                /* 11/11/2026 (marketing): relleno oro sólido y tinta oscura; el pálido parecía desactivado. */
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#C8A96B] px-4 py-2.5 text-sm font-semibold text-[#0B0F14] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
              >
                <Download size={16} />
                {haciendo !== null
                  ? haciendo
                  : estado === "cargando" || (estado === "listo" && pendientes > 0)
                    ? `Preparando escudos…${escudos.length ? ` ${conImagen}/${escudos.length}` : ""}`
                    : `Descargar .pptx · ${escudos.length - faltan.length} escudos`}
              </button>

              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={pideLista}
                  disabled={haciendo !== null || estado === "cargando"}
                  aria-label={estado === "cargando" && testigo > 0 ? "Comprobando los escudos…" : "Actualizar escudos"}
                  title="Actualizar escudos: vuelve a pedir la lista y dice cuáles han cambiado"
                  className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-white/80 transition hover:bg-white/[0.07] hover:text-white disabled:opacity-40"
                >
                  <RefreshCw size={15} className={estado === "cargando" ? "animate-spin" : undefined} aria-hidden />
                </button>
                {/* 10/12/2026 (marketing): de cuándo son, pegado al botón que los pone al día. */}
                {estado !== "cargando" && fechaLarga(alDia) ? <Pastilla color={ESTADO.bien}>al día del {fechaLarga(alDia)}</Pastilla> : null}
                {/* Lo que ha hecho el botón (17/11/2026, marketing). */}
                {comprobacion && estado === "listo" && comprobacion.desde !== "sin-referencia" ? (
                  <span role="status">
                    <Pastilla
                      color={comprobacion.cambiados.length ? ESTADO.medio : ESTADO.neutro}
                      titulo={`Comprobado a las ${comprobacion.hora}: ${comprobacion.total} escudos${comprobacion.cambiados.length ? ` · ${comprobacion.cambiados.join(", ")}` : ""}`}
                    >
                      <span className="font-mono tabular-nums">{comprobacion.cambiados.length}</span>{" "}
                      {comprobacion.cambiados.length === 1 ? "nuevo o cambiado" : comprobacion.cambiados.length ? "nuevos o cambiados" : "cambios"}
                      {comprobacion.desde ? ` desde el ${comprobacion.desde}` : ""}
                    </Pastilla>
                  </span>
                ) : null}
              </div>
            </div>
            {comprobacion && estado === "listo" && comprobacion.cambiados.length > 0 ? (
              <p className="mt-1.5 text-[12px] text-white/60">{comprobacion.cambiados.join(", ")}</p>
            ) : null}

            {/* Una sola caja con lo que falta o trae fondo: el color en el borde y el punto, el texto en tinta (modo día). */}
            {estado === "listo" && (faltan.length > 0 || fondos.length > 0) ? (
              /* 20/11/2026 (jueces, ronda 6): la cuenta delante y los nombres plegados tras «Ver cuáles». */
              <div className="mt-3 space-y-1 rounded-xl border px-3 py-2 text-sm text-white/85" style={{ borderColor: `${ESTADO.medio}66`, background: `${ESTADO.medio}14` }}>
                {faltan.length ? (
                  <details className="group">
                    <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                      <span className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle" style={{ background: ESTADO.medio }} aria-hidden />
                      {faltan.length === 1
                        ? "Falta 1 escudo: el .pptx saldrá sin él."
                        : `Faltan ${faltan.length} escudos: el .pptx saldrá sin ellos.`}{" "}
                      <span className="font-semibold underline underline-offset-2">
                        <span className="group-open:hidden">Ver cuáles</span>
                        <span className="hidden group-open:inline">Ocultar</span>
                      </span>
                    </summary>
                    <p className="mt-1 text-[13px] text-white/70">{faltan.map((f) => f.equipo).join(", ")}.</p>
                  </details>
                ) : null}
                {fondos.length ? (
                  <p>
                    <span className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle" style={{ background: ESTADO.medio }} aria-hidden />
                    {`Trae fondo, no es transparente: ${fondos.map((f) => f.equipo).join(", ")} (borde ámbar).`}
                  </p>
                ) : null}
              </div>
            ) : null}

            {aviso ? (
              <p className="mt-3 rounded-xl border border-[#C8A96B]/30 bg-[#C8A96B]/[0.07] px-3 py-2 text-sm text-white/85">
                {aviso}
              </p>
            ) : null}

            {/* ---------------- lo que va a salir ---------------- */}

            <div className="mt-5">
              <Bloque
                titulo="Vista previa del documento"
                info={`Así salen sobre el azul noche del documento, 20 por diapositiva. El nombre abre la ficha del rival; la pastilla azul, su partido de la jornada ${jornada.numero} de la quiniela. El icono de copiar deja el escudo en el portapapeles en PNG transparente; «⋮», sus accesos (ficha, goles, ABP, plan, quiniela). Borde oro: nuestro escudo; azul: el próximo rival; ámbar: trae fondo o no ha llegado.`}
              >
                {estado === "cargando" ? (
                  <div role="status" aria-label="Pidiendo los escudos">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
                      {/* 17/11/2026 (marketing): el esqueleto de una diapositiva entera (20). */}
                      {Array.from({ length: 20 }, (_, i) => (
                        <div
                          key={i}
                          style={{ background: "#04121F" }}
                          className="h-[118px] animate-pulse rounded-xl border border-white/10"
                        />
                      ))}
                    </div>
                    <p className="mt-3 text-sm text-white/50">
                      Pidiendo los escudos…
                    </p>
                  </div>
                ) : null}

                {estado === "error" ? (
                  <div role="alert" className="flex flex-col items-start gap-3 rounded-xl border p-4" style={{ borderColor: `${ESTADO.mal}66`, background: `${ESTADO.mal}12` }}>
                    {/* 17/12/2026 (estilo visual común): texto en tinta; el rojo, en el borde (modo día). */}
                    <p className="text-sm text-white/85">
                      No se ha podido leer la lista de escudos de BeSoccer. Suele ser la red o que el servidor tarda en
                      despertar: prueba otra vez.
                    </p>
                    {/* 17/11/2026 (marketing): un fallo no deja un hueco mudo. */}
                    <button
                      type="button"
                      onClick={pideLista}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/20 px-3.5 text-sm font-semibold text-white transition hover:bg-white/10"
                    >
                      <RefreshCw size={14} aria-hidden />
                      Reintentar
                    </button>
                  </div>
                ) : null}

                {estado === "vacio" ? (
                  <p className="text-sm text-white/85">
                    <span className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle" style={{ background: ESTADO.mal }} aria-hidden />
                    La lista ha llegado vacía. Hay que bajar el documento del
                    informe del rival desde Ajustes · Poner al día.
                  </p>
                ) : null}

                {estado === "listo" ? (
                  <div className="space-y-5">
                    {/* 20/11/2026 (ronda 5, marketing): buscador y filtros en una barra que se queda arriba al bajar por las diapositivas. */}
                    <div className="sticky top-[var(--alto-cabecera,0px)] z-20 -mx-3 flex flex-wrap items-center gap-2 border-b border-white/10 bg-[#0B0F14] px-3 py-2 sm:-mx-5 sm:px-5">
                    <div className="relative w-full max-w-sm">
                      <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/70" />
                      <input
                        value={busca}
                        onChange={(e) => setBusca(e.target.value)}
                        placeholder="Buscar equipo"
                        aria-label="Buscar un escudo por equipo"
                        /* Borde y texto de ayuda que se leen también en modo día (11/11/2026). */
                        className="min-h-11 w-full rounded-xl border border-white/30 bg-[#0B0F14] py-2 pl-9 pr-9 text-sm text-white placeholder:text-[rgb(var(--rmcf-ink-rgb)/0.68)] focus:border-[#C8A96B] focus:outline-none"
                      />
                      {busca ? (
                        <button
                          type="button"
                          onClick={() => setBusca("")}
                          aria-label="Limpiar la búsqueda"
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-white/50 hover:text-white"
                        >
                          <X size={14} />
                        </button>
                      ) : null}
                    </div>
                    {enJornada.length > 0 ? (
                      /* 17/12/2026 (estilo visual común): los atajos, con los Segmentos del kit (la cuenta en mono). */
                      <Segmentos
                        etiqueta="Filtrar los escudos"
                        valor={filtro}
                        onCambia={setFiltro}
                        opciones={[
                          { k: "todos" as const, t: "Todos", n: escudos.length },
                          { k: "jornada" as const, t: `Jornada ${jornada.numero}`, n: enJornada.length },
                          ...(proximoRival && escudos.some((e) => e.equipo === proximoRival)
                            ? [{ k: "rival" as const, t: <span title={proximoRival}>Próximo rival · {rivalCorto(proximoRival)}</span> }]
                            : []),
                        ]}
                      />
                    ) : null}
                    {/* 10/12/2026 (marketing): con «Próximo rival» elegido, sus accesos a un toque (antes sólo filtraba). */}
                    {filtro === "rival" && proximoRival ? (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
                        <Link href={`/rivals?equipo=${encodeURIComponent(proximoRival)}`} className="font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] underline-offset-2 hover:underline">
                          Ficha de {proximoRival} →
                        </Link>
                        <BotonGolesEnVideo equipo={proximoRival} className="font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] underline-offset-2 hover:underline">
                          Sus goles →
                        </BotonGolesEnVideo>
                        {hrefPlan ? (
                          <Link href={hrefPlan} className="font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] underline-offset-2 hover:underline">
                            Plan de partido →
                          </Link>
                        ) : null}
                      </div>
                    ) : null}
                    </div>

                    {conFiltro && !encontrados.length ? (
                      <p className="text-sm text-white/60">Ningún equipo coincide con «{busca.trim()}».</p>
                    ) : null}

                    {Array.from({ length: conFiltro ? (encontrados.length ? 1 : 0) : hojas }, (_, h) => {
                      const tanda = conFiltro ? encontrados : escudos.slice(h * 20, h * 20 + 20);

                      return (
                        <div key={h}>
                          {/* Cada diapositiva con lo que lleva: «de AD Alcorcón a Gimnàstic de Tarragona» (11/11/2026). */}
                          <h3 className="mb-2 text-[12px] font-semibold text-white/70">
                            {conFiltro ? (
                              `${tanda.length} ${tanda.length === 1 ? "escudo" : "escudos"}`
                            ) : (
                              <>
                                <span className="uppercase tracking-[0.16em]">Diapositiva {h + 1}</span>
                                {tanda.length > 1 ? ` · de ${tanda[0].equipo} a ${tanda[tanda.length - 1].equipo}` : ""}
                              </>
                            )}
                          </h3>
                          {/* 01/12/2026 (S23): sin el pr-7 (dejaba 35 px vacíos) y todas las tarjetas de una fila, del mismo alto. */}
                          {/* 27/11/2026 (marketing, ronda 11): alto automático (items-start): los equipos sin partido ya no dejan un hueco en blanco bajo el nombre. */}
                          <div className="grid grid-cols-2 items-stretch gap-3 sm:grid-cols-4 lg:grid-cols-5">
                            {tanda.map((uno) => (
                              <figure
                                key={uno.url}
                                /* Fondo fijo: es el azul noche del documento y
                                   el CSS del modo día no pisa un estilo en línea.
                                   Sin `next/image`: imágenes de otro origen por
                                   el proxy de la casa. */
                                style={{
                                  background: "#04121F",
                                  borderColor:
                                    imagenes[uno.url] === "fallo" || conFondo[uno.url]
                                      ? "#F5B94A"
                                      : esNuestro(uno.equipo)
                                        ? "#C8A96B"
                                        : uno.equipo === proximoRival
                                          ? "#9CC3E6"
                                          : undefined,
                                  borderWidth: esNuestro(uno.equipo) || uno.equipo === proximoRival ? 2 : undefined,
                                }}
                                className="flex flex-col items-center gap-2 rounded-xl border border-white/10 p-3"
                              >
                                <div className="relative h-16 w-16">
                                  {/* Mientras llega, un esqueleto sin letras sobre el mismo azul (30/10/2026). */}
                                  {/* 20/11/2026 (jueces, ronda 6): si no llega, las iniciales del club
                                      sobre el fondo de la tarjeta, sin texto repetido; la cuenta va en la caja ámbar. */}
                                  {imagenes[uno.url] === "fallo" ? (
                                    <span
                                      aria-hidden
                                      title={`Sin escudo: ${uno.equipo}`}
                                      style={{ color: "#E4CE9B" }}
                                      className="absolute inset-0 flex items-center justify-center text-xl font-bold tracking-[0.06em]"
                                    >
                                      {inicialesDe(uno.equipo)}
                                    </span>
                                  ) : imagenes[uno.url] !== "listo" ? (
                                    <span
                                      aria-hidden
                                      style={{ background: "rgba(228,206,155,0.14)" }}
                                      className="absolute inset-0 animate-pulse rounded-full"
                                    />
                                  ) : null}
                                  {imagenes[uno.url] !== "fallo" ? (
                                    /* eslint-disable-next-line @next/next/no-img-element */
                                    <img
                                      ref={imagenes[uno.url] ? undefined : (img) => yaCargada(uno.url, img)}
                                      src={urlDeEscudo(uno.url)}
                                      alt={uno.equipo}
                                      className="relative h-16 w-16 object-contain"
                                      loading="eager"
                                      /* «listo» sólo con la imagen ya decodificada y con tamaño (09/11/2026):
                                         antes la tarjeta enseñaba «Copiar PNG» con el escudo aún en blanco. */
                                      decoding="sync"
                                      onLoad={(evento) => {
                                        const img = evento.currentTarget;

                                        void img
                                          .decode()
                                          .catch(() => {})
                                          .then(() => {
                                            if (img.naturalWidth > 0) {
                                              marca(uno.url, "listo");
                                              miraFondo(uno.url, img);
                                            } else {
                                              marca(uno.url, "fallo");
                                            }
                                          });
                                      }}
                                      onError={() => marca(uno.url, "fallo")}
                                    />
                                  ) : null}
                                </div>
                                <figcaption
                                  style={{ color: "#E4CE9B" }}
                                  /* El nombre tal cual, como en la quiniela; en mayúsculas sólo en el PPT. */
                                  className="text-center text-[12px] font-semibold leading-snug [overflow-wrap:anywhere]"
                                >
                                  {/* 17/11/2026 (marketing): el nombre lleva a la ficha del rival; fuera el «Ver rival →». */}
                                  {esNuestro(uno.equipo) ? (
                                    uno.equipo
                                  ) : (
                                    <Link
                                      href={`/rivals?equipo=${encodeURIComponent(uno.equipo)}`}
                                      title={`Ficha de ${uno.equipo}`}
                                      className="underline-offset-2 hover:underline"
                                    >
                                      {uno.equipo}
                                    </Link>
                                  )}
                                </figcaption>
                                {/* Juega la jornada de la quiniela: rival y día, y a la quiniela. */}
                                {jornada.partidos.get(uno.equipo) ? (
                                  <Link
                                    href="/quiniela"
                                    title={`Jornada ${jornada.numero} de la quiniela · vs ${jornada.partidos.get(uno.equipo)?.rival ?? ""}`}
                                    style={{ color: "#E4CE9B", borderColor: "rgba(156,195,230,0.4)", background: "rgba(156,195,230,0.10)" }}
                                    /* 20/11/2026 (ronda 4, marketing): una sola línea con elipsis; el rival largo partía la píldora y descuadraba la fila. */
                                    /* 27/11/2026 (guionista): «vs Juventud de Torre…» se cortaba en escritorio: hasta dos líneas, sin elipsis a media palabra. */
                                    /* 27/11/2026 (marketing, ronda 11): a 12 px y con el nombre corto del rival («vs Hércules»), para que quepa en una línea; el nombre entero, al pasar. */
                                    aria-label={`Jornada ${jornada.numero}, ${jornada.partidos.get(uno.equipo)?.cuando ?? ""}, contra ${jornada.partidos.get(uno.equipo)?.rival ?? ""}: abrir la quiniela`}
                                    className="-mt-1 line-clamp-2 block max-w-full break-words rounded-2xl border px-2 py-0.5 text-center text-[12px] font-semibold leading-tight hover:brightness-125"
                                  >
                                    {/* 17/12/2026 (estilo visual común): como una Pastilla, el color en el punto y el texto claro (la tarjeta es azul noche fijo). */}
                                    <span aria-hidden className="mr-1 inline-block h-1.5 w-1.5 rounded-full align-middle" style={{ background: "#9CC3E6" }} />
                                    J{jornada.numero} · {jornada.partidos.get(uno.equipo)?.cuando} · vs {rivalCorto(jornada.partidos.get(uno.equipo)?.rival ?? "")}
                                  </Link>
                                ) : !esNuestro(uno.equipo) && (uno.equipo === proximoRival || planDe(uno.equipo)) ? (
                                  /* 05/12/2026 (marketing): donde falta la píldora, el porqué; si no, parecía un fallo. */
                                  <span
                                    style={{ color: "#9CC3E6" }}
                                    className="-mt-1 block max-w-full text-center text-[11.5px] leading-tight opacity-80"
                                  >
                                    {uno.equipo === proximoRival
                                      ? /* 14/12/2026 (marketing): sin «fuera de la quiniela», que sobraba; «Próximo rival» ya va debajo. */
                                        `J${jornada.numero}${diaNuestro ? ` · ${diaNuestro}` : ""} · vs Castilla`
                                      : `No juega la J${jornada.numero} de la quiniela`}
                                  </span>
                                ) : null}
                                {/* 10/12/2026 (marketing): el próximo rival, destacado y rotulado. */}
                                {uno.equipo === proximoRival && !esNuestro(uno.equipo) ? (
                                  <span style={{ color: "#E4CE9B", borderColor: "rgba(156,195,230,0.45)" }} className="-mt-1 inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.1em]">
                                    <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: "#9CC3E6" }} />
                                    Próximo rival
                                  </span>
                                ) : null}
                                {/* El marco oro, explicado (10/11/2026). */}
                                {esNuestro(uno.equipo) ? (
                                  <span style={{ color: "#E4CE9B", borderColor: "rgba(200,169,107,0.5)" }} className="-mt-1 inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.1em]">
                                    <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: "#C8A96B" }} />
                                    Nuestro escudo
                                  </span>
                                ) : null}
                                {/*
                                  14/12/2026 (marketing, 2.ª vuelta): la misma fila en las 40 tarjetas.
                                  «Copiar PNG» manda; Ficha, Sus goles, ABP, Plan y Quiniela van en el
                                  menú «⋮» (un toque también en el móvil). Lo que un equipo no tiene
                                  (los del otro grupo: sin goles ni ABP; sin fila en RIVALES: sin plan)
                                  no sale en su menú.
                                */}
                                <div className="mt-auto flex items-center justify-center gap-1.5">
                                  {imagenes[uno.url] === "listo" ? (
                                    <button
                                      type="button"
                                      onClick={() => void copia(uno.url, uno.equipo)}
                                      aria-live="polite"
                                      aria-label={copiado === uno.url ? `Copiado: ${uno.equipo}` : `Copiar el escudo de ${uno.equipo} en PNG transparente`}
                                      title={`Copiar el escudo de ${uno.equipo} en PNG transparente`}
                                      /* 17/12/2026 (estilo visual común; marketing y guionista): icono neutro; el único botón oro es «Descargar .pptx». */
                                      style={{ color: "#E4CE9B", borderColor: "rgba(228,206,155,0.35)" }}
                                      className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border transition hover:brightness-125"
                                    >
                                      {copiado === uno.url ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
                                    </button>
                                  ) : null}
                                  {!esNuestro(uno.equipo) ? (
                                    <MenuAccesos equipo={uno.equipo}>
                                      <Link href={`/rivals?equipo=${encodeURIComponent(uno.equipo)}`} title={`Ficha de ${uno.equipo}`} className={ITEM_MENU}>
                                        Ficha
                                      </Link>
                                      {jornada.partidos.get(uno.equipo) || uno.equipo === proximoRival || planDe(uno.equipo) ? (
                                        <>
                                          <BotonGolesEnVideo
                                            equipo={uno.equipo}
                                            title={`Goles de ${uno.equipo} en vídeo, de seguido o uno a uno`}
                                            className={ITEM_MENU}
                                          >
                                            ▶ Sus goles
                                          </BotonGolesEnVideo>
                                          <Link href={`/scout-rival-abp?equipo=${encodeURIComponent(uno.equipo)}`} title={`El balón parado de ${uno.equipo}`} className={ITEM_MENU}>
                                            ABP
                                          </Link>
                                        </>
                                      ) : null}
                                      {planDe(uno.equipo) ? (
                                        <Link href={planDe(uno.equipo)!} title={`El plan de partido contra ${uno.equipo}`} className={ITEM_MENU}>
                                          Plan de partido
                                        </Link>
                                      ) : null}
                                      {jornada.partidos.get(uno.equipo) ? (
                                        <Link href="/quiniela" title={`Quiniela de la jornada ${jornada.numero}`} className={ITEM_MENU}>
                                          Quiniela
                                        </Link>
                                      ) : null}
                                    </MenuAccesos>
                                  ) : null}
                                </div>
                                {imagenes[uno.url] !== "fallo" && conFondo[uno.url] ? (
                                  <span style={{ color: "#F5B94A" }} className="text-center text-[11px]">
                                    Trae fondo
                                  </span>
                                ) : null}
                              </figure>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </Bloque>
            </div>

          </div>
        </section>
      </div>
    </main>
  );
}

/** El nombre corto de un rival para la píldora de la jornada: sin siglas de club delante ni detrás («Hércules de Alicante CF» → «Hércules»). */
/* 27/11/2026: el mismo nombre corto que el resto de gráficos (APODOS: «Juventud Torremolinos» → «Torremolinos»). */
function rivalCorto(equipo: string) {
  return nombreCortoEquipo(equipo);
}

/** Cada acceso del menú «⋮»: una fila a ancho completo, a 13 px y con su altura de toque. */
const ITEM_MENU =
  "flex min-h-9 w-full items-center rounded-lg px-2.5 text-left text-[13px] font-semibold text-white/85 transition hover:bg-white/[0.08] hover:text-white";

/**
 * 14/12/2026 (marketing, 2.ª vuelta): los accesos de cada escudo, en un menú
 * «⋮». Es un <details>: cerrado, lo de dentro sigue montado, así el pop-up de
 * «Sus goles» no se cierra al plegarse el menú. Se pliega al tocar fuera y con Esc.
 */
function MenuAccesos({ equipo, children }: { equipo: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const fuera = (e: PointerEvent) => {
      const el = ref.current;
      if (el?.open && e.target instanceof Node && !el.contains(e.target)) el.open = false;
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape" && ref.current?.open) ref.current.open = false;
    };
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", tecla);

    return () => {
      document.removeEventListener("pointerdown", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, []);

  return (
    <details ref={ref} className="relative">
      <summary
        aria-label={`Accesos de ${equipo}: ficha, goles, ABP y plan`}
        title={`Ficha, goles, ABP y plan de ${equipo}`}
        style={{ color: "#E4CE9B", borderColor: "rgba(228,206,155,0.35)" }}
        className="inline-flex min-h-9 min-w-9 cursor-pointer list-none items-center justify-center rounded-lg border text-[16px] font-bold leading-none transition hover:brightness-125 [&::-webkit-details-marker]:hidden"
      >
        ⋮
      </summary>
      <div
        role="menu"
        className="absolute bottom-full right-0 z-30 mb-1 flex w-44 flex-col gap-0.5 rounded-xl border border-white/15 bg-[#11161D] p-1 shadow-[0_12px_32px_rgba(0,0,0,.5)]"
      >
        {children}
      </div>
    </details>
  );
}
