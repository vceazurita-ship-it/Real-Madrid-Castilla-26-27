/*
| EL REPARTO MD+1 / MD+2 DE /training, HECHO TAREA (02/01/2027).
|
| /training guarda en `training:recuperacion` (dias[fecha].envio) quién
| recupera, quién hace la sesión completa y quién compensa. Aquí se convierte
| en una tarea de la sesión del día con tres equipos, casando cada nombre de
| la lista del delegado con los de la plantilla (nombre o apodo, sin tildes;
| si no, todas sus palabras dentro del nombre largo, desde 3 letras y por
| prefijo, como «Aimar Gar»). Quien no casa se queda sin sitio: el validador
| de la pantalla lo marca.
*/

import { GRUPOS, type EnvioReparto, type Grupo } from "@/lib/training/recuperacion";

import { COLOR_COMODIN, FUERA, claveNombre, nuevoId, type JugadorSesion, type Sitio, type TareaEquipos } from "./modelo";

const palabras = (s: string) => claveNombre(s).split(" ").filter(Boolean);

function casa(j: JugadorSesion, ficha: { nombre: string; apodo?: string }) {
  const suyo = claveNombre(j.nombre);
  if (!suyo) return false;
  if (suyo === claveNombre(ficha.nombre) || (ficha.apodo && suyo === claveNombre(ficha.apodo))) return true;
  const largas = palabras(ficha.nombre);
  const mias = palabras(j.nombre).filter((p) => p.length >= 3);
  return mias.length > 0 && mias.every((p) => largas.some((l) => l.startsWith(p)));
}

export type ResultadoReparto = { tarea: TareaEquipos; sinCasar: string[]; colocados: number };

export function tareaDeReparto(envio: EnvioReparto, jugadores: JugadorSesion[]): ResultadoReparto {
  const equipos = GRUPOS.map((g) => ({ id: nuevoId("eq"), nombre: g.nombre.toUpperCase(), color: g.color, grupo: g.k }));
  const sitio: Record<string, Sitio> = {};
  const sinCasar: string[] = [];
  let colocados = 0;

  for (const j of jugadores) if (j.baja) sitio[j.id] = FUERA;

  for (const g of GRUPOS) {
    const eq = equipos.find((e) => e.grupo === g.k)!;
    for (const ficha of envio.grupos[g.k as Grupo] ?? []) {
      const j = jugadores.find((x) => !sitio[x.id] && casa(x, ficha)) ?? jugadores.find((x) => sitio[x.id] === FUERA && casa(x, ficha));
      if (!j) {
        sinCasar.push(ficha.apodo || ficha.nombre);
        continue;
      }
      sitio[j.id] = eq.id;
      colocados += 1;
    }
  }

  return {
    tarea: {
      id: nuevoId("ta"),
      nombre: `Recuperación ${envio.md}`,
      equipos: equipos.map(({ id, nombre, color }) => ({ id, nombre, color })),
      comodines: 0,
      colorComodin: COLOR_COMODIN,
      sitio,
    },
    sinCasar,
    colocados,
  };
}
