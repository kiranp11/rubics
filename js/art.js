// Drawings: the butterfly and the ladybug.

const WINGS = [ // upper left, upper right, lower left, lower right
  'M97 78C84 40 52 12 26 18 2 24 6 66 30 82c18 12 46 12 67 4Z',
  'M103 78c13-38 45-66 71-60 24 6 20 48-4 64-18 12-46 12-67 4Z',
  'M97 88C74 88 44 94 36 114c-8 22 14 42 34 34 18-8 26-34 27-52Z',
  'M103 88c23 0 53 6 61 26 8 22-14 42-34 34-18-8-26-34-27-52Z',
];
const SPOTS = [[42, 46, 12], [158, 46, 12], [62, 122, 9], [138, 122, 9]];

/** A butterfly. `filled` says how many of its four wings are coloured in. */
export function butterfly({ filled = 4, colour = 'var(--peony)', spot = 'var(--raspberry)', body = true } = {}) {
  const wing = (i) => {
    const [x, y, r] = SPOTS[i];
    const on = i < filled;
    return `<g class="wing ${on ? 'on' : ''}"><path d="${WINGS[i]}" style="${on ? `fill:${colour}` : ''}"/>` +
      (on ? `<circle cx="${x}" cy="${y}" r="${r}" style="fill:${spot}"/>` : '') + '</g>';
  };
  return `<svg class="butterfly" viewBox="0 0 200 160" aria-hidden="true">
    <g class="flap left">${wing(0)}${wing(2)}</g><g class="flap right">${wing(1)}${wing(3)}</g>
    ${body ? '<path class="feeler" d="M98 58C94 42 88 34 80 32M102 58c4-16 10-24 18-26"/><rect class="body" x="94" y="56" width="12" height="68" rx="6"/>' : ''}
  </svg>`;
}

/** A ladybug seen from above, walking to the right. */
export function ladybug() {
  return `<svg class="ladybug" viewBox="0 0 100 80" aria-hidden="true">
    <path class="legs" d="M30 14 24 4M48 12V2M64 16l6-10M30 66l-6 10M48 68v10M64 64l6 10"/>
    <path class="feelers" d="M84 32c6-2 8-6 8-10M84 48c6 2 8 6 8 10"/>
    <circle class="head" cx="74" cy="40" r="15"/>
    <ellipse class="shell" cx="44" cy="40" rx="34" ry="29"/>
    <path class="line" d="M10 40h66"/>
    <g class="dots"><circle cx="30" cy="25" r="6"/><circle cx="53" cy="24" r="6"/><circle cx="30" cy="55" r="6"/><circle cx="53" cy="56" r="6"/></g>
  </svg>`;
}

/** A bee, flying to the right. */
export function bee() {
  return `<svg class="bee" viewBox="0 0 100 80" aria-hidden="true">
    <ellipse class="wings" cx="42" cy="20" rx="13" ry="19" transform="rotate(-18 42 20)"/><ellipse class="wings" cx="62" cy="20" rx="12" ry="17" transform="rotate(14 62 20)"/>
    <ellipse class="fur" cx="50" cy="50" rx="34" ry="23"/><path class="stripes" d="M36 30.5v39M53 28v44"/>
    <circle class="face" cx="80" cy="46" r="13"/><path class="feelers" d="M84 34c1-7 5-10 10-10M76 33c0-7 3-11 7-12"/>
  </svg>`;
}
