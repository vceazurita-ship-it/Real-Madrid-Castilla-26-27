"use client";

/**
 * CUANDO EL RIVAL DESPEJA, ¿RESPIRA O LE VUELVEN A ATACAR? (Cómo juega,
 * 26/12/2026, idea de X). Qué pasa tras cada despeje suyo cerca de su área en
 * juego abierto: quién se la queda y si le rematan otra vez en 15 s. El campo,
 * dónde la recoge el contrario; al lado, tres cifras con la media de su liga.
 *
 * Datos: `opta:equipos`, `opta:directo:archivo` y `opta:directo:<partido>` de
 * los últimos 8 partidos de cada equipo de su liga, por `useDocsOpta` (los
 * mismos documentos que «Balón a la espalda», misma caché). Cuentas en
 * `lib/rivals/tras-despeje.ts`. Nada se pide hasta que asoma.
 */

import { useEffect, useMemo, useRef, type ReactNode } from "react";

import { CampoOpta, SOBRE_CESPED } from "@/components/campo/CampoOpta";
import { tinta } from "@/components/data/graficas";
import { Bloque, Delta, ESTADO, Heroe, Pastilla } from "@/components/ui/kit";
import { useAsoma } from "@/hooks/useAsoma";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { anclaPedida } from "@/lib/ancla-pedida";
import { nombreEquipo } from "@/lib/equipos";
import { declara } from "@/lib/export/vista-sencilla";
import { aObjetos, CASTILLA_OPTA, DOCS_OPTA, type TablaOpta } from "@/lib/opta";
import { terminado } from "@/lib/opta-archivo";
import { leeEventos } from "@/lib/opta-directo-mapas";
import { casaEquipo } from "@/lib/opta-eventos";
import {
  ABP_S,
  despejesDe,
  lectura,
  MARGEN_M,
  MAX_PARTIDOS,
  MIN_DESPEJES,
  porZonas,
  resume,
  VENTANA_S,
  ZONAS,
  type Despeje,
  type Destino,
  type Lectura,
  type ResumenDespejes,
  type ResumenZona,
  type Zona,
} from "@/lib/rivals/tras-despeje";

const ID = "x-idea-2136545091070427314-1";
const TITULO = "Cuando despeja, ¿respira o le vuelven a atacar?";

type PartidoArchivo = { partido?: string; fecha?: string; equipos?: string[]; estado?: string };
type Archivo = { partidos?: PartidoArchivo[] };
type DocDirecto = { eventos?: TablaOpta };
type Plan = { rivalId: string; suyos: Map<string, string[]>; ids: string[] };

const pct = (v: number) => `${Math.round(v * 100)} %`;
const dec = (v: number) => v.toFixed(1).replace(".", ",");
const media = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

const LECTURA: Record<Lectura, { estado: string; color: string; frase: string }> = {
  aplaza: { estado: "Sólo aplaza el peligro", color: ESTADO.mal, frase: "Despeja, pero le vuelven a rematar" },
  respira: { estado: "Aguanta bien despejando", color: ESTADO.bien, frase: "Cuando despeja, respira" },
  media: { estado: "Como la media de la liga", color: ESTADO.neutro, frase: "Despeja como los demás" },
  tendencia: { estado: "Tendencia: pocos despejes", color: ESTADO.neutro, frase: "Aún con pocos despejes" },
};
/** En el campo y en la frase, desde quien ataca al rival (nosotros). */
const ZONA: Record<Zona, { corto: string; frase: string }> = {
  area: { corto: "Área", frase: "dentro del área" },
  frontal: { corto: "Frontal", frase: "en la frontal" },
  izquierda: { corto: "Izq.", frase: "en nuestro costado izquierdo" },
  derecha: { corto: "Dcha.", frase: "en nuestro costado derecho" },
  atras: { corto: "Más atrás", frase: "entre el medio campo y la frontal" },
  lejos: { corto: "Campo propio", frase: "en campo propio" },
};
const DESTINOS: { d: Destino; texto: string; color: string }[] = [
  { d: "contrario", texto: "la recoge el contrario", color: "#C8A96B" },
  { d: "suyo", texto: "la recupera él", color: ESTADO.bajo },
  { d: "fuera", texto: "sale fuera", color: tinta(0.35) },
  { d: "nadie", texto: "sin dueño claro", color: tinta(0.15) },
];

export function TrasDespeje({ equipo }: { equipo: string }) {
  const { caja, abierto } = useAsoma<HTMLDivElement>(2000);
  return <div ref={caja} className="min-w-0">{abierto && equipo && <Indice equipo={equipo} />}</div>;
}

function Marco({ children }: { children: ReactNode }) {
  return (
    <Bloque id={ID} titulo={TITULO} className="mt-8 min-w-0">
      <p className="text-sm text-white/60">{children}</p>
    </Bloque>
  );
}

/** Sin nada que pintar: el porqué, sólo si se llega desde el enlace de la idea. */
function SinDato({ motivo }: { motivo: string }) {
  return anclaPedida(ID) ? <Marco>{motivo}</Marco> : null;
}

/** Qué equipos son su liga y qué partidos hay que leer de cada uno (como «Balón a la espalda»). */
function Indice({ equipo }: { equipo: string }) {
  const { docs, cargando } = useDocsOpta<[TablaOpta, Archivo]>(DOCS_OPTA.equipos, "opta:directo:archivo");
  const [tEquipos, archivo] = docs;

  const plan = useMemo<Plan | null>(() => {
    if (!tEquipos || !Array.isArray(archivo?.partidos)) return null;
    const equipos = aObjetos(tEquipos).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") }));
    const rivalId = casaEquipo(equipo, equipos);
    if (!rivalId || rivalId === CASTILLA_OPTA) return null;
    const partidos = archivo.partidos
      .filter((p) => p?.partido && (p.equipos ?? []).length >= 2 && terminado(p))
      .sort((a, b) => String(b.fecha ?? "").localeCompare(String(a.fecha ?? "")));

    /* Su liga: quien juega con él, y quien juega con ésos. */
    const liga = new Set([equipos.find((e) => e.teamId === rivalId)?.equipo ?? ""]);
    for (let vuelta = 0; vuelta < 3; vuelta++)
      for (const p of partidos) {
        const [a, b] = p.equipos ?? [];
        if (liga.has(a) || liga.has(b)) liga.add(a).add(b);
      }
    const suyos = new Map<string, string[]>();
    for (const e of equipos) {
      if (!e.teamId || !liga.has(e.equipo)) continue;
      suyos.set(
        e.teamId,
        partidos
          .filter((p) => (p.equipos ?? []).includes(e.equipo))
          .slice(0, MAX_PARTIDOS)
          .map((p) => String(p.partido)),
      );
    }
    const ids = [...new Set([...suyos.values()].flat())];
    return suyos.get(rivalId)?.length ? { rivalId, suyos, ids } : null;
  }, [tEquipos, archivo, equipo]);

  if (!plan) return cargando ? <Marco>Leyendo sus partidos en Opta…</Marco> : <SinDato motivo={`Sin evento a evento de Opta de ${nombreEquipo(equipo)}: no se pueden seguir sus despejes.`} />;
  return <Contenido key={plan.rivalId} {...plan} equipo={equipo} />;
}

function Contenido({ rivalId, suyos, ids, equipo }: Plan & { equipo: string }) {
  const { docs, cargando } = useDocsOpta<DocDirecto[]>(...ids.map(DOCS_OPTA.directo));

  const datos = useMemo(() => {
    const porId = new Map(ids.map((id, i) => [id, { partido: id, eventos: leeEventos(docs[i]?.eventos) }]));
    const de = (teamId: string) => {
      const { despejes, partidos } = despejesDe((suyos.get(teamId) ?? []).flatMap((id) => porId.get(id) ?? []), teamId);
      return { despejes, r: resume(despejes, partidos) };
    };
    const rival = de(rivalId);
    if (!rival.r) return null;
    const otros = [...suyos.keys()].flatMap((id) => {
      const r = id === rivalId ? null : de(id).r;
      return r && r.n >= MIN_DESPEJES ? [r] : [];
    });
    if (otros.length < 3) return null;
    return {
      despejes: rival.despejes,
      r: rival.r,
      liga: { equipos: otros.length, porPartido: media(otros.map((o) => o.porPartido)), contrario: media(otros.map((o) => o.contrario)), remate: media(otros.map((o) => o.remate)) },
    };
  }, [docs, ids, suyos, rivalId]);

  /* Los bloques de arriba crecen al llegar sus datos: al tener los suyos, se vuelve al ancla una vez. */
  const yaLlegue = useRef(false);
  useEffect(() => {
    if (cargando || yaLlegue.current || !anclaPedida(ID)) return;
    yaLlegue.current = true;
    requestAnimationFrame(() => document.getElementById(ID)?.scrollIntoView({ block: "start" }));
  }, [cargando]);

  if (!datos)
    return cargando ? (
      <Marco>Leyendo el evento a evento de {ids.length} partidos de su liga…</Marco>
    ) : (
      <SinDato motivo={`Aún no hay bastantes partidos con evento a evento en Opta para comparar los despejes de ${nombreEquipo(equipo)} con su liga.`} />
    );

  const { r, liga, despejes } = datos;
  const l = LECTURA[lectura(r, liga.remate)];
  const zonas = porZonas(despejes);
  const mayor = [...zonas].sort((a, b) => b.n - a.n || b.remates - a.remates)[0];

  return (
    <Bloque
      id={ID}
      titulo={TITULO}
      className="mt-8 min-w-0"
      frase={`${l.frase}: el ${pct(r.remate)} acaba en otro remate en ${VENTANA_S} s (liga ${pct(liga.remate)})`}
      info={
        <>
          Opta, evento a evento, sus últimos {r.partidos} partidos. Despejes dentro de su área o a {dec(MARGEN_M)} m o menos de ella, en juego abierto: fuera los que llegan en los {ABP_S} s siguientes a un córner, a una
          falta sacada en su campo o a una banda puesta al área. Se la queda el primero que la juega en {VENTANA_S} s; un duelo u otro despeje suyo no deciden. Sale fuera si lo siguiente es un córner o un
          saque de banda o de puerta. Otro remate: el contrario remata en los {VENTANA_S} s siguientes, pase lo que pase entre medias; si despeja dos veces antes del mismo remate, cuentan los dos. Los % son sobre
          todos esos despejes. La media, la de los otros {liga.equipos} equipos de su liga con {MIN_DESPEJES} despejes o más. Se dice que aguanta o que sólo aplaza si los remates se apartan de la media al menos un 20 %
          y 1,5 remates.
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <Pastilla color={l.color}>{l.estado}</Pastilla>
        {mayor.n > 0 && (
          <span className="min-w-0 text-sm text-white/80">
            Donde más la recoge el contrario: <b className="font-semibold text-white">{ZONA[mayor.zona].frase}</b>, {mayor.n} de {r.cuenta.contrario}
            {mayor.remates > 0 && ` (${mayor.remates} con otro remate)`}.
          </span>
        )}
      </div>

      <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <CampoRecogidas despejes={despejes} zonas={zonas} total={r.cuenta.contrario} equipo={nombreEquipo(equipo)} />
        <div className="min-w-0">
          <div className="grid min-w-0 gap-2 md:grid-cols-3 lg:grid-cols-1">
            <Heroe etiqueta="Por partido" valor={dec(r.porPartido)} unidad="despejes" delta={<Delta pct={(r.porPartido / liga.porPartido - 1) * 100} sufijo="vs. liga" />} pie={`Liga ${dec(liga.porPartido)} · ${r.n} en ${r.partidos} partidos`} />
            <Heroe etiqueta="Los recoge el otro" valor={pct(r.contrario)} delta={<Delta puntos={(r.contrario - liga.contrario) * 100} sufijo="vs. liga" />} pie={`Liga ${pct(liga.contrario)} · ${r.cuenta.contrario} de ${r.n}`} />
            <Heroe etiqueta="Otro remate" valor={pct(r.remate)} delta={<Delta puntos={(r.remate - liga.remate) * 100} sufijo="vs. liga" />} pie={`Liga ${pct(liga.remate)} · ${r.remates} de ${r.n}`} />
          </div>
          <Reparto r={r} />
        </div>
      </div>
    </Bloque>
  );
}

function Reparto({ r }: { r: ResumenDespejes }) {
  const partes = DESTINOS.filter((x) => r.cuenta[x.d] > 0);
  return (
    <div className="mt-3 min-w-0">
      <div className="flex h-2.5 gap-px overflow-hidden rounded-full" aria-hidden>
        {partes.map((x) => (
          <span key={x.d} style={{ width: `${(r.cuenta[x.d] / r.n) * 100}%`, background: x.color }} />
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-white/70">
        {partes.map((x) => (
          <li key={x.d} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: x.color }} aria-hidden />
            {x.texto} <span className="font-mono tabular-nums text-white">{r.cuenta[x.d]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CampoRecogidas({ despejes, zonas, total, equipo }: { despejes: Despeje[]; zonas: ResumenZona[]; total: number; equipo: string }) {
  const de = new Map(zonas.map((z) => [z.zona, z]));
  const tope = Math.max(1, ...ZONAS.map((z) => de.get(z.zona)?.n ?? 0));
  const lejos = de.get("lejos")?.n ?? 0;
  /* Los que acaban en remate, encima. */
  const puntos = despejes.filter((d) => d.recoge && d.recoge.zona !== "lejos").sort((a, b) => Number(a.remate) - Number(b.remate));
  return (
    <figure
      className="m-0 min-w-0"
      data-grafico-datos={declara({
        titulo: "Dónde recoge el contrario sus despejes",
        columnas: ["Recogidos", "Con otro remate"],
        filas: zonas.map((z) => ({ nombre: ZONA[z.zona].corto, valores: [z.n, z.remates] })),
      })}
    >
      <figcaption className="text-xs text-white/70">
        <span className="font-semibold text-white">Dónde vuelve a tocarla el contrario</span> · atacamos hacia arriba, su portería al fondo
      </figcaption>
      <div className="mt-2">
        <CampoOpta
          vertical
          mitad
          maxAlto={460}
          ariaLabel={`Dónde recoge el contrario los despejes de ${equipo}: ${zonas.map((z) => `${ZONA[z.zona].frase}, ${z.n}`).join("; ")}`}
          debajo={(proyecta) =>
            ZONAS.map((z) => {
              const [x0, y0] = proyecta(z.x1, z.y1);
              const [x1, y1] = proyecta(z.x0, z.y0);
              const n = de.get(z.zona)?.n ?? 0;
              return <rect key={z.zona} x={x0} y={y0} width={x1 - x0} height={y1 - y0} style={{ fill: `rgba(242,201,76,${(0.32 * n) / tope})`, stroke: "rgba(255,255,255,0.18)", strokeWidth: 2, strokeDasharray: "8 8" }} />;
            })
          }
        >
          {(proyecta) => (
            <>
              {puntos.map((d, i) => {
                const [cx, cy] = proyecta(d.recoge!.x, d.recoge!.y);
                return (
                  <circle key={i} cx={cx} cy={cy} r={d.remate ? 9 : 7} style={d.remate ? { fill: SOBRE_CESPED.nuestro, stroke: "#0A1D13", strokeWidth: 2 } : { fill: "none", stroke: "rgba(255,255,255,0.7)", strokeWidth: 3 }}>
                    <title>{`Min ${d.minuto}: la recoge ${ZONA[d.recoge!.zona].frase}${d.remate ? ` y hay otro remate en ${VENTANA_S} s` : ""}`}</title>
                  </circle>
                );
              })}
              {ZONAS.map((z) => {
                const [x, y] = proyecta(z.x1, z.y1);
                const n = de.get(z.zona)?.n ?? 0;
                return (
                  <text key={z.zona} x={x + 10} y={y + 32} style={{ fill: "#FFFFFF", fontSize: 26, fontWeight: 700, paintOrder: "stroke", stroke: "#0A1D13", strokeWidth: 6, pointerEvents: "none" }}>
                    {ZONA[z.zona].corto}
                    <tspan x={x + 10} dy={28}>{total ? `${n} · ${pct(n / total)}` : n}</tspan>
                  </text>
                );
              })}
            </>
          )}
        </CampoOpta>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/70">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: SOBRE_CESPED.nuestro }} aria-hidden />
          acaba en otro remate
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ border: `2px solid ${ESTADO.neutro}` }} aria-hidden />
          no
        </span>
        {lejos > 0 && <span>y {lejos} más en campo propio, fuera del dibujo</span>}
      </div>
    </figure>
  );
}
