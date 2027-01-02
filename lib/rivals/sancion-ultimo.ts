/**
 * ¿SANCIONADO POR LO DEL ÚLTIMO PARTIDO? (02/01/2027, analista: «si un jugador
 * se ha llevado la quinta amarilla o la roja en el último partido, que aparezca
 * en el campograma hasta que se le ponga como sancionado … pero que se note»).
 *
 * Con las tarjetas de cada partido de liga del informe de rivales (BeSoccer
 * hasta el 02/12, Opta después): en su último partido de liga, quien vio una
 * roja (o dos amarillas) y quien vio una amarilla que hace la 5.ª, 10.ª, 15.ª…
 * de la temporada en liga (ciclo de cinco de Primera y Segunda RFEF). Es un
 * aviso, no una certeza: el comité puede dar más o menos partidos y el recurso
 * no se sabe. Por eso se pinta hasta que alguien lo marca «Sancionado».
 */
import type { InformeEquipo } from "@/lib/rivals/informe";

export const CICLO_AMARILLAS = 5;

export type SancionProbable = {
  jugador: string;
  motivo: "roja" | "quinta";
  /** Amarillas en liga tras ese partido (para «5.ª amarilla»). */
  amarillas: number;
  /** "2026-12-21": el partido en que la vio. */
  fecha: string;
  /** «Roja en el último partido (21/12)» o «5.ª amarilla en el último partido (21/12)». */
  texto: string;
};

const diaMes = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}` : "";
};

export function sancionesDelUltimo(informe: InformeEquipo | null | undefined): SancionProbable[] {
  if (!informe) return [];
  const jugados = (informe.partidos ?? []).filter((p) => p.jugado && !/amistos/i.test(p.competicion ?? ""));
  if (!jugados.length) return [];

  /* La liga = la competición con más partidos jugados (la copa lleva su propio ciclo). */
  /* «Primera Federación. Jornada 17» → «Primera Federación»; «Copa del Rey. 1/64» → «Copa del Rey». */
  const base = (c: string) => String(c ?? "").split(".")[0].trim();
  const cuenta = new Map<string, number>();
  for (const p of jugados) cuenta.set(base(p.competicion), (cuenta.get(base(p.competicion)) ?? 0) + 1);
  const liga = [...cuenta.entries()].sort((a, b) => b[1] - a[1])[0][0];

  const deLiga = jugados.filter((p) => base(p.competicion) === liga).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const ultimo = deLiga[deLiga.length - 1];
  const onceDe = new Map((informe.onces ?? []).map((o) => [o.partidoId, o]));
  const delUltimo = onceDe.get(ultimo.id);
  /* Sin las tarjetas del último partido no se dice nada: mejor callar que avisar de un partido viejo. */
  if (!delUltimo?.tarjetas?.length) return [];

  const amarillas = new Map<string, number>();
  for (const p of deLiga) {
    const tarjetas = onceDe.get(p.id)?.tarjetas ?? [];
    const porJugador = new Map<string, number>();
    for (const t of tarjetas) if (t.tipo === "amarilla") porJugador.set(t.jugador, (porJugador.get(t.jugador) ?? 0) + 1);
    const expulsados = new Set(tarjetas.filter((t) => t.tipo === "roja").map((t) => t.jugador));
    /* Dos amarillas en un partido, o amarilla y roja (la segunda amarilla a veces llega como roja), son expulsión: no suman al ciclo. */
    for (const [j, n] of porJugador) if (n === 1 && !expulsados.has(j)) amarillas.set(j, (amarillas.get(j) ?? 0) + 1);
  }

  const fecha = ultimo.fecha.slice(0, 10);
  const salen = new Map<string, SancionProbable>();
  const enUltimo = new Map<string, number>();
  for (const t of delUltimo.tarjetas) if (t.tipo === "amarilla") enUltimo.set(t.jugador, (enUltimo.get(t.jugador) ?? 0) + 1);

  for (const t of delUltimo.tarjetas) {
    const j = t.jugador;
    if (!j || salen.has(j)) continue;
    const doble = (enUltimo.get(j) ?? 0) >= 2;
    if (t.tipo === "roja" || doble) {
      salen.set(j, { jugador: j, motivo: "roja", amarillas: amarillas.get(j) ?? 0, fecha, texto: `${doble ? "Expulsado por doble amarilla" : "Roja"} en el último partido (${diaMes(fecha)})` });
      continue;
    }
    const total = amarillas.get(j) ?? 0;
    if (total > 0 && total % CICLO_AMARILLAS === 0) {
      salen.set(j, { jugador: j, motivo: "quinta", amarillas: total, fecha, texto: `${total}.ª amarilla en el último partido (${diaMes(fecha)})` });
    }
  }
  return [...salen.values()];
}
