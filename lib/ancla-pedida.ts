/*
| ¿SE LLEGA A ESTE BLOQUE DESDE EL ENLACE DE UNA IDEA DE X? (04/12/2026)
|
| Algunos bloques nuevos viven en la ficha de un jugador y no se pintan si no
| hay dato para él (un portero sin remates en Opta…). Si se llega desde «Ver lo
| nuevo» (#x-idea-<id>), se pinta una línea corta con el ancla para que el
| enlace aterrice y diga por qué no hay nada; en el resto de fichas, nada.
*/
export const anclaPedida = (id: string) => typeof window !== "undefined" && decodeURIComponent(window.location.hash.slice(1)) === id;
