/**
 * Décor de fond : grille de cahier, halos de couleur et courbes animées.
 *
 * Tout est décoratif (`aria-hidden`) et animé en CSS uniquement. Les animations
 * se coupent avec `prefers-reduced-motion`.
 */
export function Background() {
  return (
    <div className="backdrop" aria-hidden="true">
      <div className="backdrop__grid" />

      <div className="backdrop__wash backdrop__wash--warm" />
      <div className="backdrop__wash backdrop__wash--cool" />
      <div className="backdrop__wash backdrop__wash--gold" />

      <svg
        className="backdrop__curves"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        focusable="false"
      >
        <path
          className="backdrop__curve backdrop__curve--1"
          pathLength={1}
          d="M-120 640 C 180 430, 380 840, 660 620 S 1140 300, 1560 540"
        />
        <path
          className="backdrop__curve backdrop__curve--2"
          pathLength={1}
          d="M-120 300 C 220 170, 430 470, 730 330 S 1180 110, 1560 260"
        />
        <path
          className="backdrop__curve backdrop__curve--3"
          pathLength={1}
          d="M-120 780 C 260 710, 390 880, 770 790 S 1230 650, 1560 730"
        />
      </svg>

      <div className="backdrop__symbols">
        <span>∑</span>
        <span>π</span>
        <span>√</span>
        <span>∞</span>
        <span>Δ</span>
        <span>∫</span>
      </div>

      <div className="backdrop__grain" />
    </div>
  );
}
