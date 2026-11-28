import type { SceneKey } from "@/content/types";
import { cn } from "@/lib/format";

type Palette = {
  skyTop: string;
  skyBottom: string;
  sun: string;
  far: string;
  mid: string;
  near: string;
  ground: string;
  detail: string;
  water?: string;
};

const palettes: Record<SceneKey, Palette> = {
  hero: {
    skyTop: "#c8dcd2",
    skyBottom: "#f7efdd",
    sun: "#e9b466",
    far: "#b3c8b6",
    mid: "#8aa98f",
    near: "#4c7659",
    ground: "#2d5740",
    detail: "#dc9a3c",
  },
  rasht: {
    skyTop: "#c6d6cf",
    skyBottom: "#eef0e4",
    sun: "#e4c793",
    far: "#aebfb2",
    mid: "#8aa394",
    near: "#456b55",
    ground: "#2e5340",
    detail: "#dc9a3c",
  },
  lahijan: {
    skyTop: "#cfe1d6",
    skyBottom: "#f8eed7",
    sun: "#eab35f",
    far: "#b7cab4",
    mid: "#88a98a",
    near: "#4b7a58",
    ground: "#2f5c42",
    detail: "#b64f2e",
  },
  anzali: {
    skyTop: "#c3d5d5",
    skyBottom: "#f4e6cf",
    sun: "#eab05c",
    far: "#a8bdb6",
    mid: "#7d9c94",
    near: "#3f6a58",
    ground: "#2c5344",
    detail: "#b64f2e",
    water: "#5f858a",
  },
  masuleh: {
    skyTop: "#c9d9d2",
    skyBottom: "#f2ecdc",
    sun: "#e6b97c",
    far: "#a9bcae",
    mid: "#7f9b86",
    near: "#43664f",
    ground: "#2c4f3b",
    detail: "#d68a4a",
  },
  rudkhan: {
    skyTop: "#c2d4cb",
    skyBottom: "#eee9d8",
    sun: "#e2bd85",
    far: "#a4b9ab",
    mid: "#75927e",
    near: "#3c624b",
    ground: "#284a37",
    detail: "#c9b89a",
  },
  astara: {
    skyTop: "#d4dcd0",
    skyBottom: "#f6e7cc",
    sun: "#eaae5b",
    far: "#aec0b2",
    mid: "#7f9c8b",
    near: "#426b55",
    ground: "#2b5140",
    detail: "#b64f2e",
    water: "#63888b",
  },
};

const labels: Record<SceneKey, string> = {
  hero: "تصویرسازی جادهٔ تهران به گیلان؛ کوه، مه و مزارع چای",
  rasht: "تصویرسازی رشت؛ پشت‌بام‌ها و باران",
  lahijan: "تصویرسازی لاهیجان؛ مزارع چای و تله‌کابین",
  anzali: "تصویرسازی بندر انزلی؛ تالاب و قایق",
  masuleh: "تصویرسازی ماسوله؛ خانه‌های پلکانی",
  rudkhan: "تصویرسازی قلعه رودخان؛ دژ در جنگل",
  astara: "تصویرسازی آستارا؛ ساحل و فانوس دریایی",
};

function Backdrop({ variant, p }: { variant: SceneKey; p: Palette }) {
  return (
    <>
      <rect width="800" height="500" fill={`url(#sky-${variant})`} />
      <circle
        cx="600"
        cy="118"
        r="86"
        fill={p.sun}
        opacity="0.22"
        filter={`url(#soft-${variant})`}
        className="float-slow"
      />
      <circle cx="600" cy="118" r="46" fill={p.sun} opacity="0.85" />

      <path
        d="M0,332 C90,292 150,302 230,258 C310,214 362,248 432,228 C502,208 562,246 642,218 C702,196 762,212 800,200 L800,500 L0,500Z"
        fill={p.far}
        opacity="0.55"
      />
      <path
        d="M0,382 C120,342 200,362 300,322 C400,282 480,322 570,302 C660,282 730,312 800,292 L800,500 L0,500Z"
        fill={p.mid}
        opacity="0.8"
      />

      <g className="drift" opacity="0.65">
        <ellipse cx="400" cy="330" rx="430" ry="30" fill={`url(#fog-${variant})`} />
        <ellipse cx="250" cy="300" rx="260" ry="20" fill={`url(#fog-${variant})`} />
      </g>
    </>
  );
}

function Birds({ color = "#3f5a4a" }: { color?: string }) {
  return (
    <g fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" opacity="0.55">
      <path d="M120,96 q9,-7 18,0 q9,-7 18,0" />
      <path d="M178,74 q7,-6 14,0 q7,-6 14,0" />
      <path d="M84,128 q6,-5 12,0 q6,-5 12,0" />
    </g>
  );
}

function Tree({ x, y, s = 1, color }: { x: number; y: number; s?: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-2" y="0" width="4" height="22" rx="2" fill={color} opacity="0.55" />
      <path d="M0,-34 L14,0 L-14,0 Z" fill={color} opacity="0.9" />
      <path d="M0,-46 L10,-14 L-10,-14 Z" fill={color} />
    </g>
  );
}

function HeroScene({ p }: { p: Palette }) {
  return (
    <>
      <Backdrop variant="hero" p={p} />
      <Birds />

      <path
        d="M0,396 C160,368 300,418 460,388 C600,362 700,402 800,376 L800,500 L0,500Z"
        fill={p.near}
      />
      {[406, 428, 450, 472, 492].map((y, i) => (
        <path
          key={y}
          d={`M0,${y} C180,${y - 18} 320,${y + 16} 480,${y - 4} C620,${y - 20} 710,${y + 10} 800,${y - 8}`}
          fill="none"
          stroke="#6f9777"
          strokeWidth={2}
          opacity={0.45 - i * 0.05}
        />
      ))}

      <path
        d="M820,520 C700,470 648,502 548,452 C448,402 392,434 300,392"
        fill="none"
        stroke="#cbb894"
        strokeWidth="50"
        strokeLinecap="round"
      />
      <path
        d="M820,520 C700,470 648,502 548,452 C448,402 392,434 300,392"
        fill="none"
        stroke="#efe6d1"
        strokeWidth="40"
        strokeLinecap="round"
      />
      <path
        d="M820,520 C700,470 648,502 548,452 C448,402 392,434 300,392"
        fill="none"
        stroke={p.detail}
        strokeWidth="2.4"
        strokeDasharray="12 18"
        strokeLinecap="round"
        opacity="0.7"
      />

      <g transform="translate(360 410) rotate(-14)">
        <rect x="-22" y="-12" width="44" height="18" rx="7" fill="#b64f2e" />
        <path d="M-12,-12 L-7,-22 L9,-22 L15,-12 Z" fill="#a34428" />
        <rect x="-12" y="-20" width="19" height="8" rx="2.5" fill="#f6efe0" opacity="0.85" />
        <circle cx="-12" cy="8" r="5.5" fill="#25352c" />
        <circle cx="13" cy="8" r="5.5" fill="#25352c" />
        <circle cx="25" cy="-2" r="2" fill="#f3c26a" />
      </g>

      <Tree x={118} y={426} s={1.2} color={p.ground} />
      <Tree x={176} y={448} s={0.9} color={p.ground} />
      <Tree x={742} y={430} s={1.1} color={p.ground} />
      <Tree x={700} y={450} s={0.8} color={p.ground} />
    </>
  );
}

function RashtScene({ p }: { p: Palette }) {
  const rain = Array.from({ length: 26 }, (_, i) => i);
  return (
    <>
      <Backdrop variant="rasht" p={p} />
      <Birds />

      <g opacity="0.85">
        <rect x="300" y="300" width="70" height="120" fill="#3c6350" />
        <path d="M292,300 L335,270 L378,300 Z" fill="#2f5240" />
        <rect x="380" y="318" width="56" height="102" fill="#456b55" />
        <path d="M372,318 L408,292 L444,318 Z" fill="#335743" />
        <rect x="446" y="286" width="78" height="134" fill="#365c49" />
        <path d="M438,286 L485,252 L532,286 Z" fill="#2b4c3b" />

        <rect x="372" y="226" width="58" height="92" fill="#3a5f4c" />
        <path d="M366,226 L401,196 L436,226 Z" fill="#2c4d3c" />
        <path d="M401,196 Q418,180 435,196" fill="none" stroke="#2c4d3c" strokeWidth="7" />
        <circle cx="401" cy="244" r="11" fill="#f2e9d6" />
        <circle cx="401" cy="244" r="7" fill="#b64f2e" opacity="0.55" />

        {[318, 344, 370].map((x) =>
          [326, 354, 382].map((y) => (
            <rect key={`${x}-${y}`} x={x} y={y} width="9" height="12" rx="1.5" fill="#f0c37c" opacity="0.85" />
          )),
        )}
        {[400, 424].map((x) =>
          [338, 364, 390].map((y) => (
            <rect key={`${x}-${y}`} x={x} y={y} width="8" height="11" rx="1.5" fill="#f0c37c" opacity="0.7" />
          )),
        )}
        {[466, 490, 514].map((x) =>
          [306, 332, 358, 384].map((y) => (
            <rect key={`${x}-${y}`} x={x} y={y} width="9" height="12" rx="1.5" fill="#f0c37c" opacity="0.75" />
          )),
        )}
      </g>

      <g stroke="#eaf1ec" strokeWidth="1.4" opacity="0.38">
        {rain.map((i) => (
          <line
            key={i}
            x1={30 + i * 29}
            y1={130 + (i % 4) * 22}
            x2={20 + i * 29}
            y2={190 + (i % 4) * 22}
          />
        ))}
      </g>

      <path
        d="M0,430 C180,410 330,446 520,424 C660,408 730,430 800,418 L800,500 L0,500Z"
        fill={p.ground}
      />
      <path
        d="M0,462 C210,444 360,472 560,454 C680,444 740,460 800,452"
        fill="none"
        stroke="#7fa38c"
        strokeWidth="2"
        opacity="0.5"
      />
      {[110, 250, 400, 560, 690].map((x) => (
        <rect key={x} x={x} y={468} width="46" height="3" rx="1.5" fill="#cfe0d4" opacity="0.35" />
      ))}

      <g transform="translate(160 430)">
        <path d="M-42,0 A42,42 0 0 1 42,0 Z" fill="#b64f2e" />
        <path d="M0,0 L0,34" stroke="#4a3a2c" strokeWidth="3" />
        <path d="M0,34 q10,6 0,12" fill="none" stroke="#4a3a2c" strokeWidth="3" />
        <circle cx="0" cy="18" r="9" fill="#e9c9a3" opacity="0.9" />
      </g>

      <Tree x={690} y={420} s={1.2} color={p.ground} />
      <Tree x={740} y={438} s={0.9} color={p.ground} />
    </>
  );
}

function LahijanScene({ p }: { p: Palette }) {
  return (
    <>
      <Backdrop variant="lahijan" p={p} />
      <Birds />

      <g>
        <path d="M0,400 C170,360 330,410 500,372 C620,346 710,382 800,356 L800,500 L0,500Z" fill={p.near} />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <path
            key={i}
            d={`M0,${412 + i * 17} C180,${388 + i * 15} 340,${430 + i * 14} 520,${400 + i * 15} C630,${382 + i * 14} 710,${400 + i * 14} 800,${384 + i * 15}`}
            fill="none"
            stroke="#79a17f"
            strokeWidth="3"
            opacity={0.5 - i * 0.05}
          />
        ))}
      </g>

      <g>
        <line x1="112" y1="438" x2="574" y2="146" stroke="#51665a" strokeWidth="1.6" />
        {[
          { x: 240, y: 352 },
          { x: 452, y: 224 },
        ].map((c) => (
          <g key={c.x} transform={`translate(${c.x} ${c.y})`}>
            <line x1="0" y1="0" x2="0" y2="-9" stroke="#51665a" strokeWidth="1.6" />
            <rect x="-9" y="0" width="18" height="15" rx="3" fill="#b64f2e" />
            <rect x="-6" y="3" width="12" height="6" rx="1.5" fill="#f6efe0" opacity="0.8" />
          </g>
        ))}
        <g transform="translate(574 146)">
          <rect x="-20" y="-8" width="40" height="34" rx="4" fill="#3c5a48" />
          <path d="M-26,-8 L0,-26 L26,-8 Z" fill="#b64f2e" />
          <rect x="-11" y="6" width="9" height="12" fill="#f2e4c8" opacity="0.85" />
          <rect x="4" y="6" width="9" height="12" fill="#f2e4c8" opacity="0.85" />
        </g>
      </g>

      <g opacity="0.9">
        {[
          [80, 420],
          [150, 448],
          [232, 432],
          [318, 460],
          [690, 430],
          [752, 456],
        ].map(([x, y]) => (
          <g key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
            <ellipse cx="0" cy="0" rx="22" ry="10" fill="#2f5c42" />
            <ellipse cx="-10" cy="-6" rx="14" ry="8" fill="#3d6d4e" />
            <ellipse cx="12" cy="-4" rx="12" ry="7" fill="#3d6d4e" />
          </g>
        ))}
      </g>

      <path d="M0,470 C200,452 360,480 560,464 C680,454 740,468 800,460 L800,500 L0,500Z" fill={p.ground} />
    </>
  );
}

function AnzaliScene({ p }: { p: Palette }) {
  return (
    <>
      <Backdrop variant="anzali" p={p} />
      <Birds />

      <path d="M0,320 L800,320 L800,500 L0,500 Z" fill={`url(#water-anzali)`} />
      {[344, 366, 392, 420, 452, 486].map((y, i) => (
        <path
          key={y}
          d={`M${-20 + i * 8},${y} q40,-7 80,0 t80,0 t80,0 t80,0 t80,0 t80,0 t80,0`}
          fill="none"
          stroke="#dcebe6"
          strokeWidth="1.4"
          opacity={0.28 - i * 0.02}
        />
      ))}

      <g className="float-slow">
        <g transform="translate(430 386)">
          <path d="M-56,0 Q0,26 56,0 L44,22 Q0,36 -44,22 Z" fill="#7a4a2c" />
          <path d="M-56,0 Q0,10 56,0" fill="none" stroke="#5d3720" strokeWidth="2" />
          <path d="M0,-2 L0,-52" stroke="#4a3a2c" strokeWidth="2.4" />
          <path d="M0,-52 L38,-12 L0,-12 Z" fill="#f2e5cd" opacity="0.9" />
          <circle cx="0" cy="-58" r="4.5" fill="#3a3128" />
          <path d="M-4,-18 L-30,4" stroke="#4a3a2c" strokeWidth="2" strokeLinecap="round" />
          <ellipse cx="0" cy="34" rx="58" ry="7" fill="#31545a" opacity="0.25" />
        </g>
      </g>

      <g stroke="#2f5c42" strokeWidth="3" strokeLinecap="round">
        <path d="M700,500 L708,424" />
        <path d="M722,500 L716,440" />
        <path d="M744,500 L736,430" />
        <ellipse cx="708" cy="420" rx="4" ry="8" fill="#6b4a2e" stroke="none" />
        <ellipse cx="716" cy="436" rx="4" ry="8" fill="#6b4a2e" stroke="none" />
        <ellipse cx="736" cy="426" rx="4" ry="8" fill="#6b4a2e" stroke="none" />
      </g>

      <g fill="#3d6d4e" opacity="0.9">
        <ellipse cx="150" cy="438" rx="30" ry="9" />
        <ellipse cx="216" cy="466" rx="24" ry="8" />
        <ellipse cx="98" cy="478" rx="20" ry="7" />
      </g>

      <g stroke="#b9a98f" strokeWidth="4" fill="none" opacity="0.8">
        <path d="M560,348 Q680,300 800,340" />
        {[600, 660, 720, 780].map((x) => (
          <line key={x} x1={x} y1="332" x2={x} y2="364" strokeWidth="2.5" />
        ))}
      </g>
    </>
  );
}

function MasulehScene({ p }: { p: Palette }) {
  const houses = [
    { x: 118, y: 336, w: 104, h: 74 },
    { x: 222, y: 300, w: 100, h: 74 },
    { x: 322, y: 268, w: 96, h: 68 },
    { x: 418, y: 240, w: 92, h: 64 },
    { x: 510, y: 214, w: 88, h: 60 },
    { x: 598, y: 190, w: 82, h: 56 },
  ];
  return (
    <>
      <Backdrop variant="masuleh" p={p} />
      <Birds color="#4a6352" />

      <path d="M0,400 C140,376 260,392 400,366 C540,340 660,360 800,330 L800,500 L0,500Z" fill={p.near} opacity="0.55" />

      <g>
        {houses.map((h, i) => (
          <g key={h.x}>
            <rect x={h.x} y={h.y} width={h.w} height={h.h} rx="3" fill={i % 2 === 0 ? "#c9b393" : "#d3bf9f"} />
            <rect x={h.x} y={h.y} width={h.w} height="8" fill="#8f7a5c" opacity="0.65" />
            <rect x={h.x + 12} y={h.y + 20} width="18" height="22" rx="2" fill="#5a4630" />
            <rect x={h.x + 42} y={h.y + 20} width="18" height="22" rx="2" fill="#f0c37c" opacity="0.9" />
            <rect x={h.x + 70} y={h.y + 20} width="18" height="22" rx="2" fill="#f0c37c" opacity="0.55" />
            <rect x={h.x + 12} y={h.y + 50} width="18" height="18" rx="2" fill="#5a4630" opacity="0.8" />
            <rect x={h.x + 42} y={h.y + 50} width="18" height="18" rx="2" fill="#5a4630" opacity="0.6" />
            <rect x={h.x + 70} y={h.y + 50} width="18" height="18" rx="2" fill="#f0c37c" opacity="0.7" />
            {i < houses.length - 1 && (
              <path
                d={`M${h.x + h.w - 12},${h.y + h.h} l26,-14`}
                stroke="#8b7658"
                strokeWidth="4"
                strokeLinecap="round"
              />
            )}
          </g>
        ))}
      </g>

      <g opacity="0.75">
        <ellipse cx="430" cy="352" rx="380" ry="24" fill={`url(#fog-masuleh)`} />
      </g>

      <path
        d="M120,470 C240,452 300,430 380,410 C470,388 520,374 600,356"
        fill="none"
        stroke="#e8dcc3"
        strokeWidth="3"
        strokeDasharray="10 10"
        opacity="0.7"
      />

      <Tree x={72} y={420} s={1.1} color={p.ground} />
      <Tree x={728} y={408} s={1.2} color={p.ground} />
      <Tree x={762} y={430} s={0.85} color={p.ground} />

      <path d="M0,470 C180,454 320,478 520,462 C660,452 740,468 800,458 L800,500 L0,500Z" fill={p.ground} />
    </>
  );
}

function RudkhanScene({ p }: { p: Palette }) {
  const trees = [
    [70, 430, 1.3],
    [130, 456, 1],
    [690, 420, 1.4],
    [745, 448, 1.1],
    [620, 462, 0.9],
    [48, 470, 0.9],
  ] as const;
  return (
    <>
      <Backdrop variant="rudkhan" p={p} />
      <Birds color="#46604f" />

      <path d="M0,392 C130,356 250,380 370,356 C500,330 660,356 800,326 L800,500 L0,500Z" fill={p.near} opacity="0.7" />

      <g transform="translate(330 236)">
        <path d="M0,70 L0,30 L20,18 L40,30 L40,70 Z" fill="#8d8674" />
        <path d="M150,70 L150,26 L172,14 L194,26 L194,70 Z" fill="#8d8674" />
        <rect x="26" y="40" width="142" height="44" fill="#9b9481" />
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <rect key={i} x={32 + i * 20} y="30" width="10" height="12" fill="#8d8674" />
        ))}
        <rect x="66" y="52" width="18" height="26" rx="9" fill="#4f4a3e" />
        <rect x="112" y="52" width="18" height="26" rx="9" fill="#4f4a3e" />
        <path d="M0,70 L196,70" stroke="#726c5c" strokeWidth="3" />
      </g>

      <ellipse cx="420" cy="330" rx="330" ry="26" fill={`url(#fog-rudkhan)`} opacity="0.8" />

      <path
        d="M470,500 C450,470 430,462 452,438 C474,414 420,412 440,388 C458,366 430,358 430,340"
        fill="none"
        stroke="#d9cdb2"
        strokeWidth="3"
        strokeDasharray="8 9"
        opacity="0.7"
      />

      {trees.map(([x, y, s]) => (
        <Tree key={`${x}-${y}`} x={x} y={y} s={s} color={p.ground} />
      ))}

      <path d="M0,468 C160,452 300,478 500,460 C650,448 740,466 800,456 L800,500 L0,500Z" fill={p.ground} />
    </>
  );
}

function AstaraScene({ p }: { p: Palette }) {
  return (
    <>
      <Backdrop variant="astara" p={p} />
      <Birds color="#46604f" />

      <path d="M0,318 L800,318 L800,500 L0,500 Z" fill="url(#water-astara)" />
      {[346, 372, 402, 436, 472].map((y, i) => (
        <path
          key={y}
          d={`M-20,${y} q50,-8 100,0 t100,0 t100,0 t100,0 t100,0 t100,0 t100,0`}
          fill="none"
          stroke="#e3efe9"
          strokeWidth="1.5"
          opacity={0.3 - i * 0.03}
        />
      ))}

      <g transform="translate(642 300)">
        <path d="M-20,120 L-12,-6 L12,-6 L20,120 Z" fill="#f2ead9" />
        {[-14, 12, 38, 64].map((y, i) => (
          <path key={y} d={`M${-18 + i * 1.6},${y} L${18 - i * 1.6},${y} L${17 - i * 1.6},${y + 12} L${-17 + i * 1.6},${y + 12} Z`} fill="#b64f2e" opacity="0.9" />
        ))}
        <rect x="-16" y="-22" width="32" height="18" rx="3" fill="#3f5546" />
        <rect x="-9" y="-18" width="18" height="10" rx="2" fill="#f3c26a" />
        <path d="M-20,-22 L0,-34 L20,-22 Z" fill="#3f5546" />
        <circle cx="0" cy="-4" r="26" fill="#f3c26a" opacity="0.12" />
      </g>

      <path d="M0,430 C140,398 260,432 420,462 C520,482 620,468 800,492 L800,500 L0,500 Z" fill="#e3d3ae" />

      <g>
        <Tree x={90} y={392} s={1.15} color={p.ground} />
        <Tree x={150} y={378} s={0.9} color={p.ground} />
        <Tree x={210} y={396} s={1.05} color={p.ground} />
        <Tree x={268} y={384} s={0.85} color={p.ground} />
      </g>

      <path
        d="M0,432 C160,414 300,444 460,470 C590,490 700,478 800,496"
        fill="none"
        stroke="#cfb98f"
        strokeWidth="2"
        opacity="0.7"
      />
    </>
  );
}

export function Scene({
  variant,
  className,
  decorative = false,
}: {
  variant: SceneKey;
  className?: string;
  decorative?: boolean;
}) {
  const p = palettes[variant];
  const fg =
    variant === "hero" ? (
      <HeroScene p={p} />
    ) : variant === "rasht" ? (
      <RashtScene p={p} />
    ) : variant === "lahijan" ? (
      <LahijanScene p={p} />
    ) : variant === "anzali" ? (
      <AnzaliScene p={p} />
    ) : variant === "masuleh" ? (
      <MasulehScene p={p} />
    ) : variant === "rudkhan" ? (
      <RudkhanScene p={p} />
    ) : (
      <AstaraScene p={p} />
    );

  return (
    <svg
      viewBox="0 0 800 500"
      preserveAspectRatio="xMidYMid slice"
      className={cn("block h-full w-full", className)}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : labels[variant]}
      aria-hidden={decorative || undefined}
    >
      <defs>
        <linearGradient id={`sky-${variant}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={p.skyTop} />
          <stop offset="100%" stopColor={p.skyBottom} />
        </linearGradient>
        <linearGradient id={`fog-${variant}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="50%" stopColor="#ffffff" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`water-${variant}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#9ab5ac" />
          <stop offset="45%" stopColor={p.water ?? "#6d9092"} />
          <stop offset="100%" stopColor="#3c6462" />
        </linearGradient>
        <filter id={`soft-${variant}`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="16" />
        </filter>
        <filter id={`grain-${variant}`}>
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" />
          <feColorMatrix type="saturate" values="0" />
        </filter>
      </defs>

      {fg}

      <rect
        width="800"
        height="500"
        filter={`url(#grain-${variant})`}
        opacity="0.06"
        style={{ mixBlendMode: "multiply" }}
      />
    </svg>
  );
}
