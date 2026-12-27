"use client";

/**
 * Pestaña «Referentes»: quién es quién en el balón parado y qué se le puede
 * copiar. Todo sale de `lib/abp-lab/referentes.ts`, con su fuente debajo de
 * cada cosa; una rutina se lleva al taller con un botón.
 */

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { usePlayers } from "@/hooks/usePlayers";
import { ordenaMarcadores } from "@/lib/abp/marcas-corner";
import { cargaDatosMarcas } from "@/lib/abp/marcas-datos";
import { useAbpLigas, useProximoRival } from "@/hooks/useAbpLigas";
import { METRICA, equipoQueCasa, posicionEn, tablaDe } from "@/lib/abp-ligas/modelo";
import { mismoClub } from "@/lib/rivals/mismoClub";
import { cargaOrdenRivales, enfrentamientoDe } from "@/lib/rivals/orden-calendario";
import { EnlacesDelRival } from "@/components/abp/EnlacesDelRival";
import { BotonGolesEnVideo } from "@/components/rivals/BotonGolesEnVideo";
import { hrefJugador } from "@/components/individual/EnlacesJugador";
import Link from "next/link";
import { ArrowUpRight, BookOpen, CalendarClock, Check, ChevronDown, FlaskConical, GraduationCap, Library, Route, Search, Shield, Sparkles, Users, X } from "lucide-react";

import { Button, Panel } from "@/components/abp/ui";
import { useContextoLab } from "@/hooks/useContextoLab";
import { fechaFuente, type JugadorLab } from "@/components/abp-lab/comun";
import { MiniPizarra } from "@/components/abp-lab/PizarraRutina";
import { ESQUEMAS } from "@/lib/abp-lab/esquemas";
import { DATOS_CLAVE, DEFENSA, FUENTES as F, REFERENTES, type Fuente, type RutinaReferente } from "@/lib/abp-lab/referentes";
import { PAPELES, TIPOS, etiqueta } from "@/lib/abp-lab/modelo";
import { CODIGO_PAPEL } from "@/components/abp-lab/Escena";

/* La leyenda de las letras de las mini pizarras, a la vista (30/10/2026, expertos). */
const LEYENDA_LETRAS = PAPELES.filter((p) => p.lado !== "defensivo").map((p) => ({ letra: CODIGO_PAPEL[p.key], texto: p.label.toLowerCase() }));

/** «Entrenador de balón parado (desde 2021; antes …)» → «Entrenador de ABP · Arsenal desde 2021», para el móvil. */
function rolCorto(rol: string, club: string) {
  const base = rol.split(" (")[0].replace(/balón parado/i, "ABP");
  const desde = /desde (\d{4})/.exec(rol)?.[1];

  return desde ? `${base} · ${club} desde ${desde}` : base;
}

/* ------------------------------------------------------------------ */
/*  LA RUTA DE APRENDIZAJE                                             */
/* ------------------------------------------------------------------ */

/**
 * Lo gratuito, en el orden en que se aprovecha mejor: primero el marco (para
 * qué sirve el balón parado en el modelo), luego el dato, después cómo
 * atacan los mejores, cómo se defiende, el saque de banda y cómo se entrena.
 * Lo hecho se recuerda en este aparato.
 */
const RUTA: { fuente: Fuente; para: string }[] = [
  { fuente: F.coulston, para: "El marco: las cuatro preguntas antes de dibujar nada" },
  { fuente: F.analystCorners, para: "El dato: qué córner y qué zona dan más" },
  { fuente: F.plGabriel, para: "Arsenal: bloqueos, señuelos y un solo rematador" },
  { fuente: F.tggBloqueos, para: "El arte del bloqueo, paso a paso" },
  { fuente: F.fifaChelsea, para: "Chelsea: el córner en corto como ataque (con vídeo)" },
  { fuente: F.tfaChelsea, para: "Las rutinas de Cueva y por qué fallaban en la ejecución" },
  { fuente: F.plDefensa, para: "Defender: quién encaja menos y cómo se coloca" },
  { fuente: F.gronnemark, para: "El saque de banda: conservar y no sacar por la línea" },
  { fuente: F.georgson, para: "Entrenarlo: minutos a la semana y principios que crecen" },
  { fuente: F.vio, para: "Lo psicológico: variar para ser imprevisible" },
];

const CLAVE_RUTA = "abp-lab:ruta";

/*
 * La ruta vive en el almacenamiento del aparato y se lee con
 * `useSyncExternalStore`: en el servidor sale vacía y en el navegador con lo
 * guardado, sin desajuste al hidratar. Si no hay almacenamiento (ventana
 * privada), vale lo de esta sesión en memoria.
 */
const oyentesRuta = new Set<() => void>();

let rutaEnMemoria = "[]";

const leeRuta = () => {
  try {
    return window.localStorage.getItem(CLAVE_RUTA) ?? rutaEnMemoria;
  } catch {
    return rutaEnMemoria;
  }
};

const suscribeRuta = (aviso: () => void) => {
  oyentesRuta.add(aviso);
  window.addEventListener("storage", aviso);

  return () => {
    oyentesRuta.delete(aviso);
    window.removeEventListener("storage", aviso);
  };
};

function useRuta() {
  const crudo = useSyncExternalStore(suscribeRuta, leeRuta, () => "[]");

  const hechos = useMemo(() => {
    try {
      const v = JSON.parse(crudo);

      return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
    } catch {
      return [];
    }
  }, [crudo]);

  const conmuta = (url: string) => {
    const nuevo = JSON.stringify(hechos.includes(url) ? hechos.filter((y) => y !== url) : [...hechos, url]);

    rutaEnMemoria = nuevo;

    try {
      window.localStorage.setItem(CLAVE_RUTA, nuevo);
    } catch {
      /* Vale para esta sesión. */
    }

    oyentesRuta.forEach((aviso) => aviso());
  };

  return { hechos, conmuta };
}

const normaliza = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

const SIN_JUGADORES = new Map<string, JugadorLab>();

const DEFENSA_TEXTO = { zona: "en zona", hombre: "al hombre", mixta: "en mixta" } as const;

/** Por qué una rutina que funciona contra ese tipo de defensa encaja con el rival. */
const POR_QUE = {
  zona: "su zona no sigue a los que entran, así que un bloqueo deja al rematador sin marca",
  hombre: "cada uno va pegado a su par, y un bloqueo o un señuelo lo deja sin pareja",
  mixta: "los de zona y los de hombre se estorban entre sí, y un bloqueo por el lado ciego abre el hueco",
} as const;

/** «Contra quién funciona» y «Se entrena así… Éxito si…»: lo que convierte la rutina en una tarea. */
function TareaRutina({
  r,
  plegable = false,
  porDato = false,
  exito,
  tarjetas = false,
}: {
  r: RutinaReferente;
  plegable?: boolean;
  porDato?: boolean;
  /** El objetivo de la semana, sacado de un dato (30/11/2026); `null`, sin línea; sin pasarlo, el de la tarea de la biblioteca. */
  exito?: string | null;
  /** 05/12/2026 (marketing): «Se entrena así» y «Éxito si», en dos tarjetas con letra mayor. */
  tarjetas?: boolean;
}) {
  /*
  | 30/11/2026 (jueces de análisis): elegida por el dato, sin saber cómo defiende
  | el rival, la tarea no dice «en zona» ni «al hombre»: sugería que el rival
  | marca así, y eso no se sabe.
  */
  const textoTarea = porDato ? r.tarea.replace(/\s+(en zona|al hombre)(?=[:,.])/i, "") : r.tarea;
  const textoExito = exito === undefined ? r.exito : exito;

  if (tarjetas) {
    return (
      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.04] p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">Se entrena así</p>
          <p className="mt-1 text-[14.5px] leading-snug text-white/85">{textoTarea}</p>
        </div>
        {textoExito ? (
          <div className="min-w-0 rounded-xl border border-emerald-400/30 bg-emerald-400/[0.06] p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-300">Éxito si</p>
            <p className="mt-1 text-[14.5px] leading-snug text-white/85">{textoExito.charAt(0).toUpperCase() + textoExito.slice(1)}</p>
          </div>
        ) : null}
      </div>
    );
  }

  const tarea = (
    <>
      <p>
        <span className="font-semibold text-white/85">Se entrena así:</span> {textoTarea}
      </p>
      {textoExito ? (
        <p>
          <span className="font-semibold text-white/85">Éxito si:</span> {textoExito.charAt(0).toLowerCase() + textoExito.slice(1)}
        </p>
      ) : null}
    </>
  );

  return (
    <div className="mt-2 space-y-1 text-[12px] leading-snug text-white/65">
      {/* 07/11/2026 (fútbol): elegida por el dato no se pinta la defensa; sugería que el
          rival defiende así, y eso no se sabe. Ahí manda el dato de Wyscout de encima. */}
      {/* 05/12/2026 (marketing): la fila sale en todas; si la fuente no dice contra qué defensa, se dice así. */}
      {/* 11/12/2026 (fútbol): si la fuente no dice contra qué defensa, la fila no sale (lo que no tiene dato no se nombra). */}
      {!porDato && r.defensa ? (
        <p>
          <span className="font-semibold text-white/85">Contra quién funciona:</span> defensa {DEFENSA_TEXTO[r.defensa]}
        </p>
      ) : null}
      {plegable ? (
        <details className="group">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-[12px] font-semibold text-[#C8A96B] hover:underline [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">Ver cómo se entrena</span>
            <span className="hidden group-open:inline">Ocultar cómo se entrena</span>
            <ChevronDown size={13} className="transition group-open:rotate-180" aria-hidden />
          </summary>
          <div className="mt-1 space-y-1">{tarea}</div>
        </details>
      ) : (
        tarea
      )}
    </div>
  );
}

/** Quién firma una rutina: una persona, o la escuela de un club (que se dice como tal). */
const firma = (r: { id: string; nombre: string; club: string }) => (r.id === "brentford" ? `${r.nombre} (club)` : `${r.nombre} · ${r.club}`);

/** Un número con un decimal y coma, como se escribe aquí. */
const coma = (v: number) => v.toFixed(1).replace(".", ",");

/**
 * «Esta semana, contra [rival]»: sale siempre que haya próximo rival. Si su
 * scouting dice cómo defiende el córner, se propone la rutina que encaja con esa
 * defensa; si no, se mira lo que concede a balón parado según Wyscout (valor por
 * partido, puesto en la liga y mediana) y se propone una rutina de córner de la
 * biblioteca: en corto si lo defienden bien, un bloqueo si les cuesta.
 */
/*
| A QUIÉN LIBERA EL BLOQUEO (07/11/2026, fútbol). En la charla de ABP hace
| falta el nombre. Sale de la misma cuenta que «Quién marca a quién» en
| /abp-pizarra (lib/abp/marcas-datos.ts): nuestro once (el de la pizarra
| táctica manda) ordenado por poder aéreo —puesto, altura y duelos aéreos de
| Wyscout, con el % encogido si hay pocos duelos—. Sin altura ni duelos
| detrás, no se da nombre.
*/
type Rematador = { nombre: string; base: string; id: string };

/*
| 14/12/2026 (fútbol y marketing): devuelve también si ya se sabe. Antes, mientras
| se consultaba Wyscout, «Esta semana» se pintaba con «nuestro mejor rematador»
| y luego cambiaba a «Joan»: ahora el bloque espera con un esqueleto.
*/
function useNuestroRematador(rival: string): { quien: Rematador | null; listo: boolean } {
  const { players, loading } = usePlayers();

  const [hallado, setHallado] = useState<{ rival: string; quien: Rematador | null } | null>(null);

  useEffect(() => {
    if (!rival || !players.length) return;

    let vivo = true;

    void cargaDatosMarcas(rival, players)
      .catch(() => null)
      .then((datos) => {
        if (!vivo) return;

        const mejor = datos ? ordenaMarcadores(datos.plantel.filter((m) => m.titular))[0] : undefined;
        const base = mejor
          ? [
              mejor.altura ? `${(mejor.altura / 100).toFixed(2).replace(".", ",")} m` : "",
              mejor.aereoPct != null && mejor.duelos
                ? `${Math.round(mejor.aereoPct)} % de duelos aéreos ganados en ${Math.round(mejor.duelos)}`
                : "",
            ]
              .filter(Boolean)
              .join(" · ")
          : "";

        setHallado({ rival, quien: mejor && base ? { nombre: mejor.nombre, base, id: mejor.playerId } : null });
      });

    return () => {
      vivo = false;
    };
  }, [rival, players]);

  if (hallado && hallado.rival === rival) return { quien: hallado.quien, listo: true };

  /* Sin rival o sin plantilla (ya cargada y vacía), no hay nada que esperar. */
  return { quien: null, listo: !rival || (!loading && !players.length) };
}

/* El `ID` de su fila RIVALES (calendario), para abrir su pizarra de ABP ya elegida (30/11/2026). */
function useIdDelRival(rival: string): string {
  const [hallado, setHallado] = useState<{ rival: string; id: string } | null>(null);

  useEffect(() => {
    if (!rival) return;

    const control = new AbortController();

    void cargaOrdenRivales(control.signal).then((orden) => {
      if (!control.signal.aborted) setHallado({ rival, id: enfrentamientoDe(orden, rival)?.id ?? "" });
    });

    return () => control.abort();
  }, [rival]);

  return hallado && hallado.rival === rival ? hallado.id : "";
}

/*
| EL GRÁFICO DE «ESTA SEMANA» (05/12/2026, marketing): arriba, las dos cifras
| que deciden la rutina, en barras con la mediana marcada y la conclusión en
| el título: lo que concede el rival en sus córners en contra y lo que sacamos
| nosotros en los propios. Mismo dato y misma unidad que las líneas de abajo
| (córners que acaban en remate, por cada 10; Wyscout).
*/
type FilaBarra = { clave: string; rotulo: string; detalle: string; valor: number; mediana: number; color: string; objetivo?: boolean };

function BarrasCorner({ titulo, filas, base }: { titulo: string; filas: FilaBarra[]; base: string }) {
  const tope = Math.max(...filas.flatMap((f) => [f.valor, f.mediana]), 1) * 1.15;

  return (
    <figure className="mt-2 min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-3.5 sm:p-4">
      <figcaption className="text-[16px] font-semibold leading-snug text-white sm:text-[17px]">{titulo}</figcaption>
      <div className="mt-3 space-y-3">
        {filas.map((f) => (
          <div key={f.clave} className="min-w-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[12.5px]">
              <span className="min-w-0 font-semibold text-white/85">{f.rotulo}</span>
              <span className="tabular-nums text-white/60">
                <b className="text-[15px] text-white">{coma(f.valor / 10)}</b> frente a {coma(f.mediana / 10)} de mediana
                {f.objetivo ? <span className="font-semibold text-emerald-300"> · objetivo</span> : null}
              </span>
            </div>
            <div
              className="relative mt-1 h-3.5 rounded-full bg-white/[0.06]"
              role="img"
              aria-label={`${f.rotulo}: ${coma(f.valor / 10)}; mediana ${coma(f.mediana / 10)}${f.objetivo ? ", que es el objetivo" : ""}`}
            >
              <div className={`h-full rounded-full ${f.color}`} style={{ width: `${(f.valor / tope) * 100}%` }} />
              {/* 11/12/2026 (marketing): en la barra de Castilla, la mediana es el objetivo de la semana y se marca así. */}
              <span
                className={`absolute -top-1 bottom-[-4px] w-1 -translate-x-1/2 rounded ring-1 ring-black/40 ${f.objetivo ? "bg-emerald-300" : "bg-white"}`}
                style={{ left: `${(f.mediana / tope) * 100}%` }}
                aria-hidden
              />
              {f.objetivo ? (
                <span className="absolute top-full mt-1 -translate-x-1/2 whitespace-nowrap text-[10.5px] font-semibold leading-none text-emerald-300" style={{ left: `${(f.mediana / tope) * 100}%` }} aria-hidden>
                  objetivo {coma(f.mediana / 10)}
                </span>
              ) : null}
            </div>
            {/* 14/12/2026 (marketing): hueco suficiente para que «objetivo» no pise el pie a 390 px. */}
            {f.objetivo ? <div className="h-4" aria-hidden /> : null}
            <p className="mt-0.5 text-[11.5px] text-white/50">{f.detalle}</p>
          </div>
        ))}
      </div>
      <p className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-white/50">
        <span className="inline-flex items-center gap-1">
          {/* 14/12/2026 (fútbol y marketing): la muestra es la misma raya que va en cada barra, y con su cifra. */}
          <span className="inline-block h-3.5 w-1 rounded bg-white ring-1 ring-black/40" aria-hidden /> mediana del grupo
          {new Set(filas.map((f) => coma(f.mediana / 10))).size === 1 && filas.length ? ` (${coma(filas[0].mediana / 10)})` : ""}
          {filas.length > 1 ? ", la misma raya en cada barra" : ""}
        </span>
      </p>
      {/* 10/12/2026 (marketing): la base, en su pie aparte; junto a la leyenda se leía como un párrafo roto. */}
      <p className="mt-0.5 text-[11px] text-white/45">{base}</p>
    </figure>
  );
}

function EstaSemana({ onAlTaller }: { onAlTaller: (rutina: RutinaReferente, referente: string) => void }) {
  const { rival } = useContextoLab();

  const proximo = useProximoRival();

  const { datos } = useAbpLigas();

  const nombre = rival?.equipo || proximo || "";

  const { quien: rematador, listo: rematadorListo } = useNuestroRematador(nombre);

  const rivalId = useIdDelRival(nombre);

  const estructura = rival?.corner ?? null;

  const liga = useMemo(() => datos?.ligas.find((l) => equipoQueCasa(l, "Castilla")) ?? null, [datos]);

  const tabla = useMemo(() => (liga ? tablaDe(liga) : []), [liga]);

  const equipo = liga ? (liga.equipos.find((e) => mismoClub(e, nombre)) ?? "") : "";

  if (!nombre) return null;

  /* 14/12/2026 (fútbol): nunca la versión sin nombre para cambiarla después; mientras, un esqueleto. */
  if (!rematadorListo) {
    return (
      <section aria-label={`Esta semana, contra ${nombre}`} aria-busy="true" className="rounded-2xl border border-[#C8A96B]/30 bg-[#C8A96B]/[0.06] p-4 sm:p-5">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#C8A96B]">
          <CalendarClock size={13} />
          Esta semana, contra {nombre}
        </p>
        <div className="mt-3 space-y-2.5 motion-safe:animate-pulse" aria-hidden>
          <div className="h-5 w-4/5 rounded bg-white/10" />
          <div className="h-3.5 w-full rounded-full bg-white/[0.06]" />
          <div className="h-3.5 w-full rounded-full bg-white/[0.06]" />
          <div className="h-12 w-full rounded-xl bg-white/[0.04]" />
        </div>
        <p className="sr-only">Buscando nuestro mejor rematador en el once (Wyscout)…</p>
      </section>
    );
  }

  const concede = equipo ? posicionEn(tabla, equipo, METRICA.corPctC) : null;

  const volumen = equipo ? posicionEn(tabla, equipo, METRICA.corC) : null;

  /*
  | EL ÉXITO, DE UN DATO (30/11/2026, jueces de análisis): «en 3 de 5 saques»
  | no salía de ningún sitio. Ahora: nuestros córners con remate frente a la
  | mediana del grupo (la misma tabla de Wyscout). Sin el dato, no hay línea.
  */
  const castilla = liga ? equipoQueCasa(liga, "Castilla") : "";
  const nuestro = castilla ? posicionEn(tabla, castilla, METRICA.corPctF) : null;
  const partidosRival = equipo ? (tabla.find((f) => f.equipo === equipo)?.partidos ?? 0) : 0;
  const partidosNuestros = castilla ? (tabla.find((f) => f.equipo === castilla)?.partidos ?? 0) : 0;
  const exitoSemana =
    nuestro?.valor != null && nuestro.mediana != null && nuestro.puesto != null
      ? nuestro.valor < nuestro.mediana
        ? `en el partido, al menos ${coma(nuestro.mediana / 10)} de cada 10 córners nuestros acaban en remate, la mediana del grupo (hoy vamos en ${coma(nuestro.valor / 10)}, ${nuestro.puesto}.º de ${nuestro.de}; Wyscout)`
        : `en el partido, al menos ${coma(nuestro.valor / 10)} de cada 10 córners nuestros acaban en remate, lo que llevamos (${nuestro.puesto}.º de ${nuestro.de}; mediana del grupo ${coma(nuestro.mediana / 10)}; Wyscout)`
      : null;

  const defensa = estructura ? (estructura.tipo === "zonal" ? "zona" : estructura.tipo) : null;

  const corners = REFERENTES.flatMap((r) => r.rutinas.map((x) => ({ r, x }))).filter(({ x }) => x.tipo === "corner");

  const porDefensa = defensa ? corners.find(({ x }) => x.defensa === defensa) : undefined;

  /*
  | 27/12/2026 (jueces, fútbol y análisis): «concede remate en más córners que la
  | mediana» con 3,3 frente a 3,2. Además del percentil, una diferencia mínima de
  | 0,3 de cada 10 (3 en la escala de la tabla, que va por cada 100): por debajo,
  | en la mediana, y no hay «les cuesta» ni «lo defienden bien».
  */
  const DIF_MINIMA = 3;
  const difClara = (p: { valor: number | null; mediana: number | null } | null | undefined) =>
    p?.valor != null && p.mediana != null && Math.abs(p.valor - p.mediana) >= DIF_MINIMA;
  const rivalClaro = difClara(concede);

  const duro = rivalClaro && concede?.percentil != null && concede.percentil >= 67;


  const porDato = duro ? (corners.find(({ x }) => /corto/i.test(x.nombre)) ?? corners[0]) : (corners.find(({ x }) => /bloque/i.test(x.nombre)) ?? corners[0]);

  /*
  | 30/10/2026 (expertos): con el rival en la mediana no hay punto débil que
  | justifique una rutina por el dato, así que no se recomienda nada; sólo se
  | propone cuando lo defienden bien (en corto, para no ir al duelo) o les
  | cuesta (un bloqueo), o cuando su scouting dice cómo defienden.
  */
  const enLaMedia = concede?.percentil != null && (!rivalClaro || (concede.percentil > 33 && concede.percentil < 67));

  /*
  | 27/12/2026 (jueces, fútbol y análisis): sin scouting de su defensa y con el
  | rival en la mediana, la rutina de bloqueo se propone por lo nuestro (de los
  | que menos rematamos y con un rematador con nombre), y se dice así: «por quién
  | remata mejor, no por su defensa».
  */
  const porNuestro =
    !porDefensa && rematador && nuestro?.valor != null && nuestro.mediana != null && nuestro.valor < nuestro.mediana
      ? (corners.find(({ x }) => /bloque/i.test(x.nombre)) ?? corners[0])
      : undefined;

  const porSuDato = concede?.valor != null && !enLaMedia ? porDato : undefined;
  const encaje = porDefensa ?? porSuDato ?? porNuestro;
  const modo: "defensa" | "dato" | "nuestro" | null = porDefensa ? "defensa" : porSuDato ? "dato" : porNuestro ? "nuestro" : null;

  const { r, x } = encaje ?? { r: null, x: null };

  /* 27/12/2026 (marketing): «…Gabriel al segundo palo» es un jugador del Arsenal; con el nuestro elegido, su nombre. */
  const nombreRutina = x ? (rematador && modo !== "defensa" ? x.nombre.replace(/\b(Gabriel|Pinnock)\b/, rematador.nombre) : x.nombre) : "";

  const frente =
    concede?.mediana == null || concede.percentil == null
      ? ""
      : !rivalClaro
        ? `en la línea de la mediana (${coma(concede.mediana / 10)})`
        : concede.percentil >= 67
        ? `menos que la mediana (${coma(concede.mediana / 10)})`
        : concede.percentil <= 33
          ? `más que la mediana (${coma(concede.mediana / 10)})`
          : `en la línea de la mediana (${coma(concede.mediana / 10)})`;

  /* Las filas del gráfico: sólo las que tienen cifra y mediana detrás. */
  const filasBarra: FilaBarra[] = [
    ...(concede?.valor != null && concede.mediana != null && concede.puesto != null
      ? [{ clave: "rival", rotulo: `${nombre}: de cada 10 córners en contra, acaban en remate`, detalle: `${concede.puesto}.º de ${concede.de} (el 1.º es el que menos concede)${partidosRival > 0 ? ` · ${partidosRival} partidos` : ""}`, valor: concede.valor, mediana: concede.mediana, color: "bg-sky-400/80" }]
      : []),
    ...(nuestro?.valor != null && nuestro.mediana != null && nuestro.puesto != null
      ? [{ clave: "nuestro", rotulo: "Castilla: de cada 10 córners a favor, acaban en remate", detalle: `${nuestro.puesto}.º de ${nuestro.de} (el 1.º es el que más saca)${partidosNuestros > 0 ? ` · ${partidosNuestros} partidos` : ""}${partidosNuestros > 0 && partidosRival > 0 && partidosNuestros !== partidosRival ? ` (${nombre}, ${partidosRival}: ${partidosNuestros < partidosRival ? "nos falta" : "le falta"} ${Math.abs(partidosRival - partidosNuestros) === 1 ? "un partido" : `${Math.abs(partidosRival - partidosNuestros)} partidos`} en la descarga de Wyscout)` : ""}`, valor: nuestro.valor, mediana: nuestro.mediana, color: "bg-[#C8A96B]", objetivo: nuestro.valor < nuestro.mediana }]
      : []),
  ];
  const rivalConcede = filasBarra.find((f) => f.clave === "rival");
  const nosotros = filasBarra.find((f) => f.clave === "nuestro");
  /*
  | EL TITULAR, DE LA MISMA FRANJA QUE EL PUESTO (10/12/2026, fútbol y
  | marketing): salía «concede remate en menos córners que la mediana» con
  | «3,3 frente a 3,3», porque se comparaba sin redondear. Ahora manda la franja
  | de percentil (la misma que `frente`): entre 33 y 67, o con las dos cifras
  | iguales a un decimal, «en la mediana del grupo». Nunca «más» ni «menos» si
  | lo que se ve es lo mismo.
  */
  const franja = (p: { valor: number; mediana: number } | undefined, percentil: number | null | undefined): "alto" | "bajo" | "media" => {
    if (!p || percentil == null || !difClara(p)) return "media";

    return percentil >= 67 ? "alto" : percentil <= 33 ? "bajo" : "media";
  };
  const franjaRival = franja(rivalConcede, concede?.percentil);
  const franjaNuestra = franja(nosotros, nuestro?.percentil);
  const tituloBarra = [
    rivalConcede
      ? franjaRival === "media"
        ? `${nombre} está en la mediana del grupo (${concede?.puesto}.º de ${concede?.de})`
        : `${nombre} concede remate en ${franjaRival === "alto" ? "menos" : "más"} córners que la mediana (${concede?.puesto}.º de ${concede?.de})`
      : "",
    nosotros
      ? `${rivalConcede ? "nosotros" : "Nosotros"}, ${franjaNuestra === "media" ? "en la mediana" : franjaNuestra === "alto" ? "de los que más rematamos de córner" : "de los que menos rematamos de córner"} (${nuestro?.puesto}.º de ${nuestro?.de})`
      : "",
  ]
    .filter(Boolean)
    .join("; ");
  /*
  | 11/12/2026 (fútbol): la orden sube al titular cuando no hay rutina por su
  | dato y nosotros rematamos por debajo de la mediana: «Bloqueo para liberar a
  | Joan: …». El detalle se queda en «Qué hacemos».
  | 14/12/2026 (fútbol y marketing): la conclusión primero («Nos falta
  | rematar…»), la orden después y el rival al final; sin la reserva «nuestro
  | mejor rematador» (sin nombre, no hay orden en el titular) y sin tocar la
  | mayúscula del nombre del rival («huesca está…»).
  */
  /*
  | 27/12/2026 (jueces): el titular, en una línea de 15 palabras como mucho y con
  | la conclusión: «Nos falta rematar córners: 2,2 de cada 10 (20.º de 20; mediana
  | 3,2)». El rival va en su barra y la orden, en «Opción».
  */
  const nosFalta = (!encaje || modo === "nuestro") && nosotros && nuestro?.valor != null && nuestro.mediana != null && nuestro.valor < nuestro.mediana;
  const conclusionNuestra = nosFalta
    ? `Nos falta rematar córners: ${coma(nuestro.valor! / 10)} de cada 10 (${nuestro.puesto}.º de ${nuestro.de}; mediana ${coma(nuestro.mediana! / 10)})`
    : "";
  const tituloCompleto = conclusionNuestra || tituloBarra;
  const baseBarra = [liga?.nombre ? `Wyscout · ${liga.nombre}${liga.temporada ? ` · ${liga.temporada}` : ""}` : "Wyscout", rivalConcede || nosotros ? `${(rivalConcede ? concede?.de : nuestro?.de) ?? 0} equipos` : ""]
    .filter(Boolean)
    .join(" · ");

  return (
    <section aria-label={`Esta semana, contra ${nombre}`} className="lab-aparece rounded-2xl border border-[#C8A96B]/30 bg-[#C8A96B]/[0.06] p-4 sm:p-5">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#C8A96B]">
        <CalendarClock size={13} />
        Esta semana, contra {nombre}
      </p>
      {filasBarra.length > 0 && <BarrasCorner titulo={`${tituloCompleto}.`} filas={filasBarra} base={baseBarra} />}
      {/* En líneas separadas (30/10/2026): el dato del rival con su fuente, y la rutina. */}
      {concede?.valor != null && concede.puesto != null && (
        <div className="mt-2">
          {/*
            LA MISMA UNIDAD QUE «ABP EN DATOS» (30/11/2026, jueces de análisis):
            «45,0 por cada 100» aquí y «por cada 10» allí. Ahora por cada 10, y
            dicho qué se cuenta: córners que acaban en remate (Wyscout); allí se
            cuentan remates (Opta), y un córner puede dar dos.
          */}
          {/* 05/12/2026: con el gráfico arriba, la frase y el puesto no se repiten; queda el volumen y la fuente. */}
          {!rivalConcede && (
            <p className="text-[15px] font-semibold leading-snug text-white/90">
              A {nombre}, {coma(concede.valor / 10)} de cada 10 córners en contra le acaban en remate
              {frente ? `: ${frente}` : ""}.
            </p>
          )}
          {!rivalConcede && (
          <p className="mt-0.5 text-[12.5px] leading-snug text-white/65">
            {`${concede.puesto}.º de ${concede.de} (el 1.º es el que menos concede)`}
            {partidosRival > 0 ? ` · ${partidosRival} partidos` : ""}
            {liga?.nombre ? (
              <span className="ml-1.5 inline-flex items-center gap-0.5 text-white/55">
                <ArrowUpRight size={11} aria-hidden />
                Wyscout · {liga.nombre}
                {liga.temporada ? ` · ${liga.temporada}` : ""}
              </span>
            ) : null}
          </p>
          )}
          {/*
            11/12/2026 (marketing): el volumen, en su bloque y con su unidad en el
            título (córners por partido), para que no se lea contra el 3,3 de arriba.
          */}
          {volumen?.valor != null && volumen.mediana != null && volumen.puesto != null ? (
            <div className="mt-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">Volumen · córners en contra por partido</p>
              <p className="mt-0.5 text-[13px] leading-snug text-white/75">
                <b className="text-[15px] tabular-nums text-white">{coma(volumen.valor)}</b> por partido · mediana {coma(volumen.mediana)} · {volumen.puesto}.º de {volumen.de} (el 1.º es el que menos concede)
                {partidosRival > 0 ? ` · ${partidosRival} partidos` : ""}
              </p>
            </div>
          ) : null}
          {/* 10/12/2026 (marketing y fútbol): la nota de analista, plegada; también en la ayuda de la pantalla. */}
          <details className="group mt-1">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-[12px] font-semibold text-white/60 hover:text-[#C8A96B] [&::-webkit-details-marker]:hidden">
              ¿Por qué no coincide con ABP Ofensivo?
              <ChevronDown size={13} className="transition group-open:rotate-180" aria-hidden />
            </summary>
            <p className="mt-0.5 text-[12px] leading-snug text-white/55">
              Aquí, córners que acaban en remate (Wyscout); en «Frente al rival» de ABP Ofensivo, remates por cada 10 córners (Opta). Un córner puede dar dos remates: por eso allí la cifra sale algo más alta.
            </p>
          </details>
        </div>
      )}
      {defensa && estructura && (
        <p className="mt-2 text-[13.5px] leading-snug text-white/75">
          Defiende el córner {DEFENSA_TEXTO[defensa]}
          {estructura.enZona ? ` (${estructura.enZona} en zona)` : ""}, según su scouting de ABP.
        </p>
      )}
      {x && r ? (
        <p className="mt-2 text-[13.5px] leading-snug text-white/75">
          <span className="font-semibold text-[#C8A96B]">Opción: </span>
          <span className="font-semibold text-white">{nombreRutina}</span> ({nombreRutina !== x.nombre ? `la de ${firma(r)}, con el nuestro` : firma(r)}).{" "}
          {modo === "defensa" && defensa ? (
            `Por qué: ${POR_QUE[defensa]}.`
          ) : modo === "dato" && duro ? (
            "Por qué: lo defienden bien; en corto se evita el duelo en el área."
          ) : modo === "dato" && concede?.valor != null && concede.mediana != null ? (
            <>
              Por qué: conceden remate en {coma(concede.valor / 10)} de cada 10 córners, frente a {coma(concede.mediana / 10)} de mediana
              {rematador ? (
                <>
                  , y un bloqueo libera a{" "}
                  <Link href={hrefJugador("ficha", { id: rematador.id, nombre: rematador.nombre })} className="font-semibold text-[#C8A96B] underline underline-offset-2 hover:text-white">
                    {rematador.nombre}
                  </Link>{" "}
                  ({rematador.base}; Wyscout)
                </>
              ) : null}
              .
            </>
          ) : modo === "nuestro" && rematador && nuestro?.valor != null ? (
            /* 27/12/2026 (jueces): por lo nuestro, no por su defensa, y a comprobar en vídeo. */
            <>
              Por qué: por quién remata mejor, no por su defensa. Rematamos {coma(nuestro.valor / 10)} de cada 10 córners ({nuestro.puesto}.º de {nuestro.de}) y{" "}
              <Link href={hrefJugador("ficha", { id: rematador.id, nombre: rematador.nombre })} className="font-semibold text-[#C8A96B] underline underline-offset-2 hover:text-white">
                {rematador.nombre}
              </Link>{" "}
              es nuestro mejor rematador por arriba en el once ({rematador.base}; Wyscout).{" "}
              <Link href={hrefJugador("seguimiento", { id: rematador.id, nombre: rematador.nombre })} className="whitespace-nowrap text-[12.5px] font-semibold text-[#C8A96B] underline-offset-2 hover:underline">
                Su seguimiento ›
              </Link>
              <span className="mt-1 block text-[12.5px] text-white/65">
                Su defensa del córner no está apuntada: comprobar en vídeo si defienden en zona ·{" "}
                <BotonGolesEnVideo equipo={nombre} lado="contra" className="inline font-semibold text-[#C8A96B] underline underline-offset-2 hover:text-white">
                  Cómo le marcan ›
                </BotonGolesEnVideo>
              </span>
            </>
          ) : null}
        </p>
      ) : null}
      {x && r && (
        <>
          <TareaRutina r={x} porDato={!porDefensa} exito={exitoSemana} tarjetas />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <Cita fuente={x.fuente} />
            <Button icon={FlaskConical} onClick={() => onAlTaller(x, r.id)}>
              Al taller
            </Button>
          </div>
        </>
      )}
      {/*
        SIEMPRE TERMINA EN ALGO QUE SE ENTRENA (10/12/2026, fútbol): con el rival
        en la mediana no hay rutina por su dato, pero el nuestro (de los que menos
        rematamos de córner) sí pide una decisión. La línea sale de lo que ya está
        pintado: nuestro puesto, el rematador y el objetivo del partido.
      */}
      {!(x && r) && nuestro?.valor != null && nuestro.mediana != null && nuestro.puesto != null && (
        <div className="mt-3 rounded-xl border border-emerald-400/30 bg-emerald-400/[0.06] p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-300">Qué hacemos</p>
          {/* 11/12/2026 (marketing): la cifra ya está en la barra; aquí, la orden y el objetivo en una línea. */}
          {/* 14/12/2026 (fútbol): sin rematador con nombre, sólo el objetivo; nada de «nuestro mejor rematador». */}
          {nuestro.valor < nuestro.mediana && !rematador ? null : (
          <p className="mt-1 text-[14px] leading-snug text-white/85">
            {nuestro.valor < nuestro.mediana ? (
              rematador ? (
                <>
                  Rutina de bloqueo para liberar a{" "}
                  <Link href={hrefJugador("ficha", { id: rematador.id, nombre: rematador.nombre })} className="font-semibold text-[#C8A96B] underline underline-offset-2 hover:text-white">
                    {rematador.nombre}
                  </Link>{" "}
                  ({rematador.base}; Wyscout).
                </>
              ) : null
            ) : (
              "Mantener la rutina que ya funciona."
            )}
          </p>
          )}
          <p className="mt-1 text-[13px] leading-snug text-white/70">
            Objetivo: {coma(Math.max(nuestro.valor, nuestro.mediana) / 10)} de cada 10 córners nuestros en remate
            {nuestro.valor < nuestro.mediana ? " (la mediana del grupo, marcada en la barra)" : " (lo que llevamos)"}.
          </p>
        </div>
      )}
      {/* A UN TOQUE (30/11/2026, jueces de análisis): su ABP, su pizarra y el microciclo, con el rival ya elegido. */}
      {/*
        14/12/2026 (fútbol y marketing): un solo enlace a sus goles (sin el «Sus goles ›»
        suelto, que llevaba a lo mismo) y, en el móvil, un degradado en el borde
        derecho que avisa de que la fila sigue.
      */}
      <div className="relative mt-3">
        {/* 27/12/2026 (marketing): a 390 px la tira se cortaba; en el móvil, rejilla de dos columnas. */}
        <EnlacesDelRival equipo={nombre} rivalId={rivalId} incluye={["abp", "goles", "pizarra", "microciclo"]} sinAnalisisDeGoles className="pb-1 max-sm:grid max-sm:grid-cols-2 max-sm:[&>*]:min-w-0 max-sm:[&>*]:justify-center max-sm:[&>*]:text-center" />
      </div>
    </section>
  );
}

function Cita({ fuente, completa = false }: { fuente: Fuente; completa?: boolean }) {
  return (
    <a
      href={fuente.url}
      target="_blank"
      rel="noreferrer"
      className={`mt-1.5 inline-flex max-w-full gap-1 text-[11px] text-white/55 underline-offset-2 hover:text-[#C8A96B] hover:underline ${completa ? "items-start" : "items-center truncate"}`}
    >
      <ArrowUpRight size={11} className={`shrink-0 ${completa ? "mt-0.5" : ""}`} />
      {/* 05/12/2026 (marketing): `completa`, la fuente entera en su línea, sin recortar. */}
      <span className={completa ? "min-w-0 break-words" : "truncate"}>
        {fuente.medio}
        {fuente.fecha ? ` · ${fechaFuente(fuente.fecha)}` : ""}
      </span>
    </a>
  );
}

/** «0,14 frente a 0,08» con «córner cerrado (0,14) frente a abierto (0,08)» → dos barras con su rótulo. */
function parejaDe(d: { valor: string; texto: string }): { rotulo: string; v: number; txt: string }[] | null {
  if (!/frente a/.test(d.valor)) return null;

  const trozos = [...d.texto.replace(/^[^:]*:\s*/, "").matchAll(/(?:frente a\s+)?([^(),:]+?)\s*\((\d+(?:,\d+)?)\s*(%?)\)/g)];

  if (trozos.length !== 2) return null;

  return trozos.map((t) => ({ rotulo: t[1].trim().replace(/^frente a\s+/, ""), v: Number(t[2].replace(",", ".")), txt: `${t[2]}${t[3] ? " %" : ""}` }));
}

function DosBarras({ filas }: { filas: { rotulo: string; v: number; txt: string; nuestro?: boolean }[] }) {
  const tope = Math.max(...filas.map((f) => f.v), 0.0001);

  return (
    <div className="mt-2.5 space-y-1.5" aria-hidden>
      {filas.map((f, i) => (
        <div key={f.rotulo} className="grid grid-cols-[minmax(0,6.5rem)_1fr_auto] items-center gap-2 text-[11.5px]">
          <span className="truncate text-white/60">{f.rotulo}</span>
          <span className="h-2 rounded-full bg-white/[0.06]">
            <span className={`block h-full rounded-full ${i === 0 ? "bg-[#C8A96B]" : "bg-white/35"}`} style={{ width: `${(f.v / tope) * 100}%` }} />
          </span>
          <span className="tabular-nums text-white/70">{f.txt}</span>
        </div>
      ))}
    </div>
  );
}

/*
| EL DATO DE FONDO (05/12/2026, marketing): lo nuestro primero, con la misma
| tarjeta; después, con su rótulo, la referencia de fuera, que no es nuestra
| liga. Las cifras que comparan dos cosas llevan dos barras mínimas. En el
| móvil, una fila que se desliza.
*/
function DatoDeFondo() {
  const { datos } = useAbpLigas();

  /*
  | SIN REPETIR (10/12/2026, fútbol y marketing): «Lo nuestro · 2,3 frente a
  | 3,2» repetía la barra de Castilla de «Esta semana», justo encima. Ahora sólo
  | sale cuando no hay «Esta semana» (sin próximo rival), que es cuando falta.
  */
  const { rival } = useContextoLab();

  const proximo = useProximoRival();

  const hayEstaSemana = Boolean(rival?.equipo || proximo);

  const liga = useMemo(() => datos?.ligas.find((l) => equipoQueCasa(l, "Castilla")) ?? null, [datos]);

  const nuestro = useMemo(() => {
    if (!liga) return null;

    const castilla = equipoQueCasa(liga, "Castilla");

    const p = castilla ? posicionEn(tablaDe(liga), castilla, METRICA.corPctF) : null;

    return p?.valor != null && p.mediana != null && p.puesto != null ? { ...p, valor: p.valor, mediana: p.mediana } : null;
  }, [liga]);

  const fila = "flex gap-3 max-sm:-mx-1 max-sm:snap-x max-sm:snap-mandatory max-sm:overflow-x-auto max-sm:px-1 max-sm:pb-2 sm:grid sm:grid-cols-2 xl:grid-cols-3";
  const tarjeta = "lab-aparece min-w-0 rounded-2xl border p-4 max-sm:w-[80%] max-sm:shrink-0 max-sm:snap-start";

  return (
    <section aria-label="El dato de fondo" className="space-y-3">
      {/* Todas a la vista, sin «Ver 3 más» (30/10/2026, expertos). */}
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">El dato de fondo</p>
      {nuestro && !hayEstaSemana && (
        <div className={fila}>
          <div className={`${tarjeta} border-[#C8A96B]/35 bg-[#C8A96B]/[0.06]`}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">Lo nuestro · {liga?.nombre ?? "nuestra liga"}</p>
            <p className="mt-1 tabular-nums text-3xl font-bold tracking-tight text-[#C8A96B]">
              {coma(nuestro.valor / 10)} <span className="text-lg font-semibold text-white/60">frente a {coma(nuestro.mediana / 10)}</span>
            </p>
            <p className="mt-1 text-[12.5px] leading-snug text-white/70">
              de cada 10 córners nuestros acaban en remate, frente a la mediana del grupo: {nuestro.puesto}.º de {nuestro.de}
            </p>
            <DosBarras
              filas={[
                { rotulo: "Castilla", v: nuestro.valor, txt: coma(nuestro.valor / 10) },
                { rotulo: "Mediana", v: nuestro.mediana, txt: coma(nuestro.mediana / 10) },
              ]}
            />
            <p className="mt-1.5 text-[11px] text-white/55">
              Wyscout{liga?.temporada ? ` · ${liga.temporada}` : ""}
            </p>
          </div>
        </div>
      )}
      <p className="pt-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/60">Referencia de la élite (Premier y Ligue 1): no es nuestra liga</p>
      <div className={fila}>
        {DATOS_CLAVE.map((d) => {
          const pareja = parejaDe(d);

          return (
            <div key={d.texto} className={`${tarjeta} border-white/10 bg-white/[0.03]`}>
              <p className="tabular-nums text-3xl font-bold tracking-tight text-[#C8A96B]">{d.valor}</p>
              <p className="mt-1 text-[12.5px] leading-snug text-white/70">{d.texto}</p>
              {pareja && <DosBarras filas={pareja} />}
              <Cita fuente={d.fuente} />
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function Referentes({ onAlTaller }: { onAlTaller: (rutina: RutinaReferente, referente: string) => void }) {
  const [elegido, setElegido] = useState(REFERENTES[0].id);

  const [busca, setBusca] = useState("");

  const ruta = useRuta();

  const ref = REFERENTES.find((r) => r.id === elegido) ?? REFERENTES[0];

  const hechosRuta = RUTA.filter((x) => ruta.hechos.includes(x.fuente.url)).length;

  const siguienteRuta = RUTA.find((x) => !ruta.hechos.includes(x.fuente.url)) ?? null;

  /* Todo lo que se puede buscar: principios y rutinas de cada referente, y la defensa de la liga. */
  const resultados = useMemo(() => {
    const q = normaliza(busca.trim());

    if (q.length < 2) return [];

    const todo = [
      ...REFERENTES.flatMap((r) => [
        ...r.principios.map((p) => ({ clave: `${r.id}-p-${p.titulo}`, de: r.nombre, refId: r.id, titulo: p.titulo, texto: p.detalle, fuente: p.fuente })),
        ...r.rutinas.map((x) => ({ clave: `${r.id}-r-${x.id}`, de: r.nombre, refId: r.id, titulo: x.nombre, texto: x.pasos.join(" "), fuente: x.fuente })),
      ]),
      ...DEFENSA.map((p) => ({ clave: `def-${p.titulo}`, de: "Defender en la élite", refId: "", titulo: p.titulo, texto: p.detalle, fuente: p.fuente })),
    ];

    return todo.filter((x) => normaliza(`${x.titulo} ${x.texto} ${x.de}`).includes(q));
  }, [busca]);


  const [soloDe, setSoloDe] = useState("");

  const [tarjeta, setTarjeta] = useState(0);

  const carrusel = useRef<HTMLDivElement>(null);

  /*
  | 14/12/2026 (marketing): la biblioteca, conectada con «Esta semana». Si su
  | scouting dice cómo defiende el córner el rival, las rutinas pensadas contra
  | esa defensa van primero con «Encaja con …». Sin ese dato, el orden de
  | siempre y sin etiqueta.
  */
  const { rival: rivalLab } = useContextoLab();
  const proximoLab = useProximoRival();
  const nombreRival = rivalLab?.equipo || proximoLab || "";
  const defensaRival = rivalLab?.corner ? (rivalLab.corner.tipo === "zonal" ? "zona" : rivalLab.corner.tipo) : null;
  const encajaCon = (x: RutinaReferente) => Boolean(defensaRival && nombreRival && x.tipo === "corner" && x.defensa === defensaRival);
  const biblioteca = REFERENTES.flatMap((r) => r.rutinas.map((x) => ({ r, x })))
    .filter(({ r }) => !soloDe || r.id === soloDe)
    .sort((a, b) => Number(encajaCon(b.x)) - Number(encajaCon(a.x)));

  const alScroll = () => {
    const c = carrusel.current;

    if (!c || !c.firstElementChild) return;

    const ancho = (c.firstElementChild as HTMLElement).offsetWidth + 12;

    setTarjeta(Math.min(biblioteca.length - 1, Math.max(0, Math.round(c.scrollLeft / ancho))));
  };

  const verEnBiblioteca = (id: string) => {
    setSoloDe(id);
    setTarjeta(0);
    carrusel.current?.scrollTo({ left: 0 });
    document.getElementById("biblioteca-rutinas")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="space-y-5">
      {/* ------------------------ BUSCADOR -------------------------------- */}
      <label className="relative block max-w-xl">
        <span className="sr-only">Buscar en los referentes</span>
        <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-white/35" />
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar: bloqueo, portero, corto, barrera, segundo palo…"
          className="w-full rounded-2xl border border-white/10 bg-white/[0.04] py-2.5 pl-10 pr-10 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#C8A96B]/50"
        />
        {busca && (
          <button type="button" aria-label="Borrar la búsqueda" onClick={() => setBusca("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-white/40 hover:text-white">
            <X size={14} />
          </button>
        )}
      </label>

      {busca.trim().length >= 2 && (
        <section aria-live="polite" className="space-y-2">
          <p className="text-[11px] uppercase tracking-[0.18em] text-white/40">
            {resultados.length ? `${resultados.length} ${resultados.length === 1 ? "resultado" : "resultados"}` : "Nada con esa palabra: prueba con otra"}
          </p>
          <div className="grid gap-2 md:grid-cols-2">
            {resultados.slice(0, 12).map((x) => (
              <article key={x.clave} className="lab-aparece min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#C8A96B]">{x.de}</p>
                <p className="mt-1 text-sm font-semibold text-white/90">{x.titulo}</p>
                <p className="mt-0.5 line-clamp-3 text-[12.5px] leading-snug text-white/60">{x.texto}</p>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                  <Cita fuente={x.fuente} />
                  {x.refId && (
                    <button
                      type="button"
                      onClick={() => {
                        setElegido(x.refId);
                        setBusca("");
                      }}
                      className="text-[11px] font-semibold text-white/55 underline-offset-2 hover:text-white hover:underline"
                    >
                      Ver su ficha
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* ------------------------ ESTA SEMANA ------------------------------ */}
      <EstaSemana onAlTaller={onAlTaller} />

      {/* ------------------------ LA BIBLIOTECA --------------------------- */}
      <div id="biblioteca-rutinas" className="scroll-mt-32">
      <Panel title="Biblioteca de rutinas" subtitle="Las de los referentes, dibujadas a partir de su fuente: al taller llegan colocadas y listas para reproducir" icon={Library}>
        {soloDe && (
          <p className="mb-3 flex flex-wrap items-center gap-2 text-[12px] text-white/60">
            Sólo las de {REFERENTES.find((r) => r.id === soloDe)?.nombre}.
            <button type="button" onClick={() => setSoloDe("")} className="font-semibold text-[#C8A96B] underline-offset-2 hover:underline">
              Ver todas
            </button>
          </p>
        )}
        {/* Qué es cada letra de las mini pizarras, fija (30/10/2026, expertos). 11/12/2026 (marketing): en el móvil, una fila que se desliza en vez de cinco líneas. */}
        <p className="-mx-1 mb-3 flex gap-x-3 gap-y-1 overflow-x-auto whitespace-nowrap px-1 pb-1 text-[12px] text-white/60 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:whitespace-normal sm:px-0 sm:pb-0">
          <span className="shrink-0 font-semibold text-white/50 sm:hidden">Letras:</span>
          {LEYENDA_LETRAS.map((l) => (
            <span key={l.letra} className="inline-flex shrink-0 items-center gap-1">
              <b className="font-bold text-white/85">{l.letra}</b> {l.texto}
            </span>
          ))}
        </p>
        <p className="mb-2 text-right text-[11px] tabular-nums text-white/45 sm:hidden" aria-live="polite">
          {Math.min(tarjeta + 1, biblioteca.length)} de {biblioteca.length}
        </p>
        <div
          ref={carrusel}
          onScroll={alScroll}
          className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-2 sm:mx-0 sm:grid sm:snap-none sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 xl:grid-cols-4"
        >
          {biblioteca.map(({ r, x }) => {
            const esquema = ESQUEMAS[x.id];

            return (
              <article key={x.id} className="lab-aparece flex w-[85%] shrink-0 snap-center flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02] sm:w-auto sm:min-w-0 sm:shrink">
                {esquema && <MiniPizarra rutina={{ nombre: x.nombre, senal: "", tipo: x.tipo, lado: "ofensivo", contra: "cualquiera", roles: esquema.roles, balon: esquema.balon }} porId={SIN_JUGADORES} />}
                <div className="flex flex-1 flex-col p-3.5">
                  {encajaCon(x) && (
                    <p className="mb-1.5 inline-flex w-fit items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-400/10 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-300">
                      <Check size={11} aria-hidden /> Encaja con {nombreRival}: defiende {DEFENSA_TEXTO[x.defensa!]}
                    </p>
                  )}
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#C8A96B]">
                    {firma(r)}
                  </p>
                  <p className="mt-1 text-[13.5px] font-semibold leading-snug text-white/90">{x.nombre}</p>
                  <p className="mt-0.5 text-[11.5px] text-white/45">
                    {etiqueta(TIPOS, x.tipo)}
                    {x.contra ? ` · contra ${x.contra}` : ""}
                  </p>
                  <TareaRutina r={x} plegable />
                  {/* 05/12/2026 (marketing): la fuente entera en su línea y «Al taller» abajo, a la misma altura en todas. */}
                  <div className="mt-auto pt-2.5">
                    <Cita fuente={x.fuente} completa />
                    <div className="mt-2 flex justify-end">
                      <Button icon={FlaskConical} onClick={() => onAlTaller(x, r.id)}>
                        Al taller
                      </Button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </Panel>
      </div>

      {/* ------------------------ EL DATO DE FONDO ------------------------- */}
      {/* 10/12/2026 (marketing): detrás de la biblioteca; lo útil (Esta semana → rutinas) va seguido. Sigue todo a la vista (30/10/2026). */}
      <DatoDeFondo />

      {/* ------------------------ ELEGIR REFERENTE ------------------------ */}
      {/* En el móvil, una fila que se desliza y no siete bloques apilados (30/10/2026). */}
      <div className="flex gap-2 pb-1 max-sm:-mx-1 max-sm:snap-x max-sm:overflow-x-auto max-sm:px-1 max-sm:[scrollbar-width:none] sm:flex-wrap" role="tablist" aria-label="Referentes">
        {REFERENTES.map((r) => {
          const activo = r.id === elegido;

          return (
            <button
              key={r.id}
              type="button"
              role="tab"
              aria-selected={activo}
              onClick={() => setElegido(r.id)}
              className={`shrink-0 snap-start rounded-2xl border px-4 py-2.5 text-left transition ${r.id === "brentford" ? "border-dashed " : ""}${
                activo ? "border-[#C8A96B]/60 bg-[#C8A96B]/10" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]"
              }`}
            >
              <span className={`flex items-center gap-1.5 text-sm font-semibold ${activo ? "text-[#C8A96B]" : "text-white/85"}`}>
                {r.id === "brentford" && <Users size={13} aria-hidden />}
                {r.nombre}
              </span>
              {r.id === "brentford" ? <span className="block text-[11px] text-white/45">Córners del Brentford, de Jover y Georgson</span> : r.club !== r.nombre && <span className="block text-[11px] text-white/45">{r.club}</span>}
            </button>
          );
        })}
      </div>

      {/* ------------------------ LA FICHA -------------------------------- */}
      <section key={ref.id} className="lab-aparece overflow-hidden rounded-3xl border border-white/10 bg-white/[0.03]">
        <div className="relative px-5 py-6 sm:px-8">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#C8A96B]/10 blur-3xl" />
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#C8A96B] sm:tracking-[0.3em]">
            <span className="sm:hidden">{rolCorto(ref.rol, ref.club)}</span>
            <span className="hidden sm:inline">{ref.rol}</span>
          </p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">{ref.nombre}</h2>
          <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-white/70">{ref.lema}</p>

          {ref.cifras.length > 0 && (
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {ref.cifras.map((c) => (
                <div key={c.texto} className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
                  <p className="tabular-nums text-2xl font-bold text-white">{c.valor}</p>
                  <p className="mt-0.5 text-[12px] leading-snug text-white/55">{c.texto}</p>
                  <Cita fuente={c.fuente} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="grid gap-5 border-t border-white/10 px-5 py-6 sm:px-8 lg:grid-cols-2">
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">
              <Sparkles size={13} className="text-[#C8A96B]" />
              Principios
            </h3>
            <ol className="mt-3 space-y-3">
              {ref.principios.map((p, i) => (
                <li key={p.titulo} className="flex gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#C8A96B]/15 text-[11px] font-bold text-[#C8A96B]">{i + 1}</span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white/90">{p.titulo}</p>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-white/60">{p.detalle}</p>
                    <Cita fuente={p.fuente} />
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="min-w-0 space-y-4">
            {ref.rutinas.length > 0 && (
              <button
                type="button"
                onClick={() => verEnBiblioteca(ref.id)}
                className="inline-flex items-center gap-2 rounded-xl border border-[#C8A96B]/40 bg-[#C8A96B]/[0.08] px-3.5 py-2.5 text-[13px] font-semibold text-[#C8A96B] transition hover:bg-[#C8A96B]/15"
              >
                <Library size={14} />
                Ver sus rutinas en la biblioteca
              </button>
            )}

            {ref.recursos.length > 0 && (
              <div>
                <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">
                  <GraduationCap size={13} className="text-[#C8A96B]" />
                  Para formarse
                </h3>
                <ul className="mt-3 space-y-2">
                  {ref.recursos.map((r) => (
                    <li key={r.url}>
                      <a
                        href={r.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 transition hover:border-[#C8A96B]/40"
                      >
                        <BookOpen size={15} className="shrink-0 text-[#C8A96B]" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium text-white/85">{r.titulo}</span>
                          <span className="block truncate text-[11px] text-white/45">
                            {r.medio} · {r.tipo}
                            {r.fecha ? ` · ${fechaFuente(r.fecha)}` : ""}
                          </span>
                        </span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            r.gratis ? "bg-emerald-400/15 text-emerald-300" : "bg-white/10 text-white/50"
                          }`}
                        >
                          {r.gratis ? "Gratis" : "De pago"}
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ------------------------ RUTA DE APRENDIZAJE ---------------------- */}
      <Panel title="Ruta de aprendizaje" subtitle="Todo gratis, en orden: se marca cada lección al terminarla" icon={Route}>
        {/* 05/12/2026 (marketing): barra de progreso con la cifra y la próxima lección destacada. */}
        <div className="mb-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p className="text-[13px] font-semibold text-white/85">
              <span className="tabular-nums text-[#C8A96B]">{hechosRuta}</span> de {RUTA.length} hechas
            </p>
            {siguienteRuta ? (
              <a href={siguienteRuta.fuente.url} target="_blank" rel="noreferrer" className="min-w-0 text-[12.5px] font-semibold text-[#C8A96B] underline-offset-2 hover:underline">
                Siguiente: {siguienteRuta.para} ›
              </a>
            ) : (
              <p className="text-[12.5px] font-semibold text-emerald-300">Ruta completa</p>
            )}
          </div>
          <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuemin={0} aria-valuemax={RUTA.length} aria-valuenow={hechosRuta} aria-label="Ruta de aprendizaje">
            <div className="h-full rounded-full bg-[#C8A96B] transition-all" style={{ width: `${(hechosRuta / RUTA.length) * 100}%` }} />
          </div>
        </div>
        <ol className="grid gap-2 md:grid-cols-2">
          {RUTA.map((x, i) => {
            const hecho = ruta.hechos.includes(x.fuente.url);
            const esSiguiente = siguienteRuta === x;

            return (
              <li
                key={x.fuente.url}
                className={`flex min-w-0 items-start gap-3 rounded-xl border p-3 transition ${hecho ? "border-[#C8A96B]/40 bg-[#C8A96B]/[0.06]" : esSiguiente ? "border-[#C8A96B]/70 bg-white/[0.05] ring-1 ring-[#C8A96B]/40" : "border-white/10 bg-white/[0.02]"}`}
              >
                <button
                  type="button"
                  aria-pressed={hecho}
                  aria-label={hecho ? `Marcar «${x.para}» como pendiente` : `Marcar «${x.para}» como hecho`}
                  onClick={() => ruta.conmuta(x.fuente.url)}
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold transition ${hecho ? "bg-[#C8A96B] text-black" : "bg-white/10 text-white/55 hover:bg-white/20"}`}
                >
                  {hecho ? <Check size={13} /> : i + 1}
                </button>
                <div className="min-w-0">
                  {esSiguiente && <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">La siguiente</p>}
                  <p className="text-[13px] font-semibold leading-snug text-white/90">{x.para}</p>
                  <a href={x.fuente.url} target="_blank" rel="noreferrer" className="mt-0.5 inline-flex max-w-full items-center gap-1 text-[11.5px] text-white/50 underline-offset-2 hover:text-[#C8A96B] hover:underline">
                    <ArrowUpRight size={11} className="shrink-0" />
                    <span className="truncate">
                      {x.fuente.medio}
                      {x.fuente.fecha ? ` · ${fechaFuente(x.fuente.fecha)}` : ""}
                    </span>
                  </a>
                </div>
              </li>
            );
          })}
        </ol>
      </Panel>

      {/* ------------------------ DEFENDER -------------------------------- */}
      <Panel title="Cómo se defiende en la élite" subtitle="Lo que hacen los equipos que menos encajan de córner" icon={Shield}>
        <div className="grid gap-3 md:grid-cols-2">
          {DEFENSA.map((p) => (
            <div key={p.titulo} className="min-w-0 rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
              <p className="text-sm font-semibold text-white/90">{p.titulo}</p>
              <p className="mt-0.5 text-[13px] leading-relaxed text-white/60">{p.detalle}</p>
              <Cita fuente={p.fuente} />
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
