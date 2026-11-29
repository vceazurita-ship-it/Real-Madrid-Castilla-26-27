/**
 * «hecha · automático» (29/11/2026): la tarea salió hecha sola porque la
 * plataforma tiene la prueba (`lib/portada/tareas-auto.ts`). Al pasar el ratón
 * dice de dónde lo sabe; al tocarla (móvil, teclado), lo despliega debajo.
 * Para deshacerlo basta desmarcar la casilla: lo de la mano manda.
 */
export function MarcaAutomatica({ prueba }: { prueba: string }) {
  return (
    <details className="text-[11px] leading-snug" onMouseDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()}>
      <summary title={prueba} className="inline-flex cursor-pointer list-none items-center gap-1 font-semibold text-emerald-300 [&::-webkit-details-marker]:hidden">
        hecha · automático
      </summary>
      <span className="mt-0.5 block text-white/55">{prueba}. Si no es así, desmárcala.</span>
    </details>
  );
}
