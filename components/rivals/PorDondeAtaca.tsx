"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { traeJson } from "@/lib/hojaCsv";
import { puestoEnPalabras } from "@/lib/posiciones";
import { puestoDelRival } from "@/lib/rivals/colocacion-once";
import { asignaPerfiles } from "@/lib/rivals/perfil-wyscout";
import { conRivalEnUrl } from "@/lib/rivals/rival-en-curso";
import { fichaRivalPath, playerKey } from "@/lib/rivals/once";
import { BANDAS, TIPOS_ACCION, type PorDondeAtaca as Datos } from "@/lib/rivals/por-donde-ataca";
import { nombrePropio } from "@/lib/rivals/dano";
import { conTildes } from "@/lib/rivals/tildes";
import { Bloque, ESTADO, ORO_CP, Pastilla } from "@/components/ui/kit";
import { useOnceProbableRival } from "@/hooks/useOnceProbableRival";

/*
| «Por dónde ataca» (13/11/2026): sus centros, regates, pases al área y
| acciones progresivas repartidos entre las dos bandas y el centro según el
| puesto de cada jugador en Wyscout, y quién carga cada banda. El cálculo es
| de `lib/rivals/por-donde-ataca.ts` en el servidor; aquí se pinta y se casa
| cada nombre de Wyscout con su ficha de Plantillas rivales para enlazarla.
|
| Sin descarga de Wyscout para el rival no pinta nada.
*/

type Ficha = Record<string, unknown>;

const pct = (parte: number, total: number) => (total > 0 ? Math.round((parte / total) * 100) : 0);

export function PorDondeAtaca({
  equipo,
  plantilla,
  compacto = false,
  rivalId = "",
}: {
  equipo: string;
  plantilla: Ficha[];
  /**
   * Una línea con el reparto y el enlace al bloque entero de Área del rival
   * (17/11/2026, ronda 19, jueces): el bloque salía idéntico en Scout colectivo
   * y en Área. Se queda entero en Área, que es la pantalla de las bandas.
   */
  compacto?: boolean;
  rivalId?: string;
}) {
  const [estado, setEstado] = useState<{ equipo: string; datos: Datos | null }>({ equipo: "", datos: null });

  useEffect(() => {
    if (!equipo) return;

    let cancelado = false;

    traeJson<{ ok?: boolean } & Partial<Datos>>(`/api/data-analisis?bandas=${encodeURIComponent(equipo)}`)
      .then((r) => {
        if (cancelado) return;

        const vale = r?.ok && Array.isArray(r.bandas) && r.total;

        setEstado({ equipo, datos: vale ? (r as Datos) : null });
      })
      .catch(() => {
        if (!cancelado) setEstado({ equipo, datos: null });
      });

    return () => {
      cancelado = true;
    };
  }, [equipo]);

  const datos = estado.equipo === equipo ? estado.datos : null;
  /*
  | 27/12/2026 (fútbol): «la carga Adria Padillo (extremo derecho)», que no está
  | en su once, y Enol Coto «(defensa)». En el bloque entero, el puesto es el de
  | su once probable («carrilero derecho») y quien no es titular lleva «fuera de
  | su once». En la versión compacta (Scout colectivo) no se pide el once.
  */
  const once = useOnceProbableRival(equipo, plantilla, !compacto);

  /* Cada nombre de Wyscout, su ficha: la plantilla entera a la vez, uno a uno. */
  const enlaces = useMemo(() => {
    const mapa = new Map<string, string>();
    const puestos = new Map<string, string>();
    /* El de la hoja, sólo si Wyscout no trae puesto. */
    const puestosHoja = new Map<string, string>();
    /* El nombre de su ficha (27/11/2026, ronda 10, fútbol): «Jeremy José», no el «Jeremy Jorge» de Wyscout. */
    const vistos = new Map<string, string>();
    /* Los de Wyscout que no están en su once probable (sólo si se conoce el once). */
    const fuera = new Set<string>();
    /* Los de su once probable (con el once conocido): quien de verdad carga el carril el sábado. */
    const titulares = new Set<string>();

    if (!datos?.nombres?.length || !plantilla.length) return { mapa, puestos, puestosHoja, vistos, fuera, titulares };

    const asignados = asignaPerfiles(
      plantilla,
      datos.nombres.map((jugador) => ({ jugador })),
      (f) => playerKey(f),
    );

    for (const ficha of plantilla) {
      const casado = asignados.get(playerKey(ficha));

      if (casado) {
        mapa.set(casado.jugador, fichaRivalPath(String(ficha.NOMBRE_EQUIPO ?? equipo), playerKey(ficha)));
        /* El puesto de su plantilla, el mismo de todas las pantallas (`puestoDelRival`, 16/11/2026). */
        const clave = playerKey(ficha);
        const conOnce = once.titulares.size >= 7;
        const titular = conOnce && once.titulares.has(clave);
        const p = puestoDelRival(String(ficha["POSICIÓN"] ?? ""), titular ? once.colocacion.get(clave) ?? null : null);
        /*
        | 28/12/2026 (análisis y marketing): Adria Padillo salía «extremo derecho»
        | (la hoja) cargando la banda izquierda, y la Ficha le llama carrilero
        | izquierdo (Wyscout). El carril sale del puesto de Wyscout, así que quien
        | no está en su once lleva el de Wyscout (en `nombre`); el titular, el de su once.
        */
        const enSuOnce = titular ? p.enElOnce || p.origen : "";
        if (enSuOnce) puestos.set(casado.jugador, enSuOnce);
        else if (p.origen) puestosHoja.set(casado.jugador, p.origen);
        if (conOnce && !titular) fuera.add(casado.jugador);
        if (titular) titulares.add(casado.jugador);
        const suyo = String(ficha["NOMBRE DEPORTIVO"] ?? "").trim() || String(ficha.JUGADOR ?? "").trim();
        if (suyo) vistos.set(casado.jugador, conTildes(nombrePropio(suyo)));
      }
    }

    return { mapa, puestos, puestosHoja, vistos, fuera, titulares };
  }, [datos, plantilla, equipo, once]);

  if (!datos) return null;

  const total = datos.total;
  const hayAlgo = TIPOS_ACCION.some((t) => total[t.key] > 0);

  if (!hayAlgo) return null;

  /* La banda que más carga: centros, regates y pases al área de las dos bandas juntas. */
  const deBanda = (b: "izquierda" | "derecha") => {
    const parte = datos.bandas.find((x) => x.banda === b);

    return parte ? parte.acciones.centros + parte.acciones.regates + parte.acciones.pasesArea : 0;
  };
  const izq = deBanda("izquierda");
  const der = deBanda("derecha");
  const parteIzq = pct(izq, izq + der);
  const dominante = izq + der === 0 ? null : parteIzq >= 58 ? "izquierda" : parteIzq <= 42 ? "derecha" : null;

  /* El jugador del que más depende una banda (por cualquier tipo), para el titular. */
  const carga = datos.bandas
    .filter((b) => b.banda !== "centro")
    .flatMap((b) =>
      TIPOS_ACCION.map((t) => ({ banda: b.banda, tipo: t, lider: b.lider[t.key] })).filter(
        (x) => x.lider && total[x.tipo.key] >= 10,
      ),
    )
    .map((x) => ({ ...x, parte: pct(x.lider!.acciones, total[x.tipo.key]) }))
    .sort((a, b) => b.parte - a.parte)[0];

  /* El reparto por carril, el mismo que dibuja el campo: con él se titula (17/11/2026, jueces de fútbol: la frase decía 48/52 y el gráfico 28/39/33). */
  const sumaDe = (key: string) => {
    const parte = datos.bandas.find((b) => b.banda === key);
    return parte ? TIPOS_ACCION.reduce((x, t) => x + parte.acciones[t.key], 0) : 0;
  };
  const carriles = BANDAS.map(({ key }) => ({ key, suma: sumaDe(key) }));
  const totalCarriles = carriles.reduce((x, c) => x + c.suma, 0);
  const pctCarril = (key: string) => pct(carriles.find((c) => c.key === key)?.suma ?? 0, totalCarriles);
  const masCargado = totalCarriles ? carriles.reduce((a, b) => (b.suma > a.suma ? b : a)) : null;
  const nombreCarril = (key: string) => (key === "izquierda" ? "la banda izquierda" : key === "derecha" ? "la banda derecha" : "el centro");
  const reparto = masCargado
    ? `Su ataque pasa más por ${nombreCarril(masCargado.key)}: ${pctCarril(masCargado.key)} % (izquierda ${pctCarril("izquierda")} · centro ${pctCarril("centro")} · derecha ${pctCarril("derecha")}, con las acciones progresivas).`
    : "";
  const porFuera =
    izq + der > 0
      ? dominante
        ? ` Sólo por fuera (centros, regates y pases al área), carga la banda ${dominante}: ${dominante === "izquierda" ? parteIzq : 100 - parteIzq} %.`
        : ` Sólo por fuera (centros, regates y pases al área), reparte: ${parteIzq} % izquierda · ${100 - parteIzq} % derecha.`
      : "";

  /* Su vídeo en Scout individual, con el jugador ya elegido (16/11/2026, ronda 18, fútbol). */
  const visto = (jugador: string) => enlaces.vistos.get(jugador) ?? jugador;
  const botonVideo = (jugador: string, rotulo = "▶ Su vídeo") => (
    <Link
      key={jugador}
      href={`/scout-rival-individual?${new URLSearchParams({ equipo, jugador: visto(jugador) }).toString()}`}
      className="ml-1 inline-flex items-center rounded-full border border-white/15 px-1.5 py-px align-middle text-[11px] font-semibold text-white/80 hover:border-[#C8A96B]/60 hover:text-white"
      title={`Los cortes de ${jugador} en Sus jugadores en vídeo`}
    >
      {rotulo}
    </Link>
  );

  /* Con `conVideo` a false, sin el «▶ Su vídeo» (las columnas de carriles lo ponen una vez por jugador al pie). */
  const nombre = (jugador: string, posicion: string, clase: string, conVideo = true) => {
    const href = enlaces.mapa.get(jugador);
    /* Primero el de la plantilla; sin cruce, la sigla de Wyscout en castellano. */
    const puesto = enlaces.puestos.get(jugador) || puestoEnPalabras(posicion.split(",")[0]) || enlaces.puestosHoja.get(jugador) || posicion.split(",")[0].trim();
    const texto = (
      <>
        {visto(jugador)}
        {/* En castellano (16/11/2026, jueces de fútbol): «lateral izquierdo», no «LB». */}
        {/* Con espacio de verdad (17/11/2026, ronda 20): con sólo margen se copiaba «Javi Moreno(extremo derecho)». */}
        {puesto && <>{" "}<span className="text-[12px] font-normal text-white/60">({puesto})</span></>}
      </>
    );
    const fueraDelOnce = enlaces.fuera.has(jugador) ? (
      <>
        {" "}
        <Pastilla color={ESTADO.neutro} titulo="No está en su once probable (el de Plantillas rivales y Duelos)">fuera de su once</Pastilla>
      </>
    ) : null;

    return (
      <>
        {href ? (
          <Link href={href} className={`${clase} hover:text-[#C8A96B] hover:underline`} title={`Abrir la ficha de ${jugador} en Ficha del rival`}>
            {texto}
          </Link>
        ) : (
          <span className={clase}>{texto}</span>
        )}
        {fueraDelOnce}
        {conVideo && <>{" "}{botonVideo(jugador)}</>}
      </>
    );
  };

  /*
  | ESTILO VISUAL COMÚN (17/12/2026, jueces): `Bloque` con titular de una línea
  | y el reparto escrito, las bases y la nota de los centros, al ⓘ. El campo y
  | las barras pasan del azul claro (fuera de la paleta) al oro con cifras en mono.
  */
  const titular =
    masCargado?.key === "centro"
      ? `Ataca por dentro: ${pctCarril("centro")} %${dominante ? `; por fuera, la ${dominante}` : ""}`
      : dominante
        ? `Carga la banda ${dominante}: ${dominante === "izquierda" ? parteIzq : 100 - parteIzq} % de lo que hace por fuera`
        : carga
          ? `El ${carga.parte} % ${carga.tipo.deQue} es de ${visto(carga.lider!.jugador)}`
          : masCargado
            ? `Su ataque pasa por ${nombreCarril(masCargado.key)}: ${pctCarril(masCargado.key)} %`
            : "";
  const explicacion = (
    <>
      <span className="block">
        {reparto}
        {porFuera}
        {carga && (
          <>
            {" "}
            El {carga.parte} % {carga.tipo.deQue} sale de {visto(carga.lider!.jugador)}, por la banda {carga.banda}.
          </>
        )}
      </span>
      <span className="mt-1 block">
        {/* 27/12/2026 (análisis y fútbol): «por fuera, la izquierda» aquí y «cerrar la derecha antes del centro» en la orden de los centros; se dice qué mide cada una. */}
        Aquí cada acción va a la banda del puesto de quien la hace (centros, regates, pases al área y progresivas); la orden de «Sus centros» cuenta sólo los centros y desde qué lado sale cada uno, así que pueden señalar bandas distintas. Izquierda y derecha son siempre las suyas (su izquierda es nuestra derecha).
        {" "}Wyscout, temporada. Sus {datos.contados} jugadores de campo con minutos esta temporada. El lado sale del puesto principal en Wyscout (laterales, carrileros y extremos a su banda; el resto, al centro); los centros, del lado desde el que se centra. El % es sobre el total del equipo. Pincha un nombre para abrir su ficha.
        {/* 20/11/2026 (jueces de fútbol, /rivals y Área): 207 aquí y 208 en las barras del equipo. Son dos descargas de Wyscout distintas. */}
        {total.centros > 0 &&
          ` Sus ${total.centros} centros son la suma jugador a jugador; se rehacen con el «por 90» de cada uno y sus minutos, y el redondeo puede separarlos en uno o dos de la cifra del equipo en Wyscout (la de las barras de centros).`}
      </span>
    </>
  );

  if (compacto) {
    return (
      <Bloque
        id="x-idea-2120920359637856312-1"
        className="mb-6"
        titulo="Por dónde ataca"
        frase={titular || undefined}
        info={explicacion}
        accion={
          <Link href={conRivalEnUrl("/scout-rival-area", { equipo, id: rivalId })} className="text-[12px] font-semibold text-white/70 hover:text-[#C8A96B] hover:underline">
            Banda a banda, en Sus centros ›
          </Link>
        }
      >
        {/* La tira izquierda · centro · derecha, como en Área (jueces): el mismo reparto del campo. */}
        <TiraCarriles izquierda={pctCarril("izquierda")} centro={pctCarril("centro")} derecha={pctCarril("derecha")} />
        {carga && (
          <p className="mt-2 text-[13px] text-white/75">
            El <span className="font-mono tabular-nums">{carga.parte} %</span> {carga.tipo.deQue}: {nombre(carga.lider!.jugador, carga.lider!.posicion, "font-semibold text-white")}
          </p>
        )}
      </Bloque>
    );
  }

  return (
    <Bloque className="mb-6" titulo="Por dónde ataca · sus tres carriles" frase={titular || undefined} info={explicacion}>
      <CampoCarriles
        partes={BANDAS.map(({ key, label }) => {
          const parte = datos.bandas.find((b) => b.banda === key);
          const suma = parte ? TIPOS_ACCION.reduce((x, t) => x + parte.acciones[t.key], 0) : 0;
          /* Quién más carga ese carril, sumando sus cuatro tipos de acción. */
          const lideres = new Map<string, { jugador: string; posicion: string; n: number }>();
          /*
          | 17/11/2026 (ronda 20, fútbol): «Centro: lo carga Alberto González
          | (central)» no se dice en el vestuario. En el centro, el que carga sale
          | de centros, regates y pases al área; las acciones progresivas (que
          | suman los centrales) sólo si no hay nada más.
          */
          const sinProgresivas = key === "centro" && parte && TIPOS_ACCION.some((t) => t.key !== "progresivas" && parte.lider[t.key]);
          if (parte)
            for (const t of TIPOS_ACCION) {
              if (sinProgresivas && t.key === "progresivas") continue;
              const l = parte.lider[t.key];
              if (!l) continue;
              const v = lideres.get(l.jugador) ?? { jugador: l.jugador, posicion: l.posicion, n: 0 };
              v.n += l.acciones;
              lideres.set(l.jugador, v);
            }
          const lider = [...lideres.values()].sort((a, b) => b.n - a.n)[0] ?? null;
          /*
          | 28/12/2026 (fútbol): en la izquierda sólo salía Adria Padillo y en el
          | centro Gori Gracia, los dos fuera de su once. Si el que más carga no
          | es titular, también el de su once que más carga ese carril: a quien
          | vamos a defender.
          */
          const candidatos = new Map<string, { jugador: string; posicion: string; n: number }>();
          if (parte && lider && enlaces.fuera.has(lider.jugador)) {
            for (const c of [...(parte.centros ?? []), ...TIPOS_ACCION.map((t) => parte.lider[t.key]).filter((x): x is NonNullable<typeof x> => !!x)]) {
              if (!enlaces.titulares.has(c.jugador)) continue;
              const v = candidatos.get(c.jugador) ?? { jugador: c.jugador, posicion: c.posicion, n: 0 };
              v.n = Math.max(v.n, c.acciones);
              candidatos.set(c.jugador, v);
            }
          }
          const deSuOnce = [...candidatos.values()].sort((a, b) => b.n - a.n)[0] ?? null;
          return { key, label, suma, lider, deSuOnce };
        })}
        nombre={nombre}
      />

      {/*
      | 17/12/2026 (2.ª vuelta del estilo común, análisis): el campo ya dice el %
      | de cada carril y quién lo carga; las tres tarjetas con sus 12 barras
      | (centros, regates, pases al área y progresivas por carril) van plegadas.
      */}
      <details className="group mt-3 min-w-0">
        <summary className="inline-flex min-h-[44px] cursor-pointer list-none items-center gap-1 text-[12px] font-semibold text-[var(--rmcf-gold-ink,#C8A96B)] sm:min-h-0 [&::-webkit-details-marker]:hidden">
          Carril a carril: centros, regates, pases al área y progresivas
          <span aria-hidden className="transition group-open:rotate-180">▾</span>
        </summary>
      <ul className="mt-2 grid gap-3 md:grid-cols-3">
        {BANDAS.map(({ key, label }) => {
          const parte = datos.bandas.find((b) => b.banda === key);

          if (!parte) return null;

          return (
            <li key={key} className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-white/60">{label}</p>
              <ul className="mt-1.5 space-y-2">
                {/* «Centros 0 % (0)» en el carril central no dice nada (05/12/2026, jueces de fútbol): fuera. */}
                {TIPOS_ACCION.filter((t) => !(key === "centro" && t.key === "centros" && !parte.acciones[t.key])).map((t) => (
                  <Fila key={t.key} etiqueta={t.label} parte={parte.acciones[t.key]} total={total[t.key]}>
                    {parte.lider[t.key] && total[t.key] > 0 && (
                      <>
                        {nombre(parte.lider[t.key]!.jugador, parte.lider[t.key]!.posicion, "font-semibold text-white/85", false)}
                        <span className="text-white/55"> · {pct(parte.lider[t.key]!.acciones, total[t.key])} % del equipo</span>
                      </>
                    )}
                  </Fila>
                ))}
              </ul>
              {(() => {
                const jugadores = [...new Set(TIPOS_ACCION.map((t) => (total[t.key] > 0 ? parte.lider[t.key]?.jugador : undefined)).filter((j): j is string => Boolean(j)))];

                return jugadores.length > 0 ? (
                  <p className="mt-2 flex flex-wrap gap-1.5 border-t border-white/[0.08] pt-2">
                    {jugadores.map((j) => botonVideo(j, `▶ ${visto(j)}`))}
                  </p>
                ) : null;
              })()}
            </li>
          );
        })}
      </ul>
      </details>

    </Bloque>
  );
}

/*
| EL CAMPO CON SUS TRES CARRILES (16/11/2026, como el original de X «¿Por qué
| carril ataca cada equipo?»): medio campo vertical atacando hacia arriba, cada
| carril sombreado según su parte de las acciones de ataque del equipo, con el
| porcentaje grande dentro y, debajo, quién lo carga. Antes sólo había barras.
*/
function CampoCarriles({
  partes,
  nombre,
}: {
  partes: { key: string; label: string; suma: number; lider: { jugador: string; posicion: string; n: number } | null; deSuOnce?: { jugador: string; posicion: string; n: number } | null }[];
  nombre: (jugador: string, posicion: string, clase: string) => React.ReactNode;
}) {
  const total = partes.reduce((x, p) => x + p.suma, 0);
  if (!total) return null;
  const max = Math.max(...partes.map((p) => p.suma));
  const ancho = 68 / 3;
  const carga = partes.reduce((a, b) => (b.suma > a.suma ? b : a));
  const linea = { stroke: "rgb(var(--rmcf-ink-rgb) / 0.35)", fill: "none", strokeWidth: 0.4 } as const;

  return (
    <div className="mt-3 flex flex-col items-center gap-3 sm:flex-row sm:items-start">
      {/* 20/11/2026 (jueces de Área): el campo era pequeño y «IZQ./CENTRO/DER.» salía a ~9 px; más ancho y rótulos a ≥11 px. */}
      <figure className="m-0 w-full max-w-[19rem] shrink-0">
        <svg viewBox="-2 -2 80 60" className="grafico-cabe-alto block w-full" role="img" aria-label={`Reparto de sus acciones de ataque por carril: ${partes.map((p) => `${p.label} ${Math.round((p.suma / total) * 100)} %`).join(", ")}`}>
          {partes.map((p, i) => {
            const k = p.suma / max;
            return (
              <g key={p.key}>
                <rect x={i * ancho} y={0} width={ancho} height={52.5} style={{ fill: ORO_CP, fillOpacity: Number((0.12 + 0.6 * k).toFixed(2)) }} />
                <text x={i * ancho + ancho / 2} y={16} textAnchor="middle" style={{ fill: "rgb(var(--rmcf-ink-rgb) / 0.95)", fontSize: p === carga ? 9 : 7.2, fontWeight: 800, fontFamily: "var(--font-geist-mono), ui-monospace, monospace" }}>
                  {Math.round((p.suma / total) * 100)}%
                </text>
                <text x={i * ancho + ancho / 2} y={24.5} textAnchor="middle" style={{ fill: "rgb(var(--rmcf-ink-rgb) / 0.7)", fontSize: 4.2, fontWeight: 700 }}>
                  {p.key === "izquierda" ? "IZQ." : p.key === "derecha" ? "DER." : "CENTRO"}
                </text>
              </g>
            );
          })}
          {/* Las líneas del medio campo (atacando hacia arriba): área, área chica, punto, medio círculo. */}
          <rect x={0} y={0} width={68} height={52.5} style={linea} />
          <rect x={13.84} y={0} width={40.32} height={16.5} style={linea} />
          <rect x={24.84} y={0} width={18.32} height={5.5} style={linea} />
          <path d="M26.69,16.5 A9.15,9.15 0 0 0 41.31,16.5" style={linea} />
          <path d="M24.85,52.5 A9.15,9.15 0 0 1 43.15,52.5" style={linea} />
          {[1, 2].map((i) => (
            <line key={i} x1={i * ancho} y1={0} x2={i * ancho} y2={52.5} style={{ ...linea, strokeDasharray: "1.2 1.2" }} />
          ))}
          <line x1={73} y1={50} x2={73} y2={8} style={{ stroke: "rgb(var(--rmcf-ink-rgb) / 0.45)", strokeWidth: 0.8 }} />
          <path d="M70.6,10 L73,5.5 L75.4,10 Z" style={{ fill: "rgb(var(--rmcf-ink-rgb) / 0.45)" }} />
        </svg>
        <figcaption className="mt-1 text-center text-[12px] text-white/60">Ataca hacia arriba · % de sus centros, regates, pases al área y acciones progresivas</figcaption>
      </figure>
      <ul className="min-w-0 flex-1 space-y-1.5 text-[13px]">
        {partes
          .filter((p) => p.lider)
          .map((p) => (
            <li key={p.key} className="min-w-0">
              <span className="font-semibold text-white/70">{p.label}:</span> lo carga {nombre(p.lider!.jugador, p.lider!.posicion, "font-semibold text-white")}
              {p.deSuOnce && (
                <span className="mt-0.5 block text-[12px] text-white/70">
                  De su once: {nombre(p.deSuOnce.jugador, p.deSuOnce.posicion, "font-semibold text-white/90")}
                </span>
              )}
            </li>
          ))}
      </ul>
    </div>
  );
}

/** La tira izquierda · centro · derecha (17/12/2026): tres tramos del ancho de su %, en oro por intensidad y la cifra en mono. */
function TiraCarriles({ izquierda, centro, derecha }: { izquierda: number; centro: number; derecha: number }) {
  const max = Math.max(izquierda, centro, derecha, 1);
  const tramos = [
    { k: "Izq.", v: izquierda },
    { k: "Centro", v: centro },
    { k: "Der.", v: derecha },
  ];

  return (
    <div className="flex w-full min-w-0 overflow-hidden rounded-lg border border-white/10" role="img" aria-label={`Izquierda ${izquierda} %, centro ${centro} %, derecha ${derecha} %`}>
      {tramos.map((t) => (
        <div
          key={t.k}
          className="flex min-w-[64px] flex-col items-center justify-center py-1.5"
          style={{ flexGrow: Math.max(1, t.v), flexBasis: 0, background: `${ORO_CP}${Math.round(0x18 + (0x66 - 0x18) * (t.v / max)).toString(16).padStart(2, "0")}` }}
        >
          <span className="font-mono text-sm font-bold tabular-nums text-white">{t.v} %</span>
          <span className="text-[11px] text-white/65">{t.k}</span>
        </div>
      ))}
    </div>
  );
}

function Fila({
  etiqueta,
  parte,
  total,
  children,
}: {
  etiqueta: string;
  parte: number;
  total: number;
  children?: React.ReactNode;
}) {
  const p = pct(parte, total);

  return (
    <li className="min-w-0">
      <div className="flex items-baseline justify-between gap-2 text-[13px]">
        <span className="text-white/70">{etiqueta}</span>
        <span className="font-mono font-semibold tabular-nums text-white">
          {p} %<span className="ml-1 text-[11px] font-normal text-white/50">({parte})</span>
        </span>
      </div>
      <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-white/[0.08]" aria-hidden>
        <div className="h-full rounded-full" style={{ width: `${p}%`, background: ORO_CP }} />
      </div>
      {children && <p className="mt-0.5 truncate text-[12px]">{children}</p>}
    </li>
  );
}

export default PorDondeAtaca;
