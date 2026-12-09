// Palmera a contraluz, dibujada a mano para esta web. Es decoración: siempre aria-hidden.
// Toma el color del texto (currentColor), así que sirve sobre el atardecer o sobre la noche.

const HOJAS = [
  // [control de arriba, punta, control de abajo]
  ["150 38", "192 58", "150 62"],
  ["172 70", "196 124", "160 96"],
  ["152 102", "158 164", "134 120"],
  ["70 34", "28 54", "72 60"],
  ["46 70", "18 122", "60 96"],
  ["74 102", "66 166", "90 120"],
  ["98 38", "118 6", "124 44"],
];

export function Palmera({ className }: { className?: string }) {
  const corona = "110 80";
  return (
    <svg viewBox="0 0 210 400" className={className} aria-hidden="true" focusable="false" fill="currentColor">
      <path d="M98 400 C104 300 94 196 106 82 L116 84 C108 200 118 300 116 400 Z" />
      {HOJAS.map(([c1, punta, c2]) => (
        <path key={punta} d={`M${corona} Q${c1} ${punta} Q${c2} ${corona} Z`} />
      ))}
      <circle cx="112" cy="88" r="5" />
      <circle cx="104" cy="90" r="4.5" />
    </svg>
  );
}
