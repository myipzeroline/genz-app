import type { CSSProperties, ReactNode } from "react";
import type { ThemeId } from "@/server/theme";

/**
 * Each theme's own moving light, behind the page's content (globals.css, ".fx"): stars over galaxy, embers over
 * ruby, neon bokeh over Vegas, coin glints over the jackpot gold, gold dust over classic black, floodlights over
 * the stadium, bubbles and sunbeams under the sea, a neon grid under cyber, lanterns over the temple, a glass
 * sheen over modern, sakura petals over pink, snow at Christmas and fireworks at the New Year. A few dozen small
 * pieces at most, moved by the compositor only (translate, rotate, scale, opacity); nothing at all when motion
 * is reduced. Drawn on the server: each piece's place and pace come from its number, the same on every render.
 */
type Fx = "stars" | "embers" | "bokeh" | "glints" | "dust" | "floodlights" | "bubbles" | "grid" | "lanterns" | "sheen" | "petals" | "snow" | "fireworks";

export const THEME_FX: Record<ThemeId, Fx> = {
  galaxy: "stars",
  ruby: "embers",
  vegas: "bokeh",
  yellow: "glints",
  classic: "dust",
  arena: "floodlights",
  ocean: "bubbles",
  cyber: "grid",
  temple: "lanterns",
  modern: "sheen",
  pink: "petals",
  christmas: "snow",
  newyear: "fireworks",
};

/** A number in [0, 1) for piece i and property k: scattered, but the same every time. */
const rnd = (i: number, k: number) => {
  const x = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const span = (i: number, k: number, lo: number, hi: number) => lo + rnd(i, k) * (hi - lo);
const r2 = (v: number) => Math.round(v * 100) / 100;

type Vars = Record<`--${string}`, string | number>;

/** Where the light is drawn: over the page's ground, or in the header bar (fewer pieces, moving faster). */
type Place = { count: number; pace: number };
const PLACES = { page: { count: 1, pace: 1 }, header: { count: 0.5, pace: 0.5 } } as const satisfies Record<string, Place>;

const pieces = (place: Place, count: number, vars: (i: number) => Vars, child?: (i: number) => ReactNode) =>
  Array.from({ length: Math.max(1, Math.round(count * place.count)) }, (_, i) => (
    <i key={i} style={vars(i) as CSSProperties}>
      {child?.(i)}
    </i>
  ));

/** A piece's pace, and a start somewhere inside its own loop, so the screen is never empty at first. */
const paceOf = (place: Place) => (i: number, lo: number, hi: number) => {
  const t = span(i, 3, lo, hi) * place.pace;
  return { "--t": `${r2(t)}s`, "--d": `${r2(-span(i, 4, 0, t))}s` };
};

function layer(fx: Fx, place: Place): ReactNode {
  const pace = paceOf(place);
  switch (fx) {
    case "stars":
      return [
        ...pieces(place, 28, (i) => ({ "--x": `${r2(span(i, 1, 1, 99))}%`, "--y": `${r2(span(i, 2, 1, 96))}%`, "--s": `${r2(span(i, 5, 1.2, 3))}px`, ...pace(i, 2.6, 6.5) })),
        <i key="shoot" className="fx-shoot" />,
      ];
    case "embers":
      return pieces(place, 18, (i) => ({ "--x": `${r2(span(i, 1, 2, 98))}%`, "--s": `${r2(span(i, 5, 2, 4.5))}px`, "--w": `${r2(span(i, 6, -40, 40))}px`, ...pace(i, 9, 17) }));
    case "bokeh":
      return pieces(place, 9, (i) => ({
        "--x": `${r2(span(i, 1, -10, 90))}%`,
        "--y": `${r2(span(i, 2, -5, 90))}%`,
        "--s": `${r2(span(i, 5, 60, 150))}px`,
        "--w": `${r2(span(i, 6, -50, 50))}px`,
        "--h": [352, 300, 200][i % 3],
        ...pace(i, 9, 18),
      }));
    case "glints":
      return pieces(place, 12, (i) => ({ "--x": `${r2(span(i, 1, 3, 95))}%`, "--y": `${r2(span(i, 2, 3, 95))}%`, "--s": `${r2(span(i, 5, 10, 20))}px`, ...pace(i, 3.2, 6) }));
    case "dust":
      return pieces(place, 26, (i) => ({ "--x": `${r2(span(i, 1, 1, 99))}%`, "--y": `${r2(span(i, 2, 4, 96))}%`, "--s": `${r2(span(i, 5, 1.6, 3.2))}px`, "--w": `${r2(span(i, 6, -24, 24))}px`, ...pace(i, 12, 24) }));
    case "floodlights":
      // Always the pair, one from each side, wherever it is drawn
      return [<i key="left" />, <i key="right" />];
    case "bubbles":
      return [
        <i key="ray-1" className="fx-ray" />,
        <i key="ray-2" className="fx-ray" />,
        ...pieces(place, 16, (i) => ({ "--x": `${r2(span(i, 1, 2, 96))}%`, "--s": `${r2(span(i, 5, 4, 13))}px`, "--w": `${r2(span(i, 6, 6, 16))}px`, ...pace(i, 8, 15) })),
      ];
    case "grid":
      return (
        <i className="fx-plane">
          <b />
        </i>
      );
    case "lanterns":
      return pieces(place, 9, (i) => ({ "--x": `${r2(span(i, 1, 4, 92))}%`, "--s": r2(span(i, 5, 0.7, 1.2)), "--w": `${r2(span(i, 6, -36, 36))}px`, ...pace(i, 16, 27) }));
    case "sheen":
      return <i />;
    case "petals":
      return pieces(place, 16, (i) => ({ "--x": `${r2(span(i, 1, 0, 96))}%`, "--s": `${r2(span(i, 5, 8, 13))}px`, "--w": `${r2(span(i, 6, 20, 60))}px`, "--r": r2(span(i, 7, 1, 3)), ...pace(i, 11, 19) }));
    case "snow":
      return pieces(place, 34, (i) => ({ "--x": `${r2(span(i, 1, 0, 99))}%`, "--s": `${r2(span(i, 5, 2.5, 6.5))}px`, "--w": `${r2(span(i, 6, -40, 40))}px`, "--o": r2(span(i, 7, 0.5, 1)), ...pace(i, 9, 18) }));
    case "fireworks":
      // Three bursts in turn over a seven-second round, each a ring of twelve sparks in its own colour.
      return [0, 1, 2].map((burst) => (
        <i
          key={burst}
          className="fx-burst"
          style={{ "--x": `${r2(span(burst, 1, 18, 82))}%`, "--y": `${r2(span(burst, 2, 10, 42))}%`, "--d": `${burst * 2.3}s`, "--h": [86, 350, 205][burst] } as CSSProperties}
        >
          {Array.from({ length: 12 }, (_, k) => (
            <b key={k} style={{ "--a": `${k * 30}deg` } as CSSProperties} />
          ))}
        </i>
      ));
  }
}

/**
 * The theme's light: as the page's first layer (in .app-column, under everything it holds), or in the header bar
 * under its logo and buttons.
 */
export function ThemeFx({ theme, place = "page" }: { theme: ThemeId; place?: keyof typeof PLACES }) {
  const fx = THEME_FX[theme];
  return (
    <div className={place === "header" ? "fx fx-head" : "fx"} data-fx={fx} aria-hidden>
      {layer(fx, PLACES[place])}
    </div>
  );
}
