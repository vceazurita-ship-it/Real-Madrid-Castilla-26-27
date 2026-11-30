"use client";

import { useState } from "react";

import { useEscudoDe, useModoEquipo } from "@/components/data/visual/EtiquetaEquipo";

/*
|--------------------------------------------------------------------------
| ESCUDO DE UN CLUB RIVAL
|--------------------------------------------------------------------------
|
| El mismo hueco tanto si hay escudo como si no: con él, el escudo encajado
| entero; sin él, la inicial del club. Que la caja mida siempre igual es lo que
| impide que el selector de equipos baile cada vez que a BeSoccer se le
| escapa un escudo o que el documento de estadísticas sea anterior a que el
| script los bajara.
|
| El escudo viene de `cdn.resfu.com` y se pide directamente desde el navegador:
| aquí sólo se pinta en pantalla, no se lee en un `<canvas>`, así que no hace
| falta pasar por `/api/rivals/foto`. Quien sí lo necesita es la exportación
| —el PDF del once y la portada del jugador—, porque ahí los píxeles se leen.
|
| 30/11/2026 (Escudo · Nombre · Ambos): con `segunModo`, el escudo respeta la
| preferencia de toda la web y en «Nombre» no se pinta. Se usa en cabeceras y
| tarjetas donde el nombre ya va escrito al lado; en las listas y los chips va
| `EtiquetaEquipo`, que también esconde el nombre en «Escudo».
*/

export function EscudoEquipo({
  nombre,
  escudo,
  lado = 22,
  className = "",
  segunModo = false,
}: {
  nombre: string;
  escudo?: string;
  /** Lado de la caja en píxeles. */
  lado?: number;
  className?: string;
  /** Si es true, en el modo «Nombre» no se pinta. */
  segunModo?: boolean;
}) {
  const [roto, setRoto] = useState(false);
  const [modo] = useModoEquipo();

  if (segunModo && modo === "nombre") return null;

  return (
    <span
      aria-hidden
      style={{ width: lado, height: lado, fontSize: Math.round(lado * 0.46) }}
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/10 bg-white/[0.06] font-bold text-white/45 ${className}`}
    >
      {escudo && !roto ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={escudo}
          alt=""
          loading="lazy"
          onError={() => setRoto(true)}
          className="h-full w-full object-contain"
        />
      ) : (
        (nombre || "?").charAt(0).toUpperCase()
      )}
    </span>
  );
}

/**
 * Un club en un chip o una lista (30/11/2026): el escudo de la caja de arriba y
 * su nombre, según la preferencia Escudo · Nombre · Ambos. En «Escudo» el
 * nombre queda para el lector de pantalla y al pasar el ratón; si el club no
 * tiene escudo, sale su nombre (nunca una inicial sola).
 */
export function EquipoConEscudo({
  nombre,
  escudo,
  lado = 18,
  texto,
  className = "",
  textoClassName = "",
}: {
  nombre: string;
  escudo?: string | null;
  lado?: number;
  /** Lo que se escribe (por defecto, el nombre). */
  texto?: string;
  className?: string;
  textoClassName?: string;
}) {
  const [modo] = useModoEquipo();
  const conEscudo = modo !== "nombre";
  const conNombre = modo !== "escudo" || !escudo;

  return (
    <span className={`inline-flex min-w-0 items-center gap-1.5 ${className}`} title={conNombre ? undefined : nombre}>
      {conEscudo && <EscudoEquipo nombre={nombre} escudo={escudo ?? undefined} lado={lado} />}
      {conNombre ? <span className={`min-w-0 truncate ${textoClassName}`}>{texto ?? nombre}</span> : <span className="sr-only">{nombre}</span>}
    </span>
  );
}

/**
 * El escudo pequeño del rival en una tira de partidos (30/11/2026): donde no
 * cabe un nombre, sólo sale en «Escudo» y «Ambos», y si el club lo tiene. El
 * nombre ya va en el título de la casilla.
 */
export function EscudoDeTira({ nombre, lado = 14, className = "" }: { nombre: string; lado?: number; className?: string }) {
  const [modo] = useModoEquipo();
  const escudoDe = useEscudoDe();
  const [roto, setRoto] = useState(false);
  const url = modo === "nombre" || roto || !nombre ? null : escudoDe(nombre);

  if (!url) return null;

  /* eslint-disable-next-line @next/next/no-img-element -- escudo pequeño por el proxy del mismo origen */
  return <img src={url} alt="" width={lado} height={lado} loading="lazy" onError={() => setRoto(true)} className={`mx-auto shrink-0 object-contain ${className}`} style={{ width: lado, height: lado }} />;
}

export default EscudoEquipo;
