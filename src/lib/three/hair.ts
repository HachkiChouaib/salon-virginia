import {
  BufferAttribute,
  BufferGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  MathUtils,
  Vector3,
} from "three";

const { clamp, degToRad, lerp, radToDeg, smoothstep } = MathUtils;

/**
 * Comme dans un logiciel de coiffure 3D : quelques courbes guides donnent la forme,
 * et des milliers de cheveux plantés sur tout le crâne les suivent (voir hairMaterial.ts).
 */
export const GUIDES = {
  /** Points le long d'un guide. */
  points: 48,
  /** Guides de chaque côté de la tête : ceux qui tombent devant l'épaule, puis ceux du dos. */
  front: 16,
  back: 20,
};
/** Part du guide posée sur le crâne ; le reste tombe librement. */
export const SCALP = 0.36;
/** `band` va du visage (0) à l'arrière de la tête (1) ; un peu avant 0, le duvet du front. */
export const DOWN = -0.1;
/** Grosses mèches de chaque côté, et petites mèches dans chacune. */
export const LOCKS = 13;
const TUFTS = 5;
/** Limite entre les mèches qui passent devant l'épaule et celles du dos. */
export const SPLIT = 5 / LOCKS;
export const SEGMENTS = 18;
/** Cheveux dessinés au plus ; un téléphone en montre moins, un peu plus larges. */
export const STRANDS = 20000;

const SKULL = {
  center: new Vector3(0, 0.13, -0.08),
  radii: new Vector3(0.79, 0.95, 0.96),
};

type HairStyle = {
  length: number;
  /** Longueur ajoutée devant (dégradé vers le visage). */
  frontLength: number;
  /** Épaisseur de la chevelure, donc hauteur des racines. */
  thickness: number;
  volume: number;
  /** Rayon des pointes : négatif rentre vers le cou, positif part vers l'extérieur. */
  flick: number;
  /** Boucles : rayon, et nombre de tours jusqu'aux pointes. */
  curl: number;
  turns: number;
  /** Les cheveux d'une même mèche se rassemblent vers la pointe : 0 à 1. */
  clump: number;
  /** Dégradé : les cheveux du dessus sont plus courts. */
  layers: number;
  /** Écart de longueur entre voisins : 0 pour des pointes coupées net. */
  uneven: number;
  frizz: number;
  /** 1 : frange rideau, ouverte au milieu du front. */
  fringe: number;
  colors: [root: string, middle: string, tip: string];
  /** Part de mèches éclaircies. */
  highlights: number;
};

/** Même ordre que `journeys.hair` dans data/salon.ts. */
export const hairStyles: HairStyle[] = [
  // Coupe femme : long dégradé souple et frange rideau.
  {
    length: 2.05,
    frontLength: -0.3,
    thickness: 0.18,
    volume: 0.17,
    flick: -0.03,
    curl: 0.085,
    turns: 1.15,
    clump: 0.42,
    layers: 0.26,
    uneven: 0.14,
    frizz: 0.6,
    fringe: 0.25,
    colors: ["#2a1e19", "#47352b", "#70594a"],
    highlights: 0.16,
  },
  // Brushing : racines hautes, gros volume et grandes boucles souples.
  {
    length: 2.1,
    frontLength: 0,
    thickness: 0.22,
    volume: 0.24,
    flick: -0.04,
    curl: 0.14,
    turns: 1.45,
    clump: 0.6,
    layers: 0.2,
    uneven: 0.16,
    frizz: 0.4,
    fringe: 0,
    colors: ["#33251f", "#5f463a", "#8d7061"],
    highlights: 0.2,
  },
  // Coloration : racines brunes fondues vers un blond rosé, ondulations légères.
  {
    length: 2.2,
    frontLength: 0.05,
    thickness: 0.16,
    volume: 0.13,
    flick: 0,
    curl: 0.07,
    turns: 2.1,
    clump: 0.52,
    layers: 0.18,
    uneven: 0.18,
    frizz: 0.5,
    fringe: 0,
    colors: ["#3a261f", "#a07a67", "#e2c6b4"],
    highlights: 0.4,
  },
  // Lissage : très long, droit, près de la tête.
  {
    length: 2.5,
    frontLength: 0,
    thickness: 0.1,
    volume: 0,
    flick: -0.02,
    curl: 0,
    turns: 1,
    clump: 0.12,
    layers: 0.03,
    uneven: 0.05,
    frizz: 0.12,
    fringe: 0,
    colors: ["#1f1714", "#31241e", "#46352c"],
    highlights: 0.08,
  },
  // Protéine capillaire : cheveux denses, boucles pleines et brillantes.
  {
    length: 2.2,
    frontLength: 0,
    thickness: 0.18,
    volume: 0.18,
    flick: 0,
    curl: 0.1,
    turns: 2.7,
    clump: 0.62,
    layers: 0.14,
    uneven: 0.12,
    frizz: 0.3,
    fringe: 0,
    colors: ["#2d1f1a", "#533a2f", "#785a4b"],
    highlights: 0.18,
  },
];

/**
 * Rayon de la cape autour du cou, mesuré sur le mannequin : les cheveux longs s'y posent.
 * Une ligne tous les 30°, de devant (0°) à derrière (180°) ; une colonne par hauteur.
 */
const CAPE = {
  axis: -0.36,
  heights: [-1.4, -1.6, -1.8, -2, -2.4, -3.1],
  radii: [
    [0.57, 0.61, 0.7, 0.8, 1.02, 1.33],
    [0.56, 0.66, 0.79, 0.9, 1.2, 1.64],
    [0.57, 0.81, 1.07, 1.31, 1.51, 1.72],
    [0.73, 1.2, 1.68, 1.8, 1.95, 2.02],
    [0.77, 1.12, 1.39, 1.54, 1.63, 1.71],
    [0.6, 0.75, 0.86, 1.02, 1.15, 1.21],
    [0.5, 0.57, 0.66, 0.71, 0.77, 0.88],
  ],
};
function capeRadius(angle: number, y: number) {
  const { heights, radii } = CAPE;
  const a = clamp(Math.abs(angle) / 30, 0, 5.999);
  const row = Math.floor(a);
  const k = clamp(heights.findIndex((h) => h <= y) - 1, 0, heights.length - 2);
  const v = clamp((y - heights[k]) / (heights[k + 1] - heights[k]), 0, 1);
  const at = (i: number) => lerp(radii[i][k], radii[i][k + 1], v);
  return lerp(at(row), at(row + 1), a - row) * smoothstep(-y, 1.05, 1.4);
}

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Part de la frange : 1 au bord du visage, 0 plus loin. */
const fringeOf = (band: number, style: HairStyle) =>
  style.fringe * (1 - smoothstep(band, 0.07, 0.13));
/** Part du volume déjà prise sur le crâne ; près du visage, les cheveux restent contre la joue. */
const riseOf = (band: number) => 0.5 * smoothstep(band, 0.05, 0.35);

const origin = new Vector3();
const end = new Vector3();
const before = new Vector3();

/** Partie posée sur le crâne : arc entre la raie (s = 0) et le bas de la tête (s = 1). */
function scalpPoint(style: HairStyle, side: number, band: number, s: number, out: Vector3) {
  const { center, radii } = SKULL;
  const inside = Math.max(band, 0);
  const fringe = fringeOf(band, style);

  const tilt = degToRad(lerp(50, -62, band));
  origin.set(0.1 + side * 0.004, Math.cos(tilt), Math.sin(tilt)).normalize();
  const azimuth =
    degToRad(
      lerp(
        lerp(55 - 12 * style.fringe, 190, inside ** 0.88) + (band - inside) * 90,
        36 + band * 60,
        fringe,
      ),
    ) * side;
  const elevation = degToRad(lerp(-8, 9, fringe));
  end.set(
    Math.sin(azimuth) * Math.cos(elevation),
    Math.sin(elevation),
    Math.cos(azimuth) * Math.cos(elevation),
  );

  const angle = origin.angleTo(end);
  const sin = Math.sin(angle);
  out
    .copy(origin)
    .multiplyScalar(Math.sin((1 - s) * angle) / sin)
    .addScaledVector(end, Math.sin(s * angle) / sin);
  // Près du visage, les cheveux partent sur le côté avant de descendre : le front est arrondi.
  const round =
    0.27 * (1 - smoothstep(band, 0, 0.45)) * (1 - fringe * 0.6) * Math.sin(Math.PI * s) ** 1.5;
  out.y += round;
  out.normalize();
  // Écart mesuré entre cet arrondi et le vrai crâne : les racines sortent juste de la peau.
  const low = lerp(-0.02, 0.045, smoothstep(band, 0.1, 0.4));
  const skin = lerp(0.036, low, smoothstep(s, 0.35, 0.75)) + 0.025 * Math.sin(Math.PI * s);
  const lift = skin + style.volume * riseOf(band) * s ** 3;
  return out.set(
    center.x + out.x * (radii.x + lift),
    center.y + out.y * (radii.y + lift),
    center.z + out.z * (radii.z + lift),
  );
}

/** Position le long d'un guide : de la raie (t = 0) à la pointe (t = 1). */
function guidePoint(
  style: HairStyle,
  side: number,
  band: number,
  front: boolean,
  t: number,
  out: Vector3,
) {
  if (t <= SCALP) return scalpPoint(style, side, band, t / SCALP, out);

  // Chute libre : longueur, volume, pointes.
  const { center } = SKULL;
  scalpPoint(style, side, band, 0.98, before);
  scalpPoint(style, side, band, 1, out);
  const u = (t - SCALP) / (1 - SCALP);
  const fringe = fringeOf(band, style);
  const length = lerp(
    style.length + style.frontLength * (1 - smoothstep(band, 0, 0.45)),
    0.98 + Math.max(band, 0) * 2,
    fringe,
  );
  const swell =
    style.volume *
      (1 - riseOf(band)) *
      Math.sin(Math.PI * Math.min(u * 0.75, 1)) *
      smoothstep(u, 0, 0.4) +
    lerp(style.flick, -0.02, fringe) * u ** 3;
  // La frange rideau s'ouvre vers la pommette.
  const open = side * fringe * 0.34 * smoothstep(u, 0, 0.8);
  const [cos, sin] = [Math.cos(open), Math.sin(open)];
  const reach = 1 + swell / Math.hypot(out.x - center.x, out.z - center.z);
  const [dx, dz] = [(out.x - center.x) * reach, (out.z - center.z) * reach];
  // L'élan pris sur le crâne s'amortit dans la chute, sinon la mèche se plie à hauteur d'oreille.
  const speed = (1 - SCALP) / SCALP / 0.02;
  const momentum = u * Math.exp(-5 * u) * lerp(1, 0.55, fringe);
  const [vx, vy, vz] = [out.x - before.x, out.y - before.y, out.z - before.z].map((v) => v * speed);
  const x = center.x + dx * cos + dz * sin + vx * momentum;
  const y = out.y - length * u + (vy + length) * momentum;
  const z = center.z + dz * cos - dx * sin + vz * momentum - CAPE.axis;

  // Aux épaules, les cheveux se partagent : devant sur la poitrine, derrière dans le dos.
  const around = ((radToDeg(Math.atan2(x * side, z)) + 450) % 360) - 90;
  const split = front ? 10 + around * 0.52 : 180 - (180 - around) * 0.5;
  const settled = smoothstep(-y, 0.8, 2) * (1 - fringe);
  const angle = lerp(around, split, settled);
  // Ils se posent sur la cape sans la traverser, avec la place de boucler.
  const rest = capeRadius(angle, y) + 0.05 + style.curl;
  const near = smoothstep(-y, 1.35, 2.4) * (1 - fringe);
  const free = lerp(Math.hypot(x, z), Math.min(Math.hypot(x, z), rest + 0.1), near);
  const radius = (free + rest + Math.sqrt((free - rest) ** 2 + 0.012)) / 2;
  const turn = degToRad(angle);
  return out.set(Math.sin(turn) * radius * side, y, Math.cos(turn) * radius + CAPE.axis);
}

/** Tous les guides à la suite, x y z 1 : une ligne par guide, côté gauche puis droit, coiffure après coiffure. */
function createGuides() {
  const { points, front, back } = GUIDES;
  const data = new Float32Array(hairStyles.length * 2 * (front + back) * points * 4);
  const p = new Vector3();
  let i = 0;
  for (const style of hairStyles) {
    for (const side of [-1, 1]) {
      for (let row = 0; row < front + back; row++) {
        const inFront = row < front;
        const band = inFront
          ? lerp(DOWN, SPLIT, row / (front - 1))
          : lerp(SPLIT, 1, (row - front) / (back - 1));
        for (let k = 0; k < points; k++, i += 4) {
          data.set([...guidePoint(style, side, band, inFront, k / (points - 1), p), 1], i);
        }
      }
    }
  }
  return data;
}

/** Un ruban fin répété pour chaque cheveu ; seuls sa racine et son caractère changent. */
function createStrands() {
  const next = random(25);
  const root = new Float32Array(STRANDS * 4);
  const trait = new Float32Array(STRANDS * 4);
  const locks = Array.from({ length: LOCKS * 2 }, () => ({
    center: 0.25 + next() * 0.5,
    seed: next(),
  }));
  for (let i = 0; i < STRANDS; i++) {
    const right = i % 2;
    const side = right ? 1 : -1;
    if (next() < 0.16) {
      // Lisière du front : des cheveux plantés un à un, clairsemés devant, qui partent vers l'arrière.
      root.set([DOWN * next() ** 1.9 - 1e-4, 0.05, 0.05 + 0.13 * next(), side], i * 4);
      trait.set([SCALP * next() ** 0.9 * 0.85, 0.2, next(), next()], i * 4);
      continue;
    }
    const band = next() ** 1.2;
    const lock = Math.min(Math.floor(band * LOCKS), LOCKS - 1);
    const { center, seed } = locks[lock * 2 + right];
    const tuft = (Math.floor(band * LOCKS * TUFTS) + 0.5) / (LOCKS * TUFTS);
    // Plus de racines près de la raie ; ces cheveux-là passent au-dessus des autres.
    const start = next() ** 2.2 * 0.9;
    root.set([band, (lock + center) / LOCKS, tuft, side], i * 4);
    trait.set([0.003 + SCALP * start, lerp(1 - start, next(), 0.5), next(), seed], i * 4);
  }

  const geometry = new InstancedBufferGeometry();
  const ribbon = Array.from({ length: SEGMENTS + 1 }, (_, i) => [
    -1,
    i / SEGMENTS,
    0,
    1,
    i / SEGMENTS,
    0,
  ]);
  const index = Array.from({ length: SEGMENTS }, (_, i) =>
    [0, 2, 1, 2, 3, 1].map((v) => v + i * 2),
  );
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(ribbon.flat()), 3));
  geometry.setAttribute("root", new InstancedBufferAttribute(root, 4));
  geometry.setAttribute("trait", new InstancedBufferAttribute(trait, 4));
  geometry.setIndex(index.flat());
  geometry.instanceCount = STRANDS;
  return geometry;
}

/** Doublure sombre sous les cheveux : on ne voit pas la peau au travers, et elle porte l'ombre. */
function createLining() {
  const next = random(7);
  const [position, root, trait, index]: number[][] = [[], [], [], []];
  const steps = 22;
  for (const side of [-1, 1]) {
    for (const [from, to] of [
      [0.09, SPLIT - 0.002],
      [SPLIT + 0.002, 1],
    ]) {
      const rows = 16;
      for (let row = 0; row < rows; row++) {
        const band = lerp(from, to, row / (rows - 1));
        const seed = next();
        for (let i = 0; i <= steps; i++) {
          if (row && i) {
            const v = position.length / 3;
            index.push(v, v - 1, v - steps - 1, v - 1, v - steps - 2, v - steps - 1);
          }
          position.push(0, i / steps, 1);
          root.push(band, band, band, side);
          trait.push(0.012, 0, seed, 0.5);
        }
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute("root", new BufferAttribute(new Float32Array(root), 4));
  geometry.setAttribute("trait", new BufferAttribute(new Float32Array(trait), 4));
  geometry.setIndex(index);
  return geometry;
}

export const createHair = () => ({
  guides: createGuides(),
  strands: createStrands(),
  lining: createLining(),
});
