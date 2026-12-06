import type { SVGProps } from "react";

const ORANGE = "#FF5A1F";
const INK = "#111111";
const VIEW_BOX = "0 0 620 180";
const MARK_PATH =
  "M28 190 L80 63 C85 50 101 46 112 55 L138 81 L160 49 C168 39 182 40 190 50 L232 106 L199 131 L177 102 L155 140.11 C145 145 132 153 121 144 L105 125 L76 198 Q73 206 64 204 L36 196.5 Q26 196 28 190 Z";

const LETTERS = [
  {
    x: 0,
    path: "M34 14 C53 14 64 27 64 45 C64 64 53 78 34 78 C15 78 4 64 4 45 C4 27 15 14 34 14 Z M34 29 C25 29 20 35 20 45 C20 56 25 63 34 63 C43 63 48 56 48 45 C48 35 43 29 34 29 Z",
  },
  {
    x: 73,
    path: "M14 0 H30 V16 H46 V30 H30 V54 C30 62 35 65 46 61 V75 C24 83 14 74 14 57 V30 H4 V16 H14 Z",
  },
  {
    x: 126,
    path: "M34 14 C53 14 64 27 64 45 C64 64 53 78 34 78 C15 78 4 64 4 45 C4 27 15 14 34 14 Z M34 29 C25 29 20 35 20 45 C20 56 25 63 34 63 C43 63 48 56 48 45 C48 35 43 29 34 29 Z",
  },
  {
    x: 199,
    path: "M4 76 V16 H19 V24 C25 16 33 13 45 15 V31 C29 27 20 35 20 48 V76 Z",
  },
  {
    x: 251,
    path: "M62 49 H20 C22 59 28 64 38 64 C47 64 53 61 58 57 V71 C53 75 45 78 35 78 C16 78 4 65 4 46 C4 27 16 14 34 14 C52 14 62 27 62 44 Z M20 37 H47 C45 30 41 27 34 27 C27 27 22 31 20 37 Z",
  },
  {
    x: 322,
    path: "M4 76 V16 H19 V23 C24 17 31 14 39 14 C54 14 63 25 63 41 V76 H47 V43 C47 34 43 29 35 29 C26 29 20 35 20 44 V76 Z",
  },
  {
    x: 395,
    path: "M14 0 H30 V16 H46 V30 H30 V54 C30 62 35 65 46 61 V75 C24 83 14 74 14 57 V30 H4 V16 H14 Z",
  },
];

export function MotoRentLogo(props: SVGProps<SVGSVGElement>) {
  return (
    <svg role="img" aria-label="MotoRent" {...props} viewBox={VIEW_BOX}>
      <path d={MARK_PATH} fill={ORANGE} transform="translate(0 20) scale(0.55)" />
      <g fill={INK} transform="translate(136 48) scale(1.05)">
        {LETTERS.map(({ x, path }) => (
          <path key={x} d={path} fillRule="evenodd" transform={`translate(${x} 0)`} />
        ))}
      </g>
    </svg>
  );
}
