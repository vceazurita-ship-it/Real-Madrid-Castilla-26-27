"use client";

/**
 * Las piezas del panel de coding.
 *
 * Todas comparten una idea: **la tecla se ve**. El analista no tiene que
 * recordar que Mestre es el 3; lo lee en la misma tarjeta que va a pulsar, y
 * la tarjeta se enciende cuando esa tecla está activa. Es lo que permite
 * codificar noventa minutos sin tocar el ratón sin haberse aprendido nada
 * antes.
 *
 * El color viene del sistema de la app —el oro `#C8A96B` para lo activo, los
 * blancos translúcidos para el resto—, así que el módulo parece parte de la
 * plataforma y no una herramienta pegada.
 */

import Image from "next/image";
import { useState, type CSSProperties, type ReactNode } from "react";

import { demarcacion, demarcacionDePosicion } from "@/lib/sesion-equipos/demarcacion";
import {
  formateaDuracion,
  formateaTotal,
  tasaDeAcierto,
  type CategoriaCoding,
  type ComportamientoColectivo,
  type JugadorCoding,
  type ResumenCoding,
} from "@/lib/coding/modelo";

/* ------------------------------------------------------------------ */
/*  TECLA                                                              */
/* ------------------------------------------------------------------ */

/** La tecla, dibujada como una tecla. */
export function Tecla({
  children,
  activa = false,
  tono = "normal",
}: {
  children: ReactNode;
  activa?: boolean;
  tono?: "normal" | "oro";
}) {
  const estilo = activa
    ? "border-[#C8A96B] bg-[#C8A96B] text-black"
    : tono === "oro"
      ? "border-[#C8A96B]/40 bg-[#C8A96B]/10 text-[#C8A96B]"
      : "border-white/15 bg-white/[0.06] text-white/60";

  return (
    <kbd
      className={`inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-md border px-1.5 font-mono text-[11px] font-semibold uppercase leading-none ${estilo}`}
    >
      {children}
    </kbd>
  );
}

/**
 * LOS TRES PASOS PARA EMPEZAR (16/11/2026, expertos de análisis y marketing).
 *
 * Con la sesión vacía no se enseñan el panel de marcar ni la lista de cortes
 * apagados: un solo paso guiado, con lo hecho en verde y lo siguiente en oro.
 */
export function PasosCoding({
  hayVideo,
  haySujeto,
  onAbrirVideo,
  onElegirSujeto,
}: {
  hayVideo: boolean;
  haySujeto: boolean;
  onAbrirVideo?: () => void;
  onElegirSujeto?: () => void;
}) {
  const pasos: { hecho: boolean; titulo: ReactNode; detalle: ReactNode; accion?: { texto: string; onClick?: () => void } }[] = [
    {
      hecho: hayVideo,
      titulo: "Abre el vídeo del partido",
      detalle: "De la carpeta, de un enlace o del ordenador.",
      accion: hayVideo ? undefined : { texto: "Elegir vídeo", onClick: onAbrirVideo },
    },
    {
      hecho: haySujeto,
      titulo: "Elige el jugador o el equipo",
      detalle: "Con su tecla, o pulsando su tarjeta; el comportamiento colectivo, con ⇧ delante.",
      accion: hayVideo && !haySujeto ? { texto: "Elegir jugador", onClick: onElegirSujeto } : undefined,
    },
    {
      hecho: false,
      titulo: "Marca el corte",
      detalle: (
        <span className="inline-flex flex-wrap items-center gap-1">
          <Tecla tono="oro">I</Tecla> inicio · <Tecla tono="oro">O</Tecla> cierre · <Tecla>Intro</Tecla> un toque
        </span>
      ),
    },
  ];
  const siguiente = pasos.findIndex((paso) => !paso.hecho);

  return (
    <ol className="min-w-0 space-y-2">
      {pasos.map((paso, i) => {
        const ahora = i === siguiente;

        return (
          <li
            key={i}
            className={`flex min-w-0 items-start gap-3 rounded-xl border px-3 py-2.5 ${
              ahora ? "border-[#C8A96B]/50 bg-[#C8A96B]/[0.08]" : "border-white/10 bg-white/[0.02]"
            }`}
          >
            <span
              aria-hidden
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold ${
                paso.hecho ? "bg-emerald-500/20 text-emerald-600" : ahora ? "bg-[#C8A96B] text-black" : "bg-white/[0.08] text-white/60"
              }`}
            >
              {paso.hecho ? "✓" : i + 1}
            </span>
            <span className="min-w-0 flex-1">
              <span className={`block text-[13px] font-semibold ${paso.hecho ? "text-white/60 line-through decoration-white/30" : "text-white"}`}>
                {paso.titulo}
              </span>
              {!paso.hecho ? <span className="mt-0.5 block text-[12px] leading-snug text-white/60">{paso.detalle}</span> : null}
            </span>
            {paso.accion && ahora ? (
              <button
                type="button"
                onClick={paso.accion.onClick}
                className="shrink-0 rounded-lg bg-[#C8A96B] px-3 py-1.5 text-[12px] font-semibold text-black transition hover:opacity-90"
              >
                {paso.accion.texto}
              </button>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Texto explicativo largo plegado a una línea con «Ver más» (24/10/2026,
 * crítica del analista): quien sólo quiere marcar cortes no tiene que leerlo.
 */
export function NotaPlegable({
  resumen,
  children,
  className = "",
}: {
  resumen: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const [abierta, setAbierta] = useState(false);

  return (
    <div className={className}>
      <p className="text-[11px] leading-relaxed">
        {resumen}{" "}
        <button
          type="button"
          onClick={() => setAbierta((v) => !v)}
          aria-expanded={abierta}
          className="text-[#C8A96B] underline-offset-2 hover:underline"
        >
          {abierta ? "Ver menos" : "Ver más"}
        </button>
      </p>
      {abierta ? <div className="mt-1 text-[11px] leading-relaxed">{children}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  JUGADORES                                                          */
/* ------------------------------------------------------------------ */

export function PanelJugadores({
  jugadores,
  teclas,
  activo,
  cuentas,
  onElegir,
  puestoDe,
  dorsalDe,
  titulares,
}: {
  jugadores: JugadorCoding[];
  teclas: Record<string, string>;
  activo: string | null;
  /** Clips por jugador, para ver de un vistazo quién lleva trabajo hecho. */
  cuentas: Record<string, number>;
  onElegir: (id: string) => void;
  /** 27/12/2026: el puesto de Wyscout (donde juega de verdad), como en Clips del rival; sin él, el de la hoja. */
  puestoDe?: (jugador: JugadorCoding) => string | undefined;
  /** El dorsal que se enseña (en un rival, sin los repetidos de la hoja). */
  dorsalDe?: (jugador: JugadorCoding) => number | undefined;
  /** 28/12/2026 (ronda 3, fútbol): los ids de su once probable; van primero y el resto se pliega en «Resto de la plantilla (N)». */
  titulares?: Set<string>;
}) {
  const [busca, setBusca] = useState("");

  if (jugadores.length === 0) {
    return (
      <p className="px-1 py-6 text-center text-xs text-white/35">
        No hay jugadores en la lista.
      </p>
    );
  }

  /*
  | Del undécimo en adelante, buscador. Las teclas que les tocan son signos
  | sueltos —ñ , . - +— que en la tarjeta se leían como etiquetas vacías; la
  | tecla sigue funcionando y se ve al pasar por encima, pero a esos se les
  | encuentra mejor escribiendo el nombre o el dorsal.
  */
  const conBuscador = jugadores.length > 10;
  const texto = busca.trim().toLowerCase();
  const visibles = texto
    ? jugadores.filter(
        (jugador) =>
          jugador.nombre.toLowerCase().includes(texto) ||
          String(jugador.dorsal ?? "") === texto,
      )
    : jugadores;

  const buscador = (
    <>
      {conBuscador && (
        <label className="block">
          <span className="sr-only">Buscar jugador por nombre o dorsal</span>
          <input
            type="search"
            value={busca}
            onChange={(evento) => setBusca(evento.target.value)}
            placeholder="Buscar por nombre o dorsal"
            className="w-full rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[13px] text-white placeholder:text-white/30 focus:border-[#C8A96B]/60 focus:outline-none"
          />
        </label>
      )}

      {visibles.length === 0 && (
        <p className="px-1 py-3 text-center text-xs text-white/35">
          Nadie con «{busca.trim()}».
        </p>
      )}
    </>
  );

  const fila = (jugador: JugadorCoding) => {
        const seleccionado = jugador.id === activo;
        const tecla = teclas[jugador.id] ?? "";
        const clips = cuentas[jugador.id] ?? 0;
        /* La tecla a la vista sólo si es una letra o una cifra: del undécimo en adelante tocan signos sueltos (ñ , . -),
           que se leían como etiquetas vacías; siguen en el title. (27/12/2026: ya no por el orden, que ahora pone
           primero las amenazas.) */
        const teclaVisible = /^[0-9a-z]$/i.test(tecla) ? tecla : "";
        const dorsal = dorsalDe ? dorsalDe(jugador) : jugador.dorsal;
        /* El puesto con su nombre: «6» es el rol, y se leía como dorsal. */
        const puesto =
          puestoDe?.(jugador) ||
          (jugador.posicion
            ? (demarcacion(demarcacionDePosicion(jugador.posicion))?.nombre.replace(/ \(\d+\)$/, "") ?? jugador.posicion)
            : "");

        return (
          <li key={jugador.id}>
            <button
              type="button"
              onClick={() => onElegir(jugador.id)}
              title={tecla ? `Tecla: ${tecla}` : "Sin tecla libre: se elige con el ratón o desde la barra de marcar"}
              className={`flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition ${
                seleccionado
                  ? "border-[#C8A96B] bg-[#C8A96B]/[0.12]"
                  : "border-white/10 bg-white/[0.02] hover:border-white/25"
              }`}
            >
              {/*
              | 27/12/2026 (los tres jueces: la tecla se leía como dorsal —el 9 era
              | Ribeiro, que lleva el 7—): el DORSAL grande a la izquierda y la
              | tecla, pequeña y con aspecto de tecla, a la derecha y sólo con
              | teclado (en una pantalla táctil no sirve).
              */}
              {/* 28/12/2026 (jueces): la tecla va bajo el dorsal, no a la derecha: el nombre y el puesto caben enteros. */}
              <span className="flex w-7 shrink-0 flex-col items-center gap-0.5">
                <span
                  aria-label={dorsal != null ? `Dorsal ${dorsal}` : undefined}
                  className={`text-center font-mono text-base font-bold leading-none tabular-nums ${seleccionado ? "text-white" : "text-white/80"}`}
                >
                  {dorsal ?? ""}
                </span>
                {teclaVisible ? (
                  <span className="hidden sm:pointer-fine:inline-flex" aria-label={`Tecla ${teclaVisible}`}>
                    <Tecla activa={seleccionado}>{teclaVisible}</Tecla>
                  </span>
                ) : null}
              </span>

              {jugador.foto ? (
                <Image
                  src={jugador.foto}
                  alt=""
                  width={28}
                  height={28}
                  unoptimized
                  className="h-7 w-7 shrink-0 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-[10px] font-semibold text-white/40">
                  {jugador.nombre.slice(0, 1)}
                </span>
              )}

              <span className="min-w-0 flex-1">
                {/* 30/10/2026: el nombre entero, en dos renglones si hace falta; cortado salía «MARC JUR…». Sin partir palabras: salía «JHAFET S». */}
                <span
                  className={`block text-[12px] font-semibold leading-tight tracking-tight [overflow-wrap:normal] [word-break:keep-all] [hyphens:auto] ${
                    seleccionado ? "text-white" : "text-white/75"
                  }`}
                >
                  {jugador.nombre}
                </span>

                {puesto && (
                  /* 10/11/2026: el puesto entero, en dos renglones si hace falta
                     («LATERAL DE…» no decía cuál). */
                  <span className="block text-[10px] uppercase leading-tight tracking-[0.08em] text-white/45">

                    {puesto}
                  </span>
                )}
              </span>

              {clips > 0 && (
                <span
                  key={clips}
                  className={`cdg-pulso shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                    seleccionado ? "bg-[#C8A96B] text-[#0B0F14]" : "bg-white/[0.08] text-white/60"
                  }`}
                >
                  {clips}
                </span>
              )}

            </button>
          </li>
        );
  };

  /* Con su once y sin buscar: los 11 primero y el resto plegado (abierto si el elegido está ahí). */
  const delOnce = titulares && !texto ? visibles.filter((j) => titulares.has(j.id)) : [];
  const resto = delOnce.length ? visibles.filter((j) => !titulares!.has(j.id)) : [];
  const rejilla = "grid grid-cols-1 gap-1.5 @[26rem]:grid-cols-2";

  return (
    /* 28/12/2026 (jueces de análisis y fútbol): dos columnas sólo si el panel mide más de 26 rem (en la columna estrecha de 1440 px la tecla cortaba «A. CAMPEN»). */
    <div className="@container space-y-2">
      {buscador}
      {delOnce.length ? (
        <>
          <p className="px-1 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">Su once probable</p>
          <ul className={rejilla}>{delOnce.map(fila)}</ul>
          {resto.length ? (
            <details className="group" open={Boolean(activo && resto.some((j) => j.id === activo))}>
              <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-2 rounded-lg px-1 text-[12px] font-semibold text-white/70 hover:text-white [&::-webkit-details-marker]:hidden">
                <span>Resto de la plantilla ({resto.length})</span>
                <span className="text-[11px] font-normal text-white/45 group-open:hidden">Ver</span>
                <span className="hidden text-[11px] font-normal text-white/45 group-open:inline">Plegar</span>
              </summary>
              <ul className={`${rejilla} mt-1.5`}>{resto.map(fila)}</ul>
            </details>
          ) : null}
        </>
      ) : (
        <ul className={rejilla}>{visibles.map(fila)}</ul>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  COMPORTAMIENTOS COLECTIVOS                                         */
/* ------------------------------------------------------------------ */

/**
 * Lo que hace el equipo, no un jugador.
 *
 * Se enseña con la tecla en mayúscula —`⇧Q`— porque así es como se pulsa, y
 * porque de un vistazo se distingue de las de los jugadores: minúscula es
 * alguien, mayúscula es el equipo. Elegir uno **suelta al jugador** que hubiera
 * elegido, y al revés: un clip tiene un sujeto, no dos.
 */
/**
 * Un pad de etiquetar (02/11/2026): grande, del color de lo que marca, con
 * la tecla en la esquina y el contador que salta al sumar uno. Es lo que se
 * pulsa con el dedo en la tablet, así que se ve como un botón de mesa de
 * análisis y no como una chapa.
 */
function Pad({
  color,
  nombre,
  tecla,
  cuenta,
  activo,
  onClick,
}: {
  color: string;
  nombre: string;
  tecla: string;
  cuenta: number;
  activo: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      title={tecla ? `${nombre} · tecla ${tecla}` : nombre}
      className="cdg-pad relative flex min-h-[64px] min-w-0 flex-col justify-between overflow-hidden rounded-xl border p-2.5 text-left"
      style={
        {
          "--pad": color,
          borderColor: activo ? color : `${color}55`,
          background: activo
            ? `linear-gradient(160deg, ${color}55, ${color}22)`
            : `linear-gradient(160deg, ${color}26, ${color}0D)`,
        } as CSSProperties
      }
    >
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-1"
        style={{ backgroundColor: color }}
      />

      <span className="flex items-start justify-between gap-2 pl-1">
        <span
          className={`min-w-0 break-words text-[13px] font-semibold leading-tight ${
            activo ? "text-white" : "text-white/80"
          }`}
        >
          {nombre}
        </span>

        {tecla && <Tecla activa={activo}>{tecla}</Tecla>}
      </span>

      <span className="flex items-end justify-between pl-1">
        <span className="text-[10px] uppercase tracking-[0.14em] text-white/40">
          {cuenta === 1 ? "corte" : "cortes"}
        </span>

        <span
          key={cuenta}
          className="cdg-pulso inline-block origin-right font-mono text-xl font-bold leading-none tabular-nums"
          style={{ color }}
        >
          {cuenta}
        </span>
      </span>
    </button>
  );
}

export function PanelColectivos({
  comportamientos,
  activo,
  cuentas,
  onElegir,
}: {
  comportamientos: ComportamientoColectivo[];
  activo: string | null;
  cuentas: Record<string, number>;
  onElegir: (id: string) => void;
}) {
  if (comportamientos.length === 0) {
    return (
      <p className="px-1 py-6 text-center text-xs text-white/35">
        No hay comportamientos configurados.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-2">
      {comportamientos.map((uno) => (
        <Pad
          key={uno.id}
          color={uno.color}
          nombre={uno.nombre}
          tecla={uno.tecla ? `⇧${uno.tecla}` : ""}
          cuenta={cuentas[uno.id] ?? 0}
          activo={uno.id === activo}
          onClick={() => onElegir(uno.id)}
        />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  CATEGORÍAS                                                         */
/* ------------------------------------------------------------------ */

export function PanelCategorias({
  categorias,
  activa,
  cuentas,
  onElegir,
}: {
  categorias: CategoriaCoding[];
  activa: string;
  cuentas: Record<string, number>;
  onElegir: (id: string) => void;
}) {
  /* 07/11/2026: las que aún no tienen cortes van en una fila compacta de
     chips (siguen siendo pulsables y con su tecla); las tarjetas grandes,
     sólo para las que ya cuentan algo o la elegida. */
  const grandes = categorias.filter((c) => (cuentas[c.id] ?? 0) > 0 || c.id === activa);
  const vacias = categorias.filter((c) => !grandes.includes(c));

  return (
    <div className="space-y-2">
      {grandes.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-2">
          {grandes.map((categoria) => (
            <Pad
              key={categoria.id}
              color={categoria.color}
              nombre={categoria.nombre}
              tecla={categoria.tecla}
              cuenta={cuentas[categoria.id] ?? 0}
              activo={categoria.id === activa}
              onClick={() => onElegir(categoria.id)}
            />
          ))}
        </div>
      )}

      {vacias.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {vacias.map((categoria) => (
            <button
              key={categoria.id}
              type="button"
              onClick={() => onElegir(categoria.id)}
              title={categoria.tecla ? `${categoria.nombre} · tecla ${categoria.tecla}` : categoria.nombre}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-2.5 py-1 text-[11.5px] text-white/75 transition hover:border-white/25 hover:text-white"
            >
              <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: categoria.color }} />
              {categoria.nombre}
              {categoria.tecla && <span className="font-mono text-[10px] text-white/45">{categoria.tecla}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  MARCADOR Y RESUMEN DE LA SESIÓN                                    */
/* ------------------------------------------------------------------ */

/**
 * La cabecera de la mesa (02/11/2026): el partido como un marcador —escudos,
 * resultado si lo hay— y, al lado, cuántos cortes lleva cada etiqueta en una
 * barra apilada. Lo que no se sabe no se pinta: sin resultado, «vs».
 */
export function MarcadorCoding({
  local,
  visitante,
  resultado,
  detalle,
  total,
  aparte = 0,
  porEtiqueta,
  onElegir,
  duracion,
  pie,
  controles,
  info,
}: {
  local: { nombre: string; escudo?: string };
  visitante?: { nombre: string; escudo?: string } | null;
  resultado: string;
  detalle: string;
  total: number;
  /** Los clips de jugador (vídeo completo de un jugador), que no son cortes del partido. */
  aparte?: number;
  porEtiqueta: { id: string; nombre: string; color: string; cuenta: number }[];
  onElegir?: (id: string) => void;
  /** 17/12/2026: lo cortado del partido («00:22»), junto a la cifra. */
  duracion?: string;
  /** 17/12/2026: una línea corta bajo la cifra («2 cortes en este vídeo»). */
  pie?: string;
  /** 17/12/2026: los mandos de qué se codifica (Segmentos, rival, «Ir a ▾»), en la misma tarjeta. */
  controles?: ReactNode;
  /** 17/12/2026: el ⓘ de la tarjeta (qué cuenta cada cifra). */
  info?: ReactNode;
}) {
  const conCortes = porEtiqueta.filter((una) => una.cuenta > 0);
  const suma = conCortes.reduce((acc, una) => acc + una.cuenta, 0);

  const escudo = (equipo: { nombre: string; escudo?: string }) =>
    equipo.escudo ? (
      <Image
        src={equipo.escudo}
        alt=""
        width={36}
        height={36}
        unoptimized
        className="h-9 w-9 shrink-0 object-contain"
      />
    ) : (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-[11px] font-bold text-white/70">
        {equipo.nombre.slice(0, 2).toUpperCase()}
      </span>
    );

  /*
  | 17/12/2026 (estilo visual común, los tres jueces de partido): la franja
  | negra del rival, «N cortes guardados» de la cabecera y «00:22 cortados»
  | decían lo mismo tres veces. Ahora es una sola tarjeta del kit: arriba qué se
  | codifica (los mandos), debajo el partido y una cifra héroe en Geist Mono
  | («6 cortes · 00:22»), con el reparto por etiqueta en una barra.
  */
  return (
    <section className="mt-4 min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-4" aria-label="Qué se codifica y cuánto va">
      {controles ? <div className="min-w-0">{controles}</div> : null}

      <div className={`grid min-w-0 gap-3 lg:grid-cols-[minmax(0,auto)_minmax(0,1fr)] lg:items-center ${controles ? "mt-3 border-t border-white/10 pt-3" : ""}`}>
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex min-w-0 items-center gap-2">
            {escudo(local)}
            <span className="truncate text-base font-semibold text-white">{local.nombre}</span>
          </div>

          {visitante && (
            <>
              <span className="shrink-0 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-0.5 font-mono text-lg font-bold tabular-nums text-white">
                {resultado || "vs"}
              </span>

              <div className="flex min-w-0 items-center gap-2">
                <span className="truncate text-base font-semibold text-white">{visitante.nombre}</span>
                {escudo(visitante)}
              </div>
            </>
          )}
        </div>

        <div className="min-w-0">
          <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <span className="flex min-w-0 items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">
              <span className="truncate">{detalle}</span>
              {info}
            </span>
            {total + aparte > 0 ? (
              /* 17/11/2026 (ronda 20, análisis): el mismo recuento que la lista: los del partido y, aparte, los clips de jugador. */
              /* 28/12/2026 (jueces de análisis): un vídeo entero de jugador no es un corte; la cifra cuenta sólo los cortes («0 cortes · 1 vídeo entero de jugador»). */
              /* 28/12/2026 (ronda 3, marketing): sin cortes, la cifra es la de los vídeos de jugador (nada de «0 cortes»). */
              <span className="flex min-w-0 items-baseline gap-2">
                <b className="font-mono text-2xl font-bold leading-none tabular-nums text-white">{total || aparte}</b>
                <span className="text-[12px] text-white/60">{total ? (total === 1 ? "corte" : "cortes") : aparte === 1 ? "vídeo de jugador" : "vídeos de jugador"}</span>
                {duracion ? (
                  <>
                    <span className="text-white/30" aria-hidden>·</span>
                    <b className="font-mono text-2xl font-bold leading-none tabular-nums text-white">{duracion}</b>
                  </>
                ) : null}
              </span>
            ) : null}
          </div>

          {total + aparte > 0 && ((total > 0 && aparte > 0) || pie) ? (
            <p className="mt-1 truncate text-right text-[11px] text-white/55">
              {[total > 0 && aparte > 0 ? `${aparte} ${aparte === 1 ? "vídeo entero" : "vídeos enteros"} de jugador` : "", pie ?? ""]
                .filter(Boolean)
                .join(" · ")}
            </p>
          ) : null}

          {suma > 0 ? (
            <>
              <div className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-white/10">
                {conCortes.map((una) => (
                  <span
                    key={una.id}
                    title={`${una.nombre} · ${una.cuenta}`}
                    className="h-full transition-[width] duration-200"
                    style={{
                      width: `${(una.cuenta / suma) * 100}%`,
                      backgroundColor: una.color,
                    }}
                  />
                ))}
              </div>

              <div className="mt-2 flex min-w-0 flex-wrap gap-x-3 gap-y-1">
                {conCortes.map((una) => (
                  <button
                    key={una.id}
                    type="button"
                    onClick={onElegir ? () => onElegir(una.id) : undefined}
                    className="flex min-w-0 items-center gap-1.5 text-[11px] text-white/70 transition hover:text-white"
                  >
                    <span
                      aria-hidden
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: una.color }}
                    />
                    <span className="truncate">{una.nombre}</span>
                    <b className="font-mono tabular-nums text-white">{una.cuenta}</b>
                  </button>
                ))}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}


/* ------------------------------------------------------------------ */
/*  AYUDA                                                              */
/* ------------------------------------------------------------------ */

const ATAJOS: { teclas: string[]; que: string }[] = [
  { teclas: ["Space"], que: "Reproducir / pausar" },
  { teclas: ["K"], que: "Pausar" },
  { teclas: ["J", "L"], que: "Bajar / subir velocidad" },
  { teclas: ["I"], que: "Marcar INICIO" },
  { teclas: ["O"], que: "Marcar FINAL y crear el corte" },
  { teclas: ["Intro"], que: "Un toque: la acción que acaba de pasar" },
  { teclas: ["←", "→"], que: "Un fotograma atrás / adelante" },
  { teclas: ["⇧ ←", "⇧ →"], que: "Diez fotogramas" },
  { teclas: ["Alt ←", "Alt →"], que: "Cinco segundos" },
  { teclas: ["⇧ I", "⇧ O"], que: "Inicio / final del corte elegido aquí" },
  { teclas: ["↑", "↓"], que: "Corte anterior / siguiente de la lista" },
  { teclas: ["1", "9"], que: "Elegir jugador" },
  { teclas: ["Q", "P"], que: "Elegir categoría" },
  { teclas: ["⇧ Q", "⇧ V"], que: "Elegir comportamiento colectivo" },
  { teclas: ["⇧ 1", "⇧ 9"], que: "Descriptor al último corte" },
  { teclas: ["⌫"], que: "Deshacer lo último" },
  { teclas: ["⇧ ⌫"], que: "Rehacer" },
  { teclas: ["Esc"], que: "Cancelar la marca en curso" },
  { teclas: ["?"], que: "Mostrar u ocultar esta ayuda" },
];

export function AyudaTeclado() {
  return (
    <ul className="grid gap-1.5 sm:grid-cols-2">
      {ATAJOS.map((atajo) => (
        <li
          key={atajo.que}
          className="flex items-center justify-between gap-3 rounded-lg bg-white/[0.02] px-2.5 py-1.5"
        >
          <span className="text-[11px] text-white/50">{atajo.que}</span>

          <span className="flex shrink-0 gap-1">
            {atajo.teclas.map((tecla) => (
              <Tecla key={tecla} tono="oro">
                {tecla}
              </Tecla>
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/*  ESTADÍSTICAS                                                       */
/* ------------------------------------------------------------------ */

export function TablaResumen({
  filas,
  vacio,
  onElegir,
  activa,
}: {
  filas: ResumenCoding[];
  vacio: string;
  onElegir?: (clave: string) => void;
  activa?: string | null;
}) {
  if (filas.length === 0) {
    return <p className="py-4 text-center text-xs text-white/30">{vacio}</p>;
  }

  /* La columna del acierto sólo si alguien ha valorado algo. */
  const conAcierto = filas.some(
    (fila) => fila.valorados.bien + fila.valorados.mal > 0,
  );

  /*
  | 17/12/2026 (estilo visual común, jueces de partido): de tabla de cifras
  | grises a barras. Cada fila, una barra de cortes (frente al que más tiene) con
  | la cifra en Geist Mono; total y media al lado, también en mono.
  */
  const tope = Math.max(1, ...filas.map((fila) => fila.clips));

  return (
    <ul className="space-y-1">
      <li
        aria-hidden
        className="flex items-center gap-3 px-2.5 font-mono text-[9px] uppercase tracking-[0.14em] text-white/45"
      >
        <span className="flex-1">Cortes</span>
        {conAcierto && <span className="w-14 shrink-0 text-right">Acierto</span>}
        <span className="w-12 shrink-0 text-right">Total</span>
        <span className="w-12 shrink-0 text-right">Media</span>
      </li>

      {filas.map((fila) => {
        const tasa = tasaDeAcierto(fila.valorados);
        const on = activa === fila.clave;

        return (
        <li key={fila.clave}>
          <button
            type="button"
            onClick={() => onElegir?.(fila.clave)}
            disabled={!onElegir}
            aria-pressed={onElegir ? on : undefined}
            className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-1.5 text-left transition ${
              on
                ? "bg-[#C8A96B]/[0.12]"
                : onElegir
                  ? "hover:bg-white/[0.04]"
                  : ""
            }`}
          >
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="flex min-w-0 items-baseline justify-between gap-2">
                <span className="min-w-0 truncate text-[12px] text-white/80">{fila.etiqueta}</span>
                <span className="shrink-0 font-mono text-[12px] font-semibold tabular-nums text-white">{fila.clips}</span>
              </span>
              <span className="block h-1.5 w-full rounded-full bg-white/[0.06]" aria-hidden>
                <span className="block h-1.5 rounded-full" style={{ width: `${(fila.clips / tope) * 100}%`, background: on ? "#C8A96B" : "rgb(200 169 107 / 0.6)" }} />
              </span>
            </span>

            {conAcierto && (
              <span
                title={tasa?.largo}
                className={`w-14 shrink-0 text-right font-mono text-[11px] tabular-nums ${
                  tasa?.suficiente ? "text-white/75" : "text-white/45"
                }`}
              >
                {tasa?.texto ?? ""}
              </span>
            )}

            <span className="w-12 shrink-0 text-right font-mono text-[11px] tabular-nums text-white/65">
              {formateaTotal(fila.totalMs)}
            </span>

            <span className="w-12 shrink-0 text-right font-mono text-[11px] tabular-nums text-white/65">
              {formateaDuracion(fila.mediaMs)}
            </span>
          </button>
        </li>
        );
      })}
    </ul>
  );
}
