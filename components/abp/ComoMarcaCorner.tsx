"use client";

/*
| CÓMO MARCA DE CÓRNER (23/11/2026, idea de X)
|
| En «¿Cuánto peligro tiene?» de /scout-rival-abp: los remates del rival que
| nacen de sus córners de liga, repartidos en primer contacto, segunda jugada
| y jugada en corto, con su conversión (goles por cada 10 córners) frente a la
| media de su grupo. Si pesa la segunda jugada, en ámbar quién remata el
| rechace y desde dónde (frontal o segundo palo), con los puntos en medio
| campo. Las cuentas, en lib/abp/corner-como-marca.ts.
|
| Datos: `opta:abp-eventos` (≈6,6 MB) y `opta:remates`; se piden cuando la
| tarjeta asoma (useAsoma), no al abrir la pantalla.
*/

import { useMemo } from "react";
import { Flag } from "lucide-react";

import { CampoOpta, SOBRE_CESPED } from "@/components/campo/CampoOpta";
import { Panel } from "@/components/abp/ui";
import { Anillo, ESTADO, InfoTip, ORO_CP, Pastilla } from "@/components/ui/kit";
import { useAsoma } from "@/hooks/useAsoma";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { useEnlaceClipOpta } from "@/hooks/useCortesOpta";
import { aObjetos, DOCS_OPTA, num, type TablaOpta } from "@/lib/opta";
import { gruposDePartidos } from "@/lib/opta-abp";
import { nombreDeRival } from "@/lib/rivals/nombre-jugador";
import { casaEquipo, pistaDe, rematesDe, saquesDe } from "@/lib/opta-eventos";
import {
  GRUPOS_CORNER,
  comoMarca,
  pesaSegunda,
  suArma,
  rematadoresRechace,
  reparto,
  zonaRechace,
  type GrupoCorner,
} from "@/lib/abp/corner-como-marca";

export const ID_COMO_MARCA_CORNER = "x-idea-2124198517199749589-1";

const AMBAR_CESPED = "#F5B041";
const coma = (v: number, d = 1) => v.toFixed(d).replace(".", ",");
const pct = (v: number | null) => (v == null ? "" : `${Math.round(v * 100)} %`);
const fechaCorta = (f: string) => (f.length >= 10 ? `${f.slice(8, 10)}/${f.slice(5, 7)}` : "");

/** Con menos córners, la conversión es tendencia. */
const POCOS_CORNERS = 15;

/* `nombres`: los de su plantilla, para escribir a cada uno como en el resto del área («Sina», no el «Bema Sina» de Opta; 28/11/2026). */
export function ComoMarcaCorner({ equipo, nombres = [] }: { equipo: string; nombres?: string[] }) {
  const { caja, abierto } = useAsoma<HTMLDivElement>();

  return (
    <div id={ID_COMO_MARCA_CORNER} ref={caja} className="scroll-mt-24">
      <Panel
        title="Cómo marca de córner"
        subtitle="Sus córners de liga (Opta): ¿gol al primer toque, en la segunda jugada o en corto?"
        icon={Flag}
      >
        {abierto ? <Cuerpo equipo={equipo} nombres={nombres} /> : <Esqueleto />}
      </Panel>
    </div>
  );
}

function Esqueleto() {
  return (
    <div className="space-y-3" role="status" aria-live="polite">
      <p className="text-[13px] text-white/60">Leyendo cada córner de la liga…</p>
      <div className="h-40 animate-pulse rounded-2xl bg-white/[0.06]" />
    </div>
  );
}

function Cuerpo({ equipo, nombres }: { equipo: string; nombres: string[] }) {
  const { docs, cargando } = useDocsOpta<[TablaOpta, TablaOpta, TablaOpta, TablaOpta, TablaOpta, TablaOpta]>(
    DOCS_OPTA.abpEventos,
    DOCS_OPTA.remates,
    DOCS_OPTA.jugadores,
    DOCS_OPTA.castilla,
    DOCS_OPTA.partidos,
    DOCS_OPTA.equipos,
  );
  const [abpT, rematesT, jugadoresT, castillaT, partidosT, equiposT] = docs;
  const clip = useEnlaceClipOpta();

  const datos = useMemo(() => {
    const pista = pistaDe(aObjetos(jugadoresT), aObjetos(castillaT));
    const remates = rematesDe(rematesT, pista);
    const corners = saquesDe(abpT, remates, pista).filter((s) => s.abp === "corner");
    if (!corners.length) return null;
    const equipos = [...new Map(corners.map((s) => [s.teamId, { teamId: s.teamId, equipo: s.equipo }])).values()];
    const id = casaEquipo(equipo, equipos);
    if (!id) return { id: null } as const;
    const grupos = gruposDePartidos(partidosT);
    const suGrupo = grupos.get(id);
    const deLaLiga = suGrupo == null ? corners : corners.filter((s) => grupos.get(s.teamId) === suGrupo);
    const suyos = corners.filter((s) => s.teamId === id);
    const nEquipos = new Set(deLaLiga.map((s) => s.teamId)).size;
    const hasta = suyos.reduce((m, s) => (s.fecha > m ? s.fecha : m), "");
    /*
    | 27/12/2026 (los tres jueces): «3,2 por 100» arriba y «1,6 por 100» aquí.
    | La cifra de goles de córner de la pantalla es la del resumen de Opta por
    | equipo (GoalCrnrs, la del plano «volumen o acierto»); aquí se dice cuántos
    | de esos goles se atan, remate a remate, a su córner.
    */
    const filasEq = aObjetos(equiposT);
    const idEq = casaEquipo(equipo, filasEq.map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") })));
    const filaEq = idEq ? filasEq.find((f) => String(f.teamId) === idEq) : undefined;
    const golesOpta = filaEq ? Math.max(0, Math.round(num(filaEq.GoalCrnrs) ?? 0)) : null;
    return { id, eq: comoMarca(suyos), liga: comoMarca(deLaLiga), nEquipos, enGrupo: suGrupo != null, hasta, golesOpta } as const;
  }, [abpT, rematesT, jugadoresT, castillaT, partidosT, equiposT, equipo]);

  if (cargando) return <Esqueleto />;
  if (!datos) return <p className="text-[13px] text-white/60">Aún no han llegado los córners de Opta.</p>;
  if (!datos.id) return <p className="text-[13px] text-white/60">No encuentro a {equipo} en Opta.</p>;

  const { eq, liga, nEquipos, enGrupo, hasta, golesOpta } = datos;
  if (!eq.corners) return <p className="text-[13px] text-white/60">Opta aún no tiene córners de {equipo} en liga.</p>;

  const rEq = reparto(eq);
  const rLiga = reparto(liga);
  const pesa = pesaSegunda(eq, liga);
  const totalRem = eq.grupos.primer.remates + eq.grupos.segunda.remates + eq.grupos.corto.remates;
  const mediaLiga = liga.conversion;
  const pocos = eq.corners < POCOS_CORNERS;
  const rechaces = eq.remates.filter((r) => r.grupo === "segunda");
  const quienes = rematadoresRechace(eq.remates).slice(0, 5);
  const zonas = { frontal: 0, "segundo palo": 0, "dentro del área": 0 };
  for (const r of rechaces) zonas[zonaRechace(r)] += 1;
  const nombreLiga = enGrupo ? `su grupo (${nEquipos} equipos)` : `la categoría (${nEquipos} equipos)`;

  /*
  | EL TITULAR, CON EL TIPO QUE MÁS LE SEPARA DE LA LIGA (14/12/2026, jueces de
  | fútbol): decía «Pesa la segunda jugada» con un 45 % frente al 49 % de la
  | liga y 0 goles. Ahora elige el tipo de saque con más parte de sus remates
  | por encima de la liga y lo dice con su cifra, sus goles y la orden.
  */
  const arma = suArma(eq, liga);
  const golesDe = (g: GrupoCorner) => eq.grupos[g].goles;
  const conGoles = (g: GrupoCorner) => (golesDe(g) > 0 ? `, con ${golesDe(g)} ${golesDe(g) === 1 ? "gol" : "goles"}` : "");
  const ORDEN: Record<GrupoCorner, string> = {
    primer: "ganar el primer balón: marca fuerte en la zona de caída y el portero mandando",
    segunda: "dejar gente en el rechace: frontal y segundo palo ocupados tras el primer despeje",
    corto: "salir a la jugada corta con dos y no dejar el centro tras la pared",
  };
  /*
  | 27/12/2026 (fútbol y marketing): «Su arma es la segunda jugada» se afirmaba
  | con 14 remates y 1 gol. Titular de una línea con la cifra («Segunda jugada:
  | 14 de sus 24 remates de córner»), «tendencia» si son menos de 15, y la orden
  | aparte, debajo.
  */
  const COMO_LLEGA: Record<GrupoCorner, string> = { primer: "al primer contacto", segunda: "en segunda jugada", corto: "tras el córner en corto" };
  const remArma = arma ? eq.grupos[arma.grupo].remates : 0;
  const consigna =
    totalRem === 0
      ? "Sus córners casi no acaban en remate: el peligro no está aquí."
      : arma
        ? /* 28/12/2026 (marketing): porcentaje y misma unidad que la liga: «58 % de sus remates de córner llegan en segunda jugada (14 de 24; liga 48 %)». */
          `${pct(arma.parte)} de sus remates de córner llegan ${COMO_LLEGA[arma.grupo]} (${remArma} de ${totalRem}; liga ${pct(arma.ligaParte)})${conGoles(arma.grupo)}`
        : "Remata como la media de la liga en los tres tipos de saque: defenderlo bien es suficiente.";
  /* Los tres que más rematan sus córners, rotulados en el campo (análisis). */
  const top3 = (() => {
    const m = new Map<string, { n: number; x: number; y: number }>();
    for (const r of eq.remates) {
      if (!r.tirador) continue;
      const a = m.get(r.tirador) ?? { n: 0, x: 0, y: 0 };
      a.n += 1;
      a.x += r.x;
      a.y += r.y;
      m.set(r.tirador, a);
    }
    return [...m.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 3).map(([t, a]) => ({ tirador: t, n: a.n, x: a.x / a.n, y: a.y / a.n }));
  })();

  const colorPunto = (g: GrupoCorner) => (g === "segunda" ? (pesa ? AMBAR_CESPED : "rgba(255,255,255,0.85)") : g === "primer" ? SOBRE_CESPED.puerta : SOBRE_CESPED.tenue);

  /* Para las barras de «quién remata el rechace». */
  const maxRem = Math.max(1, ...quienes.map((q) => q.remates));

  /*
  | 17/12/2026 (estilo visual común, los tres jueces): el titular en tinta y
  | una línea; las cuatro tarjetas pasan a anillo (parte de sus remates) con
  | la de la liga al lado y «tendencia» si hay pocos; el rechace, en barras;
  | lo que explica, al ⓘ.
  */
  return (
    <div className="min-w-0 space-y-4">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-base font-semibold leading-snug text-white sm:text-lg">
        <span className="min-w-0">{consigna}</span>
        {arma && remArma < 15 && <Pastilla color={ESTADO.neutro} titulo="Menos de 15 remates: tendencia, no patrón">tendencia</Pastilla>}
      </p>
      {arma && (
        <p className="-mt-2 flex flex-wrap items-baseline gap-x-2 text-[13px] leading-snug text-white/85">
          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-white/50">Qué hacemos</span>
          <span className="min-w-0">{ORDEN[arma.grupo].charAt(0).toUpperCase() + ORDEN[arma.grupo].slice(1)}.</span>
        </p>
      )}

      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {GRUPOS_CORNER.map(({ clave, rotulo, detalle }) => {
          const g = eq.grupos[clave];
          const parte = rEq[clave];
          const destaca = clave === "segunda" && pesa;
          const deLiga = rLiga[clave];
          return (
            <div
              key={clave}
              className="flex min-w-0 items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3"
              style={destaca ? { borderColor: `${ESTADO.medio}88` } : undefined}
            >
              <Anillo
                pct={(parte ?? 0) * 100}
                color={destaca || arma?.grupo === clave ? ESTADO.medio : ORO_CP}
                dentro={parte != null ? `${Math.round(parte * 100)}%` : "—"}
                tam={64}
                etiqueta={`${rotulo}: ${parte != null ? `${pct(parte)} de sus remates` : "sin remates"}${deLiga != null ? `; liga ${pct(deLiga)}` : ""}`}
              />
              <div className="min-w-0">
                {/* 27/12/2026 (los tres jueces): sin truncate; el rótulo baja a dos líneas y «tendencia» va con la cifra. */}
                <div className="flex items-start gap-1">
                  <p className="min-w-0 break-words font-mono text-[11px] font-bold uppercase leading-tight tracking-[0.12em] text-white/60">{rotulo}</p>
                  {/* 17/12/2026 (2.ª vuelta, análisis y marketing): «liga 20 % · 0 goles · xG 0,17» sale del flujo al ⓘ; a la vista, la barra frente a la liga. */}
                  <InfoTip etiqueta={`Qué es: ${rotulo}`}>
                    <span className="block">{detalle}.</span>
                    <span className="mt-1 block">
                      {g.remates} {g.remates === 1 ? "remate" : "remates"} ({parte != null ? pct(parte) : "—"} de sus remates de córner){deLiga != null ? `; la liga, ${pct(deLiga)}` : ""} · {g.goles} {g.goles === 1 ? "gol" : "goles"} · xG {coma(g.xG, 2)}.
                    </span>
                    <span className="mt-1 block">En la barra, la raya es la parte de la liga ({nombreLiga}). Con menos de 15 remates, tendencia.</span>
                  </InfoTip>
                </div>
                <p className="flex flex-wrap items-baseline gap-x-1.5 font-mono text-2xl font-bold leading-tight tabular-nums text-white">
                  {g.remates}
                  <span className="font-sans text-[12px] font-normal text-white/55">{g.remates === 1 ? "remate" : "remates"}</span>
                  {g.remates > 0 && g.remates < 15 && <Pastilla color={ESTADO.neutro} titulo="Menos de 15 remates: tendencia, no patrón">tendencia</Pastilla>}
                </p>
                {parte != null && (
                  <span className="relative mt-1 block h-1.5 w-full max-w-[9rem] rounded-full bg-white/[0.08]" aria-hidden>
                    <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(100, parte * 100)}%`, background: destaca || arma?.grupo === clave ? ESTADO.medio : ORO_CP }} />
                    {deLiga != null && <span className="absolute -inset-y-0.5 w-px bg-white/70" style={{ left: `${Math.min(100, deLiga * 100)}%` }} />}
                  </span>
                )}
              </div>
            </div>
          );
        })}

        <div className="flex min-w-0 flex-col gap-1 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
          <div className="flex items-center gap-1">
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-white/60">Goles atados al córner</p>
            {/*
              14/12/2026 (jueces de fútbol): dos medias de conversión en la misma página
              (3,4 en el plano y 2,7 aquí). Al cuerpo técnico le llega una, la del plano
              «volumen o acierto»; ésta, con su porqué, va al ⓘ.
            */}
            <InfoTip etiqueta="Cómo se cuenta la conversión">
              {/* 11/12/2026 (jueces): la misma unidad que el plano de volumen y acierto (por cada 100 córners), con un decimal. */}
              <span className="block">
                Goles de córner: la cifra es la de «Volumen o acierto» (resumen de Opta por equipo{golesOpta != null ? `, ${golesOpta} en ${eq.corners} córners` : ""}). Aquí, cuántos de ellos se atan remate a remate a su córner (misma jugada o rechace en ≤ 10 s); los demás llegan tras varios toques.
              </span>
              {eq.conversion != null && <span className="mt-1 block">Remate a remate salen {coma(eq.conversion * 10, 1)} por 100 córners{mediaLiga != null ? `; la media de ${nombreLiga}, ${coma(mediaLiga * 10, 1)}` : ""}.</span>}
            </InfoTip>
            {pocos && <span className="ml-auto"><Pastilla color={ESTADO.neutro} titulo={`Menos de ${POCOS_CORNERS} córners`}>tendencia</Pastilla></span>}
          </div>
          <p className="font-mono text-4xl font-bold leading-none tabular-nums text-white">
            {eq.goles}
            {golesOpta != null && golesOpta >= eq.goles && <span className="ml-1 font-sans text-[12px] font-normal text-white/55">de sus {golesOpta} {golesOpta === 1 ? "gol" : "goles"} de córner</span>}
          </p>
          <p className="font-mono text-[11px] tabular-nums text-white/60">
            {golesOpta != null && golesOpta >= eq.goles
              ? /* 28/12/2026 (marketing): «1 de 2 · gol atado a su córner de los 2 de córner» no se entendía. */
                `${eq.goles === 1 ? "se ha podido" : "se han podido"} seguir jugada a jugada (${eq.corners} córners)`
              : `${eq.goles === 1 ? "gol" : "goles"} en ${eq.corners} córners · ${eq.partidos} ${eq.partidos === 1 ? "partido" : "partidos"}`}
          </p>
        </div>
      </div>

      {totalRem > 0 && (
        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="min-w-0">
            <CampoOpta vertical mitad ariaLabel={`Remates de córner de ${equipo}`} maxAlto={380}>
              {(p) =>
                eq.remates.map((r, i) => {
                  const [cx, cy] = p(r.x, r.y);
                  const color = colorPunto(r.grupo);
                  return (
                    <a key={i} href={clip(r, "shots")} target="_blank" rel="noopener noreferrer" style={{ cursor: "pointer" }}>
                      <circle
                        cx={cx}
                        cy={cy}
                        r={7 + Math.sqrt(r.xG) * 20}
                        style={{ fill: color, fillOpacity: r.grupo === "segunda" && pesa ? 0.95 : 0.7, stroke: r.gol ? SOBRE_CESPED.gol : "rgba(0,0,0,0.45)", strokeWidth: r.gol ? 4 : 1.5 }}
                      >
                        <title>{`${fechaCorta(r.fecha)} ${r.minuto}′ · ${nombreDeRival(r.tirador, nombres)} · ${GRUPOS_CORNER.find((g) => g.clave === r.grupo)?.rotulo ?? ""} a los ${Math.round(r.tras)} s${r.grupo === "segunda" ? ` · ${zonaRechace(r)}` : ""} · xG ${coma(r.xG, 2)}${r.gol ? " · GOL" : ""}`}</title>
                      </circle>
                    </a>
                  );
                }).concat(
                  top3.map((t) => {
                    const [cx, cy] = p(t.x, t.y);
                    const texto = `${nombreDeRival(t.tirador, nombres)} · ${t.n}`;
                    return (
                      <text key={`t-${t.tirador}`} x={cx} y={cy - 16} textAnchor="middle" fontSize={24} fontWeight={800} style={{ fill: "#fff", paintOrder: "stroke", stroke: "rgba(0,0,0,0.75)", strokeWidth: 5, pointerEvents: "none" }}>
                        {texto}
                      </text>
                    );
                  }),
                )
              }
            </CampoOpta>
            <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/60">
              <Punto color={SOBRE_CESPED.puerta}>Primer contacto</Punto>
              <Punto color={pesa ? AMBAR_CESPED : "rgba(255,255,255,0.85)"}>Segunda jugada</Punto>
              <Punto color={SOBRE_CESPED.tenue}>En corto</Punto>
              {/* 28/12/2026 (análisis): «Alex Cano 6» en el campo y «3» en el rechace parecían contradecirse; cada cifra dice qué cuenta. */}
              {top3.length > 0 && <span>Nombre · cifra = sus remates de córner</span>}
              <InfoTip etiqueta="Cómo se lee el campo" lado="arriba">
                Aro dorado: gol; tamaño: xG. Visto desde quien saca: ataca hacia arriba. Frontal = a más de 12 m de la línea de fondo; segundo palo = más allá del poste lejano al saque.
                {eq.tardios ? ` ${eq.tardios} ${eq.tardios === 1 ? "remate llega" : "remates llegan"} pasados 10 s y no entran.` : ""} Pincha un punto para ver el vídeo.
              </InfoTip>
            </p>
          </div>

          <div className="min-w-0 space-y-3">
            {rechaces.length > 0 && (
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3" style={pesa ? { borderColor: `${ESTADO.medio}88` } : undefined}>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#C8A96B]">Quién remata el rechace</p>
                  {pesa && <Pastilla color={ESTADO.medio}>pesa la segunda jugada</Pastilla>}
                </div>
                <p className="mb-2 mt-1 font-mono text-[11px] tabular-nums text-white/60">
                  Frontal {zonas.frontal} · segundo palo {zonas["segundo palo"]} · dentro del área {zonas["dentro del área"]}
                </p>
                {/* 17/12/2026: en barras (antes, texto alineado a la derecha). */}
                <ul className="space-y-1.5 text-[12px]">
                  {quienes.map((q) => {
                    const zona = (Object.entries(q.zonas) as [string, number][]).sort((a, b) => b[1] - a[1])[0];
                    return (
                      <li key={q.tirador} className="grid min-w-0 grid-cols-[minmax(0,8rem)_minmax(0,1fr)_auto] items-center gap-2">
                        <span className="truncate text-white/85" title={`${nombreDeRival(q.tirador, nombres)} · sobre todo ${zona[0]}`}>{nombreDeRival(q.tirador, nombres)}</span>
                        <span className="h-2 rounded-full bg-white/[0.06]" title={`Sobre todo ${zona[0]}`}>
                          <span className="block h-full rounded-full" style={{ width: `${(q.remates / maxRem) * 100}%`, background: pesa ? ESTADO.medio : ORO_CP }} />
                        </span>
                        <span className="shrink-0 font-mono tabular-nums text-white/70">
                          {q.remates} en el rechace
                          {q.goles ? ` · ${q.goles} ${q.goles === 1 ? "gol" : "goles"}` : ""}
                          <span className="hidden font-sans text-white/50 sm:inline"> · {zona[0]}</span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      <p className="flex items-center gap-1 text-[12px] text-white/55">
        Fuente
        <InfoTip etiqueta="Fuente" lado="arriba">Opta, liga{hasta ? ` hasta el ${fechaCorta(hasta)}` : ""}. Remates del mismo equipo atados a su córner (misma jugada o rechace).</InfoTip>
      </p>
    </div>
  );
}

function Punto({ color, children }: { color: string; children: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: color, boxShadow: "0 0 0 1px rgba(0,0,0,0.4)" }} />
      {children}
    </span>
  );
}
