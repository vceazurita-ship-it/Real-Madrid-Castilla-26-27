"use client";

/**
 * «TEMPORADA ENTERA» O «DESDE EL CAMBIO DE ENTRENADOR» EN CÓMO JUEGA (30/12/2026).
 *
 * `RecorteProveedor` envuelve la pantalla entera y `FiltroEntrenador` decide el
 * recorte: con «desde el cambio», todos los bloques que cargan Opta o Wyscout
 * dejan fuera los partidos del rival anteriores a la llegada de su entrenador
 * (lib/rivals/recorte-partidos.ts). El entrenador y la fecha salen de
 * `rivals:entrenadores` (scripts/rivals-entrenadores.mjs, revisión semanal).
 *
 * La elección se recuerda por rival en este aparato.
 */
import { createContext, Fragment, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { InfoTip, Pastilla, Segmentos } from "@/components/ui/kit";
import { mismoClub } from "@/lib/rivals/mismoClub";
import { idsFuera, RecorteContexto, type Recorte } from "@/lib/rivals/recorte-partidos";
import { terminado } from "@/lib/opta-archivo";

type Etapa = { nombre: string; desde: string; hasta?: string | null; partidos?: number | null; ppp?: number | null; interinoAntes?: boolean };
export type FichaEntrenador = {
  equipo: string;
  actual: Etapa;
  anterior: Etapa | null;
  cambioEnTemporada: boolean;
  fuente: string;
  revisado: string;
};
export type DocEntrenadores = { actualizado: string; equipos: Record<string, FichaEntrenador>; cambios?: { riv: string; de: string; a: string; desde: string; visto: string }[] };
type Archivo = { partidos?: { partido?: string; fecha?: string; equipos?: string[]; estado?: string }[] };

const PonRecorte = createContext<(r: Recorte) => void>(() => {});

/*
 * 31/12/2026 (el analista): cambiar de tramo sin volver arriba. El filtro publica
 * sus opciones y, cuando queda por encima de la pantalla, `EntrenadorEnBarra`
 * las pinta en la barra fija de secciones.
 */
type Opcion = { k: Eleccion; t: ReactNode; n?: number; off?: boolean };
type EnBarra = { opciones: Opcion[]; activo: Eleccion; pon: (e: Eleccion) => void; oculto: boolean } | null;
const BarraContexto = createContext<EnBarra>(null);
const PonBarra = createContext<(b: EnBarra) => void>(() => {});

export function RecorteProveedor({ children }: { children: ReactNode }) {
  const [recorte, setRecorte] = useState<Recorte>(null);
  const [barra, setBarra] = useState<EnBarra>(null);
  return (
    <PonRecorte.Provider value={setRecorte}>
      <PonBarra.Provider value={setBarra}>
        <BarraContexto.Provider value={barra}>
          <RecorteContexto.Provider value={recorte}>{children}</RecorteContexto.Provider>
        </BarraContexto.Provider>
      </PonBarra.Provider>
    </PonRecorte.Provider>
  );
}

/** El mismo selector, pequeño, para la barra fija: sólo cuando el de arriba ya no se ve. */
export function EntrenadorEnBarra() {
  const b = useContext(BarraContexto);
  if (!b || !b.oculto) return null;
  return (
    <div className="flex w-full min-w-0 shrink-0 items-center gap-2 sm:w-auto" data-entrenador-en-barra>
      <Segmentos etiqueta="Ver al rival" pequeño valor={b.activo} onCambia={b.pon} opciones={b.opciones} />
    </div>
  );
}

/*
 * La elección, recordada por rival y por entrenador (sin leer localStorage en el
 * render): se guarda «cambio@AAAA-MM-DD». Si llega otro entrenador, lo guardado
 * no vale y manda el dato (expertos, 30/12/2026).
 */
const EVENTO = "rmcf:recorte-entrenador";
const clave = (riv: string) => `comojuega-recorte:${riv}`;
type Eleccion = "temporada" | "cambio" | "antes";
function suscribe(avisa: () => void) {
  window.addEventListener(EVENTO, avisa);
  window.addEventListener("storage", avisa);
  return () => {
    window.removeEventListener(EVENTO, avisa);
    window.removeEventListener("storage", avisa);
  };
}
/* En navegación privada o con el almacenamiento bloqueado, localStorage lanza. */
function lee(k: string) {
  try {
    return localStorage.getItem(k) ?? "";
  } catch {
    return "";
  }
}
function useEleccion(riv: string, desde: string) {
  const guardado = useSyncExternalStore(suscribe, () => lee(clave(riv)), () => "");
  const [v, d] = guardado.split("@");
  const valor: Eleccion | null = d === desde && (v === "cambio" || v === "temporada" || v === "antes") ? v : null;
  const pon = (nuevo: Eleccion) => {
    try {
      localStorage.setItem(clave(riv), `${nuevo}@${desde}`);
    } catch {
      /* sin almacenamiento: vale para esta visita */
    }
    window.dispatchEvent(new Event(EVENTO));
  };
  return [valor, pon] as const;
}

/* En los botones, sólo el apellido (31/12/2026: a 390 px no cabían tres nombres enteros); el nombre completo va en la frase de debajo. */
const apellido = (n: string) => n.trim().split(/\s+/).slice(-1)[0] ?? n;
const fecha = (iso: string) => iso.split("-").reverse().join("/");
const dec = (n: number, k = 1) => n.toLocaleString("es-ES", { minimumFractionDigits: k, maximumFractionDigits: k });

export function FiltroEntrenador({ rivalId, equipo }: { rivalId: string; equipo: string }) {
  /* Lo que lee el filtro va SIN recorte: necesita todos los partidos para contar y comparar. */
  return (
    <RecorteContexto.Provider value={null}>
      <Filtro rivalId={rivalId} equipo={equipo} />
    </RecorteContexto.Provider>
  );
}

type TablaOpta = { cols: string[]; filas: unknown[][] };

/** Medias por partido de un tramo, desde la tabla partido a partido de Opta. */
function tramo(t: TablaOpta | null, equipo: string, cond: (dia: string) => boolean) {
  if (!t) return null;
  const c = (n: string) => t.cols.indexOf(n);
  const [iE, iF, iP] = [c("equipo"), c("fecha"), c("partido")];
  const suyas = t.filas.filter((f) => mismoClub(String(f[iE] ?? ""), equipo) && cond(String(f[iF] ?? "").slice(0, 10)));
  if (!suyas.length) return null;
  const media = (n: string) => {
    const k = c(n);
    const v = suyas.map((f) => Number(f[k])).filter(Number.isFinite);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const suma = (n: string) => suyas.reduce((a, f) => a + (Number(f[c(n)]) || 0), 0);
  const ids = new Set(suyas.map((f) => String(f[iP])));
  return { n: ids.size, pos: media("Poss%"), ppda: media("PPDA"), largo: suma("PsAtt") ? suma("LgBall") / suma("PsAtt") : null, gf: media("Goal"), gc: media("GA") };
}

function Filtro({ rivalId, equipo }: { rivalId: string; equipo: string }) {
  const pon = useContext(PonRecorte);
  const ponBarra = useContext(PonBarra);
  const caja = useRef<HTMLDivElement>(null);
  const [oculto, setOculto] = useState(false);
  const { docs } = useDocsOpta<[DocEntrenadores, Archivo, TablaOpta]>("rivals:entrenadores", "opta:directo:archivo", "opta:partidos");
  const [doc, archivo, tabla] = docs;
  /* Por club y no por id (31/12/2026): la vuelta tiene otra fila en la hoja (el Huesca de la J33 es RIV-33, el de la ida RIV-17). */
  const [claveFicha, ficha] = useMemo<[string, FichaEntrenador | null]>(() => {
    const todas = Object.entries(doc?.equipos ?? {});
    const hallada = todas.find(([, f]) => f?.equipo && mismoClub(f.equipo, equipo)) ?? (doc?.equipos?.[rivalId] ? [rivalId, doc.equipos[rivalId]] : null);
    return hallada ? [hallada[0], hallada[1]] : [rivalId, null];
  }, [doc, equipo, rivalId]);
  const desde = ficha?.actual.desde ?? "";
  /* La elección, por club: la misma en la ida y en la vuelta. */
  const [guardada, setEleccion] = useEleccion(claveFicha, desde);

  const cuentas = useMemo(() => {
    if (!ficha || !archivo) return null;
    const suyos = (archivo.partidos ?? []).filter((p) => terminado(p) && (p.equipos ?? []).some((n) => mismoClub(n, equipo)));
    const conEl = suyos.filter((p) => String(p.fecha ?? "").slice(0, 10) >= ficha.actual.desde);
    /* El archivo pone primero al local. */
    const enCasa = conEl.filter((p) => mismoClub(String(p.equipos?.[0] ?? ""), equipo)).length;
    const enCasaAntes = suyos.filter((p) => String(p.fecha ?? "").slice(0, 10) < ficha.actual.desde && mismoClub(String(p.equipos?.[0] ?? ""), equipo)).length;
    /* ¿Hubo uno solo antes esta temporada? (el anterior ya estaba en su primer partido) → «Con Gené»; si no, «Antes de Blanco». */
    const primero = suyos.map((p) => String(p.fecha ?? "").slice(0, 10)).sort()[0] ?? "";
    const unoSoloAntes = !!ficha.anterior?.desde && !!primero && ficha.anterior.desde <= primero;
    return {
      total: suyos.length,
      conEl: conEl.length,
      antes: suyos.length - conEl.length,
      enCasa,
      enCasaAntes,
      unoSoloAntes,
      fuera: idsFuera(archivo, equipo, ficha.actual.desde),
      fueraAntes: idsFuera(archivo, equipo, "", ficha.actual.desde),
    };
  }, [ficha, archivo, equipo]);

  const comparado = useMemo(() => {
    if (!ficha?.cambioEnTemporada || !tabla) return null;
    const con = tramo(tabla, equipo, (d) => d >= ficha.actual.desde);
    const sin = tramo(tabla, equipo, (d) => d < ficha.actual.desde);
    return con && sin && con.n >= 3 && sin.n >= 3 ? { con, sin } : null;
  }, [ficha, tabla, equipo]);

  const puede = !!ficha?.cambioEnTemporada && !!cuentas && cuentas.conEl > 0;
  /* Sin elección guardada para este entrenador, manda el dato: con 5 partidos o más, «con él». */
  const eleccion: Eleccion = guardada ?? (cuentas && cuentas.conEl >= 5 ? "cambio" : "temporada");
  /* 31/12/2026 (el analista): también el tramo de los anteriores, sin el último. */
  const puedeAntes = !!ficha?.cambioEnTemporada && !!cuentas && cuentas.antes > 0;
  const nombreAntes = ficha && cuentas?.unoSoloAntes && ficha.anterior ? `Con ${ficha.anterior.nombre}` : `Antes de ${ficha?.actual.nombre ?? ""}`;
  const botonAntes = ficha && cuentas?.unoSoloAntes && ficha.anterior ? `Con ${apellido(ficha.anterior.nombre)}` : `Antes de ${apellido(ficha?.actual.nombre ?? "")}`;
  const activo: Eleccion = eleccion === "cambio" && puede ? "cambio" : eleccion === "antes" && puedeAntes ? "antes" : "temporada";
  const recorte = useMemo<Recorte>(() => {
    if (!ficha || !cuentas) return null;
    if (activo === "cambio") return { equipo, desde: ficha.actual.desde, fuera: cuentas.fuera, nombre: ficha.actual.nombre, etiqueta: `con ${ficha.actual.nombre}`, partidos: cuentas.conEl };
    if (activo === "antes")
      return {
        equipo,
        desde: "",
        hasta: ficha.actual.desde,
        fuera: cuentas.fueraAntes,
        nombre: cuentas.unoSoloAntes && ficha.anterior ? ficha.anterior.nombre : "",
        etiqueta: nombreAntes.charAt(0).toLowerCase() + nombreAntes.slice(1),
        partidos: cuentas.antes,
      };
    return null;
  }, [activo, ficha, cuentas, equipo, nombreAntes]);
  useEffect(() => {
    pon(recorte);
  }, [recorte, pon]);
  /* Al salir de la pantalla o cambiar de rival, sin recorte. */
  useEffect(() => () => pon(null), [pon, rivalId]);

  const puedeBarra = !!ficha?.cambioEnTemporada;
  /* ¿El filtro de arriba ya quedó por encima de la pantalla? */
  useEffect(() => {
    const el = caja.current;
    if (!el || !puedeBarra) return;
    const io = new IntersectionObserver(([e]) => setOculto(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, [puedeBarra]);
  const opciones = useMemo<Opcion[]>(
    () => [
      { k: "temporada", t: "Temporada", n: cuentas?.total },
      { k: "antes", t: botonAntes, n: cuentas?.antes, off: !puedeAntes },
      { k: "cambio", t: `Con ${apellido(ficha?.actual.nombre ?? "")}`, n: cuentas?.conEl, off: !puede },
    ],
    [cuentas, botonAntes, puedeAntes, puede, ficha],
  );
  useEffect(() => {
    ponBarra(puedeBarra ? { opciones, activo, pon: setEleccion, oculto } : null);
    // setEleccion cambia en cada render pero escribe lo mismo: no hace falta volver a publicar por él.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ponBarra, puedeBarra, opciones, activo, oculto, claveFicha, desde]);
  useEffect(() => () => ponBarra(null), [ponBarra, rivalId]);

  if (!ficha) return null;
  const a = ficha.actual;
  const ant = ficha.anterior;
  /* «Nuevo»: llegó en las tres semanas anteriores a la última revisión. */
  const nuevo = ficha.cambioEnTemporada && Date.parse(ficha.revisado) - Date.parse(a.desde) < 21 * 86_400_000;

  if (!ficha.cambioEnTemporada) {
    return (
      <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-white/60">
        <Pastilla color="#22c55e">Mismo entrenador toda la temporada · {a.nombre}</Pastilla>
        <span>desde {fecha(a.desde)}</span>
      </div>
    );
  }

  /* La muestra y el reparto casa/fuera, del tramo que se ve (con el actual por defecto). */
  const verAntes = activo === "antes";
  const n = (verAntes ? cuentas?.antes : cuentas?.conEl) ?? 0;
  const casa = (verAntes ? cuentas?.enCasaAntes : cuentas?.enCasa) ?? 0;
  const muestra = n === 0 ? null : n <= 2 ? "solo pista" : n <= 4 ? "tendencia" : null;
  const reparto = cuentas && n > 0 ? (casa === n ? "todos en casa" : casa === 0 ? "todos fuera" : `${casa} en casa / ${n - casa} fuera`) : "";

  return (
    <div ref={caja} className="mb-4 grid min-w-0 gap-2" data-filtro-entrenador>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Segmentos etiqueta="Ver al rival" valor={activo} onCambia={setEleccion} opciones={opciones} />
        {nuevo && <Pastilla color="#F59E0B" fuerte>nuevo entrenador</Pastilla>}
        {muestra && <Pastilla color="#F59E0B">{`${muestra} · ${reparto}`}</Pastilla>}
        <InfoTip etiqueta="Ver al rival">
          «{nombreAntes}» deja sólo sus partidos anteriores a la llegada de {a.nombre}{cuentas?.unoSoloAntes ? "" : " (los de todos los entrenadores que tuvo antes esta temporada)"}. Con «Con {a.nombre}», los bloques de Opta y de Wyscout de esta pantalla dejan fuera sus partidos anteriores a su llegada (los de los demás equipos siguen,
          salvo el que jugaron contra él antes, para que la comparación con la liga no se mueva). Siguen siendo de toda la temporada: los totales de los jugadores, la
          plantilla, el once probable y lo que calcula el servidor (bandas y balón parado). Con 1–2 partidos es sólo una pista; con 3–4, tendencia.
          Sin elección guardada, arranca en «Con {a.nombre}» si lleva 5 partidos o más. Fuente: historial de entrenadores de Transfermarkt, revisado cada lunes (último:{" "}
          {fecha(ficha.revisado)}).
        </InfoTip>
      </div>
      <p className="text-xs text-white/60">
        {a.nombre} llegó el {fecha(a.desde)}
        {a.interinoAntes ? " (primero como interino; cuentan también esos partidos)" : ""}
        {ant ? `; antes, ${ant.nombre}${cuentas ? ` (${cuentas.antes} ${cuentas.antes === 1 ? "partido" : "partidos"} esta temporada)` : ""}` : ""}.
        {n > 0 && !muestra && reparto ? ` ${verAntes ? "En ese tramo" : "Con él"}: ${reparto}.` : ""}
      </p>
      {cuentas && cuentas.conEl === 0 && !verAntes && (
        <p className="rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-3 py-2 text-xs text-white/80">
          Aún no ha jugado con él: todo lo que ves es del entrenador anterior. Valen el balón parado y los jugadores; la organización colectiva, con reservas. Para la
          semana: la presión preparada contra su dibujo de ahora y contra otro alternativo, y los primeros 15′ para leer cómo sale.
        </p>
      )}
      {comparado && <QueCambio nombre={a.nombre} anterior={ant?.nombre ?? "el anterior"} {...comparado} />}
    </div>
  );
}

type Tramo = NonNullable<ReturnType<typeof tramo>>;

/** Antes y después en lo que se lee del partido a partido de Opta; sólo lo que cambia de verdad lleva flecha. */
function QueCambio({ nombre, anterior, con, sin }: { nombre: string; anterior: string; con: Tramo; sin: Tramo }) {
  const filas = [
    { t: "Posesión", a: sin.pos, b: con.pos, f: (v: number) => `${Math.round(v * 100)} %`, umbral: 0.04, lee: (sube: boolean) => (sube ? "tiene más el balón" : "tiene menos el balón") },
    { t: "PPDA (presión)", a: sin.ppda, b: con.ppda, f: (v: number) => dec(v), umbral: 1.5, lee: (sube: boolean) => (sube ? "presiona menos" : "presiona más arriba") },
    { t: "Pases largos", a: sin.largo, b: con.largo, f: (v: number) => `${Math.round(v * 100)} %`, umbral: 0.025, lee: (sube: boolean) => (sube ? "sale más en largo" : "sale más en corto") },
    { t: "Goles a favor / partido", a: sin.gf, b: con.gf, f: (v: number) => dec(v), umbral: 0.35, lee: (sube: boolean) => (sube ? "marca más" : "marca menos") },
    { t: "Goles en contra / partido", a: sin.gc, b: con.gc, f: (v: number) => dec(v), umbral: 0.35, lee: (sube: boolean) => (sube ? "encaja más" : "encaja menos") },
  ].filter((x): x is typeof x & { a: number; b: number } => x.a != null && x.b != null);
  const cambian = filas.filter((x) => Math.abs(x.b - x.a) >= x.umbral);
  const titular = cambian.length ? `Con ${nombre} ${cambian.slice(0, 2).map((x) => x.lee(x.b > x.a)).join(" y ")}` : `Con ${nombre} los números se parecen a los de antes`;
  return (
    <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-semibold text-white">{titular}</p>
        <InfoTip etiqueta="Qué cambió">
          Medias por partido de Opta: {sin.n} partidos con {anterior} frente a {con.n} con {nombre}, siempre de esta temporada y sin el filtro. La flecha sólo sale si la
          diferencia supera lo normal entre partidos (4 puntos de posesión, 1,5 de PPDA —menos es presionar más—, 2,5 puntos de pases largos, 0,35 goles).
          {con.n < 5 ? " Con menos de 5 partidos, tendencia." : ""}
        </InfoTip>
      </div>
      <div className="mt-2 grid min-w-0 grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-x-3 gap-y-1 text-xs">
        <span className="text-white/50">por partido</span>
        <span className="text-right text-white/50">con {anterior.split(" ").slice(-1)[0]} · {sin.n}</span>
        <span className="text-right text-white/50">con {nombre.split(" ").slice(-1)[0]} · {con.n}</span>
        <span />
        {filas.map((x) => {
          const cambia = Math.abs(x.b - x.a) >= x.umbral;
          return (
            <Fragment key={x.t}>
              <span className="truncate text-white/80">{x.t}</span>
              <span className="text-right font-mono tabular-nums text-white/70">{x.f(x.a)}</span>
              <span className={`text-right font-mono tabular-nums ${cambia ? "font-bold text-white" : "text-white/70"}`}>{x.f(x.b)}</span>
              <span className={cambia ? "text-[#D97706]" : "text-white/30"} aria-label={cambia ? x.lee(x.b > x.a) : "parecido"}>
                {cambia ? (x.b > x.a ? "▲" : "▼") : "="}
              </span>
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
