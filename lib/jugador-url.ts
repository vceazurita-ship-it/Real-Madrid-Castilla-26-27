/*
|--------------------------------------------------------------------------
| EL JUGADOR EN LA DIRECCIÓN, DE CUALQUIER FORMA (01/12/2026)
|--------------------------------------------------------------------------
|
| Navegación, experto de usabilidad: el jugador viajaba con tres llaves
| según la pantalla —`?player=JUG-XX` (ficha, calendario), `?jugador=NOMBRE`
| (comparativa, duelos, emocional, Data análisis…) y `?nombre=NOMBRE` (la
| ficha desde Data análisis)— y un enlace con la llave «de otra» abría la
| pantalla sin nadie elegido. Los enlaces se siguen armando con
| `hrefJugador` (components/individual/EnlacesJugador.tsx); esto es la otra
| mitad: cada pantalla lee las TRES.
|
| `?jugador=JUG-12` también vale como ID (un enlace a mano con el ID).
*/

const ES_ID = /^JUG-\d+$/i;

/** Lo que pide la dirección: el ID (si viene) y el nombre (si viene). Vacío lo que no está. */
export function jugadorPedido(search: string): { id: string; nombre: string } {
  const q = new URLSearchParams(search);
  const player = (q.get("player") ?? "").trim();
  const jugador = (q.get("jugador") ?? "").trim();
  const nombre = (q.get("nombre") ?? "").trim();
  const id = player || (ES_ID.test(jugador) ? jugador : "");
  const nombreQue = (jugador && !ES_ID.test(jugador) ? jugador : "") || nombre || (player && !ES_ID.test(player) ? player : "");

  return { id: ES_ID.test(id) ? id.toUpperCase() : id, nombre: nombreQue };
}

/** El nombre pedido, para las pantallas que eligen por nombre (vacío si sólo vino un ID). */
export function nombrePedido(search: string): string {
  return jugadorPedido(search).nombre;
}
