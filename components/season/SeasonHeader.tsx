"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  CalendarCheck,
  Check,
  ClipboardCheck,
  ArrowRight,
  FileText,
  ImageIcon,
  Loader2,
  RefreshCw,
  UploadCloud,
} from "lucide-react";
import { useAntetitulo } from "@/components/ui/Migas";
import { Anillo, Bloque, Desplegable, ESTADO, Heroe, InfoTip, ORO_CP, Pastilla, Segmentos } from "@/components/ui/kit";
import { AREA_CONFIG, SEASON_LABEL } from "@/lib/season/config";
import { SeasonArea, WeekData } from "@/lib/season/types";
import { weekHasFiles, weekRangeLabel } from "@/lib/season/utils";

interface Props {
  area: SeasonArea;
  stats: {
    totalWeeks: number;
    completed: number;
    pending: number;
    images: number;
    pdfs: number;
    progress: number;
    seasonWeek: number | null;
    seasonTotal: number;
    scopedToToday: boolean;
  };
  currentWeek: WeekData | null;
  /** Última semana anterior a la actual con archivos. */
  ultimaConMaterial?: WeekData | null;
  /** En cuántas semanas hay imágenes y en cuántas PDFs (ya no se pinta: la línea de resumen da el total de semanas con material). */
  semanasCon?: { images: number; pdfs: number };
  /** Una casilla por semana transcurrida, para ver de un vistazo cuáles tienen material. */
  tiraSemanas?: { id: number; nombre: string; conMaterial: boolean; actual: boolean; fechas?: string; partido?: string; imagenes?: number; pdfs?: number; completa?: boolean; conPartido?: boolean; faltaAlgo?: boolean }[];
  onSelectWeek?: (id: number) => void;
  /** Lo que debería haber esta semana (sólo el repositorio general) y si ya está. */
  checklist?: { texto: string; hecho: boolean; href?: string; enPlataforma?: boolean }[];
  /** «J13 vs Real Murcia (en casa)», el partido de la semana en curso. */
  partidoActual?: string;
  /** Plan de partido y ABP del rival de esta semana, con el rival ya elegido. */
  enlacesRival?: { href: string; texto: string }[];
  /** Semanas con convocatoria, horario y plan (sólo el repositorio general). */
  cumplimiento?: {
    completas: number;
    total: number;
    ultima?: string;
    /** Cada semana con partido jugado y lo que le falta («convocatoria», «horario», «plan»). */
    partidos?: { id: number; nombre: string; partido?: string; faltan: string[] }[];
    /** Partidos jugados en esas semanas (una semana puede tener dos). */
    jugados?: number;
  };
  /** Subir a la semana en curso con el tipo ya elegido («Convocatoria», …; null = otro material). */
  onSubirTipo?: (tipo: string | null, archivos: File[]) => void;
  subiendo?: boolean;
  saving: boolean;
  onGoToCurrentWeek: () => void;
  onOpenImages: () => void;
  onOpenPdfs: () => void;
  onReload: () => void;
}

export default function SeasonHeader({
  area,
  stats,
  currentWeek,
  ultimaConMaterial = null,
  tiraSemanas = [],
  onSelectWeek,
  checklist,
  partidoActual,
  enlacesRival = [],
  cumplimiento,
  onSubirTipo,
  subiendo = false,
  saving,
  onGoToCurrentWeek,
  onOpenImages,
  onOpenPdfs,
  onReload,
}: Props) {
  const config = AREA_CONFIG[area];
  /* 01/12/2026: el antetítulo es la sección del menú de la ruta. */
  const antetitulo = useAntetitulo(config.eyebrow);

  /* 20/11/2026 (ronda 7): una sola entrada de archivos; cada casilla dice qué tipo se sube. */
  const entradaRef = useRef<HTMLInputElement>(null);
  const tipoRef = useRef<string | null>(null);
  const pideArchivos = (tipo: string | null) => {
    tipoRef.current = tipo;
    entradaRef.current?.click();
  };
  const general = area === "general";
  /* 17/12/2026 (estilo visual común): el tipo que sube el único botón en oro del general («» = el primero que falta). */
  const [tipoSubida, setTipoSubida] = useState("");

  /* En el móvil la tira va en una fila que se desliza (10/11/2026): se abre centrada en la semana en curso, moviendo sólo la tira. */
  const tiraRef = useRef<HTMLDivElement>(null);
  const actualId = tiraSemanas.find((s) => s.actual)?.id ?? null;

  /* 17/11/2026 (fútbol): si la tira se desliza, se dice qué queda a la izquierda. */
  const [quedanAntes, setQuedanAntes] = useState(0);

  useEffect(() => {
    const tira = tiraRef.current;
    if (!tira) return;

    const mide = () => {
      if (tira.scrollWidth <= tira.clientWidth) {
        setQuedanAntes(0);
        return;
      }
      const primera = tira.querySelector<HTMLElement>("button");
      const paso = primera ? primera.offsetWidth + 6 : 46;
      setQuedanAntes(Math.max(0, Math.round(tira.scrollLeft / paso)));
    };

    const casilla = tira.querySelector<HTMLElement>("[data-actual='1']");
    if (casilla && tira.scrollWidth > tira.clientWidth) {
      /*
        01/12/2026 (S23): centrada en la semana en curso, pero el borde
        izquierdo cae siempre en el inicio de una casilla: la primera que se ve
        no sale cortada. Si eso pide pasar del final, se añade el hueco a la
        derecha (detrás de la semana en curso, donde va su «ahora»).
      */
      tira.style.paddingRight = "";
      const caja = tira.getBoundingClientRect();
      const relativa = (el: HTMLElement) => el.getBoundingClientRect().left - caja.left + tira.scrollLeft;
      const deseado = relativa(casilla) - tira.clientWidth / 2 + casilla.offsetWidth / 2;
      const inicio = Array.from(tira.querySelectorAll<HTMLElement>(":scope > button"))
        .map((b) => relativa(b) - 4)
        .find((x) => x >= deseado - 1);
      const objetivo = Math.max(0, inicio ?? deseado);
      const maximo = tira.scrollWidth - tira.clientWidth;
      if (objetivo > maximo) tira.style.paddingRight = `${Math.ceil(objetivo - maximo) + 4}px`;
      tira.scrollLeft = objetivo;
    }

    const id = setTimeout(mide, 0);
    tira.addEventListener("scroll", mide, { passive: true });
    window.addEventListener("resize", mide);

    return () => {
      clearTimeout(id);
      tira.removeEventListener("scroll", mide);
      window.removeEventListener("resize", mide);
    };
  }, [actualId]);

  /* 17/11/2026 (ronda 20): la semana en curso y cuántas llevan material, para la línea de estado. */
  const idxActual = tiraSemanas.findIndex((s) => s.actual);
  const conMaterial = tiraSemanas.filter((s) => s.conMaterial).length;
  /* Semanas seguidas sin subir nada, contando la de ahora, desde la última con material. */
  const hasta = idxActual >= 0 ? idxActual : tiraSemanas.length - 1;
  let ultimaCon = -1;
  for (let i = hasta; i >= 0; i -= 1) {
    if (tiraSemanas[i]?.conMaterial) {
      ultimaCon = i;
      break;
    }
  }
  const sinSubir = hasta - ultimaCon;
  const actualVacia = Boolean(currentWeek && !weekHasFiles(currentWeek));

  return (
    <header className="mb-8">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-xs uppercase tracking-[0.35em] text-[#C8A96B]">
          {antetitulo}
        </p>

        <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-white/50">
          {SEASON_LABEL}
        </span>

        {saving && (
          <span className="inline-flex items-center gap-1.5 text-xs text-white/40">
            <Loader2 size={13} className="animate-spin" />
            Guardando...
          </span>
        )}
      </div>

      <div className="mt-3 min-w-0">
        <h1 className="flex flex-wrap items-center gap-2 text-3xl font-semibold tracking-tight sm:text-4xl">
          {config.title}
          {/* 17/12/2026 (estilo visual común): en el general la descripción pasa al ⓘ, junto al título. */}
          {general ? (
            <InfoTip etiqueta="Qué es el material semanal">
              Convocatoria, horario, plan de partido y otro material de cada semana, en imágenes y PDF (JPG, PNG, WEBP o PDF, hasta 20 archivos por subida). Lo que toca hoy está en{" "}
              <Link href="/" className="font-semibold underline underline-offset-2">
                «Tu día», en la portada
              </Link>
              .
            </InfoTip>
          ) : null}
        </h1>

        {/* 29/10/2026: la descripción va pegada al título, antes del estado y la leyenda. */}
        {/* 27/11/2026 (fútbol, ronda 9): en el repositorio general, un solo párrafo (antes eran dos que decían casi lo mismo), con el enlace a «Tu día». */}
        {area === "general" ? null : (
          <p className="mt-2 max-w-2xl text-sm leading-6 text-white/55">
            {config.description}
          </p>
        )}

        {/*
          ---------- El estado, en una línea neutra (17/11/2026, ronda 20) ----------
          Los tres jueces: el aviso ámbar «12 semanas sin subir nada» parecía
          un error, se deshacía en una columna en el móvil, su segunda línea
          no se leía en modo día y sus dos cifras (12 sin subir, 13 sin
          material) se contradecían. Ahora una sola frase con una sola base
          —la semana en curso, cuántas tienen material y la última subida, que
          abre esa semana— y la acción de subir se queda en la semana de abajo.
        */}
        {/*
          20/11/2026 (ronda 4, análisis y marketing): una sola línea con su
          base —«3 imágenes y 13 PDF en 7 de 21 semanas»—, con las dos cifras
          abriendo todo lo de la temporada (antes iban en una caja aparte,
          «De la temporada»). Debajo, si la semana en curso está vacía y hace
          dos o más que no se sube nada, el aviso con cuánto hace y el botón
          de subir: lo que se puede hacer, no sólo el dato.
        */}
        {/*
          17/12/2026 (estilo visual común, los tres jueces): en el general la
          línea «Temporada: 16 archivos (3 imágenes y 13 PDF) en 7 de 25
          semanas» pasa a cifras protagonistas (Heroe): archivos, semanas con
          material con su serie semana a semana, y lo subido esta semana.
          Imágenes y PDF siguen abriendo todo lo de la temporada.
        */}
        {general && tiraSemanas.length > 1 ? (
          <div className="mt-4 grid max-w-4xl grid-cols-1 gap-2 sm:grid-cols-3">
            <Heroe
              etiqueta="Archivos de la temporada"
              valor={stats.images + stats.pdfs}
              info="Todo lo subido en la temporada al material semanal. Toca «imágenes» o «PDF» para verlos todos."
              pie={
                <>
                  {stats.images > 0 ? (
                    <button type="button" onClick={onOpenImages} title="Ver todas las imágenes de la temporada" className="font-semibold text-white/80 underline decoration-white/25 underline-offset-2 hover:text-[#C8A96B]">
                      {stats.images === 1 ? "1 imagen" : `${stats.images} imágenes`}
                    </button>
                  ) : null}
                  {stats.images > 0 && stats.pdfs > 0 ? " · " : null}
                  {stats.pdfs > 0 ? (
                    <button type="button" onClick={onOpenPdfs} title="Ver todos los PDF de la temporada" className="font-semibold text-white/80 underline decoration-white/25 underline-offset-2 hover:text-[#C8A96B]">
                      {`${stats.pdfs} PDF`}
                    </button>
                  ) : null}
                </>
              }
            />
            <Heroe
              etiqueta="Semanas con material"
              valor={conMaterial}
              unidad={`de ${tiraSemanas.length}`}
              info="Una barra por semana (de la 1 a la de ahora): su alto, los archivos subidos; en oro, la semana en curso."
              serie={tiraSemanas.map((s) => ({ v: (s.imagenes ?? 0) + (s.pdfs ?? 0), actual: s.actual, titulo: `${s.nombre}: ${(s.imagenes ?? 0) + (s.pdfs ?? 0)} archivos` }))}
            />
            {checklist && currentWeek ? (
              (() => {
                const hechas = checklist.filter((c) => c.hecho || c.enPlataforma).length;
                return (
                  <div className="relative flex min-w-0 items-center gap-3 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-4">
                    <Anillo pct={checklist.length ? (hechas / checklist.length) * 100 : 0} color={hechas === checklist.length ? ESTADO.bien : ORO_CP} dentro={`${hechas}/${checklist.length}`} etiqueta={`${hechas} de ${checklist.length} documentos de esta semana`} />
                    <div className="min-w-0">
                      <p className="truncate font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">Esta semana</p>
                      <p className="mt-1 text-[14px] font-semibold leading-snug text-white">{`${hechas} de ${checklist.length} subidas${partidoActual ? ` · ${partidoActual.split(" ")[0]}` : ""}`}</p>
                    </div>
                  </div>
                );
              })()
            ) : null}
          </div>
        ) : null}

        {tiraSemanas.length > 1 && !general ? (
          <p className="mt-4 flex max-w-3xl flex-wrap items-baseline gap-x-2 gap-y-1 text-[14px] leading-snug text-white/75">
            {/* 27/11/2026 (jueces): en el repositorio general la línea es de la temporada («Temporada: 16 archivos…»); «Semana 21» se queda en la tarjeta de la semana. */}
            {general ? (
              <span className="font-semibold text-white/90">Temporada:</span>
            ) : idxActual >= 0 ? (
              <span className="font-semibold text-white/90">{tiraSemanas[idxActual].nombre || `Semana ${idxActual + 1}`}</span>
            ) : null}
            {/* 20/11/2026 (ronda 5, fútbol): el «·» va con el recuento, para que no se quede colgando en 390 px. */}
            <span>
              {general && stats.images + stats.pdfs > 0 ? (
                <span className="font-semibold tabular-nums text-white/90">{`${stats.images + stats.pdfs} ${stats.images + stats.pdfs === 1 ? "archivo" : "archivos"} `}</span>
              ) : null}
              {general && stats.images + stats.pdfs > 0 ? "(" : null}
              {idxActual >= 0 && !general ? <span aria-hidden className="mr-2 text-white/35">·</span> : null}
              {stats.images > 0 ? (
                <button
                  type="button"
                  onClick={onOpenImages}
                  title="Ver todas las imágenes de la temporada"
                  className="inline-flex items-baseline gap-1 font-semibold text-white/90 underline decoration-white/25 underline-offset-2 transition hover:text-[#C8A96B] hover:decoration-[#C8A96B]"
                >
                  <ImageIcon size={13} className="self-center text-[#C8A96B]" aria-hidden />
                  {stats.images === 1 ? "1 imagen" : `${stats.images} imágenes`}
                </button>
              ) : null}
              {stats.images > 0 && stats.pdfs > 0 ? " y " : null}
              {stats.pdfs > 0 ? (
                <button
                  type="button"
                  onClick={onOpenPdfs}
                  title="Ver todos los PDF de la temporada"
                  className="inline-flex items-baseline gap-1 font-semibold text-white/90 underline decoration-white/25 underline-offset-2 transition hover:text-[#C8A96B] hover:decoration-[#C8A96B]"
                >
                  <FileText size={13} className="self-center text-[#C8A96B]" aria-hidden />
                  {/* «PDF» invariable, como se escribe en español (07/11/2026). */}
                  {`${stats.pdfs} PDF`}
                </button>
              ) : null}
              {general && stats.images + stats.pdfs > 0 ? ")" : null}
              {stats.images + stats.pdfs > 0 ? " en " : null}
              <span className="font-semibold tabular-nums text-white/90">{conMaterial}</span> de {tiraSemanas.length} semanas
              {stats.images + stats.pdfs > 0 ? "" : " con material"}
            </span>
            {/* 27/11/2026 (marketing, ronda 11): «semana 9» salía en tres sitios; en el general la última subida la dice la tira («sin subidas desde la semana 9»), con su enlace. */}
          </p>
        ) : null}

        {/*
          CUMPLIMIENTO (20/11/2026, ronda 7, análisis): la lectura visual de la
          temporada —en cuántas semanas están las tres cosas de cada semana—,
          con su base dicha y la última semana completa.
        */}
        {/*
          27/11/2026 (los tres jueces, ronda 11): en el repositorio general el
          cumplimiento es UNA línea con su base («0 de 11 partidos jugados con
          sus tres documentos»), una barra con un tramo por partido —dorado si
          está completo, rojo si le falta algo— y, plegada, la lista de los
          partidos a los que les falta algo, cada uno abriendo su semana.
        */}
        {/*
          05/12/2026 (análisis y marketing): una fila por documento con cuántos
          partidos lo tienen —la conclusión—, en vez de una barra de tramos
          rojos iguales que sólo decía «falta todo». La base se dice: son
          semanas con partido ya jugado (una semana con dos partidos cuenta una),
          por eso puede no coincidir con los partidos de la portada.
        */}
        {/*
          17/12/2026 (estilo visual común, los tres jueces: «48 casillas con “-”
          son un hueco sin datos»): un Bloque con su titular de una línea y un
          Anillo por documento (cada uno abre la semana del último partido que
          lo tiene). La cuadrícula partido × documento y la lista de lo que
          falta, a un plegable; la regla del nombre y la base, al ⓘ.
        */}
        {cumplimiento && general
          ? (() => {
              const partidos = cumplimiento.partidos ?? [];
              const total = partidos.length;
              const filas = [
                { clave: "convocatoria", rotulo: "Convocatoria" },
                { clave: "horario", rotulo: "Horario" },
                { clave: "plan", rotulo: "Plan de partido" },
              ].map((f) => {
                const con = partidos.filter((p) => !p.faltan.includes(f.clave));
                return { ...f, n: con.length, ultimo: con[con.length - 1] };
              });
              const jugados = cumplimiento.jugados ?? 0;
              const base = jugados > cumplimiento.total ? ` (${jugados} partidos: alguna semana tuvo dos)` : "";
              const incompletos = partidos.filter((p) => p.faltan.length);

              return (
                <Bloque
                  className="mt-4 max-w-4xl"
                  titulo="Material de los partidos jugados"
                  frase={`${cumplimiento.completas} de ${cumplimiento.total} semanas con partido tienen sus tres documentos`}
                  info={
                    <>
                      Cuentan las {cumplimiento.total} semanas con partido ya jugado{base}; la de ahora va en su tarjeta, debajo. Cada documento se reconoce por el nombre del archivo: tiene que llevar «convocatoria», «horario» o «plan»; lo subido con otro nombre cuenta como otro material.
                      {cumplimiento.ultima ? ` La última completa: la ${cumplimiento.ultima.toLowerCase()}.` : ""} Toca un anillo para abrir la semana del último partido que lo tiene.
                    </>
                  }
                >
                  <div className="grid max-w-xl grid-cols-3 gap-2">
                    {filas.map((f) => (
                      <button
                        key={f.clave}
                        type="button"
                        disabled={!f.ultimo}
                        onClick={() => {
                          if (f.ultimo) onSelectWeek?.(f.ultimo.id);
                        }}
                        title={f.ultimo ? `${f.rotulo}: el último, ${f.ultimo.partido ? f.ultimo.partido.split(" ")[0] : f.ultimo.nombre.toLowerCase()} · abre su semana` : `${f.rotulo}: ningún archivo con «${f.clave}» en el nombre`}
                        className="flex min-w-0 flex-col items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.02] p-2 text-center transition enabled:hover:border-[#C8A96B]/50 disabled:cursor-default"
                      >
                        <Anillo
                          pct={total ? (f.n / total) * 100 : 0}
                          color={ORO_CP}
                          dentro={<span className="text-[13px]">{`${f.n}/${total}`}</span>}
                          etiqueta={`${f.rotulo}: ${f.n} de ${total} partidos`}
                          tam={64}
                        />
                        <span className="text-[12px] font-medium leading-tight text-white/80">{f.rotulo}</span>
                      </button>
                    ))}
                  </div>

                  {total ? (
                    <details className="group mt-3">
                      <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1.5 text-[13px] font-medium" style={{ color: "var(--rmcf-gold-ink)" }}>
                        <span aria-hidden className="transition group-open:rotate-90">›</span>
                        {`Partido a partido${incompletos.length ? ` · ${incompletos.length} con algo pendiente` : ""}`}
                      </summary>
                      <div className="mt-2 max-w-full overflow-x-auto pb-1 [scrollbar-width:thin]">
                        <table className="border-separate border-spacing-[3px] text-[12px]" aria-label="Cada partido jugado y sus tres documentos">
                          <thead>
                            <tr>
                              <th className="sr-only">Documento</th>
                              {partidos.map((p) => (
                                <th key={p.id} scope="col" className="px-0.5 text-center font-mono font-semibold tabular-nums text-white/65" title={p.partido ?? p.nombre}>
                                  {p.partido ? p.partido.split(" ")[0] : p.nombre.replace(/^semana\s*/i, "S")}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {filas.map((f) => (
                              <tr key={f.clave}>
                                <th scope="row" className="sticky left-0 z-[1] whitespace-nowrap bg-[#121820] pr-2 text-left font-medium text-white/80">
                                  {f.rotulo} <span className="font-mono font-normal tabular-nums text-white/60">{`${f.n}/${total}`}</span>
                                </th>
                                {partidos.map((p) => {
                                  const tiene = !p.faltan.includes(f.clave);
                                  return (
                                    <td key={p.id} className="p-0">
                                      <button
                                        type="button"
                                        onClick={() => onSelectWeek?.(p.id)}
                                        title={`${p.partido ?? p.nombre} · ${f.rotulo}: ${tiene ? "subido" : "falta"} · abre su semana`}
                                        aria-label={`${p.partido ?? p.nombre}, ${f.rotulo}: ${tiene ? "subido" : "falta"}`}
                                        className={`flex h-7 w-7 items-center justify-center rounded-[6px] text-[12px] font-bold transition hover:scale-110 ${
                                          tiene ? "bg-[#C8A96B] text-[#0B0F14]" : "border border-white/25 text-white/45"
                                        }`}
                                      >
                                        {tiene ? <Check size={13} strokeWidth={3} aria-hidden /> : "·"}
                                      </button>
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {incompletos.length ? (
                        <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                          {incompletos.map((p) => (
                            <li key={p.id} className="min-w-0">
                              <button
                                type="button"
                                onClick={() => onSelectWeek?.(p.id)}
                                title="Abre esa semana para subir lo que falta"
                                className="flex min-h-9 w-full min-w-0 items-center gap-2 rounded-lg border border-white/10 px-2.5 py-1.5 text-left text-[12.5px] text-white/80 hover:border-[#C8A96B]/50"
                              >
                                <span className="shrink-0 font-semibold text-white/90">{p.nombre}</span>
                                <span className="min-w-0 flex-1 truncate text-white/70">{p.partido ?? ""}</span>
                                <Pastilla color={ESTADO.mal}>{`falta ${p.faltan.length === 3 ? "todo" : p.faltan.join(" y ")}`}</Pastilla>
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </details>
                  ) : null}
                </Bloque>
              );
            })()
          : null}

        {cumplimiento && !general ? (
          <div className="mt-3 max-w-3xl">
            <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-[13px] text-white/75">
              <span>
                Partidos jugados con convocatoria, horario y plan subidos:{" "}
                <span className="font-semibold tabular-nums text-white/90">
                  {cumplimiento.completas} de {cumplimiento.total}
                </span>
              </span>
              {cumplimiento.ultima ? (
                <span className="text-[12px] text-white/65">{`La última completa: ${cumplimiento.ultima.toLowerCase()}`}</span>
              ) : null}
            </p>
            <div
              className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-white/[0.08]"
              role="img"
              aria-label={`${cumplimiento.completas} de ${cumplimiento.total} semanas con partido jugado tienen convocatoria, horario y plan`}
            >
              <div
                className="h-full rounded-full bg-[#C8A96B]"
                style={{ width: `${cumplimiento.total ? Math.round((cumplimiento.completas / cumplimiento.total) * 100) : 0}%` }}
              />
            </div>
            <p className="mt-1 text-[12px] text-white/60">
              Cuentan sólo las semanas con partido ya jugado (la de ahora va en su tarjeta, debajo); en la tira, a las que les falta algo las subraya una raya roja. Cada cosa se reconoce por el nombre del archivo.
            </p>
          </div>
        ) : null}

        {/*
          LO QUE FALTA ESTA SEMANA (20/11/2026, ronda 5, análisis y marketing):
          en el repositorio general, un titular con verbo y la lista de lo que
          debería haber cada semana, marcando lo que ya está; el botón de subir
          como acción principal y, si hay partido, el Plan y el ABP del rival
          con el rival ya elegido. La última semana con material, en pequeño.
        */}
        {checklist && currentWeek ? (
          <div className={`mt-3 rounded-xl border border-[#C8A96B]/35 bg-[#C8A96B]/[0.07] px-3.5 py-3 ${general ? "" : "max-w-3xl"}`}>
            {(() => {
              /* 06/12/2026: el plan escrito en la plataforma cuenta como hecho (no se marca «falta»). */
              const faltan = checklist.filter((c) => !c.hecho && !c.enPlataforma);
              const lista = faltan.map((c) => `${c.texto === "Convocatoria" ? "la" : "el"} ${c.texto.toLowerCase()}`);
              const unidas = lista.length > 1 ? `${lista.slice(0, -1).join(", ")} y ${lista[lista.length - 1]}` : lista[0];
              /* 27/11/2026 (jueces): un solo bloque con la cuenta y el partido («Faltan 3 cosas para la J14 en Rayo Majadahonda»); la lista con los botones va debajo. */
              const cuantas = faltan.length === 1 ? "1 cosa" : `${faltan.length} cosas`;
              const semanaRotulo = currentWeek.week.toLowerCase();
              /* 27/11/2026 (marketing, ronda 9): una sola cifra de arranque, «0 de 3 subidas», con su base. */
              const hechas = checklist.length - faltan.length;
              const titular = faltan.length
                ? general
                  ? `Esta semana · ${hechas} de ${checklist.length} subidas${partidoActual ? ` para la ${partidoActual}` : ""}`
                  : `${semanaRotulo.charAt(0).toUpperCase()}${semanaRotulo.slice(1)} · ${faltan.length === 1 ? "falta" : "faltan"} ${cuantas}${partidoActual ? ` para la ${partidoActual}` : ""}`
                : `${semanaRotulo.charAt(0).toUpperCase()}${semanaRotulo.slice(1)} · ya está todo lo de cada semana`;

              return (
                <>
                  {general ? (
                    /* 17/12/2026 (estilo visual común): titular de una línea con la cifra; lo que falta y las fechas, al ⓘ. */
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">Esta semana</h2>
                      <InfoTip etiqueta="Lo que falta esta semana">
                        {faltan.length
                          ? `Falta${faltan.length === 1 ? "" : "n"} ${unidas} (${semanaRotulo}${weekRangeLabel(currentWeek) ? `, ${weekRangeLabel(currentWeek)}` : ""}). `
                          : "Ya está todo lo de cada semana. "}
                        Cada documento se reconoce por el nombre del archivo; se sube con el tipo ya elegido. JPG, PNG, WEBP o PDF, hasta 20 archivos por subida.
                      </InfoTip>
                      <p className="basis-full text-base font-semibold leading-snug text-white sm:text-lg">
                        {`${partidoActual ? `${partidoActual.split(" (")[0]} · ` : ""}${hechas} de ${checklist.length} subidos`}
                      </p>
                    </div>
                  ) : (
                  <p className="text-[15px] font-semibold leading-snug text-white/90">
                    {titular}
                    {faltan.length ? (
                      <span className="font-normal text-white/70">
                        {general ? `: falta${faltan.length === 1 ? "" : "n"} ${unidas} (${semanaRotulo}${weekRangeLabel(currentWeek) ? `, ${weekRangeLabel(currentWeek)}` : ""}).` : `: ${unidas}.`}
                      </span>
                    ) : (
                      "."
                    )}
                  </p>
                  )}

                  {/*
                    20/11/2026 (ronda 7, los tres jueces): la lista de comprobación
                    con casilla, y cada cosa que falta abre su propia subida con el
                    tipo ya elegido. Fuera el botón «Subir a la semana N»: con la
                    zona de abajo eran dos subidas iguales. El Plan de partido,
                    además, lleva al plan de este rival para hacerlo o bajarlo.
                  */}
                  <input
                    ref={entradaRef}
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    className="hidden"
                    onChange={(e) => {
                      const archivos = Array.from(e.target.files ?? []);
                      e.target.value = "";
                      if (archivos.length) onSubirTipo?.(tipoRef.current, archivos);
                    }}
                  />
                  <ul className={`mt-2.5 ${general ? "grid gap-2 lg:grid-cols-3" : "space-y-1.5"}`} aria-label="Lo que debería haber cada semana">
                    {checklist.map((c) => (
                      <li
                        key={c.texto}
                        className={`flex min-h-11 min-w-0 flex-col items-stretch gap-x-3 gap-y-1.5 rounded-lg border px-3 ${general ? "py-2.5 sm:flex-row sm:flex-wrap sm:items-center lg:flex-col lg:items-stretch" : "py-1.5 sm:flex-row sm:flex-wrap sm:items-center"} ${
                          c.hecho ? "border-[#C8A96B]/50" : c.enPlataforma ? "border-[#3FA66B]/55" : "border-white/20"
                        }`}
                      >
                        <span className="inline-flex min-w-0 flex-1 items-center gap-2 text-[14px] font-medium text-white/85">
                          {/* 27/11/2026 (fútbol, ronda 11): en el repositorio general, un icono de estado y no una casilla vacía que parecía para marcar. */}
                          {/* 17/12/2026 (estilo visual común): en el general el estado va en una Pastilla, detrás del nombre. */}
                          {general ? null : (
                            <span
                              aria-hidden
                              className={`inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border ${
                                c.hecho ? "border-[#C8A96B] bg-[#C8A96B] text-[#0B0F14]" : "border-white/45"
                              }`}
                            >
                              {c.hecho ? <Check size={13} strokeWidth={3} /> : null}
                            </span>
                          )}
                          {c.texto}
                          {/* 06/12/2026 (fútbol): el plan ya escrito en la plataforma, en verde y sin «falta». */}
                          {general ? (
                            <span className="ml-auto shrink-0">
                              <Pastilla color={c.hecho ? ESTADO.bien : c.enPlataforma ? ESTADO.bien : ESTADO.mal}>
                                {c.hecho ? "subido" : c.enPlataforma ? "en la plataforma" : "falta"}
                              </Pastilla>
                            </span>
                          ) : !c.hecho && c.enPlataforma ? (
                            <span className="text-[12px] font-semibold" style={{ color: "var(--av-exito)" }}>
                              · en la plataforma
                            </span>
                          ) : (
                            <span className={`text-[12px] font-normal ${c.hecho ? "text-white/65" : "text-white/60"}`}>
                              {c.hecho ? "· subido" : "· falta"}
                            </span>
                          )}
                        </span>
                        {c.texto === "Plan de partido" && c.href ? (
                          <Link
                            href={c.href}
                            className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-[13px] transition ${
                              c.enPlataforma
                                ? "border-[#3FA66B]/60 bg-[#3FA66B]/10 font-semibold hover:bg-[#3FA66B]/20"
                                : "border-white/15 font-medium text-white/80 hover:bg-white/[0.06] hover:text-white"
                            }`}
                            style={c.enPlataforma ? { color: "var(--av-exito)" } : undefined}
                          >
                            <ClipboardCheck size={14} className={c.enPlataforma ? "" : "text-[#C8A96B]"} aria-hidden />
                            {c.enPlataforma ? "Abrir" : partidoActual ? `Hacer el de la ${partidoActual.split(" ")[0]} en la app` : "Hacer el plan en la app"}
                          </Link>
                        ) : null}
                        {onSubirTipo && !c.hecho ? (
                          <button
                            type="button"
                            disabled={subiendo}
                            onClick={() => pideArchivos(c.texto)}
                            /* 17/12/2026 (estilo visual común): en el general, un solo botón en oro (abajo); el de cada tarjeta, neutro y corto. */
                            title={`Subir ${c.texto === "Convocatoria" ? "la" : "el"} ${c.texto.toLowerCase()}`}
                            className={
                              c.enPlataforma
                                ? "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium text-white/70 underline decoration-white/25 underline-offset-2 transition hover:text-white disabled:opacity-50"
                                : general
                                  ? "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-white/15 px-3 text-[13px] font-medium text-white/85 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-50"
                                  : "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-[#C8A96B] px-3 text-[13px] font-semibold text-[#0B0F14] transition hover:brightness-110 disabled:opacity-50"
                            }
                          >
                            {subiendo ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <UploadCloud size={14} className={general && !c.enPlataforma ? "text-[#C8A96B]" : ""} aria-hidden />}
                            {general && !c.enPlataforma ? "Subir" : `Subir ${c.texto === "Convocatoria" ? "la" : "el"} ${c.texto.toLowerCase()}`}
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ul>

                  {general && onSubirTipo ? (
                    /*
                      17/12/2026 (estilo visual común, los tres jueces: «tres botones
                      en oro iguales compiten»): un solo botón en oro, con el tipo
                      elegido en Segmentos (de entrada, el primero que falta); los
                      accesos de «Preparar el partido», a un «Ir a ▾».
                    */
                    (() => {
                      const primeroQueFalta = faltan.find((c) => !c.hecho)?.texto ?? "otro";
                      const elegido = tipoSubida || primeroQueFalta;
                      const opciones = [
                        ...checklist.map((c) => ({ k: c.texto, t: c.texto === "Plan de partido" ? "Plan" : c.texto })),
                        { k: "otro", t: "Otro" },
                      ];
                      return (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <Segmentos etiqueta="Qué se sube" valor={elegido} onCambia={setTipoSubida} opciones={opciones} pequeño />
                          <button
                            type="button"
                            disabled={subiendo}
                            onClick={() => pideArchivos(elegido === "otro" ? null : elegido)}
                            title="JPG · PNG · WEBP · PDF · hasta 20 archivos"
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#C8A96B] px-3.5 text-[13px] font-semibold text-[#0B0F14] transition hover:brightness-110 disabled:opacity-50"
                          >
                            {subiendo ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <UploadCloud size={15} aria-hidden />}
                            {elegido === "otro" ? "Subir otro material" : `Subir ${elegido === "Convocatoria" ? "la" : "el"} ${elegido.toLowerCase()}`}
                          </button>
                          {enlacesRival.length ? (
                            <span className="sm:ml-auto">
                              <Desplegable etiqueta="Preparar el partido" boton={<>Preparar el partido ▾</>}>
                                {(cierra) => (
                                  <ul className="grid gap-0.5">
                                    {enlacesRival.map((e) => (
                                      <li key={e.href}>
                                        <Link href={e.href} onClick={cierra} role="menuitem" className="flex min-h-10 items-center justify-between gap-2 rounded-lg px-2.5 text-[13px] font-medium text-white/85 hover:bg-white/[0.06] hover:text-white">
                                          {e.texto}
                                          <ArrowRight size={14} className="text-white/45" aria-hidden />
                                        </Link>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </Desplegable>
                            </span>
                          ) : null}
                        </div>
                      );
                    })()
                  ) : (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {onSubirTipo ? (
                      <button
                        type="button"
                        disabled={subiendo}
                        onClick={() => pideArchivos(null)}
                        title="JPG · PNG · WEBP · PDF · hasta 20 archivos"
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[13px] font-medium text-white/80 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-50"
                      >
                        <UploadCloud size={15} className="text-[#C8A96B]" aria-hidden />
                        Otro material
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onGoToCurrentWeek}
                        className="inline-flex min-h-10 w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-[#C8A96B] px-3.5 text-[13px] font-semibold text-[#0B0F14] transition hover:brightness-110 sm:w-auto"
                      >
                        <UploadCloud size={15} aria-hidden />
                        {`Subir a la ${currentWeek.week.toLowerCase()}`}
                      </button>
                    )}
                    {/* 27/11/2026 (fútbol y marketing, ronda 9): subir a la izquierda; los enlaces a otras pantallas, aparte, con su rótulo y su flecha. */}
                    {enlacesRival.length ? (
                      <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 sm:ml-auto">
                        <span className="text-[12px] font-semibold uppercase tracking-[0.1em] text-white/60">Preparar el partido</span>
                        {/* 14/12/2026 (marketing): de texto suelto a botones con icono. */}
                        {enlacesRival.map((e) => (
                          <Link
                            key={e.href}
                            href={e.href}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#C8A96B]/35 px-2.5 text-[13px] font-semibold transition hover:bg-[#C8A96B]/10"
                            style={{ color: "var(--rmcf-gold-ink)" }}
                          >
                            {e.texto}
                            <ArrowRight size={14} aria-hidden />
                          </Link>
                        ))}
                      </span>
                    ) : null}
                  </div>
                  )}

                  {onSubirTipo && !general ? (
                    <p className="mt-2 text-[12px] text-white/65">JPG · PNG · WEBP · PDF · hasta 20 archivos por subida.</p>
                  ) : null}

                  {!onSubirTipo && actualVacia && ultimaConMaterial ? (
                    <p className="mt-2 text-[12.5px] text-white/65">
                      Último material:{" "}
                      <button
                        type="button"
                        onClick={() => onSelectWeek?.(ultimaConMaterial.id)}
                        className="font-medium text-white/80 underline decoration-white/25 underline-offset-2 hover:text-[#C8A96B]"
                      >
                        {ultimaConMaterial.week.toLowerCase()}
                        {weekRangeLabel(ultimaConMaterial) ? ` (${weekRangeLabel(ultimaConMaterial)})` : ""}
                      </button>
                    </p>
                  ) : null}
                </>
              );
            })()}
          </div>
        ) : null}

        {!checklist && tiraSemanas.length > 1 && ultimaConMaterial && sinSubir >= 2 && actualVacia ? (
          <div className="mt-3 flex max-w-3xl flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-[#C8A96B]/35 bg-[#C8A96B]/[0.07] px-3.5 py-2.5 text-[13.5px] leading-snug text-white/80">
            <span className="min-w-0 flex-1">
              Sin subidas desde la{" "}
              <button
                type="button"
                onClick={() => onSelectWeek?.(ultimaConMaterial.id)}
                className="font-semibold text-white/90 underline decoration-white/25 underline-offset-2 transition hover:text-[#C8A96B] hover:decoration-[#C8A96B]"
                title="Abre la última semana con material"
              >
                {ultimaConMaterial.week.toLowerCase()}
                {weekRangeLabel(ultimaConMaterial) ? ` (${weekRangeLabel(ultimaConMaterial)})` : ""}
              </button>
              : hace <span className="font-semibold tabular-nums text-white/90">{sinSubir}</span> semanas.
            </span>
            <button
              type="button"
              onClick={onGoToCurrentWeek}
              className="inline-flex min-h-10 w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-[#C8A96B] px-3.5 text-[13px] font-semibold text-[#0B0F14] transition hover:brightness-110 sm:w-auto"
            >
              <UploadCloud size={15} aria-hidden />
              {currentWeek ? `Subir a la ${currentWeek.week.toLowerCase()}` : "Subir"}
            </button>
          </div>
        ) : null}

        {tiraSemanas.length > 1 && (
          <>
            {/* 17/11/2026: en el móvil, cuántas semanas quedan a la izquierda (la tira abre en la actual). */}
            {/* 27/11/2026 (análisis y marketing, ronda 11): la conclusión de la tira, en palabras, antes de las casillas. */}
            {general ? (
              /* 17/12/2026 (estilo visual común): rótulo con su ⓘ (la leyenda de los cinco estados y «toca una para abrirla») y la última subida al lado. */
              <div className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1">
                <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">{`Semanas 1 a ${tiraSemanas.length}`}</h2>
                <InfoTip etiqueta="Cómo se lee la tira de semanas">
                  <span className="block">Toca una semana para abrirla.</span>
                  <span className="mt-1.5 flex flex-col gap-1">
                    <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded-[3px] bg-[#C8A96B]" /> con material (dentro, cuántos archivos)</span>
                    <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded-[3px] border border-white/30" /> sin material</span>
                    <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded-[3px] border-2 border-[#C8A96B] bg-[#C8A96B]/30" /> esta semana</span>
                    <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded-[3px] border border-white/30 shadow-[inset_0_-3px_0_rgba(220,80,70,0.8)]" /> partido sin sus tres cosas</span>
                    <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded-[3px] border border-dashed border-white/30" /> sin partido</span>
                  </span>
                </InfoTip>
                {ultimaCon >= 0 && sinSubir >= 2 ? (
                  <span className="text-[13px] text-white/65">
                    Sin subidas desde la{" "}
                    <button
                      type="button"
                      onClick={() => onSelectWeek?.(tiraSemanas[ultimaCon].id)}
                      title="Abre la última semana con material"
                      className="font-semibold text-white/90 underline decoration-white/25 underline-offset-2 hover:text-[#C8A96B] hover:decoration-[#C8A96B]"
                    >
                      {(tiraSemanas[ultimaCon].nombre || `semana ${ultimaCon + 1}`).toLowerCase()}
                    </button>
                  </span>
                ) : null}
                {quedanAntes > 0 ? (
                  <button
                    type="button"
                    onClick={() => tiraRef.current?.scrollTo({ left: 0, behavior: "smooth" })}
                    className="text-[12.5px] font-semibold text-[#C8A96B] underline-offset-2 hover:underline sm:hidden"
                  >
                    ← {quedanAntes} más a la izquierda
                  </button>
                ) : null}
              </div>
            ) : null}
            {general ? null : (
            <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-white/65">
              <span className="font-semibold uppercase tracking-[0.14em] text-white/70">
                Semanas 1 a {tiraSemanas.length}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-[3px] bg-[#C8A96B]" /> con material
              </span>
              {/* 20/11/2026 (ronda 5, fútbol y marketing): el circulito de cada casilla, en la leyenda: cuántos archivos tiene. */}
              {/* 20/11/2026 (ronda 7): en el repositorio general la cuenta va dentro de la casilla, debajo del número. */}
              <span className={`items-center gap-1.5 ${general ? "hidden" : "inline-flex"}`}>
                <span
                  aria-hidden
                  className="siempre-oscuro inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[11px] font-bold tabular-nums"
                  style={{ background: "#0B0F14", color: "#C8A96B", border: "1px solid #C8A96B" }}
                >
                  3
                </span>
                archivos de la semana
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-[3px] border border-white/30" /> sin material
              </span>
              {general ? (
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-3 w-3 rounded-[3px] border-2 border-[#C8A96B] bg-[#C8A96B]/30" /> esta semana
                </span>
              ) : null}
              {general ? (
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-3 w-3 rounded-[3px] border border-white/30 shadow-[inset_0_-3px_0_rgba(220,80,70,0.8)]" /> partido sin sus tres cosas
                </span>
              ) : null}
              {general ? (
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-3 w-3 rounded-[3px] border border-dashed border-white/30" /> sin partido
                </span>
              ) : null}

              {quedanAntes > 0 ? (
                <button
                  type="button"
                  onClick={() => tiraRef.current?.scrollTo({ left: 0, behavior: "smooth" })}
                  className="font-semibold text-[#C8A96B] underline-offset-2 hover:underline sm:hidden"
                >
                  ← {quedanAntes} más a la izquierda
                </button>
              ) : null}
            </p>
            )}

            {/* Cada casilla con su número, 44 px en el móvil y 36 en escritorio, y con material lleva además
                una marca (30/10/2026): el color solo no vale en modo día ni con daltonismo. */}
            <div
              ref={tiraRef}
              /* 11/12/2026 (fútbol: «en el móvil sólo se ven de la 21 a la 24»): en el repositorio general, rejilla de 8 columnas que se ve entera, sin deslizar. */
              className={
                general
                  ? "mt-2 grid max-w-full grid-cols-8 items-center gap-x-1 gap-y-6 pb-5 pt-1.5 sm:flex sm:flex-wrap sm:gap-1.5"
                  : `-mx-1 mt-2 flex max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto px-1 pb-5 pt-1.5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 ${
                      quedanAntes > 0 ? "[mask-image:linear-gradient(90deg,transparent,#000_28px)] sm:[mask-image:none]" : ""
                    }`
              }
              role="group"
              aria-label="Semanas con y sin material"
            >
              {tiraSemanas.map((semana, i) => {
                /* 20/11/2026 (análisis): qué hay dentro, no sólo si hay algo. */
                const contenido = semana.conMaterial
                  ? [
                      semana.imagenes ? (semana.imagenes === 1 ? "1 imagen" : `${semana.imagenes} imágenes`) : "",
                      semana.pdfs ? `${semana.pdfs} PDF` : "",
                    ].filter(Boolean).join(" y ") || "con material"
                  : "sin material";
                const detalle = [semana.nombre, semana.fechas, semana.partido, contenido].filter(Boolean);

                const archivos = (semana.imagenes ?? 0) + (semana.pdfs ?? 0);

                /*
                  CASILLA DEL REPOSITORIO GENERAL (20/11/2026, ronda 7, los tres
                  jueces): 44 px, el número arriba y la cuenta dentro, a 11 px,
                  debajo («3 arch.»; «vacía» si no hay nada), en vez del
                  circulito de 8 px montado encima. La semana en curso, rellena.
                */
                if (general) {
                  return (
                    <button
                      key={semana.id}
                      type="button"
                      data-actual={semana.actual ? "1" : undefined}
                      onClick={() => onSelectWeek?.(semana.id)}
                      title={detalle.join(" · ")}
                      aria-label={detalle.join(", ")}
                      aria-current={semana.actual ? "true" : undefined}
                      className={`relative flex h-12 w-full min-w-0 shrink-0 flex-col items-center justify-center rounded-[8px] leading-none tabular-nums transition hover:scale-105 ${semana.conMaterial || semana.actual ? "sm:w-12" : "sm:w-9"} ${semana.faltaAlgo ? "shadow-[inset_0_-3px_0_rgba(220,80,70,0.8)]" : ""} ${
                        semana.actual
                          ? "border-2 border-[#C8A96B] bg-[#C8A96B]/30 text-white"
                          : semana.conMaterial
                            ? "bg-[#C8A96B] text-[#0B0F14]"
                            : semana.conPartido
                              ? "border border-white/30 bg-white/[0.04] text-white/80"
                              : "border border-dashed border-white/20 text-white/55"
                      }`}
                    >
                      <span className="font-mono text-[14px] font-semibold">{i + 1}</span>
                      {/* 27/11/2026 (jueces): «vacía» catorce veces seguidas parecía un fallo; la semana sin material lleva sólo su número (la leyenda dice «sin material»). */}
                      {semana.conMaterial ? (
                        <span className={`mt-1 text-[11px] font-medium ${semana.actual ? "text-white/65" : ""}`}>{`${archivos || ""} arch.`.trim()}</span>
                      ) : null}
                      {semana.actual && (
                        <span
                          aria-hidden
                          /* En la rejilla del móvil, pegado al borde si cae en la primera o la última columna (no se sale de la pantalla). */
                          className={`pointer-events-none absolute -bottom-[18px] whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.08em] text-[#C8A96B] sm:left-1/2 sm:right-auto sm:-translate-x-1/2 ${
                            i % 8 === 7 ? "right-0" : i % 8 === 0 ? "left-0" : "left-1/2 -translate-x-1/2"
                          }`}
                        >
                          {partidoActual ? `ahora · ${partidoActual.split(" ")[0]}` : "ahora"}
                        </span>
                      )}
                    </button>
                  );
                }

                return (
                  <button
                    key={semana.id}
                    type="button"
                    data-actual={semana.actual ? "1" : undefined}
                    onClick={() => onSelectWeek?.(semana.id)}
                    /* 17/11/2026 (fútbol): al pasar por encima y al leerla, sus fechas y su partido. */
                    title={detalle.join(" · ")}
                    aria-label={detalle.join(", ")}
                    className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-[8px] text-[14px] font-semibold tabular-nums transition hover:scale-110 sm:h-9 sm:w-9 sm:text-[13px] ${
                      /* 11/11/2026 (fútbol): el dorado del club, no un verde fuera de la paleta. */
                      semana.conMaterial
                        ? "bg-[#C8A96B] text-[#0B0F14]"
                        : "border border-white/20 bg-white/[0.04] text-white/60"
                    } ${semana.actual ? "ring-2 ring-white/70 ring-offset-1 ring-offset-[#0B0F14]" : ""}`}
                  >
                    {i + 1}
                    {/* La semana en curso, dicha y no sólo con el aro (07/11/2026). */}
                    {semana.actual && (
                      <span
                        aria-hidden
                        className="pointer-events-none absolute -bottom-[18px] left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.08em] text-[#C8A96B]"
                      >
                        {/* 20/11/2026 (ronda 5, marketing): con su jornada, si la hay. */}
                        {partidoActual ? `ahora · ${partidoActual.split(" ")[0]}` : "ahora"}
                      </span>
                    )}
                    {semana.conMaterial && (
                      <span
                        aria-hidden
                        className="siempre-oscuro absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[11px] font-bold tabular-nums leading-none"
                        style={{ background: "#0B0F14", color: "#C8A96B", border: "1px solid #C8A96B" }}
                      >
                        {(semana.imagenes ?? 0) + (semana.pdfs ?? 0) || <Check size={9} strokeWidth={3} />}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2 sm:mt-6">
          {/*
            30/10/2026: en la semana en curso la acción principal es subir a
            ella; abrir la última con material se queda sólo en la tarjeta
            «Lo último subido», de abajo (antes salía dos veces).
            17/11/2026 (fútbol): fuera «Actualizar» en el repositorio (la
            lectura ya se renueva sola) y lo de la temporada en un solo
            control con dos opciones, con sus recuentos.
          */}

          {currentWeek && weekHasFiles(currentWeek) && (
            <button
              type="button"
              onClick={onGoToCurrentWeek}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-4 text-sm font-medium text-[#C8A96B] transition hover:bg-[#C8A96B]/20"
            >
              <CalendarCheck size={17} />
              {`Esta semana · ${currentWeek.week}`}
            </button>
          )}

          {area !== "general" && (
            <button
              type="button"
              onClick={onReload}
              title="Volver a leer las semanas"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-4 text-sm font-medium text-white/75 transition hover:bg-white/[0.06] hover:text-white"
            >
              <RefreshCw size={16} />
              Actualizar
            </button>
          )}

          {/* 20/11/2026: las cifras de la temporada ya van en la línea de estado, de arriba. */}
          {tiraSemanas.length <= 1 && stats.images + stats.pdfs > 0 && (
            <div className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-white/15 p-1" role="group" aria-label="Todo lo de la temporada">
              <span className="px-2 text-[12.5px] font-medium text-white/60">De la temporada</span>
              {stats.images > 0 && (
                <button
                  type="button"
                  onClick={onOpenImages}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-white/85 transition hover:bg-white/[0.08] hover:text-white"
                >
                  <ImageIcon size={15} className="text-[#C8A96B]" aria-hidden />
                  {stats.images === 1 ? "1 imagen" : `${stats.images} imágenes`}
                </button>
              )}
              {stats.pdfs > 0 && (
                <button
                  type="button"
                  onClick={onOpenPdfs}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-white/85 transition hover:bg-white/[0.08] hover:text-white"
                >
                  <FileText size={15} className="text-[#C8A96B]" aria-hidden />
                  {`${stats.pdfs} PDF`}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
