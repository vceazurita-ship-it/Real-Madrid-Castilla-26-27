"use client";

/*
| VOLUMEN O ACIERTO EN EL CÓRNER (29/11/2026, idea de X)
|
| Plano de los equipos de su grupo: córners a favor por partido (X) y goles de
| córner por cada 100 córners (Y), con el rival resaltado y las dos medias de
| la liga. Decide si el plan sin balón tiene que evitar córners (es de acierto:
| el riesgo está en cada córner concedido) o basta con defenderlos (es de
| volumen: saca muchos y marca lo normal).
|
| - Todo de Opta (`opta:equipos`): `Corners` y `GoalCrnrs`. GoalCrnrs cuenta
|   el gol cuyo primer remate o segunda jugada nace del córner; los penaltis
|   no entran (van en PenGoal).
| - Partidos: sus filas de `opta:partidos` (como en el resto del panel); si no
|   hay, `GM`.
| - Grupo: el suyo, deducido de quién ha jugado contra quién.
| - Medias: X, la media de los equipos; Y, la de la liga en conjunto (todos sus
|   goles de córner entre todos sus córners), que no se la lleva un equipo con
|   pocos córners.
| - Bandas: «muchos/pocos» córners si se separa un 10 % de la media; «marca
|   mucho/poco» si se separa un 25 % y con 2 goles o más (con 0-1 no se afirma
|   acierto). Sin eso, «en la media».
*/

import { useCallback, useMemo, useState } from "react";
import { SlidersHorizontal, Target } from "lucide-react";

import { Panel } from "@/components/abp/ui";
import { EscudoPunto, ladoEscudo, useEscudos } from "@/components/data/graficas";
import { useModoEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { FONDO_ROTULO, InterruptorNombres, colocaRotulos, useEscudosVisibles, type ModoRotulos } from "@/components/data/visual/InterruptorNombres";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { aObjetos, DOCS_OPTA, num, type TablaOpta } from "@/lib/opta";
import { casaEquipo } from "@/lib/opta-eventos";
import { gruposDePartidos } from "@/lib/opta-abp";
import { nombreEquipo } from "@/lib/rivals/nombre-equipo";
import { chipInk } from "@/lib/theme";
import { Desplegable, ESTADO, InfoTip, Pastilla } from "@/components/ui/kit";

type PuntoCorner = { id: string; nombre: string; partidos: number; corners: number; goles: number; x: number; y: number };

const ORO = "#C8A96B";
const coma = (n: number, d = 1) => n.toFixed(d).replace(".", ",");

export type PerfilCorner = "volumen" | "acierto" | "ambos" | "poco" | "media";

/** Con menos goles de córner, el acierto es tendencia (28/12/2026; la misma vara que los goles a balón parado de la pantalla). */
const GOLES_TENDENCIA = 10;

/** Lectura del rival frente a las dos medias (exportada para la ayuda y pruebas). */
export function perfilCorner(p: { x: number; y: number; goles: number }, mediaX: number, mediaY: number): PerfilCorner {
  const muchos = p.x > mediaX * 1.1;
  const pocos = p.x < mediaX * 0.9;
  const marcaMucho = p.goles >= 2 && p.y > mediaY * 1.25;
  const marcaPoco = p.y < mediaY * 0.75;
  if (muchos && marcaMucho) return "ambos";
  if (muchos && !marcaMucho) return "volumen";
  if (!muchos && marcaMucho) return "acierto";
  if (pocos && marcaPoco) return "poco";
  return "media";
}

export function VolumenAciertoCorner({ equipo, id }: { equipo: string; id?: string }) {
  const { docs } = useDocsOpta<[TablaOpta, TablaOpta]>(DOCS_OPTA.equipos, DOCS_OPTA.partidos);
  const [equiposT, partidosT] = docs;
  const [encima, setEncima] = useState<string | null>(null);
  /* Mandos (04/12/2026): nombres Destacados (el rival y el Castilla) · Todos · Ninguno; Escudo · Nombre · Ambos; escudos de todos o sólo los implicados. */
  const [rotulos, setRotulos] = useState<ModoRotulos>("destacados");
  const [conEscudos, setConEscudos] = useEscudosVisibles();
  const [modoEquipo] = useModoEquipo();
  const escudoReal = useEscudos();
  /* 01/12/2026 (S23): el lienzo se dibuja al ancho real de la caja; a 360 px el viewBox de 640 dejaba los textos en 6 px. */
  const [anchoCaja, setAnchoCaja] = useState(0);
  const refCaja = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    setAnchoCaja(Math.round(el.getBoundingClientRect().width));
    const ro = new ResizeObserver(([e]) => setAnchoCaja(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const datos = useMemo(() => {
    if (!equipo || !equiposT) return null;
    const filas = aObjetos(equiposT);
    const rivalId = casaEquipo(equipo, filas.map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") })));
    if (!rivalId) return null;
    const grupos = gruposDePartidos(partidosT);
    const g = grupos.get(rivalId);
    const filasP = aObjetos(partidosT);
    const jugados = (t: string) => filasP.filter((f) => String(f.teamId) === t).length;

    const puntos: PuntoCorner[] = filas
      .filter((f) => g == null || grupos.get(String(f.teamId)) === g)
      .map((f) => {
        const tid = String(f.teamId ?? "");
        const partidos = jugados(tid) || num(f.GM) || 0;
        const corners = Math.max(0, Math.round(num(f.Corners) ?? 0));
        const goles = Math.max(0, Math.round(num(f.GoalCrnrs) ?? 0));
        return { id: tid, nombre: nombreEquipo(String(f.equipo ?? "")), partidos, corners, goles, x: partidos ? corners / partidos : 0, y: corners ? (goles / corners) * 100 : 0 };
      })
      .filter((p) => p.partidos > 0 && p.corners > 0);

    const rival = puntos.find((p) => p.id === rivalId);
    if (!rival || puntos.length < 5) return null;
    const mediaX = puntos.reduce((s, p) => s + p.x, 0) / puntos.length;
    const totC = puntos.reduce((s, p) => s + p.corners, 0);
    const totG = puntos.reduce((s, p) => s + p.goles, 0);
    const mediaY = totC ? (totG / totC) * 100 : 0;
    const puestoY = puntos.filter((p) => p.y > rival.y).length + 1;
    const puestoX = puntos.filter((p) => p.x > rival.x).length + 1;
    return { puntos, rival, mediaX, mediaY, puestoX, puestoY, perfil: perfilCorner(rival, mediaX, mediaY) };
  }, [equipo, equiposT, partidosT]);

  if (!datos) return null;

  const { puntos, rival, mediaX, mediaY, puestoX, puestoY, perfil } = datos;
  /* En el móvil (caja < 520 px): lienzo a su ancho, sin rótulos de cuadrante ni nombres de otros equipos salvo el tocado; textos ≥ 11 px. */
  const compacto = anchoCaja > 0 && anchoCaja < 520;
  const W = compacto ? Math.max(280, anchoCaja) : 640;
  const H = compacto ? Math.round(W * 0.8) : 400;
  const M = compacto ? { l: 34, r: 10, t: 22, b: 40 } : { l: 50, r: 18, t: 24, b: 46 };
  const maxX = Math.max(...puntos.map((p) => p.x), mediaX) * 1.08;
  const minX = Math.max(0, Math.min(...puntos.map((p) => p.x), mediaX) * 0.9);
  const maxY = Math.max(...puntos.map((p) => p.y), mediaY, 1) * 1.12;
  const px = (v: number) => M.l + ((v - minX) / (maxX - minX || 1)) * (W - M.l - M.r);
  const py = (v: number) => M.t + (H - M.t - M.b) - (v / maxY) * (H - M.t - M.b);
  const nTicks = compacto ? 3 : 5;
  const ticksX = Array.from({ length: nTicks }, (_, i) => minX + ((maxX - minX) * i) / (nTicks - 1));
  const ticksY = Array.from({ length: nTicks }, (_, i) => (maxY * i) / (nTicks - 1));
  const activo = puntos.find((p) => p.id === encima);
  const esNuestro = (p: PuntoCorner) => /castilla/i.test(p.nombre);
  /* 27/12/2026 (análisis): el líder de cada eje lleva su nombre aunque sea de fondo. */
  const liderX = puntos.reduce((a, b) => (b.x > a.x ? b : a)).id;
  const liderY = puntos.reduce((a, b) => (b.y > a.y ? b : a)).id;
  const esLider = (p: PuntoCorner) => p.id === liderX || p.id === liderY;
  const rolDe = (p: PuntoCorner) => (p.id === rival.id ? "comparado" : esNuestro(p) ? "nuestro" : "fondo") as "comparado" | "nuestro" | "fondo";
  const escudoDe = (p: PuntoCorner) => (modoEquipo !== "nombre" && (conEscudos || rolDe(p) !== "fondo") ? escudoReal(p.nombre) : null);
  const radioDe = (p: PuntoCorner) => (escudoDe(p) ? ladoEscudo(rolDe(p)) / 2 + (rolDe(p) === "fondo" ? 2 : 4) : p.id === rival.id ? (compacto ? 7 : 8) : compacto ? 4 : 5);
  const hayEscudos = modoEquipo !== "nombre" && puntos.some((p) => escudoReal(p.nombre));
  /*
  | 10/12/2026 (fútbol): a 390 px el rótulo del rival tapaba «media 4,7». Los
  | rótulos de las dos rayas de la media cuentan ya como sitio ocupado.
  */
  const cajaMedia = (x: number, y: number, texto: string, ancla: "start" | "end") => {
    const w = texto.length * 11 * 0.58 + 2;

    return { x0: ancla === "start" ? x : x - w, x1: ancla === "start" ? x + w : x, y0: y - 11, y1: y + 2 };
  };
  const ocupadoMedias = [cajaMedia(px(mediaX) + 4, M.t + 10, `media ${coma(mediaX)}`, "start"), cajaMedia(px(maxX) - 2, py(mediaY) - 5, `media ${coma(mediaY)}`, "end")];
  const sitios = colocaRotulos(
    [...puntos]
      .sort((a, b) => Number(b.id === rival.id) - Number(a.id === rival.id))
      /* «Escudo»: el escudo ya dice quién es; sólo llevan nombre el rival y el Castilla. */
      .filter((p) => !(modoEquipo === "escudo" && escudoDe(p) && rolDe(p) === "fondo" && !esLider(p)))
      .map((p) => ({ id: p.id, x: px(p.x), y: py(p.y), r: radioDe(p), texto: p.nombre, destacado: rolDe(p) !== "fondo" || esLider(p), letra: p.id === rival.id ? 14 : compacto ? 11 : 12 })),
    rotulos,
    { ancho: W, alto: H - M.b + 4, ocupado: ocupadoMedias },
  );

  const nombre = rival.nombre;
  const cifras = `${coma(rival.x)} córners por partido (media ${coma(mediaX)}; ${puestoX}.º de ${puntos.length}) y ${coma(rival.y)} goles por cada 100 córners (media ${coma(mediaY)}; ${puestoY}.º): ${rival.goles} ${rival.goles === 1 ? "gol" : "goles"} en ${rival.corners} córners`;
  const lectura: Record<PerfilCorner, { titulo: string; frase: string; plan: string; riesgo: boolean }> = {
    acierto: {
      titulo: "Es de acierto",
      frase: `${nombre} saca pocos córners o los normales, pero marca muchos de cada uno.`,
      plan: "El riesgo está en cada córner que le concedamos, no en cuántos le concedemos: sin balón, evitar córners (despejar a banda, no tirarla fuera bajo presión) y cada córner, defendido como si fuera ocasión.",
      riesgo: true,
    },
    ambos: {
      titulo: "De volumen y de acierto",
      frase: `${nombre} saca muchos córners y además marca más que la media en cada uno.`,
      plan: "Doble aviso: saca muchos córners y marca más que la media en cada uno. Evitar córners en el plan sin balón (despejes a banda, no tirarla fuera bajo presión) y defenderlos con los mejores en el área.",
      riesgo: true,
    },
    volumen: {
      titulo: "Es de volumen",
      frase: `${nombre} saca muchos córners y marca lo normal en cada uno (o menos).`,
      plan: "Basta con defenderlos bien: no hace falta renunciar a nada para evitar córners; ordenar las marcas y ganar el primer balón.",
      riesgo: false,
    },
    poco: {
      titulo: "Ni volumen ni acierto",
      frase: `${nombre} saca pocos córners y marca poco de ellos.`,
      plan: "El córner no es por donde nos va a hacer daño: defenderlos con orden y sin cambiar el plan sin balón.",
      riesgo: false,
    },
    media: {
      titulo: "En la media de la liga",
      frase: `${nombre} no se separa de la liga ni en cuántos córners saca ni en cuántos mete.`,
      plan: "Defenderlos bien es suficiente; ni evitar córners a toda costa ni bajar la guardia.",
      riesgo: false,
    },
  };
  const l = lectura[perfil];
  /*
  | 27/12/2026 (análisis y marketing): «En la media de la liga» convivía con
  | «20.º de 20» en córners. Con perfil «media» el veredicto dice los dos ejes
  | por separado («Saca pocos · acierto en la media»).
  */
  const volumen = rival.x > mediaX * 1.1 ? "Saca muchos" : rival.x < mediaX * 0.9 ? "Saca pocos" : "Saca los normales";
  const acierto = rival.y < mediaY * 0.75 ? "acierto bajo" : "acierto en la media";
  const titulo = perfil === "media" ? `${volumen} · ${acierto}` : l.titulo;
  const plan = perfil === "media" && rival.x < mediaX * 0.9 ? "Saca pocos córners y no marca más que la media en cada uno: defenderlos sin cargar de más ni cambiar el plan sin balón." : l.plan;

  return (
    <Panel id={id} title="Volumen o acierto en el córner" subtitle="Su córner a favor frente a los equipos de su grupo · Opta" icon={Target}>
      {/*
      | 17/12/2026 (estilo visual común, los tres jueces): la conclusión en una
      | línea con las dos cifras, el plan sin balón debajo y el gráfico a todo
      | el ancho; la frase, las bases y el «puede no coincidir», al ⓘ; los
      | mandos de nombres y escudos, en un menú.
      */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <Pastilla color={l.riesgo ? ESTADO.alto : ESTADO.neutro} fuerte>{titulo}</Pastilla>
        <p className="min-w-0 text-base font-semibold leading-snug text-white sm:text-lg">
          <span className="font-mono tabular-nums">{coma(rival.x)}</span> córners/partido ({puestoX}.º de {puntos.length}) ·{" "}
          <span className="font-mono tabular-nums">{rival.goles}</span> {rival.goles === 1 ? "gol" : "goles"} en{" "}
          <span className="font-mono tabular-nums">{rival.corners}</span> córners ({coma(rival.y)} por 100; {puestoY}.º)
        </p>
        {/* 28/12/2026 (análisis): el acierto con tan pocos goles es tendencia, y se dice en el titular. */}
        {rival.goles < GOLES_TENDENCIA && <Pastilla color={ESTADO.neutro} titulo={`Menos de ${GOLES_TENDENCIA} goles de córner: el acierto es tendencia, no patrón`}>tendencia</Pastilla>}
        <InfoTip etiqueta="Cómo se lee: volumen o acierto en el córner">
          <span className="block">{l.frase}</span>
          <span className="mt-1.5 block">{cifras}.</span>
          {rival.goles < 2 && perfil !== "acierto" && perfil !== "ambos" && (
            <span className="mt-1.5 block">Con {rival.goles === 0 ? "ningún gol" : "un gol"} de córner no se afirma que sea de acierto: es tendencia.</span>
          )}
          <span className="mt-1.5 block">
            Sólo cuentan los goles cuyo primer remate o segunda jugada nace del córner (Opta), sin penaltis. Media de córners: la de los {puntos.length} equipos; media de goles: todos los de córner de la liga entre todos sus córners. Las rayas del gráfico son las dos medias.
          </span>
          {/* 10/12/2026 (fútbol): «4 goles» aquí y «2 goles en 72 córners» en «Cómo marca de córner»; se dice por qué. */}
          <span className="mt-1.5 block">
            Ésta es la cifra de goles de córner de toda la pantalla. «Cómo marca de córner» dice cuántos de estos goles se pueden atar, remate a remate, a su córner (los demás llegan tras varios toques).
          </span>
        </InfoTip>
        <span className="ml-auto">
          <Desplegable boton={<SlidersHorizontal size={15} />} etiqueta="Nombres y escudos del gráfico" ancho={340}>
            {() => (
              <div className="p-1.5">
                <InterruptorNombres equipos rotulos={rotulos} onRotulos={setRotulos} cuantos={puntos.length} {...(hayEscudos ? { escudos: conEscudos, onEscudos: setConEscudos } : {})} />
              </div>
            )}
          </Desplegable>
        </span>
      </div>
      <p className="mt-2 flex flex-wrap items-baseline gap-x-2 text-[13px] leading-snug text-white/85">
        <span className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-white/50">{l.riesgo ? "Aviso · plan sin balón" : "Plan sin balón"}</span>
        <span className="min-w-0">{plan}</span>
      </p>
      <div className="mt-3">
        <div ref={refCaja} className="min-w-0">
          <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto h-auto w-full max-w-[760px] text-white" role="img" aria-label="Córners a favor por partido frente a goles de córner por cada 100 córners" onMouseLeave={() => setEncima(null)}>
            {ticksX.map((v) => (
              <g key={`x${v}`}>
                <line x1={px(v)} x2={px(v)} y1={py(0)} y2={py(maxY)} stroke="currentColor" strokeOpacity={0.07} />
                <text x={px(v)} y={py(0) + 16} textAnchor="middle" fontSize={compacto ? 11 : 12} fill="currentColor" fillOpacity={0.55}>{coma(v)}</text>
              </g>
            ))}
            {ticksY.map((v) => (
              <g key={`y${v}`}>
                <line x1={px(minX)} x2={px(maxX)} y1={py(v)} y2={py(v)} stroke="currentColor" strokeOpacity={0.07} />
                <text x={M.l - 6} y={py(v) + 4} textAnchor="end" fontSize={compacto ? 11 : 12} fill="currentColor" fillOpacity={0.55}>{coma(v)}</text>
              </g>
            ))}

            {/* Las dos medias de la liga. */}
            <line x1={px(mediaX)} x2={px(mediaX)} y1={py(0)} y2={py(maxY)} stroke="currentColor" strokeOpacity={0.45} strokeDasharray="5 4" />
            <line x1={px(minX)} x2={px(maxX)} y1={py(mediaY)} y2={py(mediaY)} stroke="currentColor" strokeOpacity={0.45} strokeDasharray="5 4" />
            <text x={px(mediaX) + 4} y={M.t + 10} fontSize={11} fill="currentColor" fillOpacity={0.6}>{`media ${coma(mediaX)}`}</text>
            <text x={px(maxX) - 2} y={py(mediaY) - 5} textAnchor="end" fontSize={11} fill="currentColor" fillOpacity={0.6}>{`media ${coma(mediaY)}`}</text>

            {/* Los cuadrantes (fuera en el móvil: la lectura va escrita al lado). */}
            {!compacto && <>
            <text x={px(minX) + 6} y={M.t + 10} fontSize={11} fontWeight={700} letterSpacing="0.1em" fill="currentColor" fillOpacity={0.45}>ACIERTO</text>
            <text x={px(maxX) - 4} y={M.t + 24} textAnchor="end" fontSize={11} fontWeight={700} letterSpacing="0.1em" fill="currentColor" fillOpacity={0.45}>VOLUMEN Y ACIERTO</text>
            <text x={px(maxX) - 4} y={py(0) - 6} textAnchor="end" fontSize={11} fontWeight={700} letterSpacing="0.1em" fill="currentColor" fillOpacity={0.45}>VOLUMEN</text>
            </>}

            {[...puntos].sort((a, b) => Number(a.id === rival.id) - Number(b.id === rival.id)).map((p) => {
              const esRival = p.id === rival.id;
              const sitio = sitios.get(p.id);
              const escudo = escudoDe(p);
              return (
                <g key={p.id} onMouseEnter={() => setEncima(p.id)} onClick={() => setEncima(p.id)} style={{ cursor: "pointer" }}>
                  {escudo && <EscudoPunto cx={px(p.x)} cy={py(p.y)} escudo={escudo} rol={rolDe(p)} color={esRival ? ORO : undefined} />}
                  <circle opacity={escudo ? 0 : 1} cx={px(p.x)} cy={py(p.y)} r={esRival ? (compacto ? 7 : 8) : compacto ? 4 : 5} fill={esRival ? ORO : "currentColor"} fillOpacity={esRival ? 1 : encima === p.id ? 0.8 : 0.35} stroke={esRival ? "var(--background)" : "none"} strokeWidth={2}>
                    <title>{`${p.nombre} · ${coma(p.x)} córners por partido · ${coma(p.y)} goles por 100 córners (${p.goles} en ${p.corners})`}</title>
                  </circle>
                  <circle cx={px(p.x)} cy={py(p.y)} r={13} fill="transparent" />
                  {(sitio || encima === p.id) && (
                    <text
                      x={sitio ? sitio.x : px(p.x) > W - (compacto ? 110 : 170) ? px(p.x) - 12 : px(p.x) + 12}
                      y={sitio ? sitio.y : py(p.y) < M.t + 20 ? py(p.y) + 16 : py(p.y) - 8}
                      textAnchor={sitio ? sitio.ancla : px(p.x) > W - (compacto ? 110 : 170) ? "end" : "start"}
                      fontSize={esRival ? 14 : compacto ? 11 : 12}
                      fontWeight={esRival ? 800 : 600}
                      fill="currentColor"
                      style={{ ...FONDO_ROTULO, pointerEvents: "none", ...(esRival ? { fill: chipInk(ORO) } : {}) }}
                    >
                      {p.nombre}
                    </text>
                  )}
                </g>
              );
            })}

            <text x={(M.l + W - M.r) / 2} y={H - 8} textAnchor="middle" fontSize={compacto ? 11 : 12} fontWeight={700} letterSpacing="0.08em" fill="currentColor" fillOpacity={0.75}>{compacto ? "CÓRNERS POR PARTIDO" : "CÓRNERS A FAVOR POR PARTIDO"}</text>
            <text x={compacto ? 10 : 13} y={(M.t + H - M.b) / 2} textAnchor="middle" fontSize={compacto ? 11 : 12} fontWeight={700} letterSpacing="0.08em" fill="currentColor" fillOpacity={0.75} transform={`rotate(-90 ${compacto ? 10 : 13} ${(M.t + H - M.b) / 2})`}>GOLES POR 100 CÓRNERS</text>
          </svg>
          <p className="mt-1 min-h-[1.25rem] text-[12px] text-white/60">
            {activo && activo.id !== rival.id
              ? `${activo.nombre} · ${coma(activo.x)} córners por partido · ${coma(activo.y)} goles por 100 córners (${activo.goles} en ${activo.corners})`
              : "Toca o pasa por un punto para ver quién es."}
          </p>
        </div>
      </div>
    </Panel>
  );
}
