"use client";

import { Antetitulo, nombreEnMenu } from "@/components/ui/Migas";
import { Sidebar } from "@/components/ui/sidebar";
import { EstadoError, Hueso } from "@/components/ui/estados";
import { chipInk } from "@/lib/theme";
import { Topbar } from "@/components/ui/topbar";
import { useSaveGuard } from "@/hooks/useSaveGuard";
import { useAutoSave } from "@/hooks/useAutoSave";
import { useRemoteDoc } from "@/hooks/useRemoteDoc";
import { guardaEnLaHoja, leeRivales } from "@/lib/hojaRivales";
import { traeJson } from "@/lib/hojaCsv";
import { mismoClub } from "@/lib/rivals/mismoClub";
import { conTildes } from "@/lib/rivals/tildes";
import { esEtiquetaDebil } from "@/lib/rivals/youtube-listas";
import { centralesDelAnalista, fraseCentrales, sinAusentes } from "@/lib/rivals/lectura-analista";
import { estaFuera } from "@/lib/rivals/bajas";
import { sinErratas } from "@/lib/rivals/erratas";
import { completaNombres, conNombresDeLaPlantilla, type FichaNombre } from "@/lib/rivals/completa-nombres";

/*
| El texto del analista con los nombres de la plantilla (07/11/2026): primero
| se completa el nombre de pila suelto y luego se corrige lo escrito de
| memoria («Hidalgo» → Fidalgo, «23. Javi J.» → 23 · Javi Jiménez). Una frase
| que se queda en una coma («Interiores pueden perseguir,») acaba en punto.
*/
const conPlantilla = (texto: string, nombres: string[], fichas: FichaConCompleto[]) =>
  conNombresDeLaPlantilla(completaNombres(conPilaDeLaHoja(texto, fichas), nombres), fichas).replace(/[,;:]\s*$/, ".");

/** La ficha con el nombre completo de la hoja (JUGADOR), además del corto de la plantilla. */
type FichaConCompleto = FichaNombre & { completo?: string };

const sinTildes = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/*
| «Alberto» → «A. González» (20/11/2026, jueces de fútbol): el analista
| escribe el nombre de pila y la plantilla lo abrevia, así que completaNombres
| no lo encuentra. Se busca en el nombre completo de la hoja: si el nombre de
| pila es de uno solo de la plantilla, va el corto de su ficha. Lo ambiguo
| («Javi», dos en la plantilla) se queda como está.
*/
function conPilaDeLaHoja(texto: string, fichas: FichaConCompleto[]): string {
  if (!texto || !fichas.some((f) => f.completo && f.completo !== f.nombre)) return texto;

  const porPila = new Map<string, Set<string>>();

  for (const f of fichas) {
    for (const nombre of [f.completo ?? "", f.nombre]) {
      const pila = nombre.trim().split(/\s+/)[0] ?? "";

      if (pila.length < 3 || pila.endsWith(".")) continue;

      const k = sinTildes(pila);

      if (!porPila.has(k)) porPila.set(k, new Set());
      porPila.get(k)!.add(f.nombre);
    }
  }

  return texto.replace(/(?<![\p{L}\p{N}.])(\p{Lu}\p{L}{2,})(?![\p{L}\p{N}])(?!\s+\p{Lu})/gu, (pila: string) => {
    const quien = porPila.get(sinTildes(pila));

    if (!quien || quien.size !== 1) return pila;

    const corto = [...quien][0];

    /* Si el corto ya empieza por ese nombre, completaNombres hace el resto; si ya sale en el texto, no se repite. */
    return sinTildes(corto).startsWith(sinTildes(pila)) || sinTildes(texto).includes(sinTildes(corto)) ? pila : corto;
  });
}
import { comoNombre } from "@/lib/duelos-onces";
import { formatea } from "@/lib/data-analisis/metricas";
import { aJornada, claveFecha } from "@/lib/abp/jornada";
import { POR_VENIR, cargaOrdenRivales, claveDeHoy, jornadaJugada, proximosEnfrentamientos } from "@/lib/rivals/orden-calendario";
import { toast } from "sonner";
import { AutoSaveStatus } from "@/components/save-guard/AutoSaveStatus";
import { ColumnasPerdidas } from "@/components/save-guard/ColumnasPerdidas";
import RecursosRival, {
  type RecursoFijo,
} from "@/components/rivals/RecursosRival";
import { EscudoEquipo } from "@/components/rivals/EscudoEquipo";
import { DatosDelRival } from "@/components/rivals/DatosDelRival";
import { AccesosDelRival } from "@/components/rivals/AccesosDelRival";
import { PorDondeAtaca } from "@/components/rivals/PorDondeAtaca";
import { BarrasAmenaza, EnlacesAmenaza, titularDeAmenaza, useAmenazaDelRival } from "@/components/rivals/AmenazaDelRival";
import { useAmenazaAbp } from "@/components/rivals/AmenazaAbp";
import { useOptaLigero } from "@/hooks/useOptaLigero";
import { CASTILLA_OPTA } from "@/lib/opta";
import { casaEquipo } from "@/lib/opta-eventos";
import { partidosPorEquipo } from "@/lib/opta-evolucion";
import { presionSalida } from "@/lib/rivals/presion-salida";
import { conRivalEnUrl } from "@/lib/rivals/rival-en-curso";
import { useRivalPerfiles } from "@/hooks/useRivalPerfiles";
import { EvolucionComparada } from "@/components/rivals/EvolucionComparada";
import { CambioModelo } from "@/components/rivals/CambioModelo";
import { CostePerdida } from "@/components/rivals/CostePerdida";
import { ContraTrasRobo } from "@/components/rivals/ContraTrasRobo";
import { PresionSalida } from "@/components/rivals/PresionSalida";
import { AmplitudBanda } from "@/components/rivals/AmplitudBanda";
import { ProgresionRival } from "@/components/rivals/ProgresionRival";
import { BalonEspalda } from "@/components/rivals/BalonEspalda";
import { PasesQueConcede } from "@/components/rivals/PasesQueConcede";
import { TrasDespeje } from "@/components/rivals/TrasDespeje";
import { BalonYXg } from "@/components/rivals/BalonYXg";
import { PasePrevio } from "@/components/rivals/PasePrevio";
import { PorArriba } from "@/components/rivals/PorArriba";
import { PorteroConBalon } from "@/components/rivals/PorteroConBalon";
import { LineaDefensa } from "@/components/rivals/LineaDefensa";
import { EsquemaAdversario } from "@/components/rivals/EsquemaAdversario";
import { CorreccionesEnJuego } from "@/components/rivals/CorreccionesEnJuego";
import { RepliegueParte } from "@/components/rivals/RepliegueParte";
import { LineasRival } from "@/components/rivals/LineasRival";
import { TerciosRival } from "@/components/rivals/TerciosRival";
import { RedPasesRival } from "@/components/rivals/RedPasesRival";
import { SociedadesRival } from "@/components/rivals/SociedadesRival";
import { SalidaPivote } from "@/components/rivals/SalidaPivote";
import { JuegoDirecto } from "@/components/rivals/JuegoDirecto";
import { VelocidadProgresion } from "@/components/rivals/VelocidadProgresion";
import { RepartoXg } from "@/components/rivals/RepartoXg";
import { EmbudoAtaque } from "@/components/rivals/EmbudoAtaque";
import { SegunMarcador } from "@/components/rivals/SegunMarcador";
import { AvisoLento } from "@/components/rivals/AvisoLento";
import { useRivalRapido } from "@/hooks/useRivalRapido";
import { TiraJornadas } from "@/components/rivals/TiraJornadas";
import { EntrenadorEnBarra, FiltroEntrenador, RecorteProveedor } from "@/components/rivals/FiltroEntrenador";
import { useRecorte } from "@/lib/rivals/recorte-partidos";
import { useRivalInforme } from "@/hooks/useRivalInforme";
import { findInforme } from "@/lib/rivals/informe";
import { useDuelosClave } from "@/hooks/useDuelosClave";
import { dibujoDeLaTemporada, dibujoParecido } from "@/lib/rivals/posiciones-temporada";
import { useEscudos } from "@/hooks/useEscudos";
import { useLento } from "@/hooks/useLento";
import { useAdmin } from "@/hooks/useAdmin";
import Link from "next/link";
import { BarraBanda, Bloque, ESTADO, InfoTip, Pastilla } from "@/components/ui/kit";
import { tinta } from "@/components/data/graficas";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Loader2,
  MapPin,
  Pencil,
} from "lucide-react";

/* Los campos que la hoja RIVALES no tiene viven aquí, en Supabase, con el
   `ID` del rival por clave. Ver `CAMPOS_REMOTOS`, más abajo. */
const EXTRA_DOC_KEY = "scout-rival-colectivo-extra";
const EXTRA_DOC_KIND = "scout-rival";

type Rival = Record<string, string>;

/** Lo que la hoja no guarda: `{ "RIV-01": { CAMPO: "texto" } }`. */
type Extras = Record<string, Record<string, string>>;

import {
  CONCLUSIONES,
  SECTIONS,
  type FieldDef,
} from "@/lib/rivals/scout-colectivo-campos";

const ALL_FIELDS = [
  ...SECTIONS.flatMap((s) => s.bloques.flatMap((b) => b.campos)),
  ...CONCLUSIONES,
];

/** Los que no van a la hoja. Se resuelve una vez, no en cada tecla. */
const CAMPOS_REMOTOS = new Set(
  ALL_FIELDS.filter((f) => f.remoto).map((f) => f.campo),
);

/*
| Las columnas de la hoja que se editan en esta pantalla: el informe, los
| datos del partido de la cabecera y los recursos fijos. Es lo único que se
| manda encima de la fila recién leída; el resto de la fila —el plan de
| partido, sobre todo— se deja como esté en la hoja.
*/
const CAMPOS_DE_ESTA_PANTALLA = [
  ...ALL_FIELDS.filter((f) => !f.remoto).map((f) => f.campo),
  "JORNADA",
  "FECHA",
  "LOCAL_VISITANTE",
  "VIDEO",
  "HUDL_PLAYLIST",
  "DOC",
];

/* Sin «Datos y recursos» (30/10/2026): llevaba al selector de jornada, sin datos ni recursos. */
const NAV = [
  { id: "ofensivo", label: "Fase ofensiva" },
  { id: "defensivo", label: "Fase defensiva" },
  { id: "conclusiones", label: "Conclusiones" },
  /* 04/12/2026 (juez de fútbol): la estructura (base, entre líneas, bloques) sin bajar tres pantallas. */
  { id: "estructura-rival", label: "Estructura" },
  /* 24/12/2026: los capítulos de los gráficos, por fases del juego. */
  { id: "rival-dibujo", label: "1 · Dibujo" },
  { id: "rival-salida", label: "2 · Salida" },
  { id: "rival-progresion", label: "3 · Progresión" },
  { id: "rival-finalizacion", label: "4 · Ataque final" },
  { id: "rival-transiciones", label: "5 · Transiciones" },
  { id: "rival-sin-balon", label: "6 · Sin balón" },
  /* 10/11/2026: Wyscout y Opta del rival juntos (components/rivals/DatosDelRival.tsx). */
  { id: "datos-rival", label: "Datos del rival" },
];

/**
 * Un capítulo de los gráficos de «Cómo juega» (24/12/2026): número, título y la
 * pregunta que responde. Si ningún gráfico de dentro tiene datos (todos
 * devuelven null), el cuerpo queda vacío y el capítulo entero no se pinta.
 */
function Capitulo({ id, numero, titulo, pregunta, children }: { id: string; numero: string; titulo: string; pregunta: string; children: React.ReactNode }) {
  /* 31/12/2026: con el filtro de entrenador puesto, cada capítulo dice de qué tramo habla. */
  const recorte = useRecorte();
  return (
    <section id={id} className="mt-10 scroll-mt-20 has-[>.capitulo-cuerpo:empty]:hidden">
      <header className="mb-4 flex items-start gap-3 border-b border-white/10 pb-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#C8A96B]/15 font-mono text-sm font-bold text-[#C8A96B]">{numero}</span>
        <span className="min-w-0">
          <h2 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xl font-bold leading-tight tracking-tight text-white sm:text-2xl">
            {titulo}
            {recorte && (
              <Pastilla color="#F59E0B">{`${recorte.etiqueta || `con ${recorte.nombre || "su entrenador"}`}${recorte.partidos ? ` · ${recorte.partidos} ${recorte.partidos === 1 ? "partido" : "partidos"}` : ""}`}</Pastilla>
            )}
          </h2>
          <p className="mt-0.5 text-[13px] text-white/60">{pregunta}</p>
        </span>
      </header>
      <div className="capitulo-cuerpo">{children}</div>
    </section>
  );
}

function formatDate(value?: string, sinAnio = false) {
  if (!value) return "";

  /* «05/10/2026» lo leía `new Date` a la americana (5 de mayo) y con día
     mayor que 12 no la entendía: se pasa antes por `claveFecha`, y se monta
     a mediodía de aquí para no caer en el día de al lado (19/10/2026).
     Menos un instante con zona («…T22:00:00.000Z», la medianoche de Madrid
     que manda la hoja): `claveFecha` lo recorta y daría el día anterior, así
     que ése va tal cual por `new Date`, que lo pasa a la hora de aquí. */
  const conZona = /T\d{2}:\d{2}.*(Z|[+-]\d{2}:?\d{2})$/.test(value);
  const clave = conZona ? "" : claveFecha(value);
  const date = clave ? new Date(`${clave}T12:00:00`) : new Date(value);

  return Number.isNaN(date.getTime())
    ? value
    : date
        .toLocaleDateString("es-ES", {
          day: "2-digit",
          month: "short",
          ...(sinAnio ? {} : { year: "numeric" }),
        })
        .replace(/\.$/, "");
}

/* La fecha con su día de la semana: «sáb 31 oct» (30/10/2026). */
function fechaConDia(value?: string) {
  if (!value) return "";

  const conZona = /T\d{2}:\d{2}.*(Z|[+-]\d{2}:?\d{2})$/.test(value);
  const clave = conZona ? "" : claveFecha(value);
  const date = clave ? new Date(`${clave}T12:00:00`) : new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  const dia = date.toLocaleDateString("es-ES", { weekday: "short" }).replace(/\.$/, "");

  return `${dia} ${formatDate(value, true)}`;
}

/* Un campo con sólo «-», «—», «–» o «.» es un hueco que dejó el analista, no un dato (29/10/2026). */
function esVacio(texto: string) {
  return /^[\s\-—–.]*$/.test(texto);
}

/*
| Las siglas que usa el analista al escribir (29/10/2026). Al pie del informe
| salen sólo las que aparecen en el texto: lo que no está no se explica.
| La sigla tiene que ir suelta, no dentro de otra palabra («CRUCE» no es CR).
*/
const SIGLAS: { sigla: string; patron: RegExp; significado: string }[] = [
  { sigla: "PT", patron: /(?<![\p{L}\d])PTs?(?![\p{L}\d])/u, significado: "portero" },
  { sigla: "CT", patron: /(?<![\p{L}\d])CTs?(?![\p{L}\d])/u, significado: "central" },
  { sigla: "LT", patron: /(?<![\p{L}\d])LTs?(?![\p{L}\d])/u, significado: "lateral" },
  { sigla: "MC / MCs", patron: /(?<![\p{L}\d])MCs?(?![\p{L}\d])/u, significado: "mediocentro(s)" },
  { sigla: "MP", patron: /(?<![\p{L}\d])MPs?(?![\p{L}\d])/u, significado: "mediapunta" },
  { sigla: "EX", patron: /(?<![\p{L}\d])EXs?(?![\p{L}\d])/u, significado: "extremo" },
  { sigla: "DC", patron: /(?<![\p{L}\d])DCs?(?![\p{L}\d])/u, significado: "delantero centro" },
  { sigla: "CP", patron: /(?<![\p{L}\d])CP(?![\p{L}\d])/u, significado: "ataque posicional" },
  { sigla: "CR", patron: /(?<![\p{L}\d])CR(?![\p{L}\d])/u, significado: "contraataque" },
  /* 29/10/2026: a estas tres se les habían caído las barras del patrón ([p{L}d]). */
  { sigla: "MdJ", patron: /(?<![\p{L}\d])MdJ(?![\p{L}\d])/u, significado: "día de partido (MD-1: un día antes)" },
  { sigla: "Z1 / Z2", patron: /(?<![\p{L}\d])Z[123](?![\p{L}\d])/u, significado: "zonas del campo" },
  { sigla: "PTO", patron: /(?<![\p{L}\d])PTO(?![\p{L}\d])/u, significado: "portero" },
  { sigla: "Intervalo", patron: /(?<![\p{L}\d])intervalos?(?![\p{L}\d])/iu, significado: "distancia entre líneas (o entre dos jugadores de la misma línea)" },
  { sigla: "ABP", patron: /(?<![\p{L}\d])ABPs?(?![\p{L}\d])/u, significado: "balón parado" },
  /* 08/11/2026 (jueces): EXI, «interiores», «base» y los dibujos con portero salían sin explicar. */
  { sigla: "EXI / EXD", patron: /(?<![\p{L}\d])EX[ID]s?(?![\p{L}\d])/u, significado: "extremo izquierdo / extremo derecho" },
  { sigla: "Interiores", patron: /(?<![\p{L}\d])[Ii]nteriores(?![\p{L}\d])/u, significado: "centrocampistas que juegan por delante del pivote, uno a cada lado (el 8 y el 10)" },
  { sigla: "Base", patron: /(?<![\p{L}\d])[Bb]ase(?![\p{L}\d])/u, significado: "en la salida, la base es el mediocentro que recibe de los centrales para iniciar" },
  /* 20/11/2026 (jueces de fútbol): INT y «3ª altura» salían en las fases sin explicar. */
  { sigla: "INT", patron: /(?<![\p{L}\d])INTs?(?![\p{L}\d])/u, significado: "interior (centrocampista por delante del pivote)" },
  { sigla: "3ª altura", patron: /(?<![\p{L}\d])[123][ºªo]\s+altura(?![\p{L}\d])/u, significado: "las alturas son las líneas del rival: 1ª, sus delanteros; 2ª, sus medios; 3ª, su defensa" },
  { sigla: "1-4-1-3-2", patron: /(?<![\p{L}\d-])1-\d(?:-\d){2,3}(?![\p{L}\d-])/u, significado: "dibujo contando al portero (el «1-»): 1-4-2-3-1 es el 4-2-3-1" },
];

/*
| Las siglas, explicadas donde se leen (30/10/2026): cada una lleva su
| significado al pasar el ratón o al tocarla, en vez de mandar a buscarlo al
| glosario del pie. Se buscan todas a la vez con un solo patrón.
*/
const PATRON_SIGLAS = new RegExp(SIGLAS.map((s) => `(?:${s.patron.source})`).join("|"), "gu");

function conSiglas(texto: string): React.ReactNode[] {
  const trozos: React.ReactNode[] = [];
  let desde = 0;

  for (const m of texto.matchAll(PATRON_SIGLAS)) {
    const sigla = SIGLAS.find((s) => new RegExp(`^(?:${s.patron.source})$`, s.patron.flags).test(m[0]));

    if (!sigla || m.index === undefined) continue;

    if (m.index > desde) trozos.push(texto.slice(desde, m.index));

    trozos.push(
      <abbr
        key={`${m.index}-${m[0]}`}
        title={sigla.significado}
        tabIndex={0}
        className="cursor-help underline decoration-dotted decoration-white/40 underline-offset-2"
      >
        {m[0]}
      </abbr>,
    );

    desde = m.index + m[0].length;
  }

  if (desde < texto.length) trozos.push(texto.slice(desde));

  return trozos;
}

/*
| «Dónde hacerles daño» (30/10/2026): la primera línea de los campos en los
| que el analista ya ha escrito sus puntos débiles. Si están vacíos, el
| bloque no sale.
*/
const CAMPOS_DANO: { campo: string; rotulo: string }[] = [
  { campo: "DEF_BLOQUE_MEDIO_ESPALDA", rotulo: "Su espalda en bloque medio" },
  { campo: "DEF_BLOQUE_ALTO_ESPALDA", rotulo: "Su espalda en bloque alto" },
  { campo: "DEF_REINICIO_JUGADORES_DEBILES", rotulo: "Débil en su presión" },
  /* «Su presión» y no «Quién activa…»: el texto no nombra a nadie (30/10/2026). */
  { campo: "DEF_REINICIO_ACTIVOS_PRESION", rotulo: "Su presión" },
  { campo: "DEF_AREA_JUGADOR_DEBIL", rotulo: "Débil en su área" },
  { campo: "TRANSICION_DEF_DIFICULTADES_ESPALDA", rotulo: "Tras pérdida, a su espalda" },
];

/*
| Lo que pregunta cada campo de «Dónde hacerles daño» cuando el analista sólo
| escribe un nombre (08/11/2026): el porqué y su consecuencia en el campo.
*/
const POR_QUE_DEL_CAMPO: Record<string, { porque: string; porqueVarios: string; queHacemos: string; queHacemosVarios: string }> = {
  DEF_REINICIO_JUGADORES_DEBILES: {
    porque: "el que peor presiona cuando reanudamos el juego (saque de puerta, de banda o falta en nuestro campo).",
    porqueVarios: "los dos que peor presionan cuando reanudamos el juego (saque de puerta, de banda o falta en nuestro campo).",
    queHacemos: "iniciar nuestros reinicios por su zona y atraerle para salir por detrás de él.",
    queHacemosVarios: "iniciar nuestros reinicios por su zona y atraerles para salir por detrás de ellos.",
  },
  OF_INICIO_JUGADOR_DEBIL_DENTRO: {
    porque: "el más débil cuando su salida de balón pasa por dentro.",
    porqueVarios: "los dos más débiles cuando su salida de balón pasa por dentro.",
    queHacemos: "saltar a presionarle cuando reciba por dentro, de espaldas, y cerrarle el pase de cara.",
    queHacemosVarios: "saltar a presionar al que reciba por dentro, de espaldas, y cerrarle el pase de cara.",
  },
};

/*
| CADA TARJETA ACABA EN «QUÉ HACEMOS» (10/12/2026, fútbol; lo pidió también
| la ronda anterior): «Cómo nos hacen daño» ya lo tenía y «Dónde hacerles
| daño» no. La consecuencia es la del campo, rotulada como deducida: el
| analista no la ha escrito.
*/
const RESPUESTA_AL_DANO: Record<string, string> = {
  DEF_BLOQUE_MEDIO_ESPALDA: "desmarques de ruptura a la espalda de su bloque medio y el pase en cuanto nuestro central reciba de cara.",
  DEF_BLOQUE_ALTO_ESPALDA: "superar su primera presión y buscar rápido el balón a la espalda de su línea alta.",
  DEF_REINICIO_JUGADORES_DEBILES: "iniciar nuestros reinicios por su zona y salir por detrás de quien peor presiona.",
  DEF_REINICIO_ACTIVOS_PRESION: "fijar a los que activan su presión y salir por el lado contrario.",
  DEF_AREA_JUGADOR_DEBIL: "cargar el área sobre su zona: centros y desmarques hacia él.",
  TRANSICION_DEF_DIFICULTADES_ESPALDA: "tras robo, el primer pase a su espalda, sin pausa.",
  OF_INICIO_JUGADOR_DEBIL_DENTRO: "saltar a presionar al que reciba por dentro, de espaldas, y cerrarle el pase de cara.",
};

/*
| «Montalvo - Eugeni: el más débil» (11/11/2026, fútbol): dos nombres para un
| singular. Si el campo trae dos nombres («A - B», «A / B», «A y B»), la frase
| va en plural.
*/
const sonVarios = (texto: string) => /\s[-–]\s|\/|,|\sy\s/.test(texto.trim());

/*
| Lo que hacemos ante cada cosa de su ataque (11/11/2026, marketing): la
| tarjeta de «Cómo nos hacen daño» sólo describía. La consecuencia es la del
| campo, rotulada como deducida: el analista no la ha escrito.
*/
const RESPUESTA_AL_PELIGRO: Record<string, string> = {
  OF_AREA_JUGADORES: "marcar de cerca a los que atacan el área y vigilar la llegada de segunda línea al punto de penalti.",
  OF_AREA_CENTROS: "cerrar al que centra antes de que levante la cabeza y defender el primer palo.",
  OF_CAMPO_CARRIL_EXTERIOR: "ayuda del extremo al lateral para no quedarnos en uno contra uno en banda.",
  OF_INICIO_JUGAR_ESPACIO: "presión al pasador y un central siempre en cobertura para que el balón a la espalda no llegue limpio.",
  OF_REINICIO_REFERENCIAS: "marcar de cerca a sus referencias en los reinicios y ganar el primer duelo.",
};

/*
| Una sola notación del dibujo (11/11/2026, análisis): el analista escribe
| «1-5-3-2» (con el portero) y BeSoccer «5-3-2». En lectura, sin el portero.
*/
const sinPortero = (texto: string) => texto.replace(/\b1-(\d(?:-\d){2,3})\b/g, "$1");

/** Para comparar nombres sin tildes ni mayúsculas. */
const sinTildesBajo = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

type FilaEstilo = {
  nombre: string;
  valor: number;
  mediana: number;
  unidad: "porcentaje" | "decimal" | "entero" | "minutos";
};

/*
| Una cifra de Wyscout en lenguaje de vestuario, una por línea (29/10/2026).
| El PPDA son los pases que deja dar el equipo por cada acción defensiva:
| cuantos menos, más arriba aprieta. Se dice así y no con la sigla.
*/
function lineaEstilo(f: FilaEstilo) {
  if (f.nombre !== "PPDA") {
    return `${f.nombre}: ${formatea(f.valor, f.unidad)} (la mediana de la liga es ${formatea(f.mediana, f.unidad)})${/posesi/i.test(f.nombre) ? " · más posesión, más control del juego" : ""}`;
  }

  const uno = (n: number) => n.toFixed(1).replace(".", ",");
  const cerca = Math.abs(f.valor - f.mediana) <= Math.max(Math.abs(f.mediana) * 0.05, 0.0001);
  const lectura = cerca
    ? "aprieta como la mayoría"
    : f.valor < f.mediana
      ? "aprieta más arriba que la mayoría"
      : "espera más abajo que la mayoría";

  return `Presión: ${lectura} (deja ${uno(f.valor)} pases por acción defensiva; la mediana deja ${uno(f.mediana)}) · menos pases, más presión`;
}

/**
 * Plan de partido de este mismo rival.
 *
 * Las dos páginas leen la misma hoja (`action=rivales`), así que el ID basta
 * para que el plan abra el partido que se está scouteando.
 */
function enlacePlanDePartido(rival: Rival | null) {
  const id = String(rival?.ID ?? "").trim();

  return id
    ? `/match-preparation?rival=${encodeURIComponent(id)}`
    : "/match-preparation";
}

/* 30/12/2026: «temporada entera» o «desde el cambio de entrenador» llega a toda la pantalla por contexto. */
export default function ScoutRivalCollective() {
  return (
    <RecorteProveedor>
      <ComoJuega />
    </RecorteProveedor>
  );
}

function ComoJuega() {
  /* La fecha del partido, la de BeSoccer (29/10/2026, experto de fútbol): la
     hoja trae «…T23:00:00Z» (el 1/11 en Madrid) y se juega el sábado 31/10.
     Sólo cambia lo que se ve; el campo FECHA de la hoja no se toca. */
  const [fechasReales, setFechasReales] = useState<Record<string, string>>({});

  /* Un enlace a una tarjeta que está dentro de «Ver el detalle» la abre (05/12/2026). */
  useEffect(() => {
    const abreDetallesDelAncla = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return;
      const destino = document.getElementById(id);
      let nodo = destino?.parentElement ?? null;
      let abierto = false;
      while (nodo) {
        if (nodo instanceof HTMLDetailsElement && !nodo.open) {
          nodo.open = true;
          abierto = true;
        }
        nodo = nodo.parentElement;
      }
      if (abierto) destino?.scrollIntoView({ block: "start" });
    };
    window.addEventListener("hashchange", abreDetallesDelAncla);
    return () => window.removeEventListener("hashchange", abreDetallesDelAncla);
  }, []);

  useEffect(() => {
    let vivo = true;

    void cargaOrdenRivales().then((orden) => {
      if (!vivo) return;

      const mapa: Record<string, string> = {};

      for (const partido of orden.partidos) {
        if (partido.fecha && partido.jornada) mapa[`${partido.equipo}|${partido.jornada}`] = partido.fecha;
      }

      setFechasReales(mapa);
    });

    return () => {
      vivo = false;
    };
  }, []);

  const [rivales, setRivales] = useState<Rival[]>([]);
  const [rivalActivo, setRivalActivo] = useState<Rival | null>(null);
  const fechaVista = fechasReales[`${rivalActivo?.EQUIPO}|${rivalActivo?.JORNADA}`] ?? rivalActivo?.FECHA;

  /* «J10 · sáb 31 oct · en casa» (30/10/2026). */
  const lineaPartido = (() => {
    const jornada = String(rivalActivo?.JORNADA ?? "").trim();
    const lado = String(rivalActivo?.LOCAL_VISITANTE ?? "").trim().toLowerCase();

    return [
      jornada ? (/^\d+$/.test(jornada) ? `Nuestra J${jornada}` : jornada) : "",
      fechaConDia(fechaVista),
      lado.startsWith("l") ? "en casa" : lado.startsWith("v") ? "fuera" : "",
    ]
      .filter(Boolean)
      .join(" · ");
  })();

  const [modoEdicion, setModoEdicion] = useState(false);
  /* Los avisos de cotejo (ficha contra texto) son tarea del analista: sólo con sesión (11/11/2026, jueces). */
  const { admin } = useAdmin();
  const [guardando, setGuardando] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(false);
  /* «Reintentar» relanza la carga saltándose la copia del aparato. */
  const [intento, setIntento] = useState(0);
  /* Última jornada que enseña el desplegable: la del próximo partido. */
  const [limiteJornada, setLimiteJornada] = useState<number | null>(null);

  const escudoDe = useEscudos();

  /* El informe y el plan de partido comparten fila: si la hoja no tiene la
     columna, el valor se descarta en silencio. Se verifica tras guardar. */
  const {
    verificar: verificarGuardado,
    dialogo: avisoGuardado,
    columnasPerdidas,
  } = useSaveGuard();

  useEffect(() => {
    let cancelled = false;

    /* Por `/api/rivals` y su caché, no directa al Apps Script: directa eran
       30-70 s en frío cada vez que se abría la pantalla. */
    Promise.all([
      traeJson<unknown>("/api/rivals?action=rivales", { forzar: intento > 0 }).then((respuesta) => {
        /* Si Google falla, la ruta contesta `{ success: false }`. */
        if (!Array.isArray(respuesta)) throw new Error("Sin filas");

        return respuesta as Rival[];
      }),
      /* Hasta qué jornada se ha jugado, según BeSoccer: la hoja fecha los
         partidos como estaban previstos y un adelanto la deja atrás. */
      /* 14/12/2026: el calendario no puede retener el informe; a los 4 s se sigue sin él. */
      Promise.race([jornadaJugada(), new Promise<number>((listo) => setTimeout(() => listo(0), 4_000))]),
    ])
      .then(([data, jugada]: [Rival[], number]) => {
        if (cancelled) return;

        setRivales(data);

        /* Enlace directo desde el plan de partido:
           /scout-rival-collective?rival=<ID>. */
        const enlazado = new URLSearchParams(window.location.search).get(
          "rival"
        );

        /*
        | Sin enlace, la fila del PRÓXIMO partido y no la primera jornada:
        | abrir en Teruel en octubre obligaba a bajar la lista cada vez. Es la
        | misma regla que ordena las plantillas (`proximosEnfrentamientos`), y
        | sólo se fía de ella cuando la fila tiene fecha por delante.
        */
        const jornadas = data.map(aJornada);

        const proximo = proximosEnfrentamientos(jornadas, claveDeHoy(), jugada)[0];

        const filaProxima =
          proximo && proximo.grupo === POR_VENIR
            ? jornadas.find(
                (j) => j.jornada === proximo.jornada && j.equipo === proximo.equipo,
              )?.fila ?? null
            : null;

        if (proximo && proximo.grupo === POR_VENIR) {
          const n = Number(proximo.jornada);

          setLimiteJornada(Number.isFinite(n) ? n : null);
        }

        setRivalActivo(
          data.find((r) => String(r.ID) === String(enlazado)) ??
            filaProxima ??
            (data.length ? data[0] : null)
        );

        if (enlazado)
          window.history.replaceState({}, "", "/scout-rival-collective");

        setError(false);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setCargando(false);
      });

    return () => {
      cancelled = true;
    };
  }, [intento]);

  const reintenta = useCallback(() => {
    setCargando(true);
    setError(false);
    setIntento((n) => n + 1);
  }, []);

  /* Sin respuesta se avisa y se deja reintentar (24/10/2026; a los 8 s desde el 30/10/2026). */
  /* 8 s (30/10/2026): pasado ese rato se dice y se deja reintentar. */
  const lento = useLento(cargando, 8_000);

  /*
  | Contexto del rival (24/10/2026): los nombres de su plantilla, para completar
  | «Ángel, Aleix» con el apellido, y su posesión y presión frente a la liga.
  */
  const [plantillaRival, setPlantillaRival] = useState<Record<string, unknown>[]>([]);
  const [estilo, setEstilo] = useState<{
    equipo: string;
    filas: FilaEstilo[];
    /* Cuántos equipos entran en la mediana, si la respuesta lo trae. */
    equipos?: number;
  }>({ equipo: "", filas: [] });

  useEffect(() => {
    let cancelado = false;

    traeJson<unknown>("/api/rivals?action=rivalesPlantillas")
      .then((filas) => {
        if (!cancelado && Array.isArray(filas)) setPlantillaRival(filas as Record<string, unknown>[]);
      })
      .catch(() => undefined);

    return () => {
      cancelado = true;
    };
  }, []);

  /*
  | EL RIVAL ANTES QUE LA HOJA (14/12/2026, jueces de la ronda del área rival):
  | con el servidor recién levantado la hoja RIVALES tarda 30-70 s y la pantalla
  | era un esqueleto con el aviso de la hoja. Mientras no llega, el rival sale
  | del enlace (`?equipo=`) o del próximo partido del calendario de BeSoccer, y
  | con él se pintan ya su escudo, su nombre, la tira de accesos y todo lo que
  | sale de Wyscout y Opta. El informe del analista se completa al llegar.
  */
  const rapido = useRivalRapido();
  const equipoActivo = String(rivalActivo?.EQUIPO ?? "") || (cargando || error ? rapido.equipo : "");
  /* La línea del partido sin la hoja, del calendario: «Nuestra J17 · sáb 20 dic · en casa». */
  const lineaProvisional =
    !rivalActivo && rapido.equipo
      ? [rapido.jornada ? `Nuestra J${rapido.jornada}` : "", fechaConDia(rapido.cuando ? rapido.cuando.slice(0, 10) : ""), rapido.lado === "casa" ? "en casa" : rapido.lado === "fuera" ? "fuera" : ""]
          .filter(Boolean)
          .join(" · ")
      : "";
  /* El mismo documento de BeSoccer que la tira de jornadas (se baja una vez por pestaña). */
  const informeRival = useRivalInforme({ alEntrar: true });
  /* Su sistema en Wyscout y la amenaza en datos, la misma cuenta que /rivals y el Plan de partido (20/11/2026). */
  const perfilesRival = useRivalPerfiles(equipoActivo);

  useEffect(() => {
    if (!equipoActivo) return;

    let cancelado = false;

    traeJson<{
      ok?: boolean;
      equipos?: number;
      aspectos?: { filas: FilaEstilo[] }[];
    }>(`/api/data-analisis?abpRival=${encodeURIComponent(equipoActivo)}&ambito=estilo&v=2`)
      .then((r) => {
        if (!cancelado)
          setEstilo({
            equipo: equipoActivo,
            filas: r?.ok ? (r.aspectos ?? []).flatMap((a) => a.filas) : [],
            equipos: r?.ok && typeof r.equipos === "number" && r.equipos > 0 ? r.equipos : undefined,
          });
      })
      .catch(() => {
        if (!cancelado) setEstilo({ equipo: equipoActivo, filas: [] });
      });

    return () => {
      cancelado = true;
    };
  }, [equipoActivo]);

  const nombresRival = useMemo(
    () =>
      plantillaRival
        .filter((f) => mismoClub(String(f.NOMBRE_EQUIPO ?? ""), equipoActivo))
        .map((f) => conTildes(comoNombre(String(f["NOMBRE DEPORTIVO"] ?? "").trim() || String(f.JUGADOR ?? "").trim())))
        .filter(Boolean),
    [plantillaRival, equipoActivo],
  );

  /* Con el dorsal, para corregir lo que escribe el analista de memoria («23. Javi J.», «Hidalgo») (07/11/2026). */
  const fichasRival = useMemo<FichaConCompleto[]>(
    () =>
      plantillaRival
        .filter((f) => mismoClub(String(f.NOMBRE_EQUIPO ?? ""), equipoActivo))
        .map((f) => ({
          nombre: conTildes(comoNombre(String(f["NOMBRE DEPORTIVO"] ?? "").trim() || String(f.JUGADOR ?? "").trim())),
          dorsal: String(f.DORSAL ?? "").trim(),
          completo: conTildes(String(f.JUGADOR ?? "").trim()),
        }))
        .filter((f) => f.nombre),
    [plantillaRival, equipoActivo],
  );

  /* «Cómo nos hacen daño» en datos: quién le hace el xG y por dónde centra (la misma cuenta que el Plan de partido). */
  const amenaza = useAmenazaDelRival(equipoActivo, nombresRival);
  /* Su balón parado como amenaza, si es su vía (27/11/2026, ronda 10, fútbol): la misma cuenta que ABP del rival. */
  const amenazaAbp = useAmenazaAbp(equipoActivo);

  /*
  | CONTRASTE DE LA PRESIÓN (27/11/2026, ronda 10, fútbol): el analista pide
  | «presión alta orientada a…» y «Cómo sale» dice «aguanta la presión». La
  | misma cuenta que «Cómo sale» (`presionSalida`, Opta) y una sola orden.
  */
  const { opta: optaLigero } = useOptaLigero();
  const contrastePresion = useMemo(() => {
    if (!optaLigero || !equipoActivo) return "";
    const equipos = optaLigero.equipos.map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") }));
    const id = casaEquipo(equipoActivo, equipos);
    if (!id || id === CASTILLA_OPTA) return "";
    const porEquipo = partidosPorEquipo(optaLigero.partidos);
    const p = presionSalida(porEquipo.get(id) ?? [], porEquipo.get(CASTILLA_OPTA) ?? []);
    if (!p || !p.lectura) return "";
    const base = `Opta, ${p.puntos.length} partidos`;
    return p.lectura === "se rompe"
      ? `Contraste con los datos: lo confirma «Cómo sale» (${base}): cuanto más le aprietan, más pierde atrás. Manda la presión alta.`
      : p.lectura === "algo"
        ? `Contraste con los datos: «Cómo sale» ve relación floja (${base}). Presión orientada como pista, no como plan de todo el partido.`
        : `Contraste con los datos: «Cómo sale» dice que aguanta la presión (${base}): apretarle arriba en bloque no le rompe la salida. Manda el dato para la altura (bloque medio) y el analista para el lado: cuando se salte, orientado a ese central.`;
  }, [optaLigero, equipoActivo]);

  /* Sus fichas de Plantillas rivales, para enlazar a cada jugador desde «Por dónde ataca». */
  const plantillaDelRival = useMemo(
    () => plantillaRival.filter((f) => mismoClub(String(f.NOMBRE_EQUIPO ?? ""), equipoActivo)),
    [plantillaRival, equipoActivo],
  );

  const contexto = estilo.equipo === equipoActivo ? estilo.filas : [];
  const equiposLiga = estilo.equipo === equipoActivo ? estilo.equipos : undefined;

  /* Puente hacia el `flush` del autoguardado: `cambiarRival` se declara antes
     que el hook y necesita poder consolidar lo pendiente. Dice si lo pendiente
     ha llegado a la hoja. */
  const flushPendiente = useRef<() => Promise<boolean>>(async () => true);

  /*
  | El desplegable: TODAS las jornadas (08/11/2026). Antes sólo el partido que
  | toca y los jugados, y las posteriores sólo salían tras pulsar «Editar»: el
  | analista no podía abrir una jornada futura para adelantar el scout. Ahora
  | van todas, en dos grupos: las jugadas con la que toca, y «Por jugar».
  */
  const visibles = rivales;

  const esPorJugar = useCallback(
    (r: Rival) => {
      const n = Number(r.JORNADA);

      return limiteJornada !== null && Number.isFinite(n) && n > limiteJornada;
    },
    [limiteJornada],
  );

  const opcionesJornada = (
    <>
      <optgroup label="Jugadas y la que toca">
        {visibles.filter((r) => !esPorJugar(r)).map((r) => (
          <option key={r.ID} value={r.ID}>
            J{r.JORNADA} · {r.EQUIPO}
          </option>
        ))}
      </optgroup>
      {visibles.some(esPorJugar) && (
        <optgroup label="Por jugar (para adelantar trabajo)">
          {visibles.filter(esPorJugar).map((r) => (
            <option key={r.ID} value={r.ID}>
              J{r.JORNADA} · {r.EQUIPO}
            </option>
          ))}
        </optgroup>
      )}
    </>
  );

  /*
  | El desplegable de la cabecera (10/11/2026, jueces): las 38 jornadas
  | mezcladas eran mucho para cambiar de partido. Arriba, las jornadas contra
  | ESTE rival (ida y vuelta); debajo, cada otro rival una sola vez, con la
  | jornada que toca o la última jugada.
  */
  const opcionesCabecera = (() => {
    const equipo = String(rivalActivo?.EQUIPO ?? "");
    const suyas = visibles.filter((r) => equipo && mismoClub(String(r.EQUIPO ?? ""), equipo));
    const porEquipo = new Map<string, (typeof visibles)[number]>();

    for (const r of visibles) {
      const nombre = String(r.EQUIPO ?? "");
      if (!nombre || (equipo && mismoClub(nombre, equipo))) continue;
      const clave = nombre.toLowerCase();
      const ya = porEquipo.get(clave);
      /* La primera por jugar gana a las jugadas; entre jugadas, la última (van en orden de jornada). */
      if (!ya || !esPorJugar(ya)) porEquipo.set(clave, r);
    }

    return (
      <>
        {suyas.length > 0 && (
          <optgroup label={`Contra ${equipo}`}>
            {/* 11/11/2026 (fútbol): la segunda fila contra el mismo rival se leía como repetida; se rotula ida y vuelta. */}
            {suyas
              .filter((r, i) => {
                /* Una fila por jornada; si hay dos, se queda la abierta. */
                const misma = suyas.filter((o) => String(o.JORNADA) === String(r.JORNADA));
                const abierta = misma.find((o) => String(o.ID) === String(rivalActivo?.ID));
                return abierta ? abierta === r : suyas.indexOf(misma[0]) === i;
              })
              .sort((a, b) => Number(a.JORNADA) - Number(b.JORNADA))
              .map((r, i, todas) => (
                <option key={r.ID} value={r.ID}>
                  J{r.JORNADA} · {todas.length > 1 ? (i === 0 ? "Ida" : "Vuelta") : r.EQUIPO}
                  {esPorJugar(r) ? " · por jugar" : ""}
                </option>
              ))}
          </optgroup>
        )}
        <optgroup label="Otro rival">
          {[...porEquipo.values()]
            .sort((a, b) => Number(a.JORNADA) - Number(b.JORNADA))
            .map((r) => (
              <option key={r.ID} value={r.ID}>
                J{r.JORNADA} · {r.EQUIPO}
              </option>
            ))}
        </optgroup>
      </>
    );
  })();

  const indice = useMemo(
    () =>
      rivalActivo
        ? visibles.findIndex((r) => String(r.ID) === String(rivalActivo.ID))
        : -1,
    [visibles, rivalActivo]
  );

  /*
  |--------------------------------------------------------------------------
  | LO QUE LA HOJA NO GUARDA
  |--------------------------------------------------------------------------
  |
  | El bloque de transición ofensiva no tiene columnas en la hoja RIVALES, así
  | que vive en Supabase con el `ID` del rival por clave. Se guarda solo, con
  | su propio retardo, y en la pantalla no se distingue de los demás campos:
  | `valorDe` y `setCampo` mandan cada campo a donde le toque.
  */
  const { value: extras, setValue: setExtras } = useRemoteDoc<Extras>({
    key: EXTRA_DOC_KEY,
    kind: EXTRA_DOC_KIND,
    fallback: {},
  });

  const idRival = String(rivalActivo?.ID ?? "");

  const valorDe = useCallback(
    (campo: string) =>
      CAMPOS_REMOTOS.has(campo)
        ? String(extras[idRival]?.[campo] ?? "")
        : String(rivalActivo?.[campo] ?? ""),
    [extras, idRival, rivalActivo]
  );

  /*
  | Referencias que no van a jugar (10/11/2026, jueces): «Meshak (ausente)»
  | no sirve para el partido. En lectura se quitan las marcadas como ausentes
  | y las de quien está de baja en Plantillas; si no queda nadie, el campo no
  | se pinta. Lo guardado no se toca.
  */
  const paraLeer = (campo: string) => {
    const valor = valorDe(campo);

    if (!/REFERENCIA/.test(campo)) return valor;

    const deBaja = (trozo: string) => {
      const enTrozo = sinTildesBajo(trozo);

      return plantillaRival.some((f) => {
        if (!mismoClub(String(f.NOMBRE_EQUIPO ?? ""), equipoActivo) || !estaFuera(f)) return false;
        const apellido = sinTildesBajo(String(f["NOMBRE DEPORTIVO"] ?? f.JUGADOR ?? "")).split(/\s+/).filter((p) => p.length >= 3).pop() ?? "";

        return apellido.length >= 3 && enTrozo.includes(apellido);
      });
    };

    return sinAusentes(valor, deBaja);
  };

  /* Cuántos campos del informe están rellenos: da sensación de progreso. */
  const completados = useMemo(() => {
    if (!rivalActivo) return 0;

    return ALL_FIELDS.filter((f) => !esVacio(valorDe(f.campo))).length;
  }, [rivalActivo, valorDe]);

  /*
  | 11/11/2026 (marketing): un campo a medias («Tratan de ofrecer fuera», una
  | frase que acaba en dos puntos) o que repite palabra por palabra el de una
  | tarjeta anterior no se pinta para el cuerpo técnico; el analista lo ve todo.
  */
  const repetidos = useMemo(() => {
    const vistos = new Set<string>();
    const fuera = new Set<string>();

    for (const f of ALL_FIELDS) {
      const clave = sinTildesBajo(valorDe(f.campo)).replace(/\s+/g, " ").trim();

      if (clave.length < 25) continue;
      if (vistos.has(clave)) fuera.add(f.campo);
      else vistos.add(clave);
    }

    return fuera;
  }, [valorDe]);

  const tiene = useCallback(
    (f: FieldDef) => {
      const v = valorDe(f.campo);

      if (esVacio(v)) return false;
      if (modoEdicion || admin === true) return true;

      const medias = v.trim().split(/\s+/).length < 3 || /:\s*$/.test(v.trim());

      return !medias && !repetidos.has(f.campo);
    },
    [valorDe, modoEdicion, admin, repetidos],
  );

  /* Una línea de conclusión sin la viñeta del principio. */
  const limpiaLinea = (l: string) => l.replace(/^[\s\-–•*·]+/, "").trim();

  /* La primera línea de las tres conclusiones que más se buscan. */
  const esencial = (() => {
    const campos = ["JUGADORES_CLAVE", "DEBILIDADES_INDIVIDUALES"].map((campo) => ({
      campo,
      titulo: CONCLUSIONES.find((f) => f.campo === campo)?.titulo ?? "",
      lineas: valorDe(campo)
        .split(/\r?\n/)
        .map(limpiaLinea)
        .filter((l) => !esVacio(l)),
    }));
    const corta = (t: string) => {
      const completo = conPlantilla(t, nombresRival, fichasRival);

      return completo.length > 180 ? `${completo.slice(0, 177).trimEnd()}…` : completo;
    };
    /* `entera`: la línea cabe sin recortar, así que en «Conclusiones» ya no hace falta repetirla. */
    const idea = (c: (typeof campos)[number], l: string) => ({ campo: c.campo, titulo: c.titulo, texto: corta(l), linea: l, entera: conPlantilla(l, nombresRival, fichasRival).length <= 180 });
    /* La primera línea de cada conclusión; si faltan, las siguientes de las que tengan más hasta llegar a tres. */
    const ideas = campos.flatMap((c) => (c.lineas[0] ? [idea(c, c.lineas[0])] : []));

    for (let n = 1; ideas.length < 3 && campos.some((c) => c.lineas[n]); n++) {
      for (const c of campos) {
        if (ideas.length < 3 && c.lineas[n]) ideas.push(idea(c, c.lineas[n]));
      }
    }

    return ideas;
  })();

  /*
  | Lo que queda de cada conclusión tras «Lo esencial» (29/10/2026): las
  | líneas que ya salen enteras arriba no se repiten abajo. En edición se ve
  | el campo entero, que es lo que se escribe.
  */
  const restoConclusion = (campo: string) => {
    const valor = valorDe(campo);

    if (modoEdicion) return valor;

    const arriba = new Set(esencial.filter((e) => e.campo === campo && e.entera).map((e) => e.linea));

    if (!arriba.size) return valor;

    return valor
      .split(/\r?\n/)
      .filter((l) => !arriba.has(limpiaLinea(l)))
      .join("\n");
  };

  /* Estado del equipo y claves emocionales ya están en el Plan de partido (29/10/2026): en lectura no se repiten aquí.
     Tampoco «Claves del partido», que es la misma frase de «Lo lleva el Plan de Partido»: en su sitio, el enlace. */
  const YA_EN_EL_PLAN = ["ESTADO_EQUIPO", "CLAVES_EMOCIONALES", "CLAVES_PARTIDO"];
  const conclusionesVisibles = CONCLUSIONES.filter(
    (f) => modoEdicion || (!YA_EN_EL_PLAN.includes(f.campo) && !esVacio(restoConclusion(f.campo))),
  );

  const primeraLinea = (campo: string) =>
    valorDe(campo)
      .split(/\r?\n/)
      .map(limpiaLinea)
      .find((l) => !esVacio(l)) ?? "";

  /*
  | Hasta tres puntos donde hacerles daño, cada uno de un campo distinto.
  | 07/11/2026 (jueces): con un solo punto («Débil en su presión: 23. Javi J.»)
  | el bloque no mandaba nada. Ahora entra también su salida de balón: el
  | analista escribe «Rentero / Bosch» (mayor / menor capacidad) y, si en la
  | estructura dice que les cuesta progresar ante presión alta, eso es el «Qué
  | hacemos», con su frase. Nada se inventa: sin esos textos, no sale.
  */
  const dano = (() => {
    const lista: { campo: string; rotulo: string; texto: string; queHacemos?: string; deducido?: boolean }[] = [];
    /* La misma lectura que /rivals (10/11/2026): «Van Rijn + Royo / Fran Gil» son dos de más y uno de menos. */
    const centrales = centralesDelAnalista(primeraLinea("OF_INICIO_CENTRAL_CAPACIDAD"));

    if (centrales) {
      const frasePresion = valorDe("OF_INICIO_ESTRUCTURA")
        .split(/(?<=\.)\s+|\r?\n/)
        .map((t) => t.trim())
        .find((t) => /dificultad[^.]*presi[oó]n/i.test(t));

      lista.push({
        campo: "OF_INICIO_CENTRAL_CAPACIDAD",
        rotulo: "Su salida de balón",
        texto: fraseCentrales(centrales),
        queHacemos: frasePresion
          ? `Presión alta y que la salida pase por ${centrales.menos.join(" y ")}: «${frasePresion.replace(/\.$/, "")}».`
          : `Presión alta orientada para que la salida pase por ${centrales.menos.join(" y ")}.`,
        deducido: !frasePresion,
      });
    }

    for (const { campo, rotulo } of [
      CAMPOS_DANO.find((c) => c.campo === "DEF_REINICIO_JUGADORES_DEBILES")!,
      { campo: "OF_INICIO_JUGADOR_DEBIL_DENTRO", rotulo: "Débil por dentro" },
      ...CAMPOS_DANO.filter((c) => c.campo !== "DEF_REINICIO_JUGADORES_DEBILES"),
    ]) {
      const texto = primeraLinea(campo);

      if (!texto) continue;

      /*
      | 08/11/2026 (jueces, fútbol): «Débil en su presión ↓ 23 · Javi Jiménez»
      | daba sólo un nombre. Cuando el campo trae un nombre suelto, la tarjeta
      | dice qué pregunta ese campo (el porqué) y su consecuencia («Qué
      | hacemos»), rotulada como deducida del campo.
      */
      const soloNombre = texto.split(/\s+/).length <= 5 && !/[.,;:]\s|\b(es|son|tiene|le|les|cuando|por)\b/i.test(texto);
      const porque = POR_QUE_DEL_CAMPO[campo];

      const varios = sonVarios(texto);

      /* Sólo un nombre y sin comportamiento: para el cuerpo técnico, no sale (11/11/2026, fútbol). */
      if (soloNombre && admin !== true) continue;

      if (soloNombre && porque)
        lista.push({
          campo,
          rotulo,
          texto: `${texto}: ${varios ? porque.porqueVarios : porque.porque}`,
          queHacemos: varios ? porque.queHacemosVarios : porque.queHacemos,
          deducido: true,
        });
      else lista.push({ campo, rotulo, texto, ...(RESPUESTA_AL_DANO[campo] ? { queHacemos: RESPUESTA_AL_DANO[campo], deducido: true } : {}) });
    }

    return lista.slice(0, 3);
  })();

  /*
  | Contraste con Duelos (08/11/2026, fútbol): el analista ponía a Mehdi como
  | «débil por dentro» y /duelos lo saca como su mejor amenaza entre líneas.
  | Si un jugador de la tarjeta sale en Duelos como amenaza (perdemos con su
  | balón), se dice debajo con la cifra. La misma cuenta que /duelos.
  */
  /*
  | Contraste con su ficha (10/11/2026, jueces): «Débil en su presión: Fran
  | Gil» y en Plantillas lleva «Saca el balón jugado». Si un jugador nombrado
  | en la tarjeta tiene en su ficha una fortaleza con balón, se dice debajo.
  */
  const contrasteFicha = (texto: string) => {
    const enTexto = sinTildesBajo(texto);
    const lineas: string[] = [];

    for (const f of plantillaRival) {
      if (!mismoClub(String(f.NOMBRE_EQUIPO ?? ""), equipoActivo)) continue;
      const nombre = conTildes(comoNombre(String(f["NOMBRE DEPORTIVO"] ?? "").trim() || String(f.JUGADOR ?? "").trim()));
      const partes = sinTildesBajo(nombre).split(/\s+/).filter((p) => p.length >= 3);
      const apellido = partes[partes.length - 1] ?? "";
      if (!apellido || !new RegExp(`(^|[^a-z])${apellido}([^a-z]|$)`).test(enTexto)) continue;
      const fuertes = String(f.IMPACTO ?? "")
        .split(";")
        .map((e) => e.trim())
        .filter((e) => e && !esEtiquetaDebil(e) && /bal[oó]n|salida|pase|jugad|pie|conduc|limpi/i.test(e));
      if (fuertes.length) lineas.push(`${nombre} lleva «${fuertes.join("», «")}» en su Ficha del rival`);
    }

    return lineas;
  };

  /*
  | 11/11/2026 (jueces): el aviso salía una vez por tarjeta (dos veces el de
  | Fran Gil) y lo leía el cuerpo técnico. Ahora una sola línea, sin repetir
  | nombres, y sólo con la sesión del analista: es tarea suya cotejarlo.
  */
  const contrasteFichaUnico = (textos: string[]) => {
    const lineas = [...new Set(textos.flatMap((t) => contrasteFicha(t)))];

    return lineas.length ? `Contraste con su ficha: ${lineas.join("; ")}. Conviene dejar una sola lectura.` : "";
  };

  const duelosClave = useDuelosClave(equipoActivo);
  const contrasteDuelos = (texto: string) => {
    if (!duelosClave) return "";
    const plano = sinTildesBajo(texto);
    const amenazas = [...duelosClave.grupos.vigilar, ...duelosClave.grupos.doble];

    for (const d of amenazas) {
      const quien = d.suyos.find((n) => {
        const apellido = sinTildesBajo(n.replace(/\s*\(.*\)$/, "")).split(" ").pop() ?? "";
        return apellido.length > 2 && plano.includes(apellido);
      });

      if (quien && d.sinBalon !== null) return `Contraste con Duelos: ${quien} sale como amenaza en «${d.titulo}», ${d.sinBalon} con su balón (Wyscout, percentil contra su puesto).`;
    }

    return "";
  };

  /*
  | El espejo, «Cómo nos hacen daño» (07/11/2026, fútbol): lo que el analista
  | ya ha escrito de su ataque, la primera línea de cada campo. Sin texto, no sale.
  */
  /*
  | Contraste con los datos (07/11/2026, fútbol): el analista escribe el
  | dibujo con el portero («1-4-2-3-1») y por fase; BeSoccer cuenta el de
  | sus alineaciones. Una línea con los dos, en el formato de /rivals.
  */
  /*
  | 08/11/2026 (jueces): aquí salía «5 de 8» (todas las alineaciones del
  | documento) y en /rivals «7 de 10» (las de la temporada). Ahora la misma
  | función que el campograma de /rivals, con la misma muestra.
  */
  /*
  | 20/11/2026 (jueces de fútbol): aquí decía «dato · BeSoccer» y /rivals
  | sacaba el mismo «7 de 12» de Wyscout. Ahora el mismo orden que /rivals:
  | el sistema más usado según Wyscout y, sin Wyscout, las alineaciones de BeSoccer.
  */
  const dibujoMedido = (() => {
    const primero = perfilesRival?.sistemas?.lista[0];

    if (perfilesRival?.sistemas && primero && perfilesRival.sistemas.partidos > 0) {
      const dibujo = dibujoParecido(primero.sistema) ?? primero.sistema.replace(/^1-(?=\d-\d)/, "");

      return { dibujo, veces: primero.veces, de: perfilesRival.sistemas.partidos, fuente: "Wyscout" };
    }

    const informe = findInforme(informeRival.doc, equipoActivo);
    const lectura = dibujoDeLaTemporada(informe);

    return lectura?.estructura && lectura.alineaciones > 0
      ? { dibujo: lectura.estructura.replace(/^1-(?=\d-\d)/, ""), veces: lectura.veces, de: lectura.alineaciones, fuente: "BeSoccer" }
      : null;
  })();
  const dibujosEscritos = [
    { campo: "OF_INICIO_ESTRUCTURA", fase: "en la salida" },
    { campo: "OF_CAMPO_ESTRUCTURA", fase: "en campo contrario" },
    { campo: "DEF_BLOQUE_MEDIO_ESTRUCTURA", fase: "defendiendo en bloque medio" },
  ]
    .map((c) => ({ ...c, dibujo: (valorDe(c.campo).match(/\b1-\d(?:-\d){2,3}\b/)?.[0] ?? "").replace(/^1-/, "") }))
    .filter((c) => c.dibujo);

  const peligro = [
    { campo: "OF_AREA_JUGADORES", rotulo: "Atacan el área" },
    { campo: "OF_AREA_CENTROS", rotulo: "Sus centros" },
    { campo: "OF_CAMPO_CARRIL_EXTERIOR", rotulo: "Por fuera" },
    { campo: "OF_INICIO_JUGAR_ESPACIO", rotulo: "Al espacio" },
    { campo: "OF_REINICIO_REFERENCIAS", rotulo: "Sus referencias" },
  ]
    .map((c) => ({ ...c, texto: primeraLinea(c.campo), queHacemos: RESPUESTA_AL_PELIGRO[c.campo] }))
    .filter((c) => c.texto)
    .slice(0, 3);

  /* Las siglas que aparecen en lo que ha escrito el analista. */
  const siglasUsadas = (() => {
    const texto = ALL_FIELDS.map((f) => valorDe(f.campo)).join("\n");

    return SIGLAS.filter((s) => s.patron.test(texto));
  })();

  /* ¿Se pinta esta sección? En lectura, sólo si algún campo tiene texto. */
  const seccionVisible = (id: string) => {
    if (id === "datos-rival") return !!rivalActivo?.EQUIPO;
    if (id === "estructura-rival" || id.startsWith("rival-")) return !!rivalActivo?.EQUIPO && !modoEdicion;

    if (modoEdicion) return true;

    if (id === "conclusiones") return conclusionesVisibles.length > 0;

    const seccion = SECTIONS.find((s) => s.id === id);

    return !!seccion?.bloques.some((b) => b.campos.some(tiene));
  };

  /* El rival abierto, al día, para quien lo lea después de un `await`. */
  const rivalActivoRef = useRef<Rival | null>(rivalActivo);

  useEffect(() => {
    rivalActivoRef.current = rivalActivo;
  }, [rivalActivo]);

  /* Hay un archivo subiéndose a los recursos de este rival (ver `RecursosRival`). */
  const subiendoRecursos = useRef(false);

  const cambiarRival = useCallback(
    (rival: Rival | undefined) => {
      if (!rival) return;

      /*
      | A media subida no se cambia (07/10/2026): el archivo llegaría al
      | bucket pero no a la lista del rival, que se desmonta con el cambio.
      */
      if (subiendoRecursos.current) {
        toast.warning("Espera a que termine la subida", {
          description:
            "Se está subiendo un archivo a los recursos de este rival. En cuanto acabe, puedes cambiar.",
        });

        return;
      }

      /* Cambiar de rival con el retardo del autoguardado a medias se llevaría
         por delante lo último escrito: primero se consolida, luego se cambia. */
      void flushPendiente.current().then((guardado) => {
        const actual = rivalActivoRef.current;

        /*
        | Lo escrito se deja también en la lista. Si no, al volver a este rival
        | se abría la fila tal y como se leyó al entrar: lo tecleado desde
        | entonces desaparecía de la pantalla aunque estuviera en la hoja.
        */
        if (actual) {
          setRivales((previo) =>
            previo.map((r) => (String(r.ID) === String(actual.ID) ? actual : r))
          );
        }

        /*
        | Y si no ha llegado a la hoja, no se cambia. Cambiar era darlo por
        | perdido: el autoguardado toma el rival nuevo como base y lo que
        | fallaba del anterior ya no lo reintenta nadie.
        */
        if (!guardado) {
          toast.error("No se ha podido guardar el informe de este rival", {
            description:
              "No se cambia de rival hasta que llegue a la hoja: se sigue reintentando solo. Si no hay conexión, espera a que vuelva.",
          });

          return;
        }

        setRivalActivo(rival);
      });
    },
    []
  );

  const setCampo = useCallback(
    (campo: string, valor: string) => {
      if (CAMPOS_REMOTOS.has(campo)) {
        /* Sin rival elegido no hay dónde colgarlo; tampoco hay formulario. */
        if (!idRival) return;

        setExtras((actual) => ({
          ...actual,
          [idRival]: { ...(actual[idRival] ?? {}), [campo]: valor },
        }));

        return;
      }

      setRivalActivo((prev) => (prev ? { ...prev, [campo]: valor } : prev));
    },
    [idRival, setExtras]
  );

  const empezarEdicion = () => {
    setModoEdicion(true);
  };

  /*
  |--------------------------------------------------------------------------
  | AUTOGUARDADO
  |--------------------------------------------------------------------------
  |
  | En edición ya no hay botón de guardar: el informe sale solo hacia la hoja
  | cada vez que el usuario para de escribir. Y como la hoja escribe por
  | nombre de columna y descarta en silencio lo que no tiene cabecera, cada
  | envío se sigue verificando releyendo la fila.
  |
  | `modoAuto` hace que el aviso a pantalla completa salga sólo la primera vez
  | que aparece una columna perdida; a partir de ahí vive en la banda roja de
  | la cabecera, que no se puede cerrar por error.
  */

  /* Si el último guardado llegó a la hoja. Lo lee `cambiarRival` tras el
     `flush`: el estado del hook todavía no se ha repintado en ese momento. */
  const ultimoGuardadoOk = useRef(true);

  /*
  | La base contra la que se mira qué campos ha tocado el usuario (07/10/2026):
  | la fila tal y como se cargó —o como se ve fuera de edición— y, después,
  | lo último que llegó a la hoja. En edición sólo la mueve un guardado bueno
  | o el cambio de rival (ver el efecto tras `useAutoSave`).
  */
  const baseGuardado = useRef<Rival | null>(rivalActivo);

  const escribirEnLaHoja = useCallback(
    async (rival: Rival) => {
      /*
      |----------------------------------------------------------------------
      | SÓLO LO QUE SE EDITA AQUÍ
      |----------------------------------------------------------------------
      |
      | La fila la comparte el plan de partido (`/match-preparation`), que
      | escribe con la misma acción. Mandar la fila entera tal y como se leyó
      | al abrir devolvía a la hoja el plan de ESE momento: lo que se hubiera
      | escrito en el plan desde entonces desaparecía. Así que justo antes de
      | escribir se relee la fila y encima se ponen sólo los campos de esta
      | pantalla. Sin relectura no se escribe: el autoguardado reintenta.
      */
      const filas = await leeRivales();

      const fresca = filas.find((r) => String(r.ID) === String(rival.ID));

      /*
      | Y de esos, sólo los que han cambiado respecto a la base (07/10/2026):
      | lo cargado o lo último que llegó a la hoja. Los campos sin tocar se
      | mandaban tal y como se leyeron al abrir, encima de lo que otro hubiera
      | escrito en ellos desde entonces.
      */
      const base = baseGuardado.current;
      const mismaBase = String(base?.ID ?? "") === String(rival.ID ?? "");

      const editados: Rival = { ID: String(rival.ID ?? "") };

      for (const campo of CAMPOS_DE_ESTA_PANTALLA) {
        if (!(campo in rival)) continue;

        const valor = String(rival[campo] ?? "");

        if (mismaBase && fresca && valor === String(base?.[campo] ?? "")) continue;

        editados[campo] = valor;
      }

      const aMandar: Rival = fresca
        ? { ...fresca, ...editados, ID: String(rival.ID ?? "") }
        : rival;

      /* En JSON, no como formulario: el `doPost` de la hoja pasa el cuerpo por
         `JSON.parse` y un formulario se estrella antes de guardar nada
         (`lib/hojaRivales.ts`). */
      await guardaEnLaHoja("guardarRival", aMandar);

      const verificacion = await verificarGuardado({
        titulo: `Informe de scouting · ${rival.EQUIPO ?? ""}`,
        /* Se comprueba lo que es de esta pantalla: el resto es de la hoja. */
        enviado: editados,
        registro: rival,
        ignorar: ["FECHA"],
        modoAuto: true,
        releer: async () => {
          try {
            const filas = await leeRivales();

            return filas.find((r) => String(r.ID) === String(rival.ID)) ?? null;
          } catch {
            /* Con autoguardado una relectura fallida no avisa: pasa en
               cualquier corte de red y el siguiente intento lo resuelve. */
            return null;
          }
        },
      });

      /*
      | Una columna que la hoja no tiene no va a aparecer en el intento
      | siguiente: devolver `false` hacía que el autoguardado reescribiera la
      | fila sin fin. Si el envío llegó y sólo faltan columnas, está guardado
      | todo lo que se puede guardar; la pérdida se sigue enseñando en la banda
      | roja de la cabecera (`columnasPerdidas`).
      */
      const soloColumnas =
        !verificacion.ok &&
        verificacion.perdidos.every((p) => p.motivo === "columna-inexistente");

      const bueno = verificacion.ok || soloColumnas;

      if (bueno) {
        /* Lo enviado pasa a ser la base, salvo que mientras volaba se haya
           cambiado de rival. */
        if (String(baseGuardado.current?.ID ?? "") === String(rival.ID ?? "")) {
          baseGuardado.current = rival;
        }

        setRivales((previo) =>
          previo.map((r) => (String(r.ID) === String(rival.ID) ? aMandar : r))
        );
      }

      return bueno;
    },
    [verificarGuardado]
  );

  const guardarEnLaHoja = useCallback(
    async (rival: Rival | null) => {
      if (!rival) return true;

      try {
        const bueno = await escribirEnLaHoja(rival);

        ultimoGuardadoOk.current = bueno;

        return bueno;
      } catch (error) {
        ultimoGuardadoOk.current = false;

        throw error;
      }
    },
    [escribirEnLaHoja]
  );

  const auto = useAutoSave<Rival | null>({
    value: rivalActivo,
    enabled: modoEdicion,
    debounce: 1800,
    save: guardarEnLaHoja,
    /* Una copia por rival, como el plan de partido: lo que no llegue a la
       hoja sobrevive a cerrar la pestaña. Sin `ID` no hay a qué fila
       devolverlo, así que no hay copia. */
    respaldo: rivalActivo?.ID ? `scout-rival:${rivalActivo.ID}` : undefined,
  });

  const { flush: flushAuto, pending: hayPendiente } = auto;

  /* Fuera de edición lo que se ve es la base, salvo que quede algo sin llegar
     a la hoja: entonces la base sigue siendo la de antes y el reintento manda
     lo que falta. */
  useEffect(() => {
    const otroRival =
      String(baseGuardado.current?.ID ?? "") !== String(rivalActivo?.ID ?? "");

    if (otroRival || (!modoEdicion && !hayPendiente)) {
      baseGuardado.current = rivalActivo;
    }
  }, [modoEdicion, rivalActivo, hayPendiente]);

  useEffect(() => {
    flushPendiente.current = async () => {
      /* Si no hay nada pendiente, `flush` no llega a guardar y esto se queda
         en `true`, que es lo que es. */
      ultimoGuardadoOk.current = true;

      await flushAuto();

      return ultimoGuardadoOk.current;
    };
  }, [flushAuto]);

  /* Cambiar de rival no es una edición: se toma como nueva base. */
  const idRivalActivo = String(rivalActivo?.ID ?? "");
  const idAnterior = useRef(idRivalActivo);

  useEffect(() => {
    if (idAnterior.current === idRivalActivo) return;

    idAnterior.current = idRivalActivo;

    auto.sync();
  }, [idRivalActivo, auto]);

  const terminarEdicion = useCallback(async () => {
    setGuardando(true);

    try {
      await auto.flush();
    } finally {
      setGuardando(false);
    }

    setModoEdicion(false);
  }, [auto]);

  /*
  | Lo que no llegó a la hoja en otra visita se ofrece al abrir ese rival,
  | sólo si de verdad dice algo distinto de la fila. Recuperar es ponerlo en
  | pantalla y abrir la edición: el autoguardado lo escribe como cualquier
  | otro cambio, con su verificación.
  */
  const { recuperado, descartaRecuperado } = auto;

  useEffect(() => {
    const copia = recuperado?.valor;

    if (!copia || !rivalActivo || modoEdicion) return;

    if (String(copia.ID ?? "") !== String(rivalActivo.ID ?? "")) return;

    const distinto = Object.keys({ ...rivalActivo, ...copia }).some(
      (campo) =>
        campo !== "FECHA" &&
        String(copia[campo] ?? "") !== String(rivalActivo[campo] ?? "")
    );

    if (!distinto) return;

    toast.info("Hay cambios de este informe que no llegaron a la hoja", {
      id: `scout-recuperado-${rivalActivo.ID}`,
      duration: 30000,
      description: "Se quedaron guardados en este navegador.",
      action: {
        label: "Recuperar",
        onClick: () => {
          /* El aviso dura medio minuto: si entretanto se ha cambiado de
             rival, «Recuperar» devolvía la pantalla al de antes saltándose
             el guardado del nuevo (19/10/2026). */
          if (String(rivalActivoRef.current?.ID ?? "") !== String(rivalActivo.ID ?? "")) {
            toast.message("Vuelve a ese rival para recuperar sus cambios.");
            return;
          }

          setRivalActivo(copia);
          setModoEdicion(true);
          descartaRecuperado();
        },
      },
      cancel: {
        label: "Descartar",
        onClick: () => descartaRecuperado(),
      },
    });
  }, [recuperado, rivalActivo, modoEdicion, descartaRecuperado]);

  /* Columnas de la hoja que se enseñan dentro de la lista de recursos. */
  const recursosFijos = useMemo<RecursoFijo[]>(
    () => [
      {
        campo: "VIDEO",
        nombre: "Vídeo del partido",
        tipo: "video",
        url: String(rivalActivo?.VIDEO ?? ""),
      },
      {
        campo: "HUDL_PLAYLIST",
        nombre: "HUDL Playlist",
        tipo: "video",
        url: String(rivalActivo?.HUDL_PLAYLIST ?? ""),
      },
      {
        campo: "DOC",
        nombre: "Informe del rival",
        tipo: "doc",
        url: String(rivalActivo?.DOC ?? ""),
      },
    ],
    [rivalActivo]
  );

  return (
    <div className="flex min-h-screen bg-[#0B0F14] text-white">
      <Sidebar />

      <main className="min-w-0 flex-1">
        <Topbar />

        <div className="px-4 pb-16 pt-6 sm:px-6 lg:px-10">
          {/* ------------------------------------------------ Cabecera */}
          <header className="mb-6 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-[0.35em] text-[#C8A96B]">
                <Antetitulo />
              </p>

              {/*
                01/12/2026 (3.ª ronda de expertos): el título es el nombre del menú
                («Cómo juega»), igual que en el menú y en las migas; el rival va
                justo debajo, grande y con su escudo, para no perderlo de vista.
                El escudo firma el informe: el desplegable de jornada es un
                <select> nativo y no puede llevarlo, así que el club se reconoce aquí.
              */}
              <h1 className="mt-2 text-3xl font-black leading-tight tracking-tight sm:text-5xl">{nombreEnMenu("/scout-rival-collective", "Cómo juega")}</h1>

              {/* <div>, no <p>: dentro van el escudo y el hueso de carga, que son <div> (un <div> en un <p> rompía la hidratación, error 418). */}
              <div className="mt-2 flex min-w-0 items-center gap-2.5 text-xl font-bold leading-tight text-white sm:text-2xl">
                {equipoActivo && (
                  <EscudoEquipo
                    nombre={equipoActivo}
                    escudo={escudoDe(equipoActivo)}
                    lado={36}
                    segunModo
                  />
                )}

                {cargando && !equipoActivo ? (
                  <Hueso className="h-7 w-52" />
                ) : (
                  /* En el móvil el nombre salta de línea en vez de cortarse («Gimnàstic de T…», 10/11/2026). */
                  <span className="min-w-0 break-words sm:truncate">{equipoActivo || "Sin rival"}</span>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/45">
                <span>Informe del rival</span>

                {lineaProvisional && !modoEdicion && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1 font-semibold text-white/80">
                    <CalendarDays size={14} className="shrink-0 text-white/45" />
                    {lineaProvisional}
                  </span>
                )}

                {rivalActivo && modoEdicion && (
                  <span className="tabular-nums" data-export-hide>
                    {completados}/{ALL_FIELDS.length} campos completados
                  </span>
                )}

                {/* 30/10/2026: fuera la explicación interna de dónde sale el
                    dibujo; en su sitio, el partido en una línea. */}
                {/*
                  30/10/2026: la línea del partido es el desplegable de jornada
                  (antes había además una fila «‹ J10 · Cartagena ›» que la
                  repetía y empujaba «Fase ofensiva» fuera de la primera
                  pantalla del móvil). El `select` nativo va encima, invisible:
                  se ve la línea y se abre la lista del sistema.
                */}
                {rivalActivo && !modoEdicion && lineaPartido && (
                  <label className="relative inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1 font-semibold text-white/80 transition hover:border-[#C8A96B]/50">
                    <CalendarDays size={14} className="shrink-0 text-white/45" />
                    {/* «Nuestra jornada» (07/11/2026): la tira de abajo cuenta las suyas y la misma J no era el mismo partido. */}
                    <span className="min-w-0 truncate">{lineaPartido}</span>
                    <ChevronDown size={14} className="shrink-0 text-white/45" data-export-hide />
                    <select
                      aria-label="Jornada del Castilla (rival que nos tocó)"
                      title="Jornada del Castilla (rival que nos tocó)"
                      value={rivalActivo?.ID ?? ""}
                      onChange={(e) => cambiarRival(rivales.find((r) => String(r.ID) === e.target.value))}
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      data-export-hide
                    >
                      {opcionesCabecera}
                    </select>
                  </label>
                )}
              </div>
            </div>

            {/* En el móvil, en una fila (16/11/2026, jueces de marketing): más estrechos por debajo de sm.
                01/12/2026 (usabilidad): sin los botones de Plan de partido y Pizarra ABP, que ya van en la tira de accesos del rival. */}
            <div className="order-first flex flex-wrap items-center gap-2 sm:gap-3 lg:order-none" data-export-hide>
              {modoEdicion ? (
                <>
                  <AutoSaveStatus
                    estado={auto.status}
                    guardadoEn={auto.lastSavedAt}
                    onReintentar={() => void auto.flush()}
                  />

                  <button
                    disabled={guardando}
                    onClick={terminarEdicion}
                    className="inline-flex items-center gap-1.5 rounded-2xl sm:gap-2 bg-emerald-600 px-3 py-2 text-[13px] sm:px-5 sm:py-3 sm:text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-wait disabled:opacity-70"
                  >
                    {guardando ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <Check size={16} />
                    )}
                    {guardando ? "Guardando…" : "Hecho"}
                  </button>
                </>
              ) : (
                <button
                  disabled={!rivalActivo}
                  onClick={empezarEdicion}
                  className="inline-flex items-center gap-1.5 rounded-2xl sm:gap-2 border border-[#C8A96B]/40 px-3 py-2 text-[13px] sm:px-5 sm:py-3 sm:text-sm font-semibold text-[#E4C977] transition hover:border-[#C8A96B] hover:bg-[#C8A96B]/10 disabled:opacity-40"
                >
                  <Pencil size={16} />
                  Editar
                </button>
              )}
            </div>
          </header>

          {/* La tira de accesos del rival (16/11/2026, ronda 18): sus goles en vídeo, Individual, ABP, Área, Duelos… con este rival puesto. */}
          {equipoActivo && !modoEdicion && (
            <AccesosDelRival
              equipo={equipoActivo}
              rivalId={String(rivalActivo?.ID ?? "")}
              aqui="/scout-rival-collective"
              className="-mt-2 mb-4"
              /* 17/12/2026 (2.ª vuelta, marketing): la hilera de botones, a un «Ir a ▾». */
              principales={[]}
              todoEnMas
            />
          )}

          {/* 30/12/2026: temporada entera o desde el cambio del último entrenador, para todos los bloques. */}
          {equipoActivo && rivalActivo?.ID && !modoEdicion && <FiltroEntrenador rivalId={String(rivalActivo.ID)} equipo={equipoActivo} />}

          {/* 29/10/2026: J1…Jn con el resultado de cada jornada del rival. */}
          {equipoActivo && <TiraJornadas equipo={equipoActivo} />}

          {/* --------------------------------------- Navegación interna */}
          {/*
            Pegada arriba (14/10/2026), como las pestañas del resto de
            análisis: se salta de sección desde el fondo del informe. Sigue
            siendo un único documento —se exporta entero—, por eso son anclas
            y no pestañas.
          */}
          {/*
            Con una sola sección visible no hay a dónde saltar (16/11/2026, jueces):
            la pastilla suelta «Datos del rival» se leía como un segundo
            encabezado, encima del de la propia sección.
          */}
          {NAV.filter((item) => seccionVisible(item.id)).length > 1 && (
          <nav
            data-export-hide
            /* 31/12/2026: pegada bajo la cabecera de la app (con top-0 quedaba escondida detrás). */
            style={{ top: "var(--alto-cabecera, 0px)" }}
            className="sticky z-20 -mx-4 mb-6 flex flex-wrap items-center gap-2 border-b border-white/10 bg-[#0B0F14] px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10"
          >
            {/* 31/12/2026 (el analista): el tramo del entrenador, a mano desde cualquier punto (sale cuando el filtro de arriba ya no se ve). */}
            {!modoEdicion && <EntrenadorEnBarra />}
            {/* 17/12/2026 (2.ª vuelta, fútbol): con la forma de `Segmentos` del kit (son anclas: el informe se exporta entero). */}
            <div className="inline-flex max-w-full shrink-0 overflow-x-auto rounded-xl border border-white/10 bg-white/[0.03] p-0.5 [scrollbar-width:none]">
              {NAV.filter((item) => seccionVisible(item.id)).map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  className="inline-flex min-h-[34px] shrink-0 items-center whitespace-nowrap rounded-[10px] px-3 text-xs font-medium text-white/60 transition-colors hover:bg-[#C8A96B]/20 hover:text-white"
                >
                  {item.label}
                </a>
              ))}
            </div>
          </nav>
          )}

          {lento && !error && (
            <AvisoLento
              className="mb-6"
              texto={equipoActivo ? "El informe del analista está llegando; lo que sale de Wyscout y Opta ya se ve debajo." : undefined}
              onReintentar={reintenta}
            />
          )}

          {error && equipoActivo && (
            <AvisoLento className="mb-6" texto="El informe del analista no ha llegado; lo que sale de Wyscout y Opta se ve debajo." onReintentar={reintenta} />
          )}

          {error && !equipoActivo && (
            <EstadoError
              className="mb-6"
              titulo="No se ha podido cargar la lista de rivales"
              error="Comprueba la conexión."
              onReintentar={reintenta}
              reintentando={cargando}
            />
          )}

          <ColumnasPerdidas columnas={columnasPerdidas} />

          {/* El rival por tercios (23/11/2026, idea de X): protección, control y amenaza frente a su liga, con la altura defensiva (Opta). */}
          {/* Lo primero que se ve (05/12/2026, jueces de análisis y marketing): es el gráfico que mejor se lee. */}
          {!modoEdicion && equipoActivo && <TerciosRival equipo={equipoActivo} />}

          {/* Lo esencial antes de recorrer las secciones: la primera línea de tres conclusiones (23/10/2026). */}
          {!modoEdicion && rivalActivo && esencial.length > 0 && (
            /* 17/12/2026 (estilo visual común): `Bloque` con la fuente al ⓘ y las barras frente a la mediana con `BarraBanda` (el rival en tinta: el oro es lo nuestro). */
            <Bloque
              className="mb-6"
              titulo={esencial.length === 1 ? "Lo esencial" : `Lo esencial, en ${esencial.length === 2 ? "dos" : "tres"} ideas`}
              info={
                <>
                  Fuente: las conclusiones que ha escrito el analista tras ver los partidos del rival
                  {conclusionesVisibles.length > 0 ? "; el resto está abajo, en «Conclusiones»" : ""}.
                </>
              }
              accion={
                <Link href={enlacePlanDePartido(rivalActivo)} className="text-[12px] font-semibold text-white/70 hover:text-[#C8A96B] hover:underline">
                  Plan de partido →
                </Link>
              }
            >
              <ul className="grid gap-3 md:grid-cols-3">
                {esencial
                  .reduce<{ titulo: string; textos: string[] }[]>((grupos, e) => {
                    const g = grupos.find((x) => x.titulo === e.titulo);
                    if (g) g.textos.push(e.texto);
                    else grupos.push({ titulo: e.titulo, textos: [e.texto] });
                    return grupos;
                  }, [])
                  .map((g) => (
                    <li key={g.titulo} className="min-w-0">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/50">{g.titulo}</p>
                      {g.textos.length === 1 ? (
                        <p className="mt-0.5 text-sm leading-6 text-white/85">{conSiglas(sinErratas(g.textos[0]))}</p>
                      ) : (
                        <ol className="mt-0.5 list-decimal space-y-1 pl-5 text-sm leading-6 text-white/85">
                          {g.textos.map((t) => (
                            <li key={t}>{conSiglas(sinErratas(t))}</li>
                          ))}
                        </ol>
                      )}
                    </li>
                  ))}
              </ul>
              {contexto.length > 0 && (
                /* Cada cifra en su línea y dicha como en el vestuario (29/10/2026). */
                <div className="mt-3 border-t border-white/10 pt-2 text-sm text-white/85">
                  <p className="flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">
                    Frente a la mediana de la liga
                    <InfoTip etiqueta="Cómo se leen las barras frente a la liga">
                      Wyscout, frente a la mediana de la liga{equiposLiga ? ` (sobre ${equiposLiga} equipos)` : ""}. La raya es la mediana de la liga; la barra, el rival (llega a la raya cuando es igual que la mediana). La banda sombreada va del 80 % al 120 % de la mediana.
                    </InfoTip>
                  </p>
                  {/*
                    Barras con la marca de la mediana (20/11/2026, jueces de
                    análisis): antes eran líneas de texto. La barra llega a la
                    mitad cuando el rival es igual que la mediana; el titular
                    dice en qué se separa más.
                  */}
                  {(() => {
                    const conDistancia = contexto
                      .filter((f) => Number.isFinite(f.valor) && Number.isFinite(f.mediana) && f.mediana !== 0)
                      .map((f) => ({ f, rel: f.valor / f.mediana - 1 }));
                    const mayor = [...conDistancia].sort((a, b) => Math.abs(b.rel) - Math.abs(a.rel))[0];

                    return (
                      <>
                        {mayor && Math.abs(mayor.rel) >= 0.05 && (
                          <p className="mt-1 text-sm font-semibold text-white/90">
                            Donde más se separa de la liga: {mayor.f.nombre === "PPDA" ? "la presión" : mayor.f.nombre.toLowerCase()} ({mayor.rel > 0 ? "+" : "−"}
                            {Math.round(Math.abs(mayor.rel) * 100)} % sobre la mediana)
                          </p>
                        )}
                        <ul className="mt-2 space-y-2">
                          {contexto.map((f) => {
                            return (
                              <li key={f.nombre} className="min-w-0">
                                {f.mediana > 0 && <BarraBanda pct={Math.max(2, (f.valor / f.mediana) * 100)} color={tinta(0.6)} alto_px={10} titulo="La raya es la mediana de la liga" />}
                                <span className="mt-0.5 block text-[13px] leading-5 text-white/80">{lineaEstilo(f)}</span>
                              </li>
                            );
                          })}
                        </ul>
                      </>
                    );
                  })()}
                </div>
              )}
            </Bloque>
          )}


          {/* Cada frase lleva a su tarjeta de abajo, que sale plegada y con el
              sello «↑ en Dónde hacerles daño» (30/10/2026): antes el texto se
              leía dos veces. */}
          {!modoEdicion && rivalActivo && dano.length > 0 && (
            /* 17/12/2026 (estilo visual común): `Bloque` en tinta (el verde sólo en el punto de la pastilla), la fuente y la nota al ⓘ. */
            <Bloque
              id="hacerles-dano"
              className="mb-6 scroll-mt-20"
              titulo="Dónde hacerles daño"
              info="Del analista, tras ver sus partidos. Es lectura de vídeo, sin métrica detrás: las cifras de Wyscout de cada jugador están en su Ficha del rival y en Duelos."
              accion={
                <a href={`#campo-${dano[0].campo}`} className="text-[12px] font-semibold text-white/70 hover:text-[#C8A96B] hover:underline">
                  Las tarjetas enteras ↓
                </a>
              }
            >
              {/* 07/11/2026 (marketing): el rótulo lleva a su tarjeta; fuera el «Ver la tarjeta entera ↓» repetido y la frase meta. */}
              <ul className="grid gap-3 md:grid-cols-3">
                {dano.map((d, i) => (
                  <li key={d.campo} className="min-w-0">
                    {/* Un solo enlace al pie (16/11/2026, jueces de marketing): tres «↓» seguidos eran ruido. */}
                    <Pastilla color={ESTADO.bien}>{d.rotulo}</Pastilla>
                    <p className="mt-0.5 text-sm leading-6 text-white/85">{conSiglas(sinPortero(sinErratas(conPlantilla(d.texto, nombresRival, fichasRival))))}</p>
                    {d.queHacemos && (
                      <p className="mt-1 text-sm leading-6 text-white/85">
                        <b className="font-semibold text-white">Qué hacemos{d.deducido ? " (se deduce del campo)" : ""}:</b> {conSiglas(sinPortero(sinErratas(conPlantilla(d.queHacemos, nombresRival, fichasRival))))}
                      </p>
                    )}
                    {d.campo === "OF_INICIO_CENTRAL_CAPACIDAD" && contrastePresion && (
                      <p className="mt-1 text-[13px] leading-5" style={{ color: "var(--rmcf-gold-ink, #C8A96B)" }}>{contrastePresion}</p>
                    )}
                    {/* Una sola vez (10/12/2026, fútbol): el mismo contraste salía, palabra por palabra, en dos tarjetas. */}
                    {admin === true &&
                      contrasteDuelos(conPlantilla(d.texto, nombresRival, fichasRival)) &&
                      !dano.slice(0, i).some((o) => contrasteDuelos(conPlantilla(o.texto, nombresRival, fichasRival)) === contrasteDuelos(conPlantilla(d.texto, nombresRival, fichasRival))) && (
                      <p className="mt-1 text-[12px] leading-5 text-[#C8A96B]">{contrasteDuelos(conPlantilla(d.texto, nombresRival, fichasRival))}</p>
                    )}
                    <FichasCitadas texto={conPlantilla(d.texto, nombresRival, fichasRival)} fichas={fichasRival} equipo={equipoActivo} rivalId={String(rivalActivo.ID ?? "")} />
                    {/* Su duelo, con el rival ya elegido (27/11/2026, ronda 10, marketing). */}
                    <Link
                      href={`/duelos?${new URLSearchParams({ equipo: equipoActivo }).toString()}`}
                      className="mt-1 inline-block text-[13px] font-semibold hover:underline"
                      style={{ color: "var(--rmcf-gold-ink, #C8A96B)" }}
                    >
                      Sus duelos, en Duelos ›
                    </Link>
                  </li>
                ))}
              </ul>
              {/* Una sola vez y sólo para el analista (11/11/2026, jueces): el cuerpo técnico no tiene que arbitrar entre dos lecturas. */}
              {admin && contrasteFichaUnico(dano.map((d) => conPlantilla(d.texto, nombresRival, fichasRival))) && (
                <p className="mt-2 rounded-lg border border-[#C8A96B]/25 px-3 py-1.5 text-[12px] leading-5 text-[#C8A96B]" data-export-hide>
                  <b className="font-semibold">Sólo lo ves tú, como analista · </b>
                  {contrasteFichaUnico(dano.map((d) => conPlantilla(d.texto, nombresRival, fichasRival)))}
                </p>
              )}
            </Bloque>
          )}

          {/*
            «Cómo nos hacen daño» en un solo bloque (20/11/2026, jueces de
            análisis y marketing): antes salía dos veces, la del analista y la
            del dato. Ahora primero el dato (Opta y Wyscout) y luego el vídeo,
            cada frase con su fuente.
          */}
          {!modoEdicion && equipoActivo && (peligro.length > 0 || amenaza.length > 0 || amenazaAbp) && (
            /*
            | 17/12/2026 (estilo visual común, jueces: «título en rojo o azul sobre
            | fondo pintado, contraste por debajo de 4,5 en modo día»): `Bloque` en
            | tinta, la fuente en una `Pastilla` (el color en el punto) y la base al ⓘ.
            */
            <Bloque
              className="mb-6"
              titulo="Cómo nos hacen daño"
              /*
              | 17/12/2026 (2.ª vuelta, fútbol): «1 vía de peligro: 1 del dato y 0
              | del vídeo» nombraba lo que no hay. Con una sola vía, el titular es
              | la vía con su cifra; con varias, cuántas y de dónde, sin ceros.
              */
              frase={(() => {
                const delDato = amenaza.length + (amenazaAbp ? 1 : 0);
                const total = delDato + peligro.length;
                const unica = total === 1 && amenaza.length === 1 ? titularDeAmenaza(amenaza[0]) : "";

                if (unica) return unica;

                return `${total} ${total === 1 ? "vía" : "vías"} de peligro${delDato && peligro.length ? `: ${delDato} del dato y ${peligro.length} del vídeo` : delDato ? ", del dato" : ", del vídeo"}`;
              })()}
              info="Primero el dato (Opta y Wyscout, temporada), cada uno con su base en su ⓘ; después lo que ve el analista en vídeo. En las barras, la raya es la mediana del grupo y la banda sombreada, ±20 % de ella. «Qué hacemos» es criterio de juego a partir de ese dato."
            >
              <ul className={`grid gap-3 ${peligro.length + amenaza.length + (amenazaAbp ? 1 : 0) >= 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
                {amenaza.map((p) => (
                  <li key={p.clave} className="min-w-0">
                    <span className="flex items-center gap-1">
                      <Pastilla color={ESTADO.mal}>dato · {p.clave === "xg" ? "Opta" : "Wyscout"}</Pastilla>
                      {/* 17/12/2026 (2.ª vuelta): el reparto y la base, al ⓘ; a la vista, las barras. */}
                      <InfoTip etiqueta="El dato entero y su base">
                        <span className="block">{p.dato}.</span>
                        {p.base && <span className="mt-1 block">Base: {p.base}.</span>}
                      </InfoTip>
                    </span>
                    {p.barras && p.barras.length > 0 ? <BarrasAmenaza barras={p.barras} /> : <p className="mt-1 text-sm leading-6 text-white/85">{p.dato}.</p>}
                    <p className="mt-0.5 text-sm leading-6 text-white/85">
                      <b className="font-semibold text-white">Qué hacemos:</b> {p.orden.charAt(0).toUpperCase() + p.orden.slice(1)}.
                    </p>
                    <EnlacesAmenaza punto={p} equipo={equipoActivo} rivalId={String(rivalActivo?.ID ?? "")} />
                  </li>
                ))}
                {amenazaAbp && (
                  <li className="min-w-0">
                    <span className="flex items-center gap-1">
                      <Pastilla color={ESTADO.mal}>dato · Wyscout</Pastilla>
                      <InfoTip etiqueta="Base del dato">Wyscout, temporada. Base: {amenazaAbp.base}</InfoTip>
                    </span>
                    <p className="mt-1 text-sm leading-6 text-white/85">{amenazaAbp.dato}.</p>
                    <p className="mt-0.5 text-sm leading-6 text-white/85">
                      <b className="font-semibold text-white">Qué hacemos:</b> {amenazaAbp.orden.charAt(0).toUpperCase() + amenazaAbp.orden.slice(1)}.
                    </p>
                    <Link
                      href={conRivalEnUrl("/scout-rival-abp", { equipo: equipoActivo, id: String(rivalActivo?.ID ?? "") })}
                      className="mt-1 inline-block text-[13px] font-semibold hover:underline"
                      style={{ color: "var(--rmcf-gold-ink, #C8A96B)" }}
                    >
                      Su balón parado ›
                    </Link>
                  </li>
                )}
                {peligro.map((d) => {
                  const texto = conPlantilla(d.texto, nombresRival, fichasRival);

                  return (
                    <li key={d.campo} className="min-w-0">
                      <Pastilla color={ESTADO.neutro}>vídeo · del analista</Pastilla>
                      <a href={`#campo-${d.campo}`} className="ml-2 text-[12px] font-semibold text-white/65 hover:text-[#C8A96B] hover:underline">
                        {d.rotulo} ↓
                      </a>
                      <p className="mt-1 text-sm leading-6 text-white/85">{conSiglas(sinPortero(sinErratas(texto)))}</p>
                      {/* 11/11/2026 (marketing): como en «Dónde hacerles daño», cada tarjeta acaba en lo nuestro. */}
                      {d.queHacemos && (
                        <p className="mt-1 text-sm leading-6 text-white/85">
                          <b className="font-semibold text-white">Qué hacemos (se deduce del campo):</b> {d.queHacemos}
                        </p>
                      )}
                      <FichasCitadas texto={texto} fichas={fichasRival} equipo={equipoActivo} rivalId={String(rivalActivo?.ID ?? "")} />
                    </li>
                  );
                })}
              </ul>
            </Bloque>
          )}

          {/*
            «Dibujo de referencia» (11/11/2026, jueces): antes «Contraste con
            los datos», que se leía como una incoherencia. Es una explicación:
            salen en un dibujo (BeSoccer, con su base) y en cada fase se
            transforman (lo que ve el analista). Sin portero, como BeSoccer.
          */}
          {!modoEdicion && rivalActivo && dibujoMedido && dibujosEscritos.length > 0 && (
            <p className="mb-6 rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-2.5 text-[13px] leading-6 text-white/65">
              {/*
                27/11/2026 (ronda 10, marketing y fútbol): una sola línea «Dibujo: …»
                con su base y su fuente, y cuál se espera el domingo. Si el analista
                apunta un cambio de entrenador, manda lo que ha visto él: los
                partidos de Wyscout son, casi todos, del entrenador anterior.
              */}
              {(() => {
                const otro = dibujosEscritos.find((d) => d.dibujo !== dibujoMedido.dibujo);
                const cambioEntrenador = /cambi[a-z]* de (entrenador|m[ií]ster|t[eé]cnico)|nuevo (entrenador|m[ií]ster|t[eé]cnico)/i.test(
                  `${valorDe("OF_REINICIO_CONTEXTO")} ${valorDe("OF_INICIO_ASOCIACIONES")}`,
                );
                const esperado = otro && cambioEntrenador ? otro.dibujo : dibujoMedido.dibujo;

                return (
                  <>
                    <b className="text-white/85">Dibujo: se espera el {esperado}</b>{" "}
                    <span className="rounded-full border border-white/15 px-1.5 py-px text-[12px] font-semibold text-white/60">
                      {esperado === dibujoMedido.dibujo ? `dato · ${dibujoMedido.fuente}` : "lectura del analista"}
                    </span>
                    {" · "}
                    {esperado === dibujoMedido.dibujo
                      ? `Sale en ${dibujoMedido.dibujo} en ${dibujoMedido.veces} de ${dibujoMedido.de} partidos de liga (${dibujoMedido.fuente}, la misma cuenta que Ficha del rival)`
                      : `Cambió de entrenador hace poco y el analista le ve ya en ${dibujosEscritos.map((d) => `${d.dibujo} ${d.fase}`).join(", ")}; ${dibujoMedido.fuente} le da el ${dibujoMedido.dibujo} en ${dibujoMedido.veces} de ${dibujoMedido.de} partidos, casi todos con el entrenador anterior`}
                    {esperado === dibujoMedido.dibujo && otro
                      ? `; según el analista, se transforma en ${dibujosEscritos.map((d) => `${d.dibujo} ${d.fase}`).join(", ")}: el mismo equipo cambiando de forma en cada fase.`
                      : esperado === dibujoMedido.dibujo
                        ? ", lo mismo que ve el analista en cada fase."
                        : "."}{" "}
                    <span className="text-white/55">Sin contar al portero.</span>
                  </>
                );
              })()}
            </p>
          )}

          {/*
            Por dónde ataca (13/11/2026), en una línea y con el enlace al bloque
            entero de Área del rival (17/11/2026, ronda 19, jueces): salía
            idéntico en las dos pantallas. Sus goles en vídeo, igual: están en
            la tira de arriba («▶ Sus goles en vídeo»), en una ventana.
          */}
          {!modoEdicion && equipoActivo && <PorDondeAtaca equipo={equipoActivo} plantilla={plantillaDelRival} compacto rivalId={String(rivalActivo?.ID ?? "")} />}

          {modoEdicion && (
            <div
              data-export-hide
              className="mb-6 flex items-center gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/[0.07] px-5 py-3 text-sm text-amber-200"
            >
              <Pencil size={15} className="shrink-0" />
              Modo edición activo. Los cambios se guardan solos unos segundos
              después de dejar de escribir.
            </div>
          )}

          {/* ----------------------------------- Selector + datos clave */}
          <section id="datos" className="scroll-mt-20">
            {/* En el móvil, flechas y desplegable en una sola fila (29/10/2026).
                30/10/2026: sólo al editar; en lectura la jornada se cambia en la
                línea del partido de la cabecera. Sin rival elegido también sale. */}
            <div className={`mb-6 flex-nowrap items-center gap-2 sm:gap-3 ${modoEdicion || ((!rivalActivo || !lineaPartido) && !(cargando && rivales.length === 0)) ? "flex" : "hidden"}`} data-export-hide>
              <button
                aria-label="Rival anterior"
                disabled={indice <= 0}
                onClick={() => cambiarRival(visibles[indice - 1])}
                className="flex h-[56px] w-12 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-[#111827] text-white/60 transition hover:border-white/25 hover:text-white disabled:opacity-30"
              >
                <ChevronLeft size={18} />
              </button>

              {rivales.length === 0 && cargando ? (
                <Hueso className="h-[56px] min-w-0 flex-1 rounded-2xl" />
              ) : (
              <select
                aria-label="Jornada del Castilla (rival que nos tocó)"
                value={rivalActivo?.ID ?? ""}
                onChange={(e) =>
                  cambiarRival(
                    rivales.find((r) => String(r.ID) === e.target.value)
                  )
                }
                className="h-[56px] min-w-0 flex-1 rounded-2xl border border-white/10 bg-[#111827] px-3 text-base sm:px-4 font-semibold text-white shadow-lg outline-none transition focus:border-[#C8A96B]/60"
              >
                {rivales.length === 0 && <option value="">Sin rivales</option>}

                {opcionesJornada}
              </select>
              )}

              <button
                aria-label="Rival siguiente"
                disabled={indice < 0 || indice >= visibles.length - 1}
                onClick={() => cambiarRival(visibles[indice + 1])}
                className="flex h-[56px] w-12 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-[#111827] text-white/60 transition hover:border-white/25 hover:text-white disabled:opacity-30"
              >
                <ChevronRight size={18} />
              </button>
            </div>

            {/* 30/10/2026: en lectura, jornada, fecha y campo van en una línea
                bajo el nombre del rival («J10 · sáb 31 oct · en casa»); las
                tres tarjetas sólo salen al editar. */}
            <div className={`grid-cols-1 gap-4 sm:grid-cols-3 ${modoEdicion ? "grid" : "hidden"}`}>
              <DatoClave
                icon={CalendarDays}
                label="Jornada"
                valor={rivalActivo?.JORNADA}
                editando={modoEdicion}
                onChange={(v) => setCampo("JORNADA", v)}
              />

              <DatoClave
                icon={CalendarDays}
                label="Fecha"
                valor={rivalActivo?.FECHA}
                mostrar={formatDate(fechaVista)}
                editando={modoEdicion}
                onChange={(v) => setCampo("FECHA", v)}
              />

              <DatoClave
                icon={MapPin}
                label="Local / Visitante"
                valor={rivalActivo?.LOCAL_VISITANTE}
                editando={modoEdicion}
                onChange={(v) => setCampo("LOCAL_VISITANTE", v)}
              />
            </div>

            {/* Recursos */}
            <div className="mt-4 hidden rounded-3xl border border-[#C8A96B]/15 bg-[#111827] p-5 has-[[data-recursos-con-datos]]:block">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-[#C8A96B]">
                  Recursos
                </h2>

                <Link
                  href={enlacePlanDePartido(rivalActivo)}
                  data-export-hide
                  className="inline-flex items-center gap-2 rounded-2xl border border-[#C8A96B]/30 bg-[#C8A96B]/10 px-4 py-2 text-sm font-semibold text-[#E4C977] transition hover:border-[#C8A96B] hover:bg-[#C8A96B]/20"
                >
                  <ClipboardList size={14} />
                  Abrir plan de partido
                </Link>
              </div>

              {/* Los vídeos y documentos nuevos van a Supabase; las columnas de
                  la hoja se pintan aquí mismo para no partir la lista en dos. */}
              <RecursosRival
                key={String(rivalActivo?.ID ?? "")}
                idRival={String(rivalActivo?.ID ?? "")}
                editando={modoEdicion}
                fijos={recursosFijos}
                onCampoFijo={setCampo}
                onSubiendo={(si) => {
                  subiendoRecursos.current = si;
                }}
              />
            </div>
          </section>

          {/* ------------------------------------------ Bases de juego */}
          {/* En lectura sólo sale lo escrito: ni campos vacíos, ni bloques o
              secciones enteras sin texto. En edición salen todos. */}
          {SECTIONS.filter((section) => seccionVisible(section.id)).map((section) => (
            <section
              key={section.id}
              id={section.id}
              className="mt-12 scroll-mt-20"
            >
              <div
                className="flex flex-col gap-1 rounded-2xl border-l-4 bg-white/[0.03] px-5 py-4"
                style={{
                  borderLeftColor: section.accent,
                  background: `linear-gradient(90deg, ${section.accent}22, transparent 60%)`,
                }}
              >
                <h2 className="text-2xl font-bold tracking-tight">
                  {section.titulo}
                </h2>

                {/* «Lectura del analista» una sola vez por fase, no en cada tarjeta (07/11/2026, marketing). */}
                <p className="text-sm text-white/60">
                  {section.subtitulo}
                  {!modoEdicion && " · lectura del analista tras ver sus partidos"}
                </p>
                {/* Las siglas de esta fase, explicadas la primera vez que salen (20/11/2026, jueces de fútbol). */}
                {!modoEdicion && (() => {
                  const texto = section.bloques.flatMap((b) => b.campos.map((f) => paraLeer(f.campo))).join("\n");
                  const suyas = SIGLAS.filter((s) => s.patron.test(texto));

                  /* Plegadas (05/12/2026, marketing): se abren al tocar. */
                  return suyas.length > 0 ? (
                    <details className="text-[13px] leading-5 text-white/60">
                      <summary className="cursor-pointer select-none font-semibold text-white/75">Siglas de esta fase ({suyas.map((s) => s.sigla).join(", ")})</summary>
                      <p className="mt-1">{suyas.map((s) => `${s.sigla}, ${s.significado}`).join(" · ")}</p>
                    </details>
                  ) : null;
                })()}
              </div>

              {/*
                PLEGADO EN LECTURA (05/12/2026, jueces de análisis y marketing): las
                dos fases eran una pared de texto antes de llegar a lo demás. Se
                abren con «Ver el detalle»; un enlace a una tarjeta de dentro las
                abre solo (efecto `abreDetallesDelAncla`). En edición, abiertas.
              */}
              {/*
                LA PRIMERA CONSIGNA A LA VISTA (10/12/2026, marketing y análisis):
                plegadas parecían huecos. Sigue plegado (05/12), pero con una
                línea: el primer bloque con texto y su primera frase.
              */}
              {!modoEdicion && (() => {
                const bloque = section.bloques.find((b) => b.campos.some(tiene));
                const campo = bloque?.campos.find((f) => tiene(f) && !esVacio(primeraLinea(f.campo)));
                const linea = campo ? primeraLinea(campo.campo) : "";

                return bloque && linea ? (
                  <p className="mt-4 text-sm leading-6 text-white/80">
                    <b className="font-semibold text-white">{bloque.titulo}:</b> {conSiglas(sinPortero(sinErratas(conPlantilla(linea, nombresRival, fichasRival))))}
                  </p>
                ) : null;
              })()}
              <DetalleFase editando={modoEdicion} bloques={section.bloques.filter((bloque) => bloque.campos.some(tiene)).length}>
              <div className="mt-6 grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
                {section.bloques
                  .filter((bloque) => modoEdicion || bloque.campos.some(tiene))
                  .map((bloque) => (
                  <div
                    key={bloque.titulo}
                    className="rounded-3xl border border-white/5 bg-[#0E141C] p-4 sm:p-5"
                  >
                    <div className="mb-4 flex items-center gap-3">
                      <span
                        aria-hidden
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ background: section.accent }}
                      />

                      {/* Sin versalitas espaciadas (07/11/2026, marketing): se lee como titular. */}
                      <h3 className="text-base font-bold tracking-tight text-white/90">
                        {bloque.titulo}
                      </h3>

                      <span className="h-px flex-1 bg-white/10" />
                    </div>

                    <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2">
                      {(() => {
                        const visibles = bloque.campos.filter((f) => modoEdicion || (tiene(f) && !esVacio(paraLeer(f.campo))));

                        /* Con un número impar, el último ocupa todo el ancho: sin columna vacía al lado. */
                        return visibles.map((field, i) => (
                          <div
                            key={field.campo}
                            className={`min-w-0 ${visibles.length % 2 === 1 && i === visibles.length - 1 ? "sm:col-span-2" : ""}`}
                          >
                            <Campo
                              field={field}
                              valor={modoEdicion ? valorDe(field.campo) : paraLeer(field.campo)}
                              editando={modoEdicion}
                              accent={section.accent}
                              nombres={nombresRival}
                              fichas={fichasRival}
                              enDano={dano.some((d) => d.campo === field.campo)}
                              onChange={(v) => setCampo(field.campo, v)}
                            />
                          </div>
                        ));
                      })()}
                    </div>
                  </div>
                ))}
              </div>
              </DetalleFase>
            </section>
          ))}

          {/* ------------------------------------------- Conclusiones */}
          {conclusionesVisibles.length > 0 && (
          <section id="conclusiones" className="mt-12 scroll-mt-20">
            <div
              className="flex flex-col gap-1 rounded-2xl border-l-4 bg-white/[0.03] px-5 py-4"
              style={{
                borderLeftColor: "#C8A96B",
                background: "linear-gradient(90deg, #C8A96B22, transparent 60%)",
              }}
            >
              <h2 className="text-2xl font-bold tracking-tight">
                Conclusiones y plan
              </h2>

              <p className="text-sm text-white/50">
                Lectura individual y plan
                {!modoEdicion && (
                  <>
                    {" · "}
                    <Link href={enlacePlanDePartido(rivalActivo)} data-export-hide className="font-semibold text-[#C8A96B] hover:underline">
                      las claves del partido, en el Plan de partido →
                    </Link>
                  </>
                )}
              </p>
            </div>

            <div className="mt-6 grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
              {conclusionesVisibles.map((field) => (
                <Campo
                  key={field.campo}
                  field={field}
                  valor={restoConclusion(field.campo)}
                  editando={modoEdicion}
                  accent="#C8A96B"
                  destacado
                  nombres={nombresRival}
                  fichas={fichasRival}
                  onChange={(v) => setCampo(field.campo, v)}
                />
              ))}
            </div>
          </section>
          )}

          {/*
            24/12/2026 (analista: «Cómo juega debería llevar un orden, ahora son
            bloques sin relación»): los gráficos de Opta y Wyscout iban en el orden
            en que se hicieron. Ahora van por fases del juego, en capítulos
            numerados con su pregunta, y cada capítulo tiene su ancla en la barra.
            Un capítulo sin ningún gráfico con datos no se ve (:empty).
          */}

          {!modoEdicion && rivalActivo?.EQUIPO && (
            <Capitulo id="rival-dibujo" numero="1" titulo="Su dibujo y su modelo" pregunta="Con qué sistema juega, si lo cambia según el rival o en el partido, y si su modelo ha cambiado">
                <EvolucionComparada equipo={rivalActivo.EQUIPO} />
                <CambioModelo equipo={rivalActivo.EQUIPO} />
                <LineaDefensa equipo={rivalActivo.EQUIPO} />
                <EsquemaAdversario equipo={rivalActivo.EQUIPO} />
                <CorreccionesEnJuego equipo={rivalActivo.EQUIPO} />
            </Capitulo>
          )}

          {!modoEdicion && rivalActivo?.EQUIPO && (
            <Capitulo id="rival-salida" numero="2" titulo="Con balón · la salida" pregunta="Cómo empieza: su portero, el pivote y qué le pasa si le presionamos">
                <PorteroConBalon equipo={rivalActivo.EQUIPO} />
                <SalidaPivote equipo={rivalActivo.EQUIPO} nombres={nombresRival} />
                <PresionSalida equipo={rivalActivo.EQUIPO} />
            </Capitulo>
          )}

          {!modoEdicion && rivalActivo?.EQUIPO && (
            <Capitulo id="rival-progresion" numero="3" titulo="Con balón · la progresión" pregunta="Cómo llega arriba: directo o por dentro, a qué velocidad, por qué banda, quién mueve su red de pases y con qué sociedades">
                <ProgresionRival equipo={rivalActivo.EQUIPO} />
                <JuegoDirecto equipo={rivalActivo.EQUIPO} />
                <VelocidadProgresion equipo={rivalActivo.EQUIPO} />
                <AmplitudBanda equipo={rivalActivo.EQUIPO} nombres={nombresRival} />
                {/* 29/12/2026: su red de pases entera y, debajo, la del último tercio (sus sociedades). */}
                <RedPasesRival equipo={rivalActivo.EQUIPO} nombres={nombresRival} />
                <SociedadesRival equipo={rivalActivo.EQUIPO} nombres={nombresRival} />
            </Capitulo>
          )}

          {!modoEdicion && rivalActivo?.EQUIPO && (
            <Capitulo id="rival-finalizacion" numero="4" titulo="Con balón · el ataque final" pregunta="Cuánto llega al área y al remate, qué cambia con el marcador y con el balón que tiene, de qué pase nacen las ocasiones y de quién depende su gol">
                <details className="group mb-6 rounded-2xl border border-white/10 bg-white/[0.02]">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0">
                      <span className="block text-base font-bold text-white">Embudo del ataque y según el marcador</span>
                      <span className="block text-[13px] text-white/60">Cuánto de su ataque llega al área y al remate, y qué cambia cuando gana, empata o pierde (Opta)</span>
                    </span>
                    <ChevronDown size={16} className="shrink-0 transition group-open:rotate-180" aria-hidden />
                  </summary>
                  <div className="px-2 pb-2 sm:px-3">
                    {/* Embudo del ataque (16/11/2026): secuencias → último tercio → área → remate, el suyo y el que le hacen. */}
                    <EmbudoAtaque equipo={rivalActivo.EQUIPO} />

                    {/* Según el marcador (16/11/2026): ganando, empatando y perdiendo, por 90′, y la línea de cada partido. */}
                    <SegunMarcador equipo={rivalActivo.EQUIPO} />
                  </div>
                </details>
                {/* 01/01/2027, idea de X: ¿le hace daño tener el balón o vive de él? */}
                <BalonYXg equipo={rivalActivo.EQUIPO} />
                <PasePrevio equipo={rivalActivo.EQUIPO} nombres={nombresRival} />
                <RepartoXg equipo={rivalActivo.EQUIPO} nombres={nombresRival} />
            </Capitulo>
          )}

          {!modoEdicion && rivalActivo?.EQUIPO && (
            <Capitulo id="rival-transiciones" numero="5" titulo="Transiciones" pregunta="Qué le cuesta perderla y quién le saca la contra cuando roba">
                <CostePerdida equipo={rivalActivo.EQUIPO} />
                <ContraTrasRobo equipo={rivalActivo.EQUIPO} nombres={nombresRival} />
            </Capitulo>
          )}

          {!modoEdicion && rivalActivo?.EQUIPO && (
            <Capitulo id="rival-sin-balon" numero="6" titulo="Sin balón" pregunta="Su bloque y sus líneas, primera parte contra segunda, si deja avanzar o sólo tocar, y por dónde se le hace daño: a la espalda, tras sus despejes y por arriba">
                <LineasRival equipo={rivalActivo.EQUIPO} />
                <RepliegueParte equipo={rivalActivo.EQUIPO} />
                {/* 02/01/2027, idea de X: ¿cede un balón inofensivo o se rompe cuando le progresan? */}
                <PasesQueConcede equipo={rivalActivo.EQUIPO} />
                <BalonEspalda equipo={rivalActivo.EQUIPO} />
                <TrasDespeje equipo={rivalActivo.EQUIPO} />
                <PorArriba equipo={rivalActivo.EQUIPO} nombres={nombresRival} />
            </Capitulo>
          )}

          {/* Wyscout y Opta del rival, por pregunta (10/11/2026). Se carga al asomar. */}
          {rivalActivo?.EQUIPO && <DatosDelRival equipo={rivalActivo.EQUIPO} rivalId={String(rivalActivo.ID ?? "")} nombres={nombresRival} />}

          {/* Las siglas del texto del analista, sólo las que salen (29/10/2026). */}
          {!modoEdicion && siglasUsadas.length > 0 && (
            /* Abierto (30/10/2026, análisis): cerrado sólo se veía el título. */
            <details open data-export-hide className="mt-10 rounded-2xl border border-white/10 bg-[#111827] px-5 py-3 text-sm text-white/70">
              <summary className="cursor-pointer text-xs font-semibold uppercase tracking-[0.18em] text-white/50">Todas las siglas (también al pasar el ratón por cada una)</summary>
              <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
                {siglasUsadas.map((s) => (
                  <div key={s.sigla} className="flex gap-2">
                    <dt className="w-20 shrink-0 font-semibold text-white/85">{s.sigla}</dt>
                    <dd>{s.significado}</dd>
                  </div>
                ))}
              </dl>
            </details>
          )}
        </div>
        {avisoGuardado}
      </main>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function DatoClave({
  icon: Icon,
  label,
  valor,
  mostrar,
  editando,
  onChange,
}: {
  icon: React.ElementType;
  label: string;
  valor?: string;
  mostrar?: string;
  editando: boolean;
  onChange: (value: string) => void;
}) {
  /* Sin dato y sin editar, la tarjeta no sale. */
  if (!editando && !String(mostrar ?? valor ?? "").trim()) return null;

  return (
    <div className="rounded-3xl border border-white/5 bg-[#111827] p-5 shadow-lg transition-colors hover:border-[#C8A96B]/30">
      <p className="flex items-center gap-2 text-xs uppercase tracking-wider text-white/40">
        <Icon size={13} />
        {label}
      </p>

      {editando ? (
        <input
          aria-label={label}
          value={valor ?? ""}
          onChange={(e) => onChange(e.target.value)}
          className="mt-2 w-full rounded-xl border border-amber-400/30 bg-[#0B0F14] p-2 text-white outline-none focus:border-amber-400"
        />
      ) : (
        <p className="mt-2 text-xl font-bold">{mostrar ?? valor ?? "—"}</p>
      )}
    </div>
  );
}

function Campo({
  field,
  valor,
  editando,
  accent,
  destacado = false,
  nombres = [],
  fichas = [],
  enDano = false,
  onChange,
}: {
  field: FieldDef;
  valor?: string;
  editando: boolean;
  accent: string;
  destacado?: boolean;
  nombres?: string[];
  fichas?: FichaNombre[];
  /** Ya sale arriba, en «Dónde hacerles daño»: se pinta plegada y con el sello (30/10/2026). */
  enDano?: boolean;
  onChange: (value: string) => void;
}) {
  const contenido = String(valor ?? "").trim();
  const vacio = contenido.length === 0;

  return (
    <div
      id={`campo-${field.campo}`}
      className={`scroll-mt-24 rounded-2xl border bg-[#111827] p-4 transition-colors ${
        field.ancho ? "sm:col-span-2" : ""
      } ${editando ? (destacado ? "min-h-[190px]" : "min-h-[120px]") : ""} ${
        editando
          ? "border-amber-400/60"
          : vacio
            ? "border-white/5"
            : "border-white/10"
      }`}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <p
          className="text-xs font-semibold uppercase tracking-wider"
          style={{ color: chipInk(editando ? "#FBBF24" : accent) }}
        >
          {field.titulo}
        </p>

        {enDano && !editando && (
          <a href="#hacerles-dano" data-export-hide className="shrink-0 rounded-md bg-emerald-400/10 px-1.5 py-0.5 text-xs font-semibold text-emerald-300 hover:underline">
            ↑ en Dónde hacerles daño
          </a>
        )}
      </div>

      {/* El nombre de la columna de la hoja (SALIDA_BALON…) no le dice nada
          al cuerpo técnico: queda sólo al pasar el ratón (19/10/2026). */}
      {editando && field.ayuda && (
        <div className="mb-2 flex flex-wrap items-center gap-2" data-export-hide>
          <span className="text-xs text-white/35" title={`Columna de la hoja: ${field.campo}`}>
            {field.ayuda}
          </span>
        </div>
      )}

      {editando ? (
        <textarea
          aria-label={field.titulo}
          rows={field.rows ?? 4}
          value={valor ?? ""}
          onChange={(e) => onChange(e.target.value)}
          className="w-full resize-y rounded-xl border border-amber-400/30 bg-black/40 p-3 text-sm leading-6 text-white outline-none focus:border-amber-400"
        />
      ) : (
        /* 20/11/2026 (jueces de fútbol): la tarjeta que sale arriba ya no se pliega; plegada sólo decía «Ver el texto entero». */
        <p className="whitespace-pre-wrap text-sm leading-6 text-white/80">
          {conSiglas(sinErratas(conPlantilla(contenido, nombres, fichas)))}
        </p>
      )}
    </div>
  );
}

/*
| Los jugadores que cita el analista, con su ficha (20/11/2026, jueces de
| análisis y marketing): «Cristo Romero», «Chema Núñez» o «Javi Mier» llevan a
| Scout individual con el rival ya elegido. Sólo los de la plantilla que salen
| con su nombre entero; lo ambiguo no se enlaza.
*/
function FichasCitadas({ texto, fichas, equipo, rivalId }: { texto: string; fichas: FichaNombre[]; equipo: string; rivalId: string }) {
  const llano = sinTildes(texto);
  const citados = [
    ...new Set(
      fichas
        .map((f) => f.nombre)
        .filter((n) => {
          if (n.length < 4) return false;

          const k = sinTildes(n);
          const i = llano.indexOf(k);

          if (i < 0) return false;

          /* Que sea el nombre suelto, no un trozo de otra palabra. */
          const antes = llano[i - 1] ?? " ";
          const despues = llano[i + k.length] ?? " ";

          return !/[\p{L}\p{N}]/u.test(antes) && !/[\p{L}\p{N}]/u.test(despues);
        }),
    ),
  ].slice(0, 4);

  if (!citados.length) return null;

  return (
    <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[13px] font-semibold" data-export-hide>
      {citados.map((jugador) => (
        <Link
          key={jugador}
          href={conRivalEnUrl(`/scout-rival-individual?${new URLSearchParams({ equipo, jugador }).toString()}`, { equipo, id: rivalId })}
          className="hover:underline"
          style={{ color: "var(--rmcf-gold-ink, #C8A96B)" }}
        >
          {jugador}: su ficha y vídeo ›
        </Link>
      ))}
    </span>
  );
}

/** Las tarjetas de una fase, plegadas en lectura tras «Ver el detalle» (05/12/2026); en edición, tal cual. */
function DetalleFase({ editando, bloques, children }: { editando: boolean; bloques: number; children: React.ReactNode }) {
  if (editando) return <>{children}</>;

  return (
    <details className="group mt-4">
      <summary className="inline-flex cursor-pointer select-none items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-[13px] font-semibold text-white/80 transition hover:border-[#C8A96B]/50 hover:text-white">
        <span className="group-open:hidden">Ver el detalle</span>
        <span className="hidden group-open:inline">Plegar el detalle</span>
        <span className="font-normal text-white/50">
          · {bloques} {bloques === 1 ? "bloque" : "bloques"}
        </span>
      </summary>
      {children}
    </details>
  );
}
