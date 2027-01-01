"use client";

/**
 * EL QUE LLEGA CONTRA EL QUE SUSTITUYE (ficha del jugador en /rivals,
 * 01/01/2027, idea de X).
 *
 * Sólo en quien se ha incorporado con la liga empezada. El botón pide al
 * servidor su último año y los compañeros de su puesto (`?relevo=`), propone al
 * que más minutos lleva y deja cambiarlo. Las cuentas, en
 * `lib/rivals/relevo-fichaje.ts`.
 */

import { ArrowLeftRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { tinta } from "@/components/data/graficas";
import { Bloque, ESTADO, ORO_CP, Pastilla } from "@/components/ui/kit";
import { anclaPedida } from "@/lib/ancla-pedida";
import { formatea } from "@/lib/data-analisis/metricas";
import { declara } from "@/lib/export/vista-sencilla";
import { traeJson } from "@/lib/hojaCsv";
import { MINUTOS_TENDENCIA } from "@/lib/rivals/metricas-del-puesto";
import { asignaPerfiles } from "@/lib/rivals/perfil-wyscout";
import {
  COMPETICION_WYSCOUT,
  MINUTOS_RELEVO,
  MINUTOS_VARA,
  SALTO_RELEVO,
  enfrenta,
  type CifraRelevo,
  type FilaRelevo,
  type LadoRelevo,
  type RelevoFichaje as Datos,
} from "@/lib/rivals/relevo-fichaje";

const ID = "x-idea-2138607881499050245-1";
const TITULO = "El que llega contra el que sustituye";

type FichaHoja = { JUGADOR?: unknown; "NOMBRE DEPORTIVO"?: unknown; EDAD?: unknown; ALTURA?: unknown; PROCEDENCIA?: unknown };

const texto = (v: unknown) => {
  const t = String(v ?? "").trim();
  return t === "." ? "" : t;
};
const miles = (v: number) => v.toLocaleString("es-ES", { useGrouping: "always" });
/** «Duelos aéreos» → «duelos aéreos»; «xG» se queda. */
const enFrase = (nombre: string) => (/^x[A-Z]/.test(nombre) ? nombre : nombre.charAt(0).toLowerCase() + nombre.slice(1));

/** La línea que se ve al llegar desde «Ver lo nuevo» a un jugador que no es un fichaje de invierno. */
export function SinRelevo({ otros }: { otros: string[] }) {
  if (!anclaPedida(ID)) return null;
  return (
    <p id={ID} className="mt-5 scroll-mt-28 rounded-2xl border border-white/10 bg-white/[0.02] p-3 text-[12px] text-white/60">
      {TITULO}: sale en quien se incorpora desde el 1 de septiembre, según «Fecha incorporación» de su ficha, y éste no es el caso.
      {otros.length > 0 ? ` Sí sale en ${otros.join(", ")}.` : " Ahora mismo ninguna ficha de la hoja tiene una fecha así."}
    </p>
  );
}

export function RelevoFichaje<T extends FichaHoja>({
  equipo,
  clave,
  plantilla,
  claveDe,
  sigue,
}: {
  equipo: string;
  clave: string;
  /** La de la hoja, con las bajas: dice quién ya no está. */
  plantilla: T[];
  claveDe: (ficha: T) => string;
  sigue: (ficha: T) => boolean;
}) {
  const [abierto, setAbierto] = useState(() => anclaPedida(ID));
  const [respuesta, setRespuesta] = useState<{ url: string; datos: Datos | null } | null>(null);
  const [elegido, setElegido] = useState("");

  /* La fila guardada, no lo que se está escribiendo: si no, cada tecla sería una petición. */
  const ficha = plantilla.find((p) => claveDe(p) === clave);
  const nombre = texto(ficha?.["NOMBRE DEPORTIVO"]) || texto(ficha?.JUGADOR);

  const url = ficha
    ? `/api/data-analisis?${new URLSearchParams({
        relevo: equipo,
        jugador: texto(ficha.JUGADOR),
        deportivo: texto(ficha["NOMBRE DEPORTIVO"]),
        edad: texto(ficha.EDAD),
        altura: texto(ficha.ALTURA),
        procedencia: texto(ficha.PROCEDENCIA),
      })}`
    : "";

  useEffect(() => {
    if (!abierto || !url) return;
    let cancelado = false;

    traeJson<{ ok?: boolean } & Datos>(url)
      .then((r) => {
        if (!cancelado) setRespuesta({ url, datos: r?.ok && Array.isArray(r.companeros) ? r : null });
      })
      .catch((error) => {
        console.error("[rivals] relevo del fichaje", error);
        if (!cancelado) setRespuesta({ url, datos: null });
      });

    return () => {
      cancelado = true;
    };
  }, [abierto, url]);

  const listo = respuesta?.url === url;
  const datos = listo ? respuesta.datos : null;

  /* Quién de ellos ya no está, según la hoja; y el propio fichaje, fuera de la lista si Wyscout ya le da minutos aquí. */
  const companeros = useMemo(() => {
    if (!datos) return [];
    const deHoja = new Map<string, T>();
    const asignados = asignaPerfiles(plantilla, datos.companeros, claveDe);
    for (const p of plantilla) {
      const suyo = asignados.get(claveDe(p));
      if (suyo) deHoja.set(suyo.jugador, p);
    }
    return datos.companeros.flatMap((c) => {
      const p = deHoja.get(c.jugador);
      if (p && claveDe(p) === clave) return [];
      return [{ ...c, seFue: Boolean(p) && !sigue(p as T) }];
    });
  }, [datos, plantilla, claveDe, clave, sigue]);

  const sale = companeros.find((c) => c.jugador === elegido) ?? companeros[0];
  const llega = datos?.llega ?? null;
  const filas = datos && sale ? enfrenta(datos, sale) : [];
  const ganan = filas.filter((f) => f.salto > SALTO_RELEVO).sort((a, b) => b.salto - a.salto);
  const pierden = filas.filter((f) => f.salto < -SALTO_RELEVO).sort((a, b) => a.salto - b.salto);
  const corta = Boolean(llega && sale && Math.min(llega.minutos, sale.minutos) < MINUTOS_TENDENCIA);

  const boton = (
    <button
      type="button"
      data-export-hide
      aria-expanded={abierto}
      onClick={() => setAbierto((v) => !v)}
      className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[#C8A96B]/50 bg-[#C8A96B]/10 px-3 py-1.5 text-[13px] font-semibold text-[#C8A96B] transition hover:bg-[#C8A96B]/20"
    >
      <ArrowLeftRight size={14} aria-hidden />
      {abierto ? "Cerrar la comparación" : "Comparar con el que sustituye"}
    </button>
  );

  return (
    <Bloque
      id={ID}
      className="mt-5"
      titulo={TITULO}
      frase={
        abierto && llega && sale && filas.length > 0
          ? `${nombre} por ${sale.jugador}: ganan en ${ganan.length} y pierden en ${pierden.length} de ${filas.length} métricas`
          : undefined
      }
      accion={
        abierto && corta ? (
          <Pastilla color={ESTADO.neutro} titulo={`Uno de los dos lleva menos de ${MINUTOS_TENDENCIA}′`}>
            tendencia
          </Pastilla>
        ) : undefined
      }
      info={
        <>
          Wyscout. Las métricas son las del puesto del que llega. Cada barra es un percentil: 80 es mejor que 80 de cada 100 de su puesto en {COMPETICION_WYSCOUT}, o que lo hace más en las de cantidad (centros, regates, duelos, pases largos). Cada uno se mide contra los de su puesto con {MINUTOS_VARA}′ o más en la temporada de sus cifras. Del que llega valen las de antes de llegar: esta temporada en otro club o, si jugó poco, la pasada. Se propone al compañero con más minutos en su puesto (y en su banda, si es lateral o extremo). «Ganan» y «pierden»: más de {SALTO_RELEVO} puntos entre los dos. Un porcentaje de menos de 15 intentos no se compara.
        </>
      }
    >
      {boton}

      {abierto && !listo && url && <p className="mt-3 text-[12px] text-white/60">Buscando su último año en Wyscout…</p>}

      {abierto && ((listo && !datos) || !url) && (
        <p className="mt-3 text-[12px] text-white/60">No se ha podido leer Wyscout. Cierra la comparación y vuelve a abrirla en un momento.</p>
      )}

      {abierto && datos && !llega && (
        <p className="mt-3 text-[12px] text-white/60">
          {datos.motivo === "pocos-minutos"
            ? `${nombre} jugó muy poco en ${COMPETICION_WYSCOUT} antes de llegar: hacen falta ${MINUTOS_RELEVO}′ esta temporada o ${MINUTOS_VARA}′ la pasada.`
            : `${nombre} no se puede comparar: no aparece con seguridad en ${COMPETICION_WYSCOUT} antes de llegar${texto(ficha?.PROCEDENCIA) ? ` (viene de ${texto(ficha?.PROCEDENCIA)})` : ""}, y es la única categoría descargada de Wyscout.`}
        </p>
      )}

      {abierto && llega && !sale && (
        <p className="mt-3 text-[12px] text-white/60">Ningún compañero suyo llega a {MINUTOS_RELEVO}′ esta temporada en Wyscout.</p>
      )}

      {abierto && llega && sale && (
        <div className="mt-3 min-w-0">
          <label data-export-hide className="flex min-w-0 flex-col gap-1 text-[11px] text-white/60 sm:max-w-md">
            Sustituye a
            <select
              value={sale.jugador}
              onChange={(e) => setElegido(e.target.value)}
              className="w-full min-w-0 rounded-xl border border-white/10 bg-[#0B0F14] px-3 py-2 text-sm text-white outline-none transition focus:border-[#C8A96B]"
            >
              {companeros.map((c, i) => (
                <option key={c.jugador} value={c.jugador} className="bg-[#11161C]">
                  {c.jugador} · {c.puestoLabel.toLowerCase()} · {miles(c.minutos)}′{c.seFue ? " · ya no está" : ""}
                  {i === 0 ? " · propuesto" : ""}
                </option>
              ))}
            </select>
          </label>

          <div className="mt-3 grid min-w-0 gap-2 sm:grid-cols-2">
            <Quien rotulo="Llega" color={ORO_CP} nombre={nombre} lado={llega} />
            <Quien rotulo={sale.seFue ? "Sustituye a (ya no está en la plantilla)" : "Sustituye a"} color={tinta(0.45)} nombre={sale.jugador} lado={sale} />
          </div>

          {!sale.mismoPuesto && (
            <p className="mt-2 text-[12px] text-white/60">No juegan en el mismo puesto: cada uno se mide contra los del suyo, con las métricas del que llega.</p>
          )}

          {filas.length > 0 ? (
            <>
              <ul
                className="mt-4 grid min-w-0 gap-x-8 gap-y-4 md:grid-cols-2"
                data-grafico-datos={declara({
                  titulo: TITULO,
                  columnas: [`${nombre}, percentil`, `${sale.jugador}, percentil`],
                  filas: filas.map((f) => ({ nombre: f.nombre, valores: [f.llega.percentil, f.sale.percentil] })),
                })}
              >
                {filas.map((f) => (
                  <Fila key={f.columna} f={f} llega={nombre} sale={sale.jugador} />
                ))}
              </ul>

              <div className="mt-4 space-y-1.5 border-t border-white/10 pt-3 text-[13px] leading-snug text-white/85">
                <Conclusion rotulo="Con él ganan" filas={ganan} />
                <Conclusion rotulo="Con él pierden" filas={pierden} />
              </div>
            </>
          ) : (
            <p className="mt-3 text-[12px] text-white/60">No hay ninguna métrica con muestra suficiente en los dos. Prueba con otro compañero.</p>
          )}
        </div>
      )}
    </Bloque>
  );
}

function Quien({ rotulo, color, nombre, lado }: { rotulo: string; color: string; nombre: string; lado: LadoRelevo }) {
  return (
    <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
      <p className="flex items-center gap-1.5 text-[11px] text-white/60">
        <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: color }} aria-hidden />
        {rotulo}
      </p>
      <p className="mt-0.5 text-sm font-semibold text-white">{nombre}</p>
      <p className="mt-0.5 text-[12px] text-white/60">
        {lado.competicion} · {lado.equipo} · {miles(lado.minutos)}′ · contra {lado.iguales} {lado.puestoLabel.toLowerCase()}
      </p>
    </div>
  );
}

function Fila({ f, llega, sale }: { f: FilaRelevo; llega: string; sale: string }) {
  const claro = Math.abs(f.salto) > SALTO_RELEVO;
  return (
    <li className="min-w-0">
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 text-[12px]">
        <span className="min-w-0 text-white/85">
          {f.nombre}
          {f.menosEsMejor && <span className="text-white/55"> (menos es mejor)</span>}
        </span>
        <span className={`font-mono text-[11px] tabular-nums ${claro ? "font-semibold text-white" : "text-white/55"}`}>
          {f.salto > 0 ? "▲ " : f.salto < 0 ? "▼ " : "= "}
          {Math.abs(f.salto)} pts
        </span>
      </div>
      <Barra quien={llega} cifra={f.llega} f={f} color={ORO_CP} />
      <Barra quien={sale} cifra={f.sale} f={f} color={tinta(0.45)} />
    </li>
  );
}

function Barra({ quien, cifra, f, color }: { quien: string; cifra: CifraRelevo; f: FilaRelevo; color: string }) {
  const valor = formatea(cifra.valor, f.unidad);
  const detalle = `${quien}, ${f.nombre}: percentil ${cifra.percentil} (${valor}${f.unidad === "porcentaje" ? "" : " por 90′"})`;
  return (
    <div className="mt-1 flex min-w-0 items-center gap-2" title={detalle} role="img" aria-label={detalle}>
      <span className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full" style={{ background: tinta(0.08) }}>
        <span className="block h-full rounded-full" style={{ width: `${Math.max(2, cifra.percentil)}%`, background: color }} />
      </span>
      <span className="w-24 shrink-0 text-right font-mono text-[11px] tabular-nums text-white/60">
        <span className="font-semibold text-white">p{cifra.percentil}</span> · {valor}
      </span>
    </div>
  );
}

function Conclusion({ rotulo, filas }: { rotulo: string; filas: FilaRelevo[] }) {
  return (
    <p>
      <span className="font-semibold text-white">{rotulo}: </span>
      {filas.length > 0
        ? `${filas.map((f) => `${enFrase(f.nombre)} (p${f.llega.percentil} frente a p${f.sale.percentil})`).join(", ")}.`
        : `nada claro, ninguna diferencia pasa de ${SALTO_RELEVO} percentiles.`}
    </p>
  );
}

export default RelevoFichaje;
