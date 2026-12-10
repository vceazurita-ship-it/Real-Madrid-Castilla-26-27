/**
 * Los colores del informe de ABP ofensivo (07/12/2026), como variables que
 * cambian con el tema: los SVG pintan con `style={{ fill: C.corto }}` y valen
 * en día y en noche (un `fill="#…"` en atributo no se traduciría).
 *
 * Corto turquesa (el que acaba en centro al área, rosa), directo naranja, oro SÓLO para el Castilla, filiales en
 * azul y el resto de la categoría en gris azulado al 45 %. El color nunca va
 * solo: cada serie lleva además su forma o su rótulo.
 */

export const C = {
  corto: "var(--ai-corto)",
  /** El corto que acaba en centro al área (10/12/2026); el corto sin centro va en `corto`. */
  cortoCentro: "var(--ai-corto-centro)",
  directo: "var(--ai-directo)",
  tiro: "var(--ai-tiro)",
  oro: "var(--ai-oro)",
  oroTexto: "var(--rmcf-gold-ink)",
  filial: "var(--ai-filial)",
  resto: "var(--ai-resto)",
  gol: "var(--ai-gol)",
  remate: "var(--ai-remate)",
  nada: "var(--ai-nada)",
  tinta: (a: number) => `rgb(var(--rmcf-ink-rgb) / ${a})`,
  fondo: "var(--ai-fondo)",
  /** La transición del rival, por cómo gana el balón (10/12/2026; validados para daltonismo en día y noche). */
  trPortero: "var(--ai-tr-portero)",
  trDespeje: "var(--ai-tr-despeje)",
  trRobo: "var(--ai-tr-robo)",
} as const;

const CSS = `
.abp-informe {
  --ai-corto: #14B8A6;
  --ai-corto-centro: #F472B6;
  --ai-directo: #F97316;
  --ai-tiro: #A78BFA;
  --ai-oro: #C8A96B;
  --ai-filial: #5B8DEF;
  --ai-resto: rgba(148, 163, 184, 0.45);
  --ai-gol: #34D399;
  --ai-remate: #FBBF24;
  --ai-nada: rgba(148, 163, 184, 0.55);
  --ai-fondo: #0F151C;
  --ai-tr-portero: #CA8A04;
  --ai-tr-despeje: #3B82F6;
  --ai-tr-robo: #EF4444;
}
:root[data-theme="light"] .abp-informe {
  --ai-corto: #0F766E;
  --ai-corto-centro: #BE185D;
  --ai-directo: #C2410C;
  --ai-tiro: #6D28D9;
  --ai-oro: #A8842F;
  --ai-filial: #2F5FBF;
  --ai-resto: rgba(71, 85, 105, 0.45);
  --ai-gol: #047857;
  --ai-remate: #B45309;
  --ai-nada: rgba(71, 85, 105, 0.55);
  --ai-fondo: #FFFFFF;
  --ai-tr-portero: #A16207;
  --ai-tr-despeje: #2563EB;
  --ai-tr-robo: #DC2626;
}
`;

/** Va una vez, dentro de la raíz `.abp-informe`. */
export function EstiloInforme() {
  return <style>{CSS}</style>;
}
