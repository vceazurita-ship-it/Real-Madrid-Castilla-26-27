"use client";

/**
 * El tablero: una diapositiva de balón parado, a tamaño de plantilla.
 *
 * Se pinta SIEMPRE en el lienzo de 1920×1080 de `public/INDIVIDUAL.pptx` y se
 * escala entero para caber en la columna. Así las coordenadas que trae la
 * plantilla —sacadas del pptx de ABP— valen tal cual, y lo que se ve en
 * pantalla es exactamente lo que sale al exportar.
 *
 * Las fichas se arrastran con eventos de puntero y no con dnd-kit: el tablero
 * vive dentro de un `transform: scale`, y dnd-kit mide con
 * `getBoundingClientRect()`, que bajo una escala deja los destinos donde no
 * están (ver la nota de la cámara 3D de las pizarras). Con punteros la cuenta
 * es una división por la escala y funciona igual con dedo que con ratón.
 *
 * El acabado —cabecera en tinta con filo de oro, paneles de cristal oscuro y
 * la caja de consignas en papel— es el de la plataforma, no el del pptx de
 * origen: la diapositiva se proyecta en la sala y se imprime, y tenía que
 * aguantar las dos cosas. Todo el color va en estilos en línea con `rgba`
 * porque la captura (`html-to-image`) serializa el estilo calculado: ni
 * `backdrop-filter` ni los colores `oklch` de Tailwind sobreviven al PNG.
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Pencil, User, X } from "lucide-react";

import {
  anchoChapa,
  anchoNombreRival,
  anclasDeConsignas,
  CHAPA_MAX_W,
  colocaLamina,
  escalaDeCaras,
  NOMBRE_CHAPA,
  nombreDeRival as nombreDeRivalEn,
  rivalesConDorsal,
} from "@/lib/abp/coloca-lamina";
import type { AtacantePanel } from "@/lib/abp/marcas-corner";

import type { Player } from "@/types/player";
import { ajustaNombres } from "@/lib/abp/nombresPlantilla";
import {
  BalonEnJuego,
  CapaTrazos,
  ESTILO_TRAZO,
  MandosTrazo,
  type TiradorTrazo,
} from "@/components/abp/pizarra/CapaTrazos";
import {
  TIPOS_TRAZO,
  TRAZO_MINIMO,
  arranqueDe,
  fasesDe,
  balonEn,
  distancia,
  nuevoTrazo,
  nuevoRival,
  posicionEn,
  type FaseTrazo,
  type RivalPizarra,
  type Punto,
  type TipoTrazo,
  type TrazoPizarra,
} from "@/lib/abp/trazos";
import {
  CABECERA_H,
  CASILLAS_GUION,
  CLUB,
  COLORES,
  SIGLA_MAX,
  TABLERO_H,
  TABLERO_W,
  VISTAS,
  adornosDe,
  limpiaSigla,
  type CambioTexto,
  enElCampo,
  esPrincipios,
  gruposDe,
  lineasDeSlide,
  normalizaConsigna,
  pideDorsal,
  puestoDe,
  puestosDe,
  siglaDe,
  type AdornoAbp,
  type FichaPizarra,
  type SlidePizarra,
} from "@/lib/abp/pizarra";
import { leyendaSiglas } from "@/lib/abp/siglas";
import { esImplicito, porteroPropioDeLaLamina, rivalesDeLaLamina, saqueDeLaLamina } from "@/lib/abp/rivales-implicitos";
import { esPortero } from "@/lib/abp/pizarra-jugador";
import {
  admiteSegunda,
  asignadosSegunda,
  balonesEnZonaPortero,
  sitioDeZona,
  type ZonaPortero,
  type ZonaSegunda,
} from "@/lib/abp/capas-lamina";
import { enLaLamina, mencionesDe, type Mencion } from "@/lib/abp/menciones";

/* ------------------------------------------------------------------ */
/*  TEXTOS QUE SE ESCRIBEN EN SU SITIO                                 */
/* ------------------------------------------------------------------ */

/**
 * Un texto de la diapositiva que se reescribe encima de ella (31/10/2026).
 *
 * Con el ratón, doble clic; con el dedo, un toque (en la chapa de una ficha,
 * dos: un toque es elegirla o arrastrarla). El campo sale en su sitio y con la
 * letra del rótulo, porque va dentro del mismo lienzo escalado. Intro guarda,
 * Escape deja lo que había; en las consignas, Mayús+Intro abre otra línea.
 *
 * Sólo se monta en la pizarra en edición: el proyector, las exportaciones y
 * los vídeos pintan `soloVer` y aquí no entran. El lápiz del «pasar por
 * encima» lleva además `data-export-hide`.
 */
type Disparo = { x: number; y: number };

/*
| El primer toque de un doble clic, por texto y fuera del componente: pinchar
| la chapa de una ficha la elige, la ficha se vuelve a pintar y una ref local
| se perdía entre los dos clics (31/10/2026).
*/
const primerToque = new Map<string, number>();
/** Dónde bajó el puntero, por la misma razón. */
const bajada = new Map<string, Disparo>();

function TextoEnSitio({
  id,
  activo,
  abierto,
  valor,
  onAbrir,
  onCerrar,
  multilinea = false,
  sigla = false,
  dobleEnTactil = false,
  bloque = false,
  ayuda,
  children,
}: {
  id: string;
  /** Si la pizarra deja escribir (en edición, sin reproducción). */
  activo: boolean;
  abierto: boolean;
  /** Lo que sale escrito al abrir el campo (lo guardado, sin retocar). */
  valor: string;
  onAbrir: () => void;
  /** `null` = se deja como estaba. */
  onCerrar: (texto: string | null) => void;
  multilinea?: boolean;
  sigla?: boolean;
  dobleEnTactil?: boolean;
  /** Ocupa todo el ancho de su caja (título, consignas). */
  bloque?: boolean;
  ayuda: string;
  children: ReactNode;
}) {

  if (!activo) return <>{children}</>;

  if (abierto) {
    return (
      <CampoEnSitio
        valor={valor}
        multilinea={multilinea}
        sigla={sigla}
        bloque={bloque}
        onCerrar={onCerrar}
      />
    );
  }

  return (
    <span
      data-texto-editable={id}
      title={ayuda}
      className={`group/texto cursor-text decoration-dotted decoration-2 underline-offset-[6px] hover:underline ${
        bloque ? "inline" : "inline-block max-w-full"
      }`}
      onPointerDown={(event) => {
        bajada.set(id, { x: event.clientX, y: event.clientY });
      }}
      onPointerUp={(event) => {
        const desde = bajada.get(id);

        bajada.delete(id);

        /* Ha sido un arrastre (de la ficha, por ejemplo), no un toque. */
        if (!desde || Math.hypot(event.clientX - desde.x, event.clientY - desde.y) > 8) return;

        if (event.pointerType === "touch" && !dobleEnTactil) {
          onAbrir();

          return;
        }

        const ahora = event.timeStamp;

        if (ahora - (primerToque.get(id) ?? -Infinity) < 420) {
          primerToque.delete(id);
          onAbrir();
        } else {
          primerToque.set(id, ahora);
        }
      }}
      /* La chapa del panel es un botón: el toque no abre el selector. */
      onClick={(event) => event.stopPropagation()}
    >
      {children}

      <Pencil
        data-export-hide
        aria-hidden
        size={sigla ? 14 : 18}
        className="ml-1.5 hidden align-middle opacity-70 group-hover/texto:inline-block"
      />
    </span>
  );
}

function CampoEnSitio({
  valor,
  multilinea,
  sigla,
  bloque,
  onCerrar,
}: {
  valor: string;
  multilinea: boolean;
  sigla: boolean;
  bloque: boolean;
  onCerrar: (texto: string | null) => void;
}) {
  const [texto, setTexto] = useState(valor);
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  /* Escape y el Intro cierran antes de que llegue el `blur`: que no guarde dos veces. */
  const cerrado = useRef(false);

  useEffect(() => {
    const el = ref.current;

    if (!el) return;

    el.focus();
    el.select();
  }, []);

  const termina = (guarda: boolean) => {
    if (cerrado.current) return;

    cerrado.current = true;

    onCerrar(guarda && texto !== valor ? texto : null);
  };

  const alTeclear = (event: React.KeyboardEvent) => {
    /* Ni los atajos de la pizarra ni el botón de la fila se enteran. */
    event.stopPropagation();

    if (event.key === "Escape") {
      event.preventDefault();
      termina(false);
    } else if (event.key === "Enter" && !(multilinea && event.shiftKey)) {
      event.preventDefault();
      termina(true);
    }
  };

  /* Que el puntero no arrastre la ficha, ni suelte la selección, ni abra el selector. */
  const para = (event: React.SyntheticEvent) => event.stopPropagation();

  const alEscribir = (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setTexto(sigla ? limpiaSigla(event.target.value) : event.target.value);

  const estilo: React.CSSProperties = {
    font: "inherit",
    color: "inherit",
    letterSpacing: "inherit",
    textTransform: "inherit",
    lineHeight: "inherit",
    background: "rgba(200,169,107,.18)",
    outline: `2px solid ${COLORES.oro}`,
    outlineOffset: 2,
    borderRadius: 4,
    border: 0,
    padding: 0,
    margin: 0,
    maxWidth: "100%",
    touchAction: "auto",
    userSelect: "text",
    width: bloque ? "100%" : `${Math.max(texto.length, sigla ? 2 : 4) + 1.5}ch`,
  };

  if (multilinea) {
    return (
      <textarea
        ref={ref}
        value={texto}
        aria-label="Escribe el texto"
        rows={Math.max(1, texto.split("\n").length)}
        onChange={alEscribir}
        onBlur={() => termina(true)}
        onKeyDown={alTeclear}
        onKeyUp={para}
        onPointerDown={para}
        onPointerUp={para}
        onClick={para}
        onDoubleClick={para}
        style={{ ...estilo, resize: "none", display: "block", verticalAlign: "top" }}
      />
    );
  }

  return (
    <input
      ref={ref}
      value={texto}
      aria-label="Escribe el texto"
      spellCheck={!sigla}
      maxLength={sigla ? SIGLA_MAX : 160}
      onChange={alEscribir}
      onBlur={() => termina(true)}
      onKeyDown={alTeclear}
      onKeyUp={para}
      onPointerDown={para}
      onPointerUp={para}
      onClick={para}
      onDoubleClick={para}
      style={estilo}
    />
  );
}

/** Un texto para compararlo con otro: sin mayúsculas, tildes, signos ni el número de orden. */
function comparable(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/^\s*\d{1,2}\s*[.)-]?\s+/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** El número de orden con el que alguien ya empezó la consigna («1. Remate…»): ahora lo pone la franja. */
function sinNumeroDeOrden(texto: string) {
  /* «1.ª y 2.ª: …» es un ordinal, no un número de orden: se queda. */
  return texto.replace(/^\s*\d{1,2}\s*[.)-](?![ªº\d])\s*/, "");
}

/** Medidas de una ficha en el lienzo, las del pptx: foto de 96×120. */
const FOTO_W = 96;
const FOTO_H = 120;

/* 01/11/2026: 40 y no 36, con el nombre a 18 px (era 14 y no se leía en la sala). */
const CHAPA_H = 40;

/* La letra del nombre en la chapa y el ancho de cada chapa viven en `lib/abp/coloca-lamina.ts`. */

/*
| La maqueta de la sala (21/10/2026).
|
| El panel de asignaciones y las consignas iban ENCIMA del césped, en las
| coordenadas del pptx: en el córner tapaban el segundo palo y la frontal, que
| es justo donde se amontonan los rematadores. Ahora el campo entero se encoge
| en su propio marco, el panel va en una columna a la derecha y las consignas en
| una franja abajo, a lo ancho: nada se cruza con la jugada.
|
| El campo se sigue dibujando en las coordenadas de 1920×1080 de la plantilla
| —por eso valen los puestos del pptx y los documentos guardados—; lo que
| cambia es el marco en el que se ve. El recorte de arriba quita la banda de
| graderío que antes quedaba debajo de la cabecera.
*/

/** Ancho de la columna del panel, con su margen. */
const COLUMNA_PANEL = 404;

/*
| Alto de la franja de consignas (01/11/2026). Era fijo (206) con las
| consignas a dos columnas; ahora van en una sola, numeradas y con la letra un
| 20 % más grande, así que la franja crece con las líneas que hay —entre un
| mínimo y un tope— y el campo cede ese alto. Lo que no quepa en el tope baja
| de letra (`PASOS_LETRA_NOTAS`), nunca se corta.
*/
const FRANJA_MIN = 140;
const FRANJA_MAX = 284;

/** La franja cuando sólo lleva la línea de dato del rival (sin consignas). */
const FRANJA_DATO = 84;

/** Lo que ocupa una línea de consigna a la letra normal, con su margen. */
const ALTO_LINEA_NOTA = 42;

function altoFranja(lineas: number) {
  if (lineas <= 0) return 0;

  /* 32 de relleno de la caja y 24 de aire alrededor. */
  return Math.min(FRANJA_MAX, Math.max(FRANJA_MIN, 56 + lineas * ALTO_LINEA_NOTA));
}

/** Desde dónde se ve el campo: un poco por encima del filo de la cabecera. */
const CAMPO_DESDE = CABECERA_H - 26;

/** Margen entre el filo de la cabecera y lo que va debajo. */
const AIRE = 16;

/**
 * Tamaños de letra de las consignas (en px del lienzo): la normal, un 20 %
 * por encima de la de antes (22 → 26), y los pasos a los que baja si no cabe.
 */
const LETRA_NOTAS = { texto: 26, rotulo: 21, sub: 24 };
const PASOS_LETRA_NOTAS = [1, 0.92, 0.85, 0.78, 0.72, 0.66, 0.6, 0.55, 0.5];

type Maqueta = {
  k: number;
  left: number;
  top: number;
  w: number;
  h: number;
  /** Esquina del campo (en coordenadas de la plantilla) que cae arriba a la izquierda. */
  ox: number;
  oy: number;
};

/** Lo que ocupa la jugada, en coordenadas de la plantilla. */
type Caja = { x0: number; y0: number; x1: number; y1: number };

/** Hasta dónde se acerca: más, y la foto del campo se ve borrosa. */
const ACERCA_MAX = 1.4;

/** `franja` es el alto de la franja de consignas (0 si no hay). */
function maquetaDe(conPanel: boolean, franja: number, jugada?: Caja | null): Maqueta {
  const arriba = CABECERA_H + 5 + AIRE;
  const abajo = TABLERO_H - (franja > 0 ? franja + AIRE / 2 : AIRE);
  const izquierda = AIRE;
  const derecha = TABLERO_W - (conPanel ? COLUMNA_PANEL : AIRE);

  const altoFuente = TABLERO_H - CAMPO_DESDE;
  const anchoCaja = derecha - izquierda;
  const altoCaja = abajo - arriba;

  /*
  | Al editar se ve el campo entero: hay que poder poner a alguien en
  | cualquier sitio. Al enseñar (proyector y exportación) el marco se acerca a
  | lo que hay dibujado —caras, flechas, rivales y puestos de la plantilla—,
  | con aire alrededor y sin salirse de la foto: la jugada ocupa la sala, no
  | el graderío.
  */
  if (jugada) {
    const aire = 70;

    let x0 = Math.max(0, jugada.x0 - aire);
    let x1 = Math.min(TABLERO_W, jugada.x1 + aire);
    /* Aquí sí puede asomar el graderío: una cara que corre hacia la portería
       acaba con la cabeza por encima del filo de la cabecera. */
    let y0 = Math.max(0, jugada.y0 - aire);
    let y1 = Math.min(TABLERO_H, jugada.y1 + aire);

    /* La misma proporción que el hueco, creciendo hacia los dos lados. */
    const proporcion = anchoCaja / altoCaja;

    if ((x1 - x0) / (y1 - y0) < proporcion) {
      const falta = (y1 - y0) * proporcion - (x1 - x0);

      x0 -= falta / 2;
      x1 += falta / 2;
    } else {
      const falta = (x1 - x0) / proporcion - (y1 - y0);

      y0 -= falta / 2;
      y1 += falta / 2;
    }

    let k = Math.min(ACERCA_MAX, anchoCaja / (x1 - x0));

    /* Sin acercar más de la cuenta, el recorte vuelve a crecer. */
    const anchoVisto = Math.min(TABLERO_W, anchoCaja / k);
    const altoVisto = Math.min(TABLERO_H, altoCaja / k);

    k = Math.min(anchoCaja / anchoVisto, altoCaja / altoVisto);

    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;

    const ox = Math.max(0, Math.min(TABLERO_W - anchoVisto, cx - anchoVisto / 2));
    const oy = Math.max(0, Math.min(TABLERO_H - altoVisto, cy - altoVisto / 2));

    const w = anchoVisto * k;
    const h = altoVisto * k;

    return {
      k,
      w,
      h,
      ox,
      oy,
      left: izquierda + (anchoCaja - w) / 2,
      top: arriba + (altoCaja - h) / 2,
    };
  }

  const k = Math.min(1, anchoCaja / TABLERO_W, altoCaja / altoFuente);

  const w = TABLERO_W * k;
  const h = altoFuente * k;

  return {
    k,
    w,
    h,
    ox: 0,
    oy: CAMPO_DESDE,
    left: izquierda + (anchoCaja - w) / 2,
    top: arriba + (altoCaja - h) / 2,
  };
}

/** Lo que ocupa la jugada: caras, rivales, flechas y puestos con sitio. */
function cajaDeJugada(slide: SlidePizarra, rivalesMovidos: { x: number; y: number }[] = []): Caja | null {
  const xs: number[] = [];
  const ys: number[] = [];

  for (const ficha of slide.fichas.filter(enElCampo)) {
    xs.push(ficha.x - FOTO_W / 2, ficha.x + FOTO_W / 2);
    ys.push(ficha.y - FOTO_H - 34, ficha.y + 12);
  }

  /* Con los que se dibujan solos al enseñar (atacantes y porteros). */
  const porteroPropio = porteroPropioDeLaLamina(slide);

  for (const rival of [...rivalesDeLaLamina(slide), ...rivalesMovidos]) {
    xs.push(rival.x - 30, rival.x + 30);
    ys.push(rival.y - 60, rival.y + 8);
  }

  /* Nuestro portero, ya con su foto entera y su chapa (12/11/2026). */
  if (porteroPropio) {
    xs.push(porteroPropio.x - FOTO_W / 2, porteroPropio.x + FOTO_W / 2);
    ys.push(porteroPropio.y - FOTO_H, porteroPropio.y + 34);
  }

  /* Al final de una carrera hay una cara: se cuenta su foto entera. */
  for (const trazo of slide.trazos ?? []) {
    xs.push(trazo.x1, trazo.x2, ...(trazo.cx != null ? [trazo.cx] : []));
    ys.push(trazo.y1, trazo.y2, ...(trazo.cy != null ? [trazo.cy] : []));

    if (trazo.tipo === "carrera") ys.push(trazo.y2 - FOTO_H - 10);
  }

  for (const puesto of puestosDe(slide)) {
    if (puesto.x == null || puesto.y == null) continue;

    xs.push(puesto.x - FOTO_W / 2, puesto.x + FOTO_W / 2);
    ys.push(puesto.y - FOTO_H, puesto.y + 12);
  }

  if (xs.length === 0) return null;

  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

/**
 * Quién tapa a quién.
 *
 * Manda la profundidad —cuanto más abajo está alguien, más cerca de la cámara,
 * y por tanto por delante—, que es lo que hace que el campo en perspectiva se
 * lea. Lo nuevo es el desempate **dentro de una misma fila**: gana el de la
 * izquierda.
 *
 * Sin ese desempate el orden lo decidía el DOM, y como se pintan de izquierda a
 * derecha, la cara de cada uno caía sobre la chapa del de su izquierda: en una
 * barrera o en una línea de marcas —donde se está hombro con hombro— la mitad
 * de los nombres desaparecían. Pintando al revés, lo único que se solapa es el
 * borde transparente de la foto de al lado.
 */
function profundidad(x: number, y: number) {
  return Math.round(y) * 2000 - Math.round(x);
}

/* ------------------------------------------------------------------ */
/*  UNA FICHA                                                          */
/* ------------------------------------------------------------------ */

/**
 * La casilla en blanco del dorsal del rival.
 *
 * Va encima de la cabeza, no en la chapa: la chapa dice quién es el nuestro y
 * esto dice a quién marca, y en la sala son dos lecturas distintas. Se imprime
 * vacía a propósito —el dorsal no se sabe hasta que el rival salta al campo— y
 * el papel crema con filo de oro es el mismo de la caja de consignas, así que
 * se ve que es un hueco para escribir y no un dato que falta.
 */
function CasillaDorsal({ numero }: { numero?: string }) {
  return (
    <div
      className="pointer-events-none absolute left-1/2 flex -translate-x-1/2 flex-col items-center justify-center rounded-[5px]"
      /* 06/12/2026 (analista): un pelín más grande, para escribir el dorsal a mano con la hoja impresa. */
      style={{
        top: -40,
        width: 54,
        height: 40,
        backgroundColor: "rgba(247,244,236,.94)",
        boxShadow:
          "0 0 0 1.5px rgba(200,169,107,.9), 0 4px 10px rgba(0,0,0,.45)",
      }}
    >
      <span
        className="text-[9px] font-bold uppercase leading-none tracking-[0.18em]"
        style={{ color: "rgba(15,30,61,.42)" }}
      >
        {numero ? "" : "Nº"}
      </span>

      {numero && (
        <span className="text-[22px] font-black leading-none tabular-nums" style={{ color: "#0F1E3D", marginTop: -9 }}>
          {numero}
        </span>
      )}
    </div>
  );
}

function Ficha({
  ficha,
  player,
  code,
  codigo,
  dorsal,
  seleccionada,
  soloVer,
  escala = 1,
  foco,
  marca,
  onPointerDown,
  onQuitar,
  onDobleClic,
}: {
  /**
   * Doble clic en cualquier parte de la ficha: escribir su sigla. El primer
   * clic la elige y la ficha se repinta un poco más grande, así que el segundo
   * ya no caía sobre la chapa (31/10/2026).
   */
  onDobleClic?: () => void;
  /** Pizarra de un jugador: «si» es él (rosa y delante), «no» el resto (apagado). */
  foco?: "si" | "no";
  ficha: FichaPizarra;
  player: Player | undefined;
  code: string;
  /** La sigla ya envuelta para escribirla en su sitio (pizarra en edición). */
  codigo?: ReactNode;
  /**
   * La misma para todas las caras de la lámina (`escalaDeCaras`): con el campo
   * acercado, la cara no crece con él (12/11/2026, «todas del mismo tamaño»).
   */
  escala?: number;
  /** La diapositiva pide escribir a mano el dorsal del rival al que marca. */
  dorsal: boolean;
  /** El dorsal ya decidido («Quién marca a quién»). */
  marca?: string;
  seleccionada: boolean;
  /** Proyector o exportación: ni se arrastra ni enseña la X. */
  soloVer: boolean;
  onPointerDown: (event: React.PointerEvent) => void;
  onQuitar: () => void;
}) {
  const nombre = player?.apodo ?? player?.nombre ?? "";

  /*
  | 12/11/2026 (el analista: «que las fotos de todos los jugadores que salen
  | en las slides sean del mismo tamaño»): ninguna cara crece ni encoge por
  | sí sola. Ni la apretada (al 80 %), ni la medida foto a foto (del 85 % al
  | 120 %), ni la resaltada del PDF de cada jugador (al 122 %): ésa se
  | distingue por el rosa y porque el resto va apagado.
  */
  return (
    <div
      data-ficha
      data-player={ficha.playerId}
      data-destacado={foco === "si" ? "" : undefined}
      className="group absolute select-none"
      style={{
        left: ficha.x - FOTO_W / 2,
        top: ficha.y - FOTO_H,
        width: FOTO_W,
        /* Desde los pies, que es donde está el punto del jugador. */
        transform: Math.abs(escala - 1) > 0.001 ? `scale(${escala.toFixed(4)})` : undefined,
        transformOrigin: `50% ${FOTO_H}px`,
        touchAction: soloVer ? undefined : "none",
        cursor: soloVer ? "default" : "grab",
        /* El resaltado va por delante de todo; los demás, en su sitio y apagados. */
        zIndex: foco === "si" ? 1_000_000 : profundidad(ficha.x, ficha.y),
        opacity: foco === "no" ? 0.42 : undefined,
      }}
      onPointerDown={soloVer ? undefined : onPointerDown}
      onDoubleClick={soloVer || !onDobleClic ? undefined : (event) => {
        event.stopPropagation();
        onDobleClic();
      }}
    >
      {/*
      | 12/11/2026 (jueces, córner defensivo): el dorsal decidido iba en una
      | casilla encima de la cabeza y, con dos filas de marcas, la casilla de
      | la de atrás caía pegada a la chapa de la de delante: «4-5-9-8» y
      | «23-7-17» sueltos sin saber de quién eran. Decidido, va DENTRO de su
      | chapa («M3 →9»); la casilla en blanco queda para escribir a mano.
      */}
      {dorsal && !marca && <CasillaDorsal />}

      {/*
      | Sombra de suelo. Sin ella las caras flotan sobre el césped y el campo
      | en perspectiva pierde el poco relieve que tiene.
      */}
      <div
        className="pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-[50%]"
        style={{
          top: FOTO_H - 14,
          width: 76,
          height: 18,
          background:
            "radial-gradient(50% 50% at 50% 50%, rgba(0,0,0,.5) 0%, rgba(0,0,0,0) 72%)",
        }}
      />

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={player?.foto ?? "/players/placeholder.webp"}
        alt={player?.apodo ?? ""}
        draggable={false}
        className="relative block h-[120px] w-[96px] object-contain object-bottom"
        style={{
          filter:
            foco === "si"
              ? `drop-shadow(0 0 10px ${COLORES.rosa}) drop-shadow(0 0 4px ${COLORES.rosa}) drop-shadow(0 8px 12px rgba(0,0,0,.6))`
              : foco === "no"
                ? "grayscale(1) drop-shadow(0 8px 12px rgba(0,0,0,.5))"
                : seleccionada
                  ? `drop-shadow(0 0 6px ${COLORES.oro}) drop-shadow(0 8px 12px rgba(0,0,0,.6))`
                  : "drop-shadow(0 8px 12px rgba(0,0,0,.5))",
        }}
      />

      {/*
      | Chapa: el código del puesto y, debajo, el nombre. 12/11/2026 (tercera
      | ronda): era un bloque del ancho de la foto (96) y los nombres largos se
      | salían por los lados, encima de la chapa del vecino («CARVAJAL»), por
      | mucho que `separaFichas` contara con su ancho. Ahora mide lo que su
      | texto (`anchoChapa`), centrada bajo la cara.
      */}
      <div
        data-chapa
        className="relative left-1/2 -mt-2 flex w-max -translate-x-1/2 flex-col items-center rounded-md px-1.5 py-0.5 text-center"
        style={{
          backgroundImage: `linear-gradient(180deg, ${COLORES.nocheAlto} 0%, ${COLORES.noche} 100%)`,
          ...(foco === "si" ? { backgroundImage: `linear-gradient(180deg, ${COLORES.rosa} 0%, ${COLORES.rosaHondo} 100%)` } : null),
          boxShadow:
            foco === "si"
              ? `0 0 0 3px ${COLORES.crema}, 0 0 18px ${COLORES.rosa}, 0 6px 14px rgba(0,0,0,.55)`
              : seleccionada
                ? `0 0 0 2px ${COLORES.oro}, 0 6px 14px rgba(0,0,0,.55)`
                : "0 0 0 1px rgba(200,169,107,.42), 0 6px 12px rgba(0,0,0,.5)",
          minWidth: 54,
          height: CHAPA_H,
        }}
      >
        <span className="whitespace-nowrap text-[15px] font-bold leading-[15px] tracking-[0.04em] text-white" style={foco === "si" ? { color: COLORES.navy } : undefined}>
          {codigo ?? code}
          {marca && (
            <span
              data-marca
              className="ml-1 inline-block rounded-[3px] px-1 font-black tabular-nums"
              style={{ backgroundColor: COLORES.crema, color: COLORES.navy, lineHeight: "15px" }}
            >
              →{marca}
            </span>
          )}
        </span>

        <span
          className="whitespace-nowrap font-semibold uppercase tracking-wide"
          style={{
            color: foco === "si" ? COLORES.navy : "rgba(228,206,155,.95)",
            /* Un nombre larguísimo baja de letra en vez de cortarse. */
            fontSize: Math.max(13, Math.min(NOMBRE_CHAPA, (CHAPA_MAX_W - 14) / (Math.max(1, nombre.length) * 0.62))),
            lineHeight: "20px",
          }}
        >
          {nombre}
        </span>
      </div>

      {/*
      | Se ve al pasar por encima y también con la ficha elegida: en una
      | tableta no hay «pasar por encima», y la X tenía que poder tocarse.
      */}
      {!soloVer && (
        <button
          type="button"
          data-export-hide
          onPointerDown={(event) => event.stopPropagation()}
          onClick={onQuitar}
          aria-label={`Quitar a ${nombre || "este jugador"} del tablero`}
          className={`absolute -right-2 -top-2 h-7 w-7 items-center justify-center rounded-full bg-black/80 text-white/70 transition hover:bg-rose-600 hover:text-white group-hover:flex ${
            seleccionada ? "flex" : "hidden"
          }`}
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  HUECO DE UN PUESTO VACÍO                                           */
/* ------------------------------------------------------------------ */

function Hueco({
  x,
  y,
  code,
  label,
  inerte = false,
  onClick,
}: {
  x: number;
  y: number;
  code: string;
  label: string;
  /** Dibujando (carrera, balón, rival): el hueco no se come el gesto. */
  inerte?: boolean;
  onClick: () => void;
}) {
  /*
  | Va marcado como cromo de edición: un puesto sin nadie es un botón para
  | asignar, no algo que enseñar en la sala. Al exportar —a PPT, a PDF o con el
  | botón de la plataforma— se cae, y la diapositiva sale con quien está.
  |
  | 01/11/2026: era sólo la chapa (54×36), que con el tablero encogido en un
  | portátil se quedaba en un botón de 25 px y en la tableta no se acertaba.
  | Ahora ocupa el sitio de la persona —silueta discontinua con «+» encima de
  | la chapa—, 72 px de ancho para no pisar al vecino de una fila (76 px).
  */
  return (
    <button
      type="button"
      data-export-hide
      onClick={onClick}
      title={`${code} · ${label} — pulsa para poner a alguien`}
      aria-label={`Poner a alguien en ${label}`}
      /* 01/12/2026 (móvil y tableta): en el móvil la lámina es una miniatura para mirar (se amplía
         aparte) y los huecos vacíos no salen; en la tableta, zona de toque 32 px de lámina más por lado. */
      data-hueco-vacio=""
      className="group/hueco absolute flex flex-col items-center justify-end gap-1 pointer-coarse:before:absolute pointer-coarse:before:-inset-8 pointer-coarse:before:content-['']"
      /* 27/12/2026 (fútbol y marketing): «+» y sigla casi ilegibles con el tablero encogido: aro de 64 y sigla a 21 px,
         sin pasar de los 72 de ancho (las filas van a 76). Sólo pantalla: el hueco no sale en soloVer ni en lo exportado. */
      style={{
        left: x - 36,
        top: y - CHAPA_H - 72,
        width: 72,
        height: CHAPA_H + 72,
        zIndex: profundidad(x, y),
        pointerEvents: inerte ? "none" : undefined,
      }}
    >
      <span
        aria-hidden
        className="flex items-center justify-center rounded-full border-2 border-dashed transition group-hover/hueco:border-solid"
        style={{
          width: 64,
          height: 64,
          borderColor: "rgba(200,169,107,.85)",
          backgroundColor: "rgba(15,32,54,.6)",
          color: "rgba(228,206,155,.95)",
          fontSize: 38,
          fontWeight: 600,
          lineHeight: 1,
        }}
      >
        +
      </span>

      <span
        className="flex items-center justify-center rounded-md border border-dashed transition group-hover/hueco:border-solid"
        style={{
          minWidth: 60,
          height: CHAPA_H,
          padding: "0 6px",
          borderColor: "rgba(200,169,107,.8)",
          backgroundColor: "rgba(15,32,54,.78)",
          boxShadow: "0 4px 10px rgba(0,0,0,.35)",
        }}
      >
        <span
          className="text-[21px] font-bold leading-none tracking-[0.04em]"
          style={{ color: "rgba(240,224,186,1)" }}
        >
          {code}
        </span>
      </span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/*  ADORNOS DEL CAMPO                                                  */
/* ------------------------------------------------------------------ */

/**
 * El sitio desde el que se lanza.
 *
 * Una elipse en escorzo sobre el césped —el campo está en perspectiva, un
 * círculo se vería de canto— con el balón en el centro, y el nombre del carril
 * en una placa aparte. Es lo que le faltaba a «directas a portería», que era la
 * única diapositiva sin nada dibujado: nueve nombres en el panel y el campo
 * vacío.
 *
 * El aro se pinta por debajo de las fichas, así que si hay alguien colocado se
 * le ve de pie justo encima de su marca. **La placa del rótulo, no**: iba
 * pegada debajo del aro, que es exactamente donde se planta el segundo de la
 * columna, y las cuatro zonas salían con el nombre tapado por una cara. Ahora
 * va por encima de la cabeza del primero (`etiquetaY`) y con un z-index alto,
 * de forma que ninguna ficha pueda comérsela.
 *
 * El z-index de la placa se queda muy por debajo de lo que necesitarían el
 * panel y las consignas para taparla —ninguno de los dos llega a la banda
 * donde vive—, así que basta con que gane a las fichas.
 */
function MarcaZona({
  x,
  y,
  label,
  etiquetaY,
  rotulo,
}: {
  x: number;
  y: number;
  label: string;
  etiquetaY?: number;
  /** El rótulo listo para escribirlo en su sitio (pizarra en edición). */
  rotulo?: ReactNode;
}) {
  return (
    <>
    <div
      className="pointer-events-none absolute"
      style={{ left: x - 105, top: y - 38, width: 210, zIndex: profundidad(x, y) - 1 }}
    >
      <svg width={210} height={76} viewBox="0 0 210 76" fill="none">
        <defs>
          <radialGradient id={`zona-${label}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#E4CE9B" stopOpacity="0.42" />
            <stop offset="70%" stopColor="#C8A96B" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#C8A96B" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* El halo del suelo. */}
        <ellipse cx="105" cy="38" rx="88" ry="29" fill={`url(#zona-${label})`} />

        {/* El aro, en escorzo y con un filo más vivo por delante. */}
        <ellipse
          cx="105"
          cy="38"
          rx="68"
          ry="22"
          stroke="rgba(228,206,155,.85)"
          strokeWidth="2.6"
          strokeDasharray="8 7"
        />

        <ellipse
          cx="105"
          cy="38"
          rx="68"
          ry="22"
          stroke="rgba(15,32,54,.35)"
          strokeWidth="4.5"
          strokeDasharray="8 7"
          transform="translate(0 3)"
          opacity="0.5"
        />
      </svg>
    </div>

    {/*
    | La placa del rótulo.
    |
    | No es un texto suelto sobre el césped: a tamaño de proyección, un rótulo
    | dorado sobre hierba clara se pierde por mucha sombra que lleve. Con la
    | placa de tinta y filo de oro —la misma que la del rival en la cabecera—
    | se lee desde el fondo de la sala y encima queda claro que el nombre es
    | del sitio, no del jugador que tiene debajo.
    */}
    <div
      className={`${rotulo ? "" : "pointer-events-none "}absolute flex items-center justify-center rounded-lg px-3`}
      style={{
        left: x - 115,
        top: etiquetaY ?? y + 44,
        width: 230,
        height: 34,
        zIndex: 3_000_000,
        backgroundColor: "rgba(15,32,54,.9)",
        border: "1px solid rgba(200,169,107,.5)",
        boxShadow: "0 6px 16px rgba(0,0,0,.45)",
      }}
    >
      <p
        className="truncate text-center text-[15px] font-bold uppercase leading-none tracking-[0.16em]"
        style={{
          color: COLORES.oroClaro,
          textShadow: "0 1px 4px rgba(0,0,0,.7)",
        }}
      >
        {rotulo ?? label}
      </p>
    </div>
    </>
  );
}

/**
 * La salida de las diapositivas defensivas.
 *
 * Una acción defendida bien no acaba en el despeje: acaba en la carrera de
 * enfrente. Y no la corre uno: **son tres pasillos a la vez**, que es la única
 * forma de que una contra llegue con gente. De ahí las tres flechas —izquierda,
 * centro y derecha— abriéndose campo abajo desde nuestra área, y no la única
 * flecha horizontal que había antes: cruzada de lado a lado decía «el balón va
 * allí», no «vamos todos».
 *
 * Van en la franja de abajo del lienzo, que en las cuatro diapositivas
 * defensivas está vacía: nunca se cruzan con las caras ni con la caja de
 * consignas. Cada flecha se dibuja recta hacia abajo en su propio sistema de
 * coordenadas y se gira entera con `rotate`, así que abrir o cerrar el abanico
 * es cambiar un ángulo y nada más.
 *
 * Todo va en SVG con degradados propios: la captura del `.pptx` serializa el
 * estilo calculado y ni `filter: blur` de CSS ni `backdrop-filter` sobreviven,
 * pero un `<linearGradient>` sí. Y el degradado se declara en
 * `userSpaceOnUse`: dentro del giro, el espacio de usuario gira con la flecha,
 * y así todas arrancan apagadas y llegan encendidas a la punta.
 */

/** Largo de la flecha, y cuánto de eso es la cabeza. */
const FLECHA_ALTO = 232;
const FLECHA_CABEZA = 62;

/** Los tres pasillos: dónde arranca cada uno y cuánto se abre. */
const PASILLOS = [
  { x: 250, giro: -15 },
  { x: 520, giro: 0 },
  { x: 790, giro: 15 },
];

const FLECHA = [
  `M -9 0`,
  `L 9 0`,
  `L 17 ${FLECHA_ALTO - FLECHA_CABEZA}`,
  `L 36 ${FLECHA_ALTO - FLECHA_CABEZA}`,
  `L 0 ${FLECHA_ALTO}`,
  `L -36 ${FLECHA_ALTO - FLECHA_CABEZA}`,
  `L -17 ${FLECHA_ALTO - FLECHA_CABEZA}`,
  "Z",
].join(" ");

function FlechaTransicion({
  label,
  remate,
  rotulo,
  remateNodo,
}: {
  label: string;
  remate: string;
  /** Los dos textos listos para escribirlos en su sitio (pizarra en edición). */
  rotulo?: ReactNode;
  remateNodo?: ReactNode;
}) {
  return (
    <div
      className="pointer-events-none absolute"
      style={{ left: 96, top: 700, width: 1040, height: 380 }}
    >
      <svg width={1040} height={330} viewBox="0 0 1040 330" fill="none">
        <defs>
          <linearGradient
            id="abp-flecha-v"
            gradientUnits="userSpaceOnUse"
            x1="0"
            y1="0"
            x2="0"
            y2={FLECHA_ALTO}
          >
            <stop offset="0%" stopColor="#C8A96B" stopOpacity="0.06" />
            <stop offset="34%" stopColor="#C8A96B" stopOpacity="0.4" />
            <stop offset="74%" stopColor="#E4CE9B" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#FFF3D6" stopOpacity="1" />
          </linearGradient>

          <linearGradient
            id="abp-flecha-v-filo"
            gradientUnits="userSpaceOnUse"
            x1="0"
            y1="0"
            x2="0"
            y2={FLECHA_ALTO}
          >
            <stop offset="0%" stopColor="#E4CE9B" stopOpacity="0" />
            <stop offset="60%" stopColor="#E4CE9B" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.9" />
          </linearGradient>
        </defs>

        {/* La raya de la que salen las tres: de dónde arranca la contra. */}
        <path
          d="M 150 46 L 890 46"
          stroke="rgba(200,169,107,.22)"
          strokeWidth="2"
          strokeDasharray="10 9"
          strokeLinecap="round"
        />

        {PASILLOS.map((pasillo) => (
          <g
            key={pasillo.x}
            transform={`translate(${pasillo.x} 52) rotate(${pasillo.giro})`}
          >
            {/*
            | La sombra va debajo y desplazada: sin ella la flecha se pega al
            | césped y pierde el relieve que tiene el resto de la diapositiva.
            */}
            <path d={FLECHA} fill="rgba(3,12,22,.5)" transform="translate(4 10)" />

            <path d={FLECHA} fill="url(#abp-flecha-v)" />

            {/* Un filo claro por el lomo: le da el brillo metálico del oro. */}
            <path
              d={`M 0 8 L 0 ${FLECHA_ALTO - FLECHA_CABEZA - 6}`}
              stroke="url(#abp-flecha-v-filo)"
              strokeWidth="2.5"
              strokeLinecap="round"
              fill="none"
            />

            {/* Las dos estelas: velocidad sin dibujar líneas de cómic. */}
            {[-1, 1].map((lado) => (
              <path
                key={lado}
                d={`M ${lado * 30} 26 C ${lado * 36} 90, ${lado * 40} 130, ${lado * 44} ${FLECHA_ALTO - 70}`}
                stroke="rgba(200,169,107,.28)"
                strokeWidth="1.8"
                strokeLinecap="round"
                fill="none"
              />
            ))}
          </g>
        ))}
      </svg>

      {/* El texto va fuera del SVG: la tipografía de la casa es la del HTML. */}
      <p
        className={`${rotulo ? "pointer-events-auto " : ""}absolute text-[17px] font-bold uppercase leading-none tracking-[0.3em]`}
        style={{
          left: 12,
          top: 6,
          color: "rgba(228,206,155,.82)",
          textShadow: "0 2px 10px rgba(0,0,0,.9)",
        }}
      >
        {rotulo ?? label}
      </p>

      <p
        className={`${remateNodo ? "pointer-events-auto " : ""}absolute text-center text-[34px] font-bold uppercase leading-none tracking-[0.06em] text-white`}
        style={{
          left: 0,
          top: 316,
          width: 1040,
          textShadow: "0 3px 14px rgba(0,0,0,.9)",
        }}
      >
        {remateNodo ?? remate}
      </p>
    </div>
  );
}

function Adorno({
  adorno,
  rotulo,
  remateNodo,
}: {
  adorno: AdornoAbp;
  rotulo?: ReactNode;
  remateNodo?: ReactNode;
}) {
  if (adorno.tipo === "zona") {
    return (
      <MarcaZona
        x={adorno.x}
        y={adorno.y}
        label={adorno.label}
        etiquetaY={adorno.etiquetaY}
        rotulo={rotulo}
      />
    );
  }

  return (
    <FlechaTransicion
      label={adorno.label}
      remate={adorno.remate}
      rotulo={rotulo}
      remateNodo={remateNodo}
    />
  );
}

/* ------------------------------------------------------------------ */
/*  UN RIVAL                                                           */
/* ------------------------------------------------------------------ */

/**
 * La chapa de un rival: un disco granate con filo blanco y su dorsal.
 *
 * Granate y no rojo puro: sobre el césped de la foto el rojo vibra y a
 * tamaño de proyección se come a nuestras chapas, que son las que importan.
 * Va de pie en el mismo suelo que las caras —la sombra y la profundidad son
 * las mismas—, así que delante y detrás se leen igual que con los nuestros.
 */
function ChapaRival({
  rival,
  elegido,
  editable,
  debajo = false,
  nombre = "",
  nombreArriba = false,
  escala = 1,
  onPointerDown,
}: {
  rival: RivalPizarra;
  /** La de las caras de la lámina (`escalaDeCaras`). */
  escala?: number;
  /** Su apellido, del once probable (12/11/2026, jueces): debajo del disco. */
  nombre?: string;
  /** Debajo no cabe sin tapar a nadie: el apellido va encima del disco (`apartaRivales`). */
  nombreArriba?: boolean;
  /** Al enseñar, no cabe al lado de los nuestros: va por debajo de las caras. */
  debajo?: boolean;
  elegido: boolean;
  editable: boolean;
  onPointerDown: (event: React.PointerEvent) => void;
}) {
  const lado = 52;

  return (
    <div
      data-rival
      className="absolute select-none"
      style={{
        left: rival.x - lado / 2,
        top: rival.y - lado - 4,
        width: lado,
        height: lado + 10,
        transform: Math.abs(escala - 1) > 0.001 ? `scale(${escala.toFixed(4)})` : undefined,
        transformOrigin: `50% ${lado + 4}px`,
        zIndex: debajo ? 1 : profundidad(rival.x, rival.y),
        cursor: editable ? "grab" : "default",
        touchAction: editable ? "none" : undefined,
        pointerEvents: editable ? "auto" : "none",
      }}
      onPointerDown={editable ? onPointerDown : undefined}
      aria-label={rival.dorsal ? `Rival ${rival.dorsal}` : "Rival"}
    >
      <div
        className="pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-[50%]"
        style={{
          top: lado - 4,
          width: 50,
          height: 14,
          background: "radial-gradient(50% 50% at 50% 50%, rgba(0,0,0,.5) 0%, rgba(0,0,0,0) 72%)",
        }}
      />

      <div
        className="relative flex items-center justify-center rounded-full"
        style={{
          width: lado,
          height: lado,
          backgroundImage: "radial-gradient(70% 70% at 35% 30%, #A8323E 0%, #6E1622 100%)",
          boxShadow: elegido
            ? `0 0 0 3px #FFFFFF, 0 0 0 7px ${COLORES.oro}, 0 8px 14px rgba(0,0,0,.55)`
            : "0 0 0 3px #FFFFFF, 0 8px 14px rgba(0,0,0,.5)",
        }}
      >
        <span
          className="text-[22px] font-bold leading-none tabular-nums"
          style={{ color: "#FFFFFF", fontFamily: "var(--fuente-pizarra, inherit)" }}
        >
          {rival.dorsal ?? <User size={26} strokeWidth={2.6} aria-hidden />}
        </span>
      </div>

      {nombre && (
        <span
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-[4px] px-1.5 text-[13px] font-bold uppercase leading-[18px] tracking-[0.04em]"
          style={{ top: nombreArriba ? -24 : lado + 2, backgroundColor: "#6E1622", color: "#FFFFFF", boxShadow: "0 0 0 1px rgba(255,255,255,.85)" }}
        >
          {nombre}
        </span>
      )}
    </div>
  );
}


/**
 * Nuestro portero bajo palos en las láminas defensivas (07/11/2026): una
 * chapa blanca con filo oro y «POR», del mismo tamaño que la del rival, para
 * que la portería no salga vacía en el PDF.
 *
 * 12/11/2026 (jueces): con el portero del once, su cara en la chapa y su
 * nombre debajo.
 *
 * 12/11/2026, el analista («las fotos de todos los jugadores del mismo
 * tamaño»): con foto ya no es un disco pequeño. Va como una ficha más —la
 * foto entera, del tamaño de las demás, y su chapa «POR» con el nombre—;
 * `cajasPorteroFigura` cuenta con lo que ocupa. Sin foto, el disco «POR».
 */
function ChapaPorteroPropio({
  x,
  y,
  player,
  escala = 1,
}: {
  x: number;
  y: number;
  player?: Player;
  escala?: number;
}) {
  const lado = 52;
  const nombre = (player?.apodo || player?.nombre || "").trim();
  const escalado: React.CSSProperties = Math.abs(escala - 1) > 0.001 ? { transform: `scale(${escala.toFixed(4)})` } : {};

  if (player?.foto) {
    return (
      <div
        data-portero
        className="pointer-events-none absolute select-none"
        style={{ left: x - FOTO_W / 2, top: y - FOTO_H, width: FOTO_W, zIndex: profundidad(x, y), ...escalado, transformOrigin: `50% ${FOTO_H}px` }}
        aria-label={`Nuestro portero: ${nombre}`}
      >
        {/* La foto primero: el PDF de cada jugador mide su centro, como el de cualquier cara. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={player.foto}
          alt={nombre}
          draggable={false}
          className="relative block h-[120px] w-[96px] object-contain object-bottom"
          style={{ filter: "drop-shadow(0 8px 12px rgba(0,0,0,.5))" }}
        />

        <div
          data-chapa
          className="relative left-1/2 -mt-2 flex w-max -translate-x-1/2 flex-col items-center rounded-md px-1.5 py-0.5 text-center"
          style={{
            backgroundImage: `linear-gradient(180deg, ${COLORES.nocheAlto} 0%, ${COLORES.noche} 100%)`,
            boxShadow: "0 0 0 1px rgba(200,169,107,.42), 0 6px 12px rgba(0,0,0,.5)",
            minWidth: 54,
            height: CHAPA_H,
          }}
        >
          <span className="whitespace-nowrap text-[15px] font-bold leading-[15px] tracking-[0.04em] text-white">POR</span>
          {nombre && (
            <span className="whitespace-nowrap font-semibold uppercase tracking-wide" style={{ color: "rgba(228,206,155,.95)", fontSize: NOMBRE_CHAPA, lineHeight: "20px" }}>
              {nombrePorteroEnChapa(nombre)}
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      data-portero
      className="pointer-events-none absolute select-none"
      style={{ left: x - lado / 2, top: y - lado - 4, width: lado, height: lado + 10, zIndex: profundidad(x, y), ...escalado, transformOrigin: `50% ${lado + 4}px` }}
      aria-label="Nuestro portero"
    >
      <div
        className="relative flex items-center justify-center rounded-full"
        style={{
          width: lado,
          height: lado,
          backgroundImage: "radial-gradient(70% 70% at 35% 30%, #FFFFFF 0%, #DCE3EC 100%)",
          boxShadow: `0 0 0 3px ${COLORES.oro}, 0 8px 14px rgba(0,0,0,.5)`,
        }}
      >
        <span className="text-[17px] font-bold leading-none" style={{ color: "#0B1A2E", fontFamily: "var(--fuente-pizarra, inherit)" }}>
          POR
        </span>
      </div>
    </div>
  );
}

/** Lo que pone la chapa de nuestro portero: su primer nombre («MESTRE»). */
const nombrePorteroEnChapa = (nombre: string) => nombre.trim().split(/\s+/)[0] ?? "";

/* ------------------------------------------------------------------ */
/*  LEYENDA DE LAS FLECHAS                                             */
/* ------------------------------------------------------------------ */

/**
 * Qué es cada flecha, en la esquina de arriba a la izquierda.
 *
 * La diapositiva se cuelga en el vestuario y se lee sin nadie que la explique:
 * sin leyenda, una línea discontinua blanca no dice «balón». Sólo salen los
 * tipos que hay dibujados, y la fase cuando la hoja es de una fase concreta.
 * Va en la cabecera, junto al rival: en el campo no hay esquina libre —en el
 * córner la portería está arriba y en las defensivas abajo van las flechas de
 * la transición—, y encima de un jugador taparía justo lo que se explica.
 */
function LeyendaTrazos({
  tipos,
  fases,
  conFase,
  rivales,
  conDorsal,
}: {
  tipos: TipoTrazo[];
  fases: number;
  /** Ya se dice en qué fase se está: sobra «N fases». */
  conFase: boolean;
  rivales: boolean;
  /** Algún rival lleva dorsal: la leyenda lo dice. */
  conDorsal: boolean;
}) {
  /*
  | 12/11/2026 (jueces, análisis y marketing): la caja crecía hasta 620 px y
  | repartía los símbolos con `flex-wrap` alineados a la derecha; con tres
  | flechas arriba y el rival solo abajo quedaba un hueco vacío a la izquierda,
  | distinto en cada lámina. Ahora son dos filas fijas —las flechas arriba; el
  | rival y las fases abajo—, alineadas a la izquierda, con el alto de siempre
  | (dos filas aunque sólo haya una) y el ancho justo de lo que lleva.
  */
  const conTipos = TIPOS_TRAZO.filter((tipo) => tipos.includes(tipo.key));
  const conFases = !conFase && fases > 1;

  return (
    <div
      className="pointer-events-none flex shrink-0 flex-col justify-center gap-2 rounded-xl px-4"
      style={{
        height: 76,
        width: "max-content",
        backgroundColor: "rgba(255,255,255,.04)",
        border: "1px solid rgba(200,169,107,.22)",
      }}
    >
      {conTipos.length > 0 && (
      <div className="flex items-center gap-5">
      {conTipos.map((tipo) => {
        const estilo = ESTILO_TRAZO[tipo.key];

        return (
          <span key={tipo.key} className="flex items-center gap-2">
            <svg width={44} height={16} viewBox="0 0 44 16" aria-hidden>
              <line
                x1={3}
                y1={8}
                x2={tipo.key === "bloqueo" ? 38 : 30}
                y2={8}
                stroke={estilo.color}
                strokeWidth={4}
                strokeLinecap="round"
                strokeDasharray={estilo.discontinuo ? "7 5" : undefined}
              />
              {tipo.key === "bloqueo" ? (
                <line x1={39} y1={1} x2={39} y2={15} stroke={estilo.color} strokeWidth={4} strokeLinecap="round" />
              ) : (
                <polygon points="42,8 30,1.5 30,14.5" fill={estilo.color} />
              )}
            </svg>

            <span
              className="text-[15px] font-semibold uppercase leading-none tracking-[0.12em]"
              style={{ color: "#FFFFFF" }}
            >
              {tipo.label}
            </span>
          </span>
        );
      })}
      </div>
      )}

      {/*
      | El rival no es una flecha (12/11/2026, marketing): va en su fila y con
      | su chapa de muestra —con un dorsal dentro si los llevan—, para que no se
      | lea como un cuarto tipo de trazo.
      */}
      {(rivales || conFases) && (
      <div className="flex items-center gap-5">
      {rivales && (
        <span className="flex items-center gap-2">
          <span
            aria-hidden
            className="inline-flex items-center justify-center rounded-full"
            style={{
              width: 26,
              height: 26,
              backgroundImage: "radial-gradient(70% 70% at 35% 30%, #A8323E 0%, #6E1622 100%)",
              boxShadow: "0 0 0 2px #FFFFFF",
              color: "#FFFFFF",
              fontSize: 13,
              fontWeight: 700,
              lineHeight: 1,
              fontFamily: "var(--fuente-pizarra, inherit)",
            }}
          >
            {conDorsal ? "8" : ""}
          </span>
          <span
            className="text-[15px] font-semibold uppercase leading-none tracking-[0.12em]"
            style={{ color: "#FFFFFF" }}
          >
            {conDorsal ? "Rival y su dorsal" : "Rival"}
          </span>
        </span>
      )}

      {conFases && (
        <span
          className="text-[13px] font-semibold uppercase leading-none tracking-[0.14em]"
          style={{ color: COLORES.oroClaro }}
        >
          {fases} fases · el número dice el orden
        </span>
      )}
      </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  TABLERO                                                            */
/* ------------------------------------------------------------------ */

/** A menos de esto del pie de otra cara, soltar las cambia. */
const RADIO_CAMBIO = 34;

function fichaDebajo(fichas: FichaPizarra[], id: string, p: { x: number; y: number }) {
  let mejor: FichaPizarra | null = null;
  let menor = RADIO_CAMBIO;

  for (const ficha of fichas) {
    if (ficha.id === id || !enElCampo(ficha)) continue;

    const d = Math.hypot(ficha.x - p.x, ficha.y - p.y);

    if (d <= menor) {
      menor = d;
      mejor = ficha;
    }
  }

  return mejor;
}

/** Lo que se arrastra de las capas de ayuda (30/12/2026). */
export type CapaMovible = "portero" | "tam-portero" | ZonaSegunda;

const LETRA_CAPA = "var(--font-barlow, 'Barlow Condensed'), sans-serif";

/**
 * La zona del portero (30/12/2026): un rectángulo o una elipse a trazos.
 * Ayuda visual, no un modelo: en rojo cuando el destino de una flecha del
 * balón cae dentro. Editando, se arrastra y el tirador de la esquina la estira.
 */
function CapaZonaPortero({
  zona,
  tocada,
  editable,
  onPointerDown,
  onTirador,
}: {
  zona: ZonaPortero;
  tocada: boolean;
  editable: boolean;
  onPointerDown: (event: React.PointerEvent) => void;
  onTirador: (event: React.PointerEvent) => void;
}) {
  const color = tocada ? "#FF4D4D" : "#6FA8FF";

  return (
    <div
      data-capa-lamina="zona-portero"
      className="absolute"
      style={{
        left: zona.x - zona.w / 2,
        top: zona.y - zona.h / 2,
        width: zona.w,
        height: zona.h,
        zIndex: 3,
        borderRadius: zona.forma === "rect" ? 10 : "50%",
        border: `4px dashed ${color}`,
        background: tocada ? "rgba(255,77,77,.2)" : "rgba(111,168,255,.16)",
        pointerEvents: editable ? "auto" : "none",
        cursor: editable ? "move" : undefined,
        touchAction: editable ? "none" : undefined,
      }}
      onPointerDown={editable ? onPointerDown : undefined}
      title={editable ? "Arrastra para mover la zona del portero; la esquina la estira" : undefined}
    >
      <span
        style={{
          position: "absolute",
          left: "50%",
          bottom: "100%",
          transform: "translate(-50%, -6px)",
          whiteSpace: "nowrap",
          background: color,
          color: tocada ? "#FFFFFF" : "#0B1A2E",
          borderRadius: 8,
          padding: "2px 10px",
          fontSize: 22,
          fontWeight: 800,
          fontFamily: LETRA_CAPA,
          letterSpacing: 0.5,
        }}
      >
        {tocada ? "EL BALÓN CAE EN LA ZONA DEL PORTERO" : "ZONA DEL PORTERO"}
      </span>
      {editable && (
        <span
          aria-hidden
          data-export-hide
          onPointerDown={onTirador}
          style={{
            position: "absolute",
            right: -14,
            bottom: -14,
            width: 28,
            height: 28,
            borderRadius: 6,
            background: "#FFFFFF",
            border: `3px solid ${color}`,
            cursor: "nwse-resize",
            touchAction: "none",
          }}
        />
      )}
    </div>
  );
}

/** Una zona de segunda jugada (30/12/2026): óvalo a trazos con su rótulo y quién va. */
function CapaZonaSegunda({
  x,
  y,
  rotulo,
  nombre,
  foco,
  editable,
  onPointerDown,
}: {
  x: number;
  y: number;
  rotulo: string;
  nombre: string;
  foco: boolean;
  editable: boolean;
  onPointerDown: (event: React.PointerEvent) => void;
}) {
  const libre = !nombre;
  const color = libre ? "#FF4D4D" : foco ? "#FF5FA2" : "#F3C14B";
  const W = 210;
  const H = 96;

  const editar = {
    pointerEvents: editable ? ("auto" as const) : ("none" as const),
    cursor: editable ? "move" : undefined,
    touchAction: editable ? ("none" as const) : undefined,
  };

  /* El óvalo va bajo las caras; el rótulo, encima de todo (si no, una cara lo tapa). */
  return (
    <>
      <div
        data-capa-lamina="segunda-jugada"
        className="absolute"
        style={{
          left: x - W / 2,
          top: y - H / 2,
          width: W,
          height: H,
          zIndex: 4,
          borderRadius: "50%",
          border: `4px dashed ${color}`,
          background: libre ? "rgba(255,77,77,.16)" : "rgba(243,193,75,.14)",
          ...editar,
        }}
        onPointerDown={editable ? onPointerDown : undefined}
        title={editable ? "Arrastra para mover la zona de caída" : undefined}
      />
      <div
        data-capa-lamina="segunda-jugada-rotulo"
        className="absolute"
        style={{
          left: x,
          top: y,
          transform: "translate(-50%, -50%)",
          whiteSpace: "nowrap",
          background: "#0F2036",
          color: "#FFFFFF",
          border: `3px solid ${color}`,
          borderRadius: 10,
          padding: "2px 12px",
          fontFamily: LETRA_CAPA,
          textAlign: "center",
          lineHeight: 1.05,
          zIndex: 2_700_000,
          ...editar,
        }}
        onPointerDown={editable ? onPointerDown : undefined}
      >
        <span style={{ display: "block", fontSize: 18, fontWeight: 700, color, letterSpacing: 0.6 }}>
          2.ª JUGADA · {rotulo.toLocaleUpperCase("es-ES")}
        </span>
        <span style={{ display: "block", fontSize: 26, fontWeight: 800 }}>{libre ? "SIN NADIE" : nombre}</span>
      </div>
    </>
  );
}

/** Un principio: el rótulo en mayúsculas de oro tinta y la explicación debajo. */
function PrincipioTexto({ rotulo, texto, letra }: { rotulo: string; texto: string; letra: number }) {
  return (
    <>
      {rotulo && (
        <span className="block font-bold uppercase tracking-[0.06em]" style={{ color: COLORES.oroTinta, fontSize: letra * 0.92, fontFamily: "var(--fuente-pizarra, inherit)", lineHeight: 1.1, marginBottom: 4 }}>
          {rotulo}
        </span>
      )}
      <span className="block">{texto}</span>
    </>
  );
}

export function TableroSlide({
  slide,
  players,
  temporada,
  rival,
  seleccion,
  onMover,
  onQuitar,
  onPulsarPuesto,
  onSeleccionar,
  herramienta = "mover",
  fase = 1,
  trazoElegido = null,
  onElegirTrazo,
  onCrearTrazo,
  onCambiarTrazo,
  tiempo = null,
  soloVer = false,
  sinCasillasVacias = false,
  hastaFase,
  onPasoNuevo,
  rivalElegido = null,
  onElegirRival,
  onCrearRival,
  onMoverRival,
  onSoltarSobre,
  panel = true,
  titulo,
  destacado = null,
  onCambiarTexto,
  partido = "",
  portero = null,
  atacantes,
  dato = "",
  origenConsignas = "",
  onMoverCapa,
}: {
  /**
   * 30/12/2026: arrastrar las capas de ayuda (zonas de segunda jugada y zona
   * del portero; `tam-portero` es el tirador de su tamaño). Sin esto no se
   * mueven: proyector, exportaciones y PDF.
   */
  onMoverCapa?: (cual: CapaMovible, x: number, y: number) => void;
  /**
   * 17/11/2026 (jueces, ronda 20): con la pizarra sin empezar, las consignas
   * son las de otra jornada («Consignas de la J12 · Gimnàstic»): se dice
   * encima del panel hasta que se copie. Vacío, no sale.
   */
  origenConsignas?: string;
  /**
   * La línea de dato del rival con su base (12/11/2026, jueces): «Gimnàstic
   * saca 5,5 córners por partido (el que más de los 20)…». La calcula
   * `lib/abp/dato-lamina.ts` con la misma comparativa de Wyscout que el
   * informe de ABP. Sólo al enseñar; vacía, no sale nada.
   */
  dato?: string;
  slide: SlidePizarra;
  players: Map<string, Player>;
  temporada: string;
  rival: string;
  /** Ficha resaltada, la que se acaba de tocar en el panel. */
  seleccion?: string | null;
  onMover: (id: string, x: number, y: number) => void;
  onQuitar: (id: string) => void;
  onPulsarPuesto: (puestoKey: string) => void;
  onSeleccionar: (id: string | null) => void;
  /** Mover caras, o dibujar un tipo de trazo. */
  herramienta?: "mover" | "rival" | TipoTrazo;
  /** La fase con la que nacen los trazos que se dibujan. */
  fase?: FaseTrazo;
  trazoElegido?: string | null;
  onElegirTrazo?: (id: string | null) => void;
  onCrearTrazo?: (trazo: TrazoPizarra) => void;
  onCambiarTrazo?: (id: string, cambio: Partial<TrazoPizarra>) => void;
  /** Instante de la reproducción, en fases. `null` = la foto fija. */
  tiempo?: number | null;
  /** Proyector y exportación: sin huecos, sin tiradores, sin arrastrar. */
  soloVer?: boolean;
  /**
   * PDF de cada jugador (06/11/2026, expertos): la casilla «Nº» en blanco es
   * para escribir a mano en la hoja impresa; en el móvil del jugador es un
   * hueco que parece un fallo. Sólo sale si el dorsal ya está decidido.
   */
  sinCasillasVacias?: boolean;
  /**
   * Hoja de una fase, para el PDF y el PowerPoint «por fases»: sólo las
   * flechas hasta esa fase, con las caras donde arranca esa fase y las de
   * las fases anteriores difuminadas.
   */
  hastaFase?: number;
  /**
   * Empieza un gesto que se deshace de una vez (un arrastre entero, no cada
   * píxel). Lo usa el deshacer de la página.
   */
  onPasoNuevo?: () => void;
  rivalElegido?: string | null;
  onElegirRival?: (id: string | null) => void;
  onCrearRival?: (rival: RivalPizarra) => void;
  onMoverRival?: (id: string, x: number, y: number) => void;
  /**
   * Una cara soltada encima de otra: cambiarlas. `origen` es de dónde salió la
   * que se arrastraba. Sin esto, se quedan una encima de la otra.
   */
  onSoltarSobre?: (id: string, sobre: string, origen: { x: number; y: number }) => void;
  /** El panel de asignaciones en su columna. Sin él, el campo crece. */
  panel?: boolean;
  /** El título de la cabecera, si no es el de la diapositiva (ver `tituloVisible`). */
  titulo?: string;
  /**
   * La pizarra de UN jugador (PDF por jugador): su cara resaltada en rosa y
   * las demás apagadas, para que en el móvil se encuentre de un vistazo.
   */
  destacado?: string | null;
  /**
   * Reescribir un texto sobre la propia diapositiva (título, rótulos de la
   * caja, siglas, rótulos del campo y consignas). Sin esto —proyector,
   * exportaciones, vídeos, informe— los textos no se tocan.
   */
  onCambiarTexto?: (cambio: CambioTexto) => void;
  /**
   * Lo exportado (11/11/2026, marketing): la jornada y el contador de láminas
   * bajo el rival («J12 · lámina 3 de 9»), que sólo decía «Temporada 26/27».
   */
  partido?: string;
  /**
   * El portero del once de la pizarra táctica (12/11/2026, jueces): bajo palos
   * en las defensivas iba un «POR» genérico; con él sale su cara y su nombre.
   */
  portero?: string | null;
  /**
   * Su once (12/11/2026, jueces): «Marca al 8» no decía quién es el 8. Con
   * esto el panel exportado escribe «Al 8 Montalvo · 1,80».
   */
  atacantes?: AtacantePanel[];
}) {
  const marcoRef = useRef<HTMLDivElement>(null);

  /*
  | El texto que se está escribiendo en su sitio, con la diapositiva en la que
  | se abrió: si se cambia de diapositiva con el campo abierto, no se lleva lo
  | escrito a la otra.
  */
  const editaTextos =
    Boolean(onCambiarTexto) && !soloVer && tiempo == null && hastaFase == null && !destacado;
  const [enEdicion, setEnEdicion] = useState<{ id: string; slide: string } | null>(null);
  /* Al cambiar de diapositiva el campo se cierra solo (y no se guarda en la otra). */
  const abierto = editaTextos && enEdicion?.slide === slide.id ? enEdicion.id : null;

  /** Las props comunes de un texto que se escribe en su sitio. */
  const enSitio = (
    id: string,
    valor: string,
    aCambio: (texto: string) => CambioTexto,
    ayuda = "Doble clic para escribirlo",
  ) => ({
    id,
    activo: editaTextos,
    abierto: abierto === id,
    valor,
    ayuda,
    onAbrir: () => setEnEdicion({ id, slide: slide.id }),
    onCerrar: (texto: string | null) => {
      setEnEdicion(null);

      if (texto != null) onCambiarTexto?.(aCambio(texto));
    },
  });

  const grupos = gruposDe(slide);

  /** El título que se lee: «TIPO · contexto» se parte en dos líneas. */
  const tituloMostrado = (titulo ?? slide.titulo).trim();
  const corte = tituloMostrado.indexOf(" · ");
  const tituloTipo = corte > 0 ? tituloMostrado.slice(0, corte).trim() : tituloMostrado;
  /*
  | 12/11/2026 (jueces): la falta directa sin flechas es una lista de quién
  | lanza desde cada zona, no una jugada; al enseñarla, el subtítulo lo dice
  | para que no se lea como una rutina.
  */
  const sinContexto = corte > 0 ? tituloMostrado.slice(corte + 3).trim() : "";
  const tituloContexto =
    sinContexto || (soloVer && slide.plantilla === "directas" && !(slide.trazos ?? []).length ? "Quién lanza desde cada zona" : "");

  /*
  | La señal va fija junto a las asignaciones (01/11/2026, expertos): en la
  | franja de consignas era una línea más y la sala no la encontraba. Se lee
  | tal cual la escribe el analista, con la primera en mayúscula.
  */
  const senal = slide.guion?.senal?.trim() ? normalizaConsigna(slide.guion.senal) : "";

  /* Los nombres de las consignas, como en la plantilla («mario» pasa a «Mario»). Lo guardado no se toca. */
  const todasLineas = lineasDeSlide(
    { notas: slide.notas, guion: slide.guion ? { ...slide.guion, senal: undefined } : undefined },
    (texto) => {
      const ajustado = ajustaNombres(texto, [...players.values()]);

      return ajustado.charAt(0).toLocaleUpperCase("es-ES") + ajustado.slice(1);
    },
  );

  /*
  | De dónde sale cada línea de la franja, para escribirla en su sitio: primero
  | las casillas de rutina e intención que tengan algo (la señal va aparte) y
  | después las consignas no vacías, en el orden de `lineasDeSlide`.
  */
  const todosOrigenes: ({ tipo: "guion"; key: (typeof CASILLAS_GUION)[number]["key"] } | { tipo: "nota"; indice: number })[] = [
    ...CASILLAS_GUION.filter((casilla) => casilla.key !== "senal" && slide.guion?.[casilla.key]?.trim()).map((casilla) => ({
      tipo: "guion" as const,
      key: casilla.key,
    })),
    ...slide.notas.flatMap((nota, indice) => (nota.trim() ? [{ tipo: "nota" as const, indice }] : [])),
  ];

  /*
  | Una consigna que dice lo mismo que el título («Segundo córner del
  | partido» bajo «CÓRNER OFENSIVO · SEGUNDO CÓRNER DEL PARTIDO») no se
  | repite: se compara sin mayúsculas, tildes ni el número de orden.
  */
  const comoTitulo = new Set(
    [tituloMostrado, tituloTipo, tituloContexto, slide.titulo].map(comparable).filter(Boolean),
  );

  const visibles = todasLineas
    .map((linea, posicion) => ({ linea, origen: todosOrigenes[posicion] }))
    .filter(({ linea }) => linea.tipo !== "consigna" || !comoTitulo.has(comparable(linea.texto)));

  const lineas = visibles.map((una) => una.linea);
  const origenLineas = visibles.map((una) => una.origen);

  /*
  | 12/11/2026 (tercera ronda de jueces): al enseñar, la letra es la promesa de
  | encontrarla en el campo. Una consigna que no habla de nadie de la lámina
  | («Reorganización a dos líneas de 4 tras despeje») sale con un punto, sin
  | letra; las demás se pegan a quien nombran, a su papel o a su grupo (ver
  | `anclasDeConsignas`). Al editar, todas llevan letra, como siempre.
  */
  const anclas = soloVer ? anclasDeConsignas(lineas, slide, slide.fichas.filter(enElCampo), players) : null;

  /* El número de cada consigna (los rótulos y la rutina no cuentan; al enseñar, tampoco las que no tienen ancla). */
  const numeroConsigna = lineas.reduce<number[]>((numeros, linea, indice) => {
    const anterior = Math.max(0, ...numeros);
    const cuenta = linea.tipo === "consigna" && (!anclas || anclas[indice] != null);

    return [...numeros, cuenta ? anterior + 1 : 0];
  }, []);

  /*
  | 07/11/2026 (jueces, exportables): las consignas van con letra (A, B, C…)
  | y no con número, que en el campo ya son las fases de las flechas. Y cada
  | letra se pinta también junto a la figura del jugador que nombra la
  | consigna, para leer «B» en el panel y encontrarla en el campo.
  */
  const letraConsigna = (n: number) => (n > 0 ? String.fromCharCode(64 + Math.min(26, n)) : "");

  /* La letra de cada consigna con su ancla, para pintarla en el campo (sólo al enseñar). */
  const letrasEnCampo = anclas
    ? lineas.flatMap((_, indice) => {
        const ancla = anclas[indice];

        return ancla ? [{ letra: letraConsigna(numeroConsigna[indice]), ancla }] : [];
      })
    : [];

  /*
  | 10/11/2026 (jueces): en lo exportado, un panel «Asignaciones 0/10» sin
  | nadie es una caja vacía con un contador a cero. Sin fichas, no sale y el
  | campo crece.
  */
  /* Lámina de principios (01/01/2027): sin campo, panel ni franja; los principios van en tarjetas donde iría el campo. */
  const principios = esPrincipios(slide);
  const conPanel = !principios && panel && grupos.length > 0 && !(soloVer && slide.fichas.length === 0);
  const datoPie = soloVer ? dato.trim() : "";
  const conNotas = lineas.length > 0 || Boolean(datoPie);
  /* La línea de dato cuenta como una más; sola, una franja baja. */
  const franja = lineas.length ? altoFranja(lineas.length + (datoPie ? 1 : 0)) : datoPie ? FRANJA_DATO : 0;

  /*
  | Los nombres de las consignas, atados a su ficha (12/11/2026, el analista:
  | «que detecten automáticamente los nombres y, según se seleccionen unos
  | jugadores u otros, esos nombres cambien»). Al editar se ven subrayados en
  | oro los que están en la lámina —cambian solos si se cambia al jugador de
  | esa ficha, `enlazaNombres`— y en ondas rojas los de la plantilla que ya
  | no están en ella (el texto se queda; se avisa). Ver `lib/abp/menciones.ts`.
  */
  const enLamina = enLaLamina(slide, portero && porteroPropioDeLaLamina(slide) ? portero : null);
  const resalta = (texto: string): ReactNode => {
    /* 16/11/2026 (jueces): con la lámina vacía todos los nombres «faltan» y
       la marca parecía el subrayado del corrector: no se marca nada. */
    if (!editaTextos || slide.fichas.length === 0) return texto;

    const menciones = mencionesDe(texto, enLamina, players);

    if (menciones.length === 0) return texto;

    const partes: ReactNode[] = [];
    let desde = 0;

    menciones.forEach((m: Mencion, i) => {
      const quien = players.get(m.playerId);
      const nombre = quien?.apodo || quien?.nombre || m.texto;

      partes.push(texto.slice(desde, m.desde));
      partes.push(
        <span
          key={`m${i}`}
          data-mencion={m.estado}
          title={
            m.estado === "enlazada"
              ? `${nombre}: enlazado a su ficha. Si pones a otro jugador en ella, aquí cambia el nombre.`
              : `${nombre} no está en esta lámina: el texto se queda como está. Ponlo en el campo o cambia el nombre.`
          }
          style={
            m.estado === "enlazada"
              ? { boxShadow: "inset 0 -0.18em 0 rgba(200,169,107,.6)", borderRadius: 2 }
              : /* Punteado ámbar, no ondulado rojo: no es una falta de ortografía. */
                { textDecorationLine: "underline", textDecorationStyle: "dotted", textDecorationColor: "rgba(217,119,6,.9)", textDecorationThickness: 2, textUnderlineOffset: 5 }
          }
        >
          {texto.slice(m.desde, m.hasta)}
        </span>,
      );
      desde = m.hasta;
    });

    partes.push(texto.slice(desde));

    return partes;
  };

  /** La línea de la franja, envuelta para escribirla en su sitio. */
  const lineaEnSitio = (posicion: number, mostrado: ReactNode) => {
    const origen = origenLineas[posicion];

    if (!editaTextos || !origen) return mostrado;

    const props =
      origen.tipo === "guion"
        ? enSitio(`guion:${origen.key}`, slide.guion?.[origen.key] ?? "", (texto) => ({ tipo: "guion", key: origen.key, texto }), "Doble clic para escribirla. Vacía, se quita")
        : enSitio(`nota:${origen.indice}`, slide.notas[origen.indice] ?? "", (texto) => ({ tipo: "nota", indice: origen.indice, texto }), "Doble clic para escribirla. Mayús+Intro, otra línea; vacía, se quita");

    return (
      <TextoEnSitio {...props} multilinea={origen.tipo === "nota"} bloque>
        {mostrado}
      </TextoEnSitio>
    );
  };

  const [escala, setEscala] = useState(1);

  /* El alto de la franja, para pasar del puntero al campo sin re-suscribir el arrastre. */
  const franjaRef = useRef(franja);

  useEffect(() => {
    franjaRef.current = franja;
  }, [franja]);

  /*
  | Lo que no cabe se encoge en vez de cortarse: el panel y la franja de
  | consignas tienen caja fija y, con muchos puestos o muchas consignas, lo de
  | abajo quedaba fuera sin avisar, en la sala y en el PNG / PPT. El panel se
  | mide y se reduce de una vez; las consignas bajan de letra por pasos hasta
  | que caben y, pasado el último, la columna entera se encoge. La clave
  | devuelve el paso a cero en cuanto cambia el texto. El título hace lo mismo
  | a lo ancho, hasta el 70 %.
  */
  const panelRef = useRef<HTMLDivElement>(null);
  const leyendaRef = useRef<HTMLDivElement>(null);
  const notasRef = useRef<HTMLDivElement>(null);
  const notasDentroRef = useRef<HTMLDivElement>(null);
  const tituloRef = useRef<HTMLDivElement>(null);
  const [ajustePanel, setAjustePanel] = useState(1);
  const [cabeLeyenda, setCabeLeyenda] = useState(true);
  const claveNotas = `${franja}|${lineas.map((l) => ("rotulo" in l ? l.rotulo : "") + l.texto).join("\n")}|${datoPie}`;
  const [pasoNotas, setPasoNotas] = useState({ clave: "", paso: 0, encoge: 1 });
  /* 27/11/2026 (ronda 11): sube cuando el alto de las consignas cambia sin cambiar el texto. */
  const [testigoNotas, setTestigoNotas] = useState(0);
  const paso = pasoNotas.clave === claveNotas ? pasoNotas.paso : 0;
  const encogeNotas = pasoNotas.clave === claveNotas ? pasoNotas.encoge : 1;
  const factorNotas = PASOS_LETRA_NOTAS[paso];
  const letra = {
    texto: LETRA_NOTAS.texto * factorNotas,
    rotulo: LETRA_NOTAS.rotulo * factorNotas,
    sub: LETRA_NOTAS.sub * factorNotas,
  };

  const claveTitulo = `${tituloMostrado}|${senal}`;
  const [pasoTitulo, setPasoTitulo] = useState({ clave: "", factor: 1 });
  const factorTitulo = pasoTitulo.clave === claveTitulo ? pasoTitulo.factor : 1;

  /* El lienzo es fijo; lo que cambia es cuánto se encoge para caber. */
  useEffect(() => {
    const marco = marcoRef.current;

    if (!marco) return;

    /* Se encaja al más estrecho de los dos anchos —el del marco y el del
       contenedor que lo recorta—: si el marco se midió antes de asentarse la
       maquetación, la lámina se salía por la derecha y quedaban fuera la
       columna de asignaciones y el final de las consignas. */
    const medir = () => {
      const disponible = Math.min(
        marco.clientWidth,
        marco.parentElement?.clientWidth || Infinity,
      );

      setEscala(Math.max(disponible, 1) / TABLERO_W);
    };

    medir();

    const observer = new ResizeObserver(medir);

    observer.observe(marco);

    if (marco.parentElement) observer.observe(marco.parentElement);

    window.addEventListener("resize", medir);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", medir);
    };
  }, []);

  /*
  | Arrastre. El puntero se sigue en `window` y no en la ficha: soltando fuera
  | del tablero —que pasa a menudo con las fichas del borde— el `pointerup` no
  | llegaría nunca y la ficha se quedaría pegada al ratón.
  */
  /*
  | Tres gestos comparten el seguimiento en `window`: arrastrar una cara,
  | tirar de un extremo o de la curva de un trazo, y dibujar uno nuevo.
  */
  const arrastre = useRef<
    | { modo: "ficha"; id: string; dx: number; dy: number; x0: number; y0: number; x: number; y: number }
    | { modo: "tirador"; id: string; cual: TiradorTrazo }
    | { modo: "dibujo"; desde: Punto }
    | { modo: "rival"; id: string; dx: number; dy: number }
    | { modo: "capa"; cual: CapaMovible; dx: number; dy: number }
    | null
  >(null);

  /* Lo último pintado, para las guías y los imanes sin re-suscribirse. */
  const fichasRef = useRef<FichaPizarra[]>(slide.fichas);
  const trazosRef = useRef<TrazoPizarra[]>(slide.trazos ?? []);

  useEffect(() => {
    fichasRef.current = slide.fichas;
    trazosRef.current = slide.trazos ?? [];
  }, [slide.fichas, slide.trazos]);

  /** Las líneas de alineación que se ven mientras se arrastra una cara. */
  /* La cara sobre la que se va a soltar la que se arrastra: al soltar, se cambian. */
  const [destinoCambio, setDestinoCambio] = useState<string | null>(null);

  const [guias, setGuias] = useState<{ x: number | null; y: number | null }>({
    x: null,
    y: null,
  });

  /** El trazo que se está dibujando, antes de soltar. */
  const [borrador, setBorradorEstado] = useState<TrazoPizarra | null>(null);

  /* Su copia en una ref: al soltar hay que leerlo, y hacerlo dentro de un
     actualizador de estado crearía el trazo dos veces en desarrollo. */
  const borradorRef = useRef<TrazoPizarra | null>(null);

  const setBorrador = useCallback((trazo: TrazoPizarra | null) => {
    borradorRef.current = trazo;
    setBorradorEstado(trazo);
  }, []);

  /**
   * Del puntero a las coordenadas del campo (las de la plantilla, 1920×1080).
   * Primero se deshace la escala del tablero entero y después la del marco
   * del campo, que va encogido y desplazado dentro del lienzo.
   */
  const alLienzo = useCallback(
    (clientX: number, clientY: number): Punto | null => {
      const marco = marcoRef.current;

      if (!marco) return null;

      const caja = marco.getBoundingClientRect();
      const kk = caja.width / TABLERO_W;
      const m = maquetaDe(conPanel, franjaRef.current);

      const cx = (clientX - caja.left) / kk;
      const cy = (clientY - caja.top) / kk;

      return { x: (cx - m.left) / m.k + m.ox, y: (cy - m.top) / m.k + m.oy };
    },
    [conPanel],
  );

  const empieza = useCallback(
    (event: React.PointerEvent, ficha: FichaPizarra) => {
      const p = alLienzo(event.clientX, event.clientY);

      if (!p) return;

      arrastre.current = {
        modo: "ficha",
        id: ficha.id,
        dx: p.x - ficha.x,
        dy: p.y - ficha.y,
        x0: ficha.x,
        y0: ficha.y,
        x: ficha.x,
        y: ficha.y,
      };

      onPasoNuevo?.();
      onSeleccionar(ficha.id);
      onElegirTrazo?.(null);
      onElegirRival?.(null);

      event.preventDefault();
    },
    [alLienzo, onSeleccionar, onElegirTrazo, onElegirRival, onPasoNuevo],
  );

  const tira = useCallback(
    (id: string, cual: TiradorTrazo) => {
      arrastre.current = { modo: "tirador", id, cual };
      onPasoNuevo?.();
    },
    [onPasoNuevo],
  );

  const empiezaRival = useCallback(
    (event: React.PointerEvent, rival: RivalPizarra) => {
      const p = alLienzo(event.clientX, event.clientY);

      if (!p) return;

      arrastre.current = { modo: "rival", id: rival.id, dx: p.x - rival.x, dy: p.y - rival.y };

      onPasoNuevo?.();
      onElegirRival?.(rival.id);
      onSeleccionar(null);
      onElegirTrazo?.(null);

      event.stopPropagation();
      event.preventDefault();
    },
    [alLienzo, onElegirRival, onSeleccionar, onElegirTrazo, onPasoNuevo],
  );

  /* Dibujar: se pulsa en el arranque (se engancha a una cara o a una punta)
     y se suelta en la punta. Con la herramienta de rival, se planta uno. */
  const empiezaDibujo = useCallback(
    (event: React.PointerEvent) => {
      if (herramienta === "mover") return;

      const p = alLienzo(event.clientX, event.clientY);

      if (!p) return;

      if (herramienta === "rival") {
        const rival = nuevoRival({
          x: Math.max(30, Math.min(TABLERO_W - 30, p.x)),
          y: Math.max(CABECERA_H + 40, Math.min(TABLERO_H - 10, p.y)),
        });

        onCrearRival?.(rival);
        event.preventDefault();

        return;
      }

      const desde = arranqueDe(p, fichasRef.current.filter(enElCampo), trazosRef.current);

      arrastre.current = { modo: "dibujo", desde };

      setBorrador(nuevoTrazo(herramienta, fase, desde, desde));

      event.preventDefault();
    },
    [herramienta, fase, alLienzo, setBorrador, onCrearRival],
  );

  useEffect(() => {
    const mueve = (event: PointerEvent) => {
      const activo = arrastre.current;

      if (!activo) return;

      const p = alLienzo(event.clientX, event.clientY);

      if (!p) return;

      if (activo.modo === "dibujo") {
        const actual = borradorRef.current;

        /* La punta, dentro del césped: sobre la cabecera no se lee. */
        if (actual) {
          setBorrador({
            ...actual,
            x2: Math.round(Math.max(8, Math.min(TABLERO_W - 8, p.x))),
            y2: Math.round(Math.max(CABECERA_H + 14, Math.min(TABLERO_H - 8, p.y))),
          });
        }

        return;
      }

      if (activo.modo === "capa") {
        onMoverCapa?.(
          activo.cual,
          Math.round(Math.max(0, Math.min(TABLERO_W, p.x - activo.dx))),
          Math.round(Math.max(CABECERA_H, Math.min(TABLERO_H, p.y - activo.dy))),
        );

        return;
      }

      if (activo.modo === "rival") {
        onMoverRival?.(
          activo.id,
          Math.round(Math.max(30, Math.min(TABLERO_W - 30, p.x - activo.dx))),
          Math.round(Math.max(CABECERA_H + 40, Math.min(TABLERO_H - 10, p.y - activo.dy))),
        );

        return;
      }

      if (activo.modo === "tirador") {
        const x = Math.round(Math.max(0, Math.min(TABLERO_W, p.x)));
        const y = Math.round(Math.max(CABECERA_H + 14, Math.min(TABLERO_H - 8, p.y)));

        onCambiarTrazo?.(
          activo.id,
          activo.cual === "inicio"
            ? { x1: x, y1: y }
            : activo.cual === "fin"
              ? { x2: x, y2: y }
              : { cx: x, cy: y },
        );

        return;
      }

      /* Dentro del lienzo: una ficha fuera no se ve y no se puede recuperar. */
      let x = Math.max(40, Math.min(TABLERO_W - 40, p.x - activo.dx));
      let y = Math.max(CABECERA_H + FOTO_H, Math.min(TABLERO_H - 10, p.y - activo.dy));

      /*
      | Imán de alineación: a menos de 10 px de la columna o de la fila de otra
      | cara, se pega a ella. Una barrera o una línea de marcas se ve torcida
      | en el proyector por tres píxeles. Con Alt pulsado no hay imán.
      */
      let guiaX: number | null = null;
      let guiaY: number | null = null;

      if (!event.altKey) {
        let mejorX = 10;
        let mejorY = 10;

        for (const otra of fichasRef.current) {
          if (otra.id === activo.id || !enElCampo(otra)) continue;

          if (Math.abs(otra.x - x) < mejorX) {
            mejorX = Math.abs(otra.x - x);
            guiaX = otra.x;
          }

          if (Math.abs(otra.y - y) < mejorY) {
            mejorY = Math.abs(otra.y - y);
            guiaY = otra.y;
          }
        }

        if (guiaX != null) x = guiaX;
        if (guiaY != null) y = guiaY;
      }

      setGuias((actual) =>
        actual.x === guiaX && actual.y === guiaY ? actual : { x: guiaX, y: guiaY },
      );

      activo.x = Math.round(x);
      activo.y = Math.round(y);

      const debajo = onSoltarSobre ? fichaDebajo(fichasRef.current, activo.id, activo) : null;

      setDestinoCambio((actual) => (actual === (debajo?.id ?? null) ? actual : (debajo?.id ?? null)));

      onMover(activo.id, activo.x, activo.y);
    };

    const suelta = () => {
      const activo = arrastre.current;

      arrastre.current = null;

      setGuias((actual) => (actual.x == null && actual.y == null ? actual : { x: null, y: null }));
      setDestinoCambio(null);

      /*
      | Soltar una cara encima de otra las cambia (12/11/2026): el que se
      | arrastra ocupa el sitio del otro —su puesto y sus carreras— y el otro
      | vuelve al sitio de donde salió el primero, con las suyas.
      */
      if (activo?.modo === "ficha" && onSoltarSobre) {
        const debajo = fichaDebajo(fichasRef.current, activo.id, activo);

        if (debajo) onSoltarSobre(activo.id, debajo.id, { x: activo.x0, y: activo.y0 });

        return;
      }

      if (activo?.modo !== "dibujo") return;

      const hecho = borradorRef.current;

      setBorrador(null);

      /* Por debajo del mínimo ha sido un clic, no una flecha. */
      if (hecho && distancia({ x: hecho.x1, y: hecho.y1 }, { x: hecho.x2, y: hecho.y2 }) >= TRAZO_MINIMO) {
        onCrearTrazo?.(hecho);
      }
    };

    window.addEventListener("pointermove", mueve);
    window.addEventListener("pointerup", suelta);
    window.addEventListener("pointercancel", suelta);

    return () => {
      window.removeEventListener("pointermove", mueve);
      window.removeEventListener("pointerup", suelta);
      window.removeEventListener("pointercancel", suelta);
    };
  }, [onMover, onCambiarTrazo, onCrearTrazo, onMoverRival, onMoverCapa, onSoltarSobre, alLienzo, setBorrador]);

  /* Las capas de ayuda (30/12/2026): se arrastran sólo editando, con «Mover». */
  const capasEditables = Boolean(onMoverCapa) && !soloVer && tiempo == null && hastaFase == null && !destacado && herramienta === "mover";
  const empiezaCapa = (event: React.PointerEvent, cual: CapaMovible, desde: Punto) => {
    if (!capasEditables) return;

    const p = alLienzo(event.clientX, event.clientY);

    if (!p) return;

    arrastre.current = { modo: "capa", cual, dx: p.x - desde.x, dy: p.y - desde.y };
    onPasoNuevo?.();
    onSeleccionar(null);
    onElegirTrazo?.(null);
    onElegirRival?.(null);
    event.stopPropagation();
    event.preventDefault();
  };

  const puestos = puestosDe(slide);

  /* Las siglas que se ven en el campo (las de los puestos con alguien), con lo que significan. */
  const conGente = new Set(slide.fichas.map((ficha) => ficha.puesto).filter(Boolean) as string[]);
  const leyenda = leyendaSiglas(puestos.filter((puesto) => conGente.has(puesto.key)));
  /* Lo que es cada puesto, por su propio rótulo (no por la sigla: «E» puede ser «Ejecutor» o «Equilibra»). Si repite la sigla o el grupo, nada. */
  const significadoPuesto = (puesto: { key?: string; label?: string; sigla?: string; code: string }, grupo: string) => {
    /* 12/11/2026: la expresión había perdido sus barras («/s*·s*d+$/») y no quitaba nada. */
    const base = String(puesto.label ?? "").replace(/\s*·\s*\d+$/, "").trim();
    /* «Marca 3» no dice a quién (jueces): con el dorsal de «Quién marca a quién», «Marca al 8». */
    const dorsal = puesto.key ? slide.marcas?.[puesto.key]?.trim() : "";
    const suyo = dorsal ? atacantes?.find((a) => a.dorsal === dorsal) : undefined;
    const label = dorsal && /^marca\b/i.test(base) ? (suyo ? `Al ${dorsal} ${suyo.nombre}${suyo.altura ? ` · ${suyo.altura}` : ""}` : `Marca al ${dorsal}`) : base;
    const plano = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

    return !label || plano(label) === plano(grupo) || plano(label) === plano(siglaDe(puesto)) ? "" : label;
  };

  const todos = slide.trazos ?? [];

  const trazos =
    hastaFase == null ? todos : todos.filter((trazo) => trazo.fase <= hastaFase);

  const totalFases = fasesDe(todos);

  /*
  | Durante la reproducción cada cara está donde la lleva su carrera; parada,
  | en su sitio. Lo que se mueve es sólo lo pintado: el documento no cambia.
  */
  /*
  | En la hoja de la fase n (PDF y PPT «por fases»), las caras ya han hecho las
  | fases anteriores: están donde arranca la n, y lo recorrido va difuminado
  | (12/11/2026). Antes seguían en la salida con todas las flechas encima.
  */
  const tiempoCaras = tiempo ?? (hastaFase != null && hastaFase > 1 ? hastaFase - 1 : null);

  const enCampo = slide.fichas.filter(enElCampo).map((ficha) => {
    if (tiempoCaras == null) return ficha;

    const { x, y } = posicionEn(ficha, trazos, tiempoCaras);

    return x === ficha.x && y === ficha.y ? ficha : { ...ficha, x, y };
  });

  const balon = balonEn(trazos, tiempo);

  /* El punto de saque del saque de banda, al enseñar y sin balón dibujado. */
  const saque = soloVer ? saqueDeLaLamina(slide) : null;

  /* Al enseñar, las caras que se pisan se abren hacia los lados (todas a su tamaño). */
  const conChapas = soloVer
    ? enCampo.map((ficha) => {
        const player = players.get(ficha.playerId);
        const puesto = puestoDe(slide, ficha.puesto);

        /* Con el dorsal de su marca dentro («M3 →9»), la chapa es más ancha. */
        const marca = ficha.puesto ? slide.marcas?.[ficha.puesto] : undefined;
        const sigla = puesto ? siglaDe(puesto) : String(player?.dorsal ?? "");

        return {
          ...ficha,
          chapa: anchoChapa(player?.apodo ?? player?.nombre ?? "", marca ? `${sigla} →${marca}` : sigla),
        };
      })
    : null;


  /*
  | 07/11/2026 (jueces, exportables): al enseñar, la lámina lleva también al
  | rival que no se ha dibujado —un atacante por marcador en las defensivas y
  | su portero en las ofensivas— y a nuestro portero bajo palos en las
  | defensivas. Ver `lib/abp/rivales-implicitos.ts`.
  */
  /*
  | Dorsal y apellido de cada rival (12/11/2026, jueces: en el córner
  | ofensivo salían con un icono genérico aunque la leyenda decía «rival y su
  | dorsal»). Al enseñar, el que no lo trae toma uno de su once probable —el
  | mismo que usa «Quién marca a quién»—, del más fuerte por arriba al menos y
  | sin repetir los que ya hay en la lámina; y todos llevan el apellido debajo
  | si se sabe. El sacador del saque de banda no se adivina: se queda sin él.
  | Sin once del rival, nada cambia.
  */
  const suOnce = soloVer ? (atacantes ?? []) : [];
  const rivalesVistos = rivalesConDorsal(soloVer ? rivalesDeLaLamina(slide) : (slide.rivales ?? []), suOnce);
  const nombreDeRival = (uno: RivalPizarra) => nombreDeRivalEn(uno, suOnce);
  const porteroPropio =
    soloVer && !slide.fichas.some((ficha) => esPortero(players.get(ficha.playerId))) ? porteroPropioDeLaLamina(slide) : null;
  const elPortero = portero ? players.get(portero) : undefined;
  const nombrePortero = elPortero?.foto ? nombrePorteroEnChapa(elPortero.apodo || elPortero.nombre || "") : "";

  /*
  | Todo lo que se coloca al enseñar, de una vez y sin tapar ningún nombre
  | (12/11/2026, tercera ronda): nuestras caras sin pisarse ni pisar el
  | nombre de nuestro portero, los rivales con su apellido donde no tapen ni
  | les tapen, y la letra de cada consigna junto a quien nombra. Ver
  | `lib/abp/coloca-lamina.ts`; el arnés de los exportables usa lo mismo.
  |
  | Las caras van al mismo tamaño en todas las láminas (12/11/2026): lo que se
  | acerca es el campo, no ellas (`escalaDeCaras`). La escala depende del
  | encuadre y el encuadre de dónde acaban los rivales apartados: se coloca
  | con el encuadre de la jugada y, si al apartarlos cambia, otra vez.
  */
  const coloca = (escala: number) =>
    soloVer && conChapas
      ? colocaLamina({
          fichas: conChapas,
          rivales: rivalesVistos.map((uno) => ({ ...uno, chapa: anchoNombreRival(nombreDeRival(uno)) })),
          portero: porteroPropio
            ? { ...porteroPropio, nombre: 0, ...(elPortero?.foto ? { chapa: anchoChapa(nombrePortero, "POR") } : {}) }
            : null,
          letras: letrasEnCampo,
          escala,
        })
      : null;
  const encuadra = (apartadosAhora: ReturnType<typeof coloca>) =>
    maquetaDe(conPanel, franja, soloVer ? cajaDeJugada(slide, apartadosAhora ? [...apartadosAhora.apartados.values()] : []) : null);

  let escalaCaras = escalaDeCaras(encuadra(null).k);
  let colocada = coloca(escalaCaras);
  /* El encuadre cuenta también a los rivales que se han apartado un paso por delante de la fila. */
  let maqueta = encuadra(colocada);

  if (colocada && Math.abs(escalaDeCaras(maqueta.k) - escalaCaras) > 0.005 * escalaCaras) {
    escalaCaras = escalaDeCaras(maqueta.k);
    colocada = coloca(escalaCaras);
    maqueta = encuadra(colocada);
  }

  /* Lo que se pinta va exactamente a `CARA_EN_LAMINA` (lo colocado, con la escala de la última pasada: difiere menos de un 0,5 %). */
  /*
  | 17/11/2026 (jueces, ronda 20): en la pizarra viva las fichas se veían
  | diminutas y el dorsal no se leía: un 20 % más grandes al editar. Lo
  | exportado y el proyector (soloVer) siguen con la medida de la lámina,
  | que es la que coloca `colocaLamina`.
  */
  const escalaPintada = escalaDeCaras(maqueta.k) * (soloVer ? 1 : 1.2);

  const separadas = colocada?.separadas ?? null;
  const apartados = colocada?.apartados ?? null;

  /*
  | En qué momento de la jugada se está, fijo en la cabecera: en el proyector
  | la sala no sabía si veía la colocación o el movimiento, porque la fase
  | sólo salía en los mandos, que se apagan.
  */
  const etiquetaFase =
    totalFases === 0
      ? null
      : hastaFase != null
        ? hastaFase <= 0
          ? "Salida"
          : `Fase ${Math.min(hastaFase, totalFases)} de ${totalFases}`
        : tiempo != null
          ? tiempo <= 1e-6
            ? "Salida"
            : `Fase ${Math.min(totalFases, Math.ceil(tiempo - 1e-6))} de ${totalFases}`
          : null;

  /* El panel, más apretado si la diapositiva trae muchos puestos. */
  const filasPanel = puestos.length + grupos.length;
  const panelDenso = filasPanel > 17;

  /* Alto que le queda al panel entre la cabecera y la franja de consignas. */
  const altoPanel =
    (conNotas ? TABLERO_H - franja - AIRE / 2 : TABLERO_H - AIRE) - maqueta.top;

  useEffect(() => {
    const el = panelRef.current;

    if (!el) return;

    /*
    | 34 = relleno vertical (32) y borde (2) de la caja. La leyenda de siglas
    | va debajo sólo si cabe entera sin encoger el panel: es una ayuda, no
    | puede quitarle letra a los nombres.
    */
    const medir = () => {
      const libre = altoPanel - 34;
      const ajuste = Math.min(1, Math.max(0.55, libre / el.offsetHeight));
      const leyenda = leyendaRef.current?.offsetHeight ?? 0;

      /*
      | En lo exportado (PDF, PowerPoint, PDF por jugador) cada fila del panel
      | lleva lo que quiere decir su sigla (segunda ronda de jueces: las
      | ofensivas iban con BZ, BC, RL sin explicar).
      */
      /* En lo exportado cada fila ya dice su sigla: la leyenda de abajo sobra. */
      if (soloVer) {
        setAjustePanel(ajuste);
        setCabeLeyenda(false);

        return;
      }

      setAjustePanel(ajuste);
      setCabeLeyenda(ajuste >= 1 && leyenda > 0 && el.offsetHeight + 14 + leyenda <= libre);
    };

    medir();

    const observer = new ResizeObserver(medir);

    observer.observe(el);

    if (leyendaRef.current) observer.observe(leyendaRef.current);

    return () => observer.disconnect();
  }, [altoPanel, conPanel, leyenda.length, soloVer]);

  useEffect(() => {
    const caja = notasRef.current;
    const dentro = notasDentroRef.current;

    if (!caja || !dentro) return;

    /*
    | 27/11/2026 (jueces, ronda 11): la última consigna salía cortada («…junto
    | con pol»). Se medía sólo el bloque de las líneas, sin la chapa de origen
    | («Copiado de…») que va encima dentro de la misma caja: ese alto no se
    | contaba y lo de abajo quedaba fuera. Ahora cuenta desde el borde de la
    | caja, y se vuelve a medir cuando cambia el alto (la letra que llega tarde).
    */
    const encima = Math.max(0, dentro.offsetTop - caja.offsetTop);
    const libre = caja.clientHeight - encima;
    const sobra = dentro.offsetHeight > libre + 1;

    if (sobra && paso < PASOS_LETRA_NOTAS.length - 1) {
      setPasoNotas({ clave: claveNotas, paso: paso + 1, encoge: 1 });
    } else if (sobra && encogeNotas === 1) {
      /* Ni a la letra más pequeña: la columna entera se encoge hasta caber. */
      setPasoNotas({ clave: claveNotas, paso, encoge: Math.max(0.3, libre / dentro.offsetHeight) });
    }
  }, [paso, encogeNotas, claveNotas, conNotas, testigoNotas]);

  /* El alto de las consignas cambia sin cambiar el texto (la fuente que llega tarde): se vuelve a medir. */
  useEffect(() => {
    const dentro = notasDentroRef.current;
    if (!dentro || typeof ResizeObserver === "undefined") return;
    let alto = dentro.offsetHeight;
    const observer = new ResizeObserver(() => {
      if (dentro.offsetHeight !== alto) {
        alto = dentro.offsetHeight;
        setTestigoNotas((n) => n + 1);
      }
    });
    observer.observe(dentro);
    return () => observer.disconnect();
  }, [conNotas]);

  useEffect(() => {
    const el = tituloRef.current;

    if (!el) return;

    /* El título no se corta nunca: baja de letra hasta caber, hasta el 70 %. */
    const sobra = [...el.children].some((hijo) => (hijo as HTMLElement).scrollWidth > el.clientWidth + 1);

    if (sobra && factorTitulo > 0.7) {
      setPasoTitulo({ clave: claveTitulo, factor: Math.max(0.7, Math.round((factorTitulo - 0.05) * 100) / 100) });
    }
  }, [factorTitulo, claveTitulo]);

  const editaTrazos = !soloVer && tiempo == null;

  const elegido = editaTrazos
    ? (trazos.find((trazo) => trazo.id === trazoElegido) ?? null)
    : null;

  const ocupados = new Set(
    slide.fichas.map((ficha) => ficha.puesto).filter(Boolean) as string[],
  );

  const cubiertos = puestos.filter((puesto) => ocupados.has(puesto.key)).length;

  const adornos = adornosDe(slide);

  const codeDe = (ficha: FichaPizarra) => {
    const puesto = puestoDe(slide, ficha.puesto);

    if (puesto) return siglaDe(puesto);

    return players.get(ficha.playerId)?.dorsal
      ? String(players.get(ficha.playerId)?.dorsal)
      : "·";
  };

  /* La casilla del dorsal del rival la pide la plantilla, por grupos. */
  const dorsalDe = (ficha: FichaPizarra) => {
    const puesto = puestoDe(slide, ficha.puesto);

    /* 10/11/2026 (jueces): en lo que se proyecta y se exporta, tampoco la casilla «Nº» en blanco: es un hueco a la vista. */
    if ((sinCasillasVacias || soloVer) && !(ficha.puesto && slide.marcas?.[ficha.puesto])) return false;

    return puesto ? pideDorsal(slide, puesto) : false;
  };

  return (
    <div ref={marcoRef} className="w-full min-w-0 max-w-full" style={{ height: TABLERO_H * escala }}>
      <div
        data-abp-tablero
        /* 20/11/2026 (jueces, ronda 5): `siempre-oscuro` porque en modo día la
           regla del oro en línea pasaba «Asignaciones» al oro de tinta sobre el
           azul noche (2,41). La lámina es azul noche en los dos temas. */
        className="siempre-oscuro relative overflow-hidden"
        style={{
          width: TABLERO_W,
          height: TABLERO_H,
          transform: `scale(${escala})`,
          transformOrigin: "top left",
          backgroundColor: COLORES.tinta,
        }}
        /* Pinchar en el césped suelta lo elegido. */
        onPointerDown={(event) => {
          if (soloVer || herramienta !== "mover") return;

          const blanco = event.target as Element;

          if (blanco.closest("[data-ficha],[data-trazo],[data-rival],button")) return;

          onSeleccionar(null);
          onElegirTrazo?.(null);
          onElegirRival?.(null);
        }}
      >
        {/* ----------------------- PRINCIPIOS ---------------------- */}

        {principios && (() => {
          /* «Rótulo: explicación» → rótulo en negrita; sin «:», todo es el principio. */
          const lista = slide.notas
            .map((nota, indice) => ({ nota: nota.trim(), indice }))
            .filter(({ nota }) => nota)
            .map(({ nota, indice }) => {
              const dos = nota.indexOf(":");
              const conRotulo = dos > 0 && dos <= 48;
              const texto = conRotulo ? nota.slice(dos + 1).trim() : nota;
              return { indice, rotulo: conRotulo ? nota.slice(0, dos).trim() : "", texto: texto.charAt(0).toLocaleUpperCase("es-ES") + texto.slice(1) };
            });
          const arriba = CABECERA_H + 5 + 28;
          const alto = TABLERO_H - arriba - 28;
          const columnas = lista.length <= 4 ? 1 : 2;
          const filas = Math.max(1, Math.ceil(lista.length / columnas));
          const hueco = 18;
          const altoTarjeta = (alto - hueco * (filas - 1)) / filas;
          const letra = Math.max(18, Math.min(columnas === 1 ? 38 : 32, altoTarjeta * 0.19));
          return (
            <>
              {/* El campo, apagado detrás: es la misma lámina, sin jugada. */}
              {VISTAS.ancho.capas.map((capa) => (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img key={capa.src} src={capa.src} alt="" draggable={false} className="pointer-events-none absolute object-fill" style={{ left: capa.x, top: capa.y, width: capa.w, height: capa.h, opacity: 0.22 }} />
              ))}
              <div className="pointer-events-none absolute inset-0" style={{ background: `linear-gradient(180deg, ${COLORES.tinta}CC 0%, ${COLORES.tinta}99 50%, ${COLORES.tinta}E6 100%)` }} />
              <div
                data-principios
                className="absolute grid"
                style={{
                  left: 48,
                  top: arriba,
                  width: TABLERO_W - 96,
                  height: alto,
                  gap: hueco,
                  gridTemplateColumns: `repeat(${columnas}, minmax(0, 1fr))`,
                  gridTemplateRows: `repeat(${filas}, minmax(0, 1fr))`,
                  gridAutoFlow: "column",
                }}
              >
                {lista.length === 0 && (
                  <p className="self-center text-center text-[28px] font-semibold text-white/60" style={{ gridColumn: "1 / -1" }}>
                    Escribe los principios en «Consignas» (uno por línea; «Rótulo: explicación»).
                  </p>
                )}
                {lista.map((item, n) => (
                  <div
                    key={item.indice}
                    className="flex min-h-0 items-center gap-5 overflow-hidden rounded-2xl px-6"
                    style={{
                      backgroundColor: COLORES.papel,
                      borderLeft: `8px solid ${COLORES.oro}`,
                      boxShadow: "0 0 0 1px rgba(200,169,107,.45), 0 18px 44px rgba(0,0,0,.45)",
                    }}
                  >
                    <span
                      className="flex shrink-0 items-center justify-center rounded-xl font-bold tabular-nums"
                      style={{ width: letra * 2, height: letra * 2, fontSize: letra * 1.15, backgroundColor: COLORES.navy, color: COLORES.oroClaro, fontFamily: "var(--fuente-pizarra, inherit)" }}
                    >
                      {n + 1}
                    </span>
                    <div className="min-w-0 flex-1 font-semibold leading-[1.22]" style={{ color: COLORES.navy, fontSize: letra }}>
                      {editaTextos ? (
                        <TextoEnSitio
                          {...enSitio(`nota:${item.indice}`, slide.notas[item.indice] ?? "", (texto) => ({ tipo: "nota", indice: item.indice, texto }), "Doble clic para reescribirlo («Rótulo: explicación»). Vacío, se quita")}
                          multilinea
                          bloque
                        >
                          <PrincipioTexto rotulo={item.rotulo} texto={item.texto} letra={letra} />
                        </TextoEnSitio>
                      ) : (
                        <PrincipioTexto rotulo={item.rotulo} texto={item.texto} letra={letra} />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          );
        })()}

        {/* ------------------------- CAMPO ------------------------- */}

        <div
          className="absolute overflow-hidden"
          style={{
            display: principios ? "none" : undefined,
            left: maqueta.left,
            top: maqueta.top,
            width: maqueta.w,
            height: maqueta.h,
            borderRadius: 14,
            boxShadow: "0 0 0 1px rgba(200,169,107,.28), 0 18px 40px rgba(0,0,0,.5)",
          }}
        >
        <div
          className="absolute left-0 top-0"
          style={{
            width: TABLERO_W,
            height: TABLERO_H,
            transform: `scale(${maqueta.k}) translate(${-maqueta.ox}px, ${-maqueta.oy}px)`,
            transformOrigin: "top left",
          }}
        >

        {/* Una capa por foto, en su rectángulo del pptx. */}
        {VISTAS[slide.vista].capas.map((capa) => {
          /* El difuminado del borde derecho, si la capa lo pide. */
          const mascara = capa.fundido
            ? `linear-gradient(90deg, #000 0, #000 ${capa.w - capa.fundido}px, transparent ${capa.w}px)`
            : undefined;

          return (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              key={capa.src}
              src={capa.src}
              alt=""
              draggable={false}
              className="absolute object-fill"
              style={{
                left: capa.x,
                top: capa.y,
                width: capa.w,
                height: capa.h,
                maskImage: mascara,
                WebkitMaskImage: mascara,
              }}
            />
          );
        })}

        {/* El velo de la vista: apaga la banda que no es campo. */}
        {VISTAS[slide.vista].velo && (
          <div
            className="pointer-events-none absolute inset-0"
            style={{ background: VISTAS[slide.vista].velo }}
          />
        )}

        {/*
        | Dos velos sobre el césped. El vertical es el de siempre: sin él las
        | chapas claras no se leen. El viñeteado es lo que hace que la mirada
        | caiga en el área en lugar de en las esquinas, que es de lo que va la
        | diapositiva.
        */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(15,32,54,.46) 0%, rgba(15,32,54,.06) 36%, rgba(15,32,54,.34) 100%)",
          }}
        />

        {/* La viñeta oscura comía el tercio derecho del campo en lo exportado (10/11/2026, jueces): sólo en la pantalla. */}
        {!soloVer && (
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(118% 84% at 42% 36%, rgba(15,32,54,0) 40%, rgba(15,32,54,.32) 76%, rgba(15,32,54,.62) 100%)",
            }}
          />
        )}

        {/* --------------- LO QUE DIBUJA LA PLANTILLA --------------- */}

        {/*
        | La flecha de la contra mide 1040 × 380 en el lienzo de la plantilla. Al
        | enseñar, el marco se acerca a la jugada y puede dejarla a medias: sólo
        | se veía «OS EL CÓRNER» pegado al borde y media flecha. Si no cabe
        | entera en lo que se ve, no se pinta.
        */}
        {adornos
          .map((adorno, indice) => ({ adorno, indice }))
          .filter(
            ({ adorno }) =>
              adorno.tipo !== "transicion" ||
              (maqueta.ox <= 96 &&
                maqueta.oy + maqueta.h / maqueta.k >= 1080 &&
                maqueta.ox + maqueta.w / maqueta.k >= 1136),
          )
          .map(({ adorno, indice }) => (
            <Adorno
              key={`${adorno.tipo}-${indice}`}
              adorno={adorno}
              rotulo={
                editaTextos ? (
                  <TextoEnSitio
                    {...enSitio(`adorno:${indice}:label`, adorno.label, (texto) => ({ tipo: "adorno", indice, campo: "label", texto }), "Doble clic para cambiar el rótulo")}
                  >
                    {adorno.label}
                  </TextoEnSitio>
                ) : undefined
              }
              remateNodo={
                editaTextos && adorno.tipo === "transicion" ? (
                  <TextoEnSitio
                    {...enSitio(`adorno:${indice}:remate`, adorno.remate, (texto) => ({ tipo: "adorno", indice, campo: "remate", texto }), "Doble clic para cambiar el rótulo")}
                  >
                    {adorno.remate}
                  </TextoEnSitio>
                ) : undefined
              }
            />
          ))}

        {/* ----------------- CARRERAS, BALÓN, BLOQUEOS ----------------- */}


        <CapaTrazos
          trazos={borrador ? [...trazos, borrador] : trazos}
          tiempo={tiempo}
          hastaFase={hastaFase}
          elegido={elegido?.id ?? null}
          editable={editaTrazos && herramienta === "mover"}
          onElegir={(id) => {
            onElegirTrazo?.(id);
            onSeleccionar(null);
            onElegirRival?.(null);
          }}
        />

        {/* ------------------ HUECOS Y FICHAS ---------------------- */}

        {puestos
          .filter((puesto) => !soloVer && puesto.x != null && !ocupados.has(puesto.key))
          .map((puesto) => (
            <Hueco
              key={puesto.key}
              x={puesto.x as number}
              y={puesto.y as number}
              code={siglaDe(puesto)}
              label={puesto.label}
              inerte={herramienta !== "mover"}
              onClick={() => onPulsarPuesto(puesto.key)}
            />
          ))}

        {enCampo.map((ficha) => {
          const separada = separadas?.get(ficha.id);

          return (
          <Ficha
            key={ficha.id}
            ficha={separada && separada.x !== ficha.x ? { ...ficha, x: separada.x } : ficha}
            player={players.get(ficha.playerId)}
            code={codeDe(ficha)}
            codigo={
              editaTextos && ficha.puesto && puestoDe(slide, ficha.puesto) ? (
                <TextoEnSitio
                  {...enSitio(
                    `chapa:${ficha.puesto}`,
                    codeDe(ficha),
                    (texto) => ({ tipo: "sigla", key: ficha.puesto as string, texto }),
                    `Doble clic para cambiar la sigla (hasta ${SIGLA_MAX} letras)`,
                  )}
                  sigla
                  dobleEnTactil
                >
                  {codeDe(ficha)}
                </TextoEnSitio>
              ) : undefined
            }
            dorsal={dorsalDe(ficha)}
            marca={ficha.puesto ? slide.marcas?.[ficha.puesto] : undefined}
            escala={escalaPintada}
            seleccionada={!soloVer && seleccion === ficha.id}
            foco={destacado ? (ficha.playerId === destacado ? "si" : "no") : undefined}
            soloVer={soloVer || tiempo != null}
            onPointerDown={(event) => empieza(event, ficha)}
            onQuitar={() => onQuitar(ficha.id)}
            onDobleClic={
              editaTextos && ficha.puesto && puestoDe(slide, ficha.puesto)
                ? () => setEnEdicion({ id: `chapa:${ficha.puesto}`, slide: slide.id })
                : undefined
            }
          />
          );
        })}

        {/* Zona del portero (30/12/2026): ayuda visual; en rojo si el balón cae dentro. */}
        {slide.zonaPortero?.activa && !destacado && (
          <CapaZonaPortero
            zona={slide.zonaPortero}
            tocada={balonesEnZonaPortero(slide).length > 0}
            editable={capasEditables}
            onPointerDown={(event) => empiezaCapa(event, "portero", { x: slide.zonaPortero!.x, y: slide.zonaPortero!.y })}
            onTirador={(event) =>
              empiezaCapa(event, "tam-portero", { x: slide.zonaPortero!.x + slide.zonaPortero!.w / 2, y: slide.zonaPortero!.y + slide.zonaPortero!.h / 2 })
            }
          />
        )}

        {/* Segunda jugada del córner (30/12/2026): las zonas del rechace con su jugador. */}
        {admiteSegunda(slide.plantilla) &&
          slide.segunda?.activa &&
          asignadosSegunda(slide)
            .filter((zona) => !destacado || zona.playerId === destacado)
            .map((zona) => {
              const sitio = sitioDeZona(slide, zona.key);
              const jugador = zona.playerId ? players.get(zona.playerId) : undefined;

              return (
                <CapaZonaSegunda
                  key={`segunda-${zona.key}`}
                  x={sitio.x}
                  y={sitio.y}
                  rotulo={zona.corto}
                  nombre={jugador ? jugador.apodo || jugador.nombre.split(/\s+/)[0] || "" : ""}
                  foco={Boolean(destacado)}
                  editable={capasEditables}
                  onPointerDown={(event) => empiezaCapa(event, zona.key, sitio)}
                />
              );
            })}

        {/* Campograma de caídas del coding del rival (28/10/2026): bolas con su cuenta. */}
        {(slide.caidas ?? []).map((caida, i) => {
          const r = caida.libre ? 70 + caida.n * 8 : Math.min(62, 26 + Math.sqrt(caida.n) * 14);

          return (
            <div
              key={`caida${i}`}
              className="pointer-events-none absolute flex items-center justify-center rounded-full"
              style={{
                left: caida.x - r,
                top: caida.y - r,
                width: r * 2,
                height: r * 2,
                zIndex: 900,
                background: caida.libre ? "rgba(255,77,77,.22)" : caida.color,
                border: caida.libre ? "4px dashed #FF4D4D" : "3px solid #0B0F14",
                boxShadow: caida.libre ? "none" : "0 6px 18px rgba(0,0,0,.45)",
                color: caida.libre ? "#FFB3B3" : "#0B0F14",
                fontWeight: 900,
                fontSize: caida.libre ? 26 : Math.max(26, r * 0.9),
                fontFamily: "var(--font-barlow, 'Barlow Condensed'), sans-serif",
                textAlign: "center",
                lineHeight: 1,
              }}
            >
              {caida.libre ? (
                <span style={{ position: "absolute", bottom: "100%", marginBottom: 8, whiteSpace: "nowrap", background: "#FF4D4D", color: "#FFFFFF", borderRadius: 8, padding: "2px 10px", fontSize: 26 }}>
                  SIN NADIE · {caida.n}
                </span>
              ) : (
                caida.n
              )}
            </div>
          );
        })}

        {rivalesVistos.map((rival) => (
          <ChapaRival
            key={rival.id}
            rival={apartados?.has(rival.id) ? { ...rival, x: apartados.get(rival.id)!.x, y: apartados.get(rival.id)!.y } : rival}
            debajo={apartados?.get(rival.id)?.debajo ?? false}
            nombre={nombreDeRival(rival)}
            nombreArriba={apartados?.get(rival.id)?.nombreArriba ?? false}
            escala={escalaPintada}
            elegido={!soloVer && rivalElegido === rival.id}
            editable={!esImplicito(rival) && editaTrazos && herramienta === "mover"}
            onPointerDown={(event) => empiezaRival(event, rival)}
          />
        ))}

        {porteroPropio && (
          <ChapaPorteroPropio x={porteroPropio.x} y={porteroPropio.y} player={elPortero} escala={escalaPintada} />
        )}

        {/* La letra de cada consigna junto a quien nombra —una figura o su grupo— (sólo al enseñar). */}
        {colocada?.letras.map((una) => (
              <span
                key={`letra-${una.id}`}
                data-letra-consigna
                className="pointer-events-none absolute flex items-center justify-center rounded-md font-bold"
                style={{
                  left: una.left,
                  top: una.top,
                  /* Mide `w × h` ya a escala de las caras: se pinta a su tamaño y se escala desde la esquina. */
                  width: una.w / escalaCaras,
                  whiteSpace: "nowrap",
                  height: una.h / escalaCaras,
                  transform: Math.abs(escalaPintada - 1) > 0.001 ? `scale(${escalaPintada.toFixed(4)})` : undefined,
                  transformOrigin: "0 0",
                  padding: "0 4px",
                  fontSize: 22,
                  backgroundColor: COLORES.navy,
                  color: COLORES.oroClaro,
                  boxShadow: "0 0 0 2px #FFFFFF, 0 4px 10px rgba(0,0,0,.45)",
                  zIndex: 2_900_000,
                  fontFamily: "var(--fuente-pizarra, inherit)",
                }}
              >
                {una.texto}
              </span>
        ))}

        {balon && <BalonEnJuego x={balon.x} y={balon.y} />}
        {!balon && saque && <BalonEnJuego x={saque.balon.x} y={saque.balon.y} />}

        {/* La cara con la que se va a cambiar la que se arrastra. */}
        {destinoCambio &&
          (() => {
            const otra = slide.fichas.find((ficha) => ficha.id === destinoCambio);

            if (!otra) return null;

            return (
              <div
                data-export-hide
                className="pointer-events-none absolute flex items-end justify-center"
                style={{
                  left: otra.x - 70,
                  top: otra.y - 150,
                  width: 140,
                  height: 170,
                  zIndex: 2_940_000,
                  border: `4px dashed ${COLORES.oroClaro}`,
                  borderRadius: 24,
                }}
              >
                <span
                  className="mb-[-18px] rounded-md px-2 py-0.5 text-[18px] font-bold uppercase"
                  style={{ background: COLORES.noche, color: COLORES.oroClaro, border: `2px solid ${COLORES.oroClaro}` }}
                >
                  Soltar para cambiar
                </span>
              </div>
            );
          })()}

        {/* Las guías del imán, mientras se arrastra: no se exportan. */}
        {guias.x != null && (
          <div
            data-export-hide
            className="pointer-events-none absolute top-0"
            style={{
              left: guias.x - 1,
              width: 2,
              height: TABLERO_H,
              zIndex: 2_950_000,
              backgroundImage: `repeating-linear-gradient(180deg, ${COLORES.oroClaro} 0 10px, transparent 10px 18px)`,
            }}
          />
        )}

        {guias.y != null && (
          <div
            data-export-hide
            className="pointer-events-none absolute left-0"
            style={{
              top: guias.y - 1,
              height: 2,
              width: TABLERO_W,
              zIndex: 2_950_000,
              backgroundImage: `repeating-linear-gradient(90deg, ${COLORES.oroClaro} 0 10px, transparent 10px 18px)`,
            }}
          />
        )}

        {/*
        | La lona de dibujo: con una herramienta de trazo en la mano, todo el
        | lienzo es para dibujar. Se pulsa en el arranque —si cae cerca de una
        | cara, la carrera sale de sus pies— y se suelta en la punta.
        */}
        {editaTrazos && herramienta !== "mover" && (
          <div
            data-export-hide
            className="absolute inset-0"
            style={{ zIndex: 2_800_000, cursor: "crosshair", touchAction: "none" }}
            onPointerDown={empiezaDibujo}
          />
        )}

        {/* También con la herramienta en la mano: recién dibujada, lo normal
            es curvarla al momento sin cambiar de herramienta. */}
        {elegido && (
          <MandosTrazo
            trazo={elegido}
            onTirar={(cual) => tira(elegido.id, cual)}
            onEnderezar={() => onCambiarTrazo?.(elegido.id, { cx: undefined, cy: undefined })}
          />
        )}

        </div>
        </div>

        {/* ----------------------- CABECERA ------------------------ */}

        <div
          className="absolute left-0 top-0 overflow-hidden"
          style={{
            width: TABLERO_W,
            height: CABECERA_H,
            /* El mismo azul noche de punta a punta, con un peldaño más claro
               en el centro para que no sea una banda plana. Antes arrancaba y
               terminaba en negro puro y la cabecera parecía de otro material
               que el panel de asignaciones. */
            backgroundImage: `linear-gradient(96deg, ${COLORES.noche} 0%, ${COLORES.nocheAlto} 52%, ${COLORES.noche} 100%)`,
            boxShadow: "0 16px 36px rgba(0,0,0,.45)",
          }}
        >
          {/*
          | El resto de oro. Hereda del degradado naranja de la plantilla de
          | ABP —la cabecera se aclaraba hacia la derecha—, pero en el oro de
          | la casa y a la mitad de fuerza: el bloque del rival tiene que
          | destacar sobre él, no pelearse.
          */}
          <div
            className="pointer-events-none absolute inset-y-0 right-0"
            style={{
              width: 720,
              backgroundImage:
                "linear-gradient(100deg, rgba(200,169,107,0) 0%, rgba(200,169,107,.10) 48%, rgba(200,169,107,.24) 100%)",
            }}
          />

          <div className="relative flex h-full items-center gap-6 pl-7 pr-8">
            <div
              className="flex shrink-0 items-center justify-center rounded-full"
              style={{
                width: 92,
                height: 92,
                border: "1px solid rgba(200,169,107,.38)",
                backgroundColor: "rgba(255,255,255,.04)",
                boxShadow: "inset 0 0 26px rgba(200,169,107,.14)",
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo.png"
                alt=""
                className="h-[64px] w-auto"
                draggable={false}
              />
            </div>

            <div
              className="h-[66px] w-px shrink-0"
              style={{
                backgroundImage:
                  "linear-gradient(180deg, rgba(200,169,107,0) 0%, rgba(200,169,107,.6) 50%, rgba(200,169,107,0) 100%)",
              }}
            />

            {/*
            | El título, entero siempre (01/11/2026, expertos): «CÓRNER
            | OFENSIVO · SEGUNDO CÓRNER DEL PARTIDO» salía cortado con «…». Si
            | trae «TIPO · contexto», el tipo va grande arriba y el contexto
            | debajo, más pequeño y en oro; si no cabe, baja de letra (hasta el
            | 70 %) y, sólo entonces, parte en dos líneas.
            */}
            <div ref={tituloRef} className="min-w-0 flex-1 overflow-hidden">
              <p
                className="whitespace-nowrap text-[13px] font-semibold uppercase leading-none tracking-[0.34em]"
                style={{ color: COLORES.oro }}
              >
                {CLUB}
              </p>

              <div
                className="font-bold uppercase text-white"
                style={{
                  marginTop: tituloContexto ? 8 : 10,
                  fontFamily: "var(--fuente-pizarra, inherit)",
                  textShadow: "0 2px 12px rgba(0,0,0,.55)",
                  whiteSpace: factorTitulo > 0.7 ? "nowrap" : "normal",
                }}
              >
                <TextoEnSitio
                  {...enSitio("titulo", slide.titulo, (texto) => ({ tipo: "titulo", texto }), "Doble clic para cambiar el título")}
                  bloque
                >
                  <span
                    className="block tracking-[0.015em]"
                    style={{ fontSize: (tituloContexto ? 40 : 42) * factorTitulo, lineHeight: 1 }}
                  >
                    {tituloTipo}
                  </span>

                  {tituloContexto && (
                    <span
                      className="mt-1.5 block tracking-[0.04em]"
                      style={{ fontSize: 25 * factorTitulo, lineHeight: 1.05, color: COLORES.oroClaro }}
                    >
                      {tituloContexto}
                    </span>
                  )}
                </TextoEnSitio>
              </div>
            </div>

            {/* Sin panel, la señal va junto al título. */}
            {senal && !conPanel && (
              <div
                className="max-w-[420px] shrink rounded-xl px-4 py-2"
                style={{ backgroundColor: COLORES.oro, color: COLORES.noche }}
              >
                <p className="text-[22px] font-bold leading-tight">
                  <span className="mr-2 text-[17px] uppercase tracking-[0.18em]">Señal:</span>
                  <TextoEnSitio
                    {...enSitio("guion:senal", slide.guion?.senal ?? "", (texto) => ({ tipo: "guion", key: "senal", texto }), "Doble clic para escribirla. Vacía, se quita")}
                    bloque
                  >
                    {senal}
                  </TextoEnSitio>
                </p>
              </div>
            )}

            {/*
            | El rival y la temporada, en una placa de cristal. Antes iban en
            | tinta oscura sobre el naranja del degradado, que a tamaño de
            | proyección se comía las letras; sobre la tinta con filo de oro se
            | leen desde el fondo de la sala.
            */}
            {etiquetaFase && (
              <span
                className="shrink-0 rounded-lg px-3.5 py-2 text-[24px] font-bold uppercase leading-none tracking-[0.1em]"
                style={{
                  backgroundColor: COLORES.oro,
                  color: COLORES.noche,
                  fontFamily: "var(--fuente-pizarra, inherit)",
                }}
              >
                {etiquetaFase}
              </span>
            )}

            {(todos.length > 0 || rivalesVistos.length > 0) && (
              <LeyendaTrazos
                tipos={[...new Set(todos.map((trazo) => trazo.tipo))]}
                fases={totalFases}
                conFase={etiquetaFase != null}
                rivales={rivalesVistos.length > 0}
                conDorsal={rivalesVistos.some((otro) => Boolean(otro.dorsal))}
              />
            )}

            <div
              className="max-w-[440px] shrink-0 rounded-xl px-5 py-2.5 text-right"
              style={{
                backgroundColor: "rgba(255,255,255,.05)",
                border: "1px solid rgba(200,169,107,.32)",
              }}
            >
              <p
                className="text-[10px] font-semibold uppercase leading-none tracking-[0.3em]"
                style={{ color: "rgba(200,169,107,.85)" }}
              >
                Rival
              </p>

              <p className="mt-2 truncate text-[24px] font-bold uppercase leading-none tracking-[0.05em] text-white">
                {rival || "Balón parado"}
              </p>

              <p className="mt-2 text-[10px] font-semibold uppercase leading-none tracking-[0.26em] text-white/45">
                {partido ? `${partido} · ${temporada}` : `Temporada ${temporada}`}
              </p>
            </div>
          </div>
        </div>

        {/* Filo bajo la cabecera: el oro de la casa y el rosa de INDIVIDUAL. */}
        <div
          className="absolute left-0"
          style={{
            top: CABECERA_H,
            width: TABLERO_W,
            height: 5,
            backgroundImage: `linear-gradient(90deg, ${COLORES.oro} 0%, ${COLORES.oroClaro} 26%, ${COLORES.rosa} 62%, rgba(200,169,107,.25) 100%)`,
          }}
        />

        {/* --------------------- PANEL DERECHO --------------------- */}

        {/*
        | En su columna, fuera del campo. La letra es la de la sala: el nombre a
        | 22 px en el lienzo de 1080, que es lo que se lee desde el fondo con el
        | proyector. Si la diapositiva trae muchos puestos, baja un punto.
        */}
        {conPanel && (
          <div
            className="absolute overflow-hidden rounded-2xl px-5 pb-4 pt-4"
            style={{
              left: TABLERO_W - COLUMNA_PANEL + AIRE / 2,
              top: maqueta.top,
              width: COLUMNA_PANEL - AIRE * 1.5,
              maxHeight: altoPanel,
              /* 20/11/2026 (jueces, ronda 4): opaco; con el ,96 el rótulo de oro se medía contra el papel (2,41). */
              backgroundColor: "rgb(15,32,54)",
              border: "1px solid rgba(200,169,107,.32)",
              boxShadow: "0 18px 44px rgba(0,0,0,.5)",
            }}
          >
            <div
              ref={panelRef}
              style={{
                transform: ajustePanel < 1 ? `scale(${ajustePanel})` : undefined,
                transformOrigin: "top left",
                width: ajustePanel < 1 ? `${100 / ajustePanel}%` : undefined,
              }}
            >
            {/*
            | La señal, fija en la cabecera del panel: es lo primero que mira
            | el que va a sacar y no puede perderse entre las consignas.
            */}
            {senal && (
              <div
                className="mb-3.5 rounded-xl px-3.5 py-2.5"
                style={{ backgroundColor: COLORES.oro, color: COLORES.noche }}
              >
                <p className="text-[22px] font-bold leading-tight">
                  <span className="mr-2 text-[17px] uppercase tracking-[0.18em]">Señal:</span>
                  <TextoEnSitio
                    {...enSitio("guion:senal", slide.guion?.senal ?? "", (texto) => ({ tipo: "guion", key: "senal", texto }), "Doble clic para escribirla. Vacía, se quita")}
                    bloque
                  >
                    {senal}
                  </TextoEnSitio>
                </p>
              </div>
            )}

            <div
              className="mb-3 flex items-baseline justify-between border-b pb-2.5"
              style={{ borderColor: "rgba(200,169,107,.25)" }}
            >
              <p
                className="text-[16px] font-semibold uppercase leading-none tracking-[0.26em]"
                style={{ color: COLORES.oro }}
              >
                Asignaciones
              </p>

              {!soloVer && cubiertos < puestos.length && (
                /* 17/11/2026 (jueces, ronda 20): cuántos faltan, en ámbar. */
                <p className="text-[16px] font-semibold tabular-nums leading-none" style={{ color: "#F2C14E" }}>
                  {cubiertos}/{puestos.length} · faltan {puestos.length - cubiertos}
                </p>
              )}
            </div>

            <div className={panelDenso ? "space-y-2.5" : "space-y-3.5"}>
              {grupos.map((grupo) => {
                /*
                | En lo exportado, sólo los puestos con jugador (11/11/2026,
                | expertos): «M5 MARCA 5 / M6 MARCA 6» vacías y un grupo sin
                | nadie («Rechace y corta · finalizar») dejaban huecos. Lo que
                | no tiene dato no se nombra; en la pizarra viva siguen todas.
                */
                const delGrupo = puestos.filter((puesto) => puesto.grupo === grupo.key && (!soloVer || ocupados.has(puesto.key)));

                if (delGrupo.length === 0) return null;

                return (
                  <div key={grupo.key} className="min-w-0">
                    <p
                      className={`border-b pb-1 font-bold uppercase tracking-[0.14em] ${
                        panelDenso ? "text-[18px]" : "text-[20px]"
                      }`}
                      style={{
                        color: COLORES.oroClaro,
                        borderColor: "rgba(200,169,107,.22)",
                      }}
                    >
                      <TextoEnSitio
                        {...enSitio(`grupo:${grupo.key}`, grupo.label, (texto) => ({ tipo: "grupo", key: grupo.key, texto }), "Doble clic para cambiar el rótulo")}
                      >
                        {grupo.label}
                      </TextoEnSitio>
                    </p>

                    <div className={panelDenso ? "mt-1 space-y-0.5" : "mt-1.5 space-y-1"}>
                      {delGrupo.map((puesto) => {
                        const ficha = slide.fichas.find((item) => item.puesto === puesto.key);

                        const player = ficha ? players.get(ficha.playerId) : undefined;

                        const sigla = enSitio(
                          `sigla:${puesto.key}`,
                          siglaDe(puesto),
                          (texto) => ({ tipo: "sigla", key: puesto.key, texto }),
                          `Doble clic para cambiar la sigla (hasta ${SIGLA_MAX} letras)`,
                        );

                        const filaClase =
                          "zona-dedo flex w-full min-w-0 items-center gap-2.5 rounded px-1.5 py-0.5 text-left transition hover:bg-white/10";

                        const contenido = (
                          <>
                            <span
                              className={`shrink-0 rounded px-1.5 font-bold tabular-nums ${
                                panelDenso ? "text-[17px]" : "text-[19px]"
                              }`}
                              /* 17/11/2026 (jueces, ronda 20): verde con jugador; hueco discontinuo el que falta (sólo en la pizarra viva). */
                              style={
                                !soloVer && player
                                  ? { backgroundColor: "rgba(27,158,119,.28)", color: "#8FE6C4", boxShadow: "inset 0 0 0 1px rgba(27,158,119,.6)" }
                                  : !soloVer
                                    ? { backgroundColor: "transparent", color: "rgba(242,193,78,.9)", outline: "1px dashed rgba(242,193,78,.7)", outlineOffset: -1 }
                                    : {
                                        backgroundColor: "rgba(200,169,107,.16)",
                                        color: COLORES.oroClaro,
                                        boxShadow: "inset 0 0 0 1px rgba(200,169,107,.3)",
                                      }
                              }
                            >
                              <TextoEnSitio {...sigla} sigla>
                                {siglaDe(puesto)}
                              </TextoEnSitio>
                            </span>

                            {/*
                            | 12/11/2026 (jueces): «AGUAD…» y «FOR…» al lado de «Al 9
                            | MARCO · 1,83». Al enseñar, el nombre entero y lo que
                            | quiere decir la sigla pasa a dos renglones antes de
                            | cortarle a nadie el apellido.
                            */}
                            <span
                              className={`font-semibold uppercase tracking-[0.02em] ${
                                soloVer ? "shrink-0 whitespace-nowrap" : "min-w-0 flex-1 truncate"
                              } ${
                                panelDenso ? "text-[21px]" : "text-[24px]"
                              } ${player ? "text-white" : "text-white/60"}`}
                            >
                              {player?.apodo ?? player?.nombre ?? puesto.label}
                            </span>

                            {/*
                            | Lo que quiere decir la sigla, en la misma fila (segunda ronda
                            | de jueces): la leyenda de abajo no cabía en las láminas
                            | cargadas y BZ, BC o RL salían sin explicar. Sólo en lo exportado.
                            */}
                            {/* 12/11/2026 (jueces): a 14 px y al 60 % quedaba en unos 8 px grises en el PDF; ahora 17 px casi blanco. */}
                            {soloVer && player && significadoPuesto(puesto, grupo.label) && (
                              <span className="min-w-0 flex-1 text-right text-[17px] font-medium normal-case leading-tight text-white/85">
                                {significadoPuesto(puesto, grupo.label)}
                              </span>
                            )}

                            {/*
                            | La misma casilla que la ficha del campo, aquí en
                            | fila: el panel se lee de un vistazo antes de salir
                            | y es donde el cuerpo técnico apunta los dorsales
                            | del rival con la hoja ya impresa.
                            */}
                            {pideDorsal(slide, puesto) && (
                              <span
                                className="ml-auto flex shrink-0 items-center justify-center rounded-[5px] text-[26px] font-black tabular-nums"
                                /* 06/12/2026 (analista): el doble de grande (era 44 × 24), para apuntar la marca rival a mano. */
                                style={{
                                  width: 88,
                                  height: 48,
                                  backgroundColor: "rgba(247,244,236,.92)",
                                  boxShadow: "inset 0 0 0 1.5px rgba(200,169,107,.85)",
                                  color: "#0F1E3D",
                                }}
                              >
                                {slide.marcas?.[puesto.key] ?? ""}
                              </span>
                            )}
                          </>
                        );

                        /* Un campo no puede ir dentro de un botón: mientras se escribe la sigla, la fila es una caja. */
                        return sigla.abierto ? (
                          <div key={puesto.key} data-fila-puesto="" className={filaClase}>
                            {contenido}
                          </div>
                        ) : (
                          <button
                            key={puesto.key}
                            type="button"
                            onClick={() => onPulsarPuesto(puesto.key)}
                            onPointerEnter={() => ficha && onSeleccionar(ficha.id)}
                            onPointerLeave={() => onSeleccionar(null)}
                            data-fila-puesto="" className={filaClase}
                          >
                            {contenido}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            </div>

            {/*
            | Qué quiere decir cada sigla de las que se ven en el campo, para
            | quien no estuvo en la charla. Sólo si cabe entera: se mide
            | siempre (alto cero mientras no cabe) y sale cuando hay sitio.
            */}
            {leyenda.length > 0 && (
              <div
                aria-hidden={!cabeLeyenda}
                style={{ height: cabeLeyenda ? undefined : 0, overflow: "hidden", visibility: cabeLeyenda ? undefined : "hidden" }}
              >
                {/* Más compacta (06/11/2026): con siete chapas no cabía y la lámina salía sin explicar sus siglas. */}
                <div ref={leyendaRef} className="mt-2.5 border-t pt-2" style={{ borderColor: "rgba(200,169,107,.25)" }}>
                  <p
                    className="mb-2 text-[13px] font-semibold uppercase leading-none tracking-[0.26em]"
                    style={{ color: COLORES.oro }}
                  >
                    Siglas
                  </p>

                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    {leyenda.map((una) => (
                      <span key={una.sigla} className="text-[14px] leading-tight text-white/75">
                        <b className="mr-1.5 font-bold" style={{ color: COLORES.oroClaro }}>
                          {una.sigla}
                        </b>
                        {una.significado}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ------------------------- NOTAS ------------------------- */}

        {/*
        | Las consignas, en una franja a lo ancho y en caja normal: en mayúsculas
        | sostenidas y en una caja de la esquina se leían como un párrafo. Una
        | línea que acaba en «:» es el rótulo de las que van detrás.
        */}
        {conNotas && !principios && (
          <div
            className="absolute overflow-hidden rounded-2xl"
            style={{
              left: AIRE,
              top: TABLERO_H - franja + AIRE / 2,
              width: TABLERO_W - AIRE * 2,
              height: franja - AIRE * 1.5,
              backgroundColor: COLORES.papel,
              borderLeft: `8px solid ${COLORES.oro}`,
              boxShadow: "0 0 0 1px rgba(200,169,107,.45), 0 18px 44px rgba(0,0,0,.45)",
            }}
          >
            <div className="flex h-full gap-6 py-4 pl-5 pr-7">
              {/* Con la franja baja (dos consignas) el rótulo vertical salía cortado («CONSIGN»): se encoge y, si aún no cabe, no sale. */}
              {franja - AIRE * 1.5 - 32 >= 84 && (
                <p
                  className="shrink-0 font-bold uppercase leading-none"
                  style={{
                    color: COLORES.oroTinta,
                    writingMode: "vertical-rl",
                    transform: "rotate(180deg)",
                    fontSize: franja - AIRE * 1.5 - 32 >= 150 ? 15 : 11,
                    letterSpacing: franja - AIRE * 1.5 - 32 >= 150 ? "0.3em" : "0.1em",
                  }}
                >
                  Consignas
                </p>
              )}

              {/*
              | Una sola columna y numeradas (01/11/2026, expertos): a dos
              | columnas el orden se leía en zigzag, y en la sala se dice «la
              | dos», no «la de los bloqueos».
              */}
              <div ref={notasRef} className="min-w-0 flex-1 overflow-hidden" style={{ height: "100%" }}>
              {origenConsignas ? (
                <p
                  className="mb-1 inline-block rounded-full px-2.5 py-0.5 text-[12px] font-semibold"
                  style={{ background: "rgba(200,169,107,0.18)", color: COLORES.oroTinta }}
                >
                  {origenConsignas}
                </p>
              ) : null}
              {/* 27/12/2026 (fútbol): consignas de otra semana, atenuadas, para que nadie proyecte las de otro partido (sólo la página pasa origenConsignas; lo exportado no). */}
              <div
                ref={notasDentroRef}
                style={{
                  ...(encogeNotas < 1
                    ? { transform: `scale(${encogeNotas})`, transformOrigin: "top left", width: `${100 / encogeNotas}%` }
                    : {}),
                  ...(origenConsignas ? { opacity: 0.4 } : {}),
                }}
              >
                {lineas.map((linea, indice) =>
                  linea.tipo === "guion" ? (
                    <p
                      key={`${indice}-${linea.rotulo}`}
                      className="mb-2 font-semibold leading-[1.25]"
                      style={{ color: COLORES.navy, breakInside: "avoid", fontSize: letra.texto }}
                    >
                      <span
                        className="mr-2.5 font-bold uppercase tracking-[0.12em]"
                        style={{ color: COLORES.oroTinta, fontSize: letra.rotulo }}
                      >
                        {linea.rotulo}
                      </span>

                      {lineaEnSitio(indice, resalta(linea.texto))}
                    </p>
                  ) : linea.tipo === "subtitulo" ? (
                    <p
                      key={`${indice}-${linea.texto}`}
                      className="mb-1.5 mt-0.5 font-bold leading-tight tracking-[0.02em]"
                      style={{ color: COLORES.oroTinta, breakInside: "avoid", breakAfter: "avoid", fontSize: letra.sub }}
                    >
                      {lineaEnSitio(indice, linea.texto)}
                    </p>
                  ) : (
                    <p
                      key={`${indice}-${linea.texto}`}
                      className="mb-2 flex items-start gap-3 font-semibold leading-[1.25]"
                      style={{ color: COLORES.navy, breakInside: "avoid", fontSize: letra.texto }}
                    >
                      {numeroConsigna[indice] > 0 ? (
                        <span
                          className="flex shrink-0 items-center justify-center rounded-md font-bold tabular-nums"
                          style={{
                            minWidth: letra.texto * 1.25,
                            height: letra.texto * 1.25,
                            fontSize: letra.texto * 0.8,
                            backgroundColor: COLORES.navy,
                            color: COLORES.oroClaro,
                          }}
                        >
                          {letraConsigna(numeroConsigna[indice])}
                        </span>
                      ) : (
                        /* Sin nadie de la lámina a quien pegarla: un punto, no una letra que el campo no tiene. */
                        <span
                          aria-hidden
                          className="flex shrink-0 items-center justify-center"
                          style={{ minWidth: letra.texto * 1.25, height: letra.texto * 1.25 }}
                        >
                          <span className="rounded-full" style={{ width: letra.texto * 0.34, height: letra.texto * 0.34, backgroundColor: COLORES.navy }} />
                        </span>
                      )}

                      <span className={editaTextos ? "min-w-0 flex-1" : "min-w-0"}>
                        {lineaEnSitio(indice, resalta(sinNumeroDeOrden(linea.texto)))}
                      </span>
                    </p>
                  ),
                )}

                {/*
                | La base de la lámina (12/11/2026, jueces): una línea con el
                | dato del rival que la sostiene, de la misma comparativa que el
                | informe de ABP. Sin dato, no sale.
                */}
                {datoPie && (
                  <p
                    data-dato-lamina
                    className={`flex items-center gap-3 font-semibold leading-[1.2] ${lineas.length ? "mt-1 border-t pt-2" : ""}`}
                    style={{ color: COLORES.navy, fontSize: letra.texto * 0.78, borderColor: "rgba(122,95,38,.28)" }}
                  >
                    <span
                      className="shrink-0 rounded-md px-2 font-bold uppercase tracking-[0.14em]"
                      style={{ backgroundColor: COLORES.oroTinta, color: COLORES.crema, fontSize: letra.texto * 0.6, lineHeight: `${letra.texto * 1.05}px` }}
                    >
                      Dato
                    </span>
                    <span className="min-w-0">{datoPie}</span>
                  </p>
                )}
              </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
