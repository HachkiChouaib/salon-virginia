/**
 * Fabrique public/mannequin.glb à partir du corps humain libre MakeHuman (licence CC0).
 *
 *   node scripts/build-mannequin.mjs <dossier contenant base.obj et les .target>
 *
 * Sources : https://github.com/makehumancommunity/makehuman/tree/master/makehuman/data
 *           (3dobjs/base.obj et targets/**, voir SHAPE ci-dessous)
 */
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const source = process.argv[2];
if (!source) throw new Error("Indiquez le dossier des fichiers MakeHuman.");

/** Morphologie : chaque forme déplace les points du corps de base. */
const SHAPE = {
  "caucasian-female-young": 0.75,
  "african-female-young": 0.25,
  "head-oval": 0.55,
  "l-eye-scale-incr": 0.5,
  "r-eye-scale-incr": 0.5,
  "l-eye-corner2-up": 0.35,
  "r-eye-corner2-up": 0.35,
  "nose-scale-horiz-decr": 0.35,
  "nose-width3-decr": 0.3,
  "nose-point-up": 0.3,
  "mouth-upperlip-volume-incr": 0.35,
  "mouth-lowerlip-volume-incr": 0.3,
  "mouth-corner-puller": 0.5, // Léger sourire.
  "mouth-cupidsbow-incr": 0.3,
  "chin-width-decr": 0.45,
};
const BLINK = { "eye-left-closure": 1, "eye-right-closure": 1 };

/** Passage aux unités de la scène, où le crâne est centré près de l'origine. */
const SCALE = 1.05;
const OFFSET = [0, -7.35, -0.57];
/** Le buste s'arrête sous le bas du cadre. */
const BOTTOM = -3.45;

// ---------------------------------------------------------------- outils

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a) => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => a.map((x, i) => lerp(x, b[i], t));
const clamp = (x, lo = 0, hi = 1) => Math.min(Math.max(x, lo), hi);
const smooth = (x, a, b) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const bell = (d, size) => Math.exp(-((d / size) ** 2));
const random = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const hash = (x, y, z) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const fade = (d) => d * d * (3 - 2 * d);
/** Bruit doux en 3D, entre 0 et 1. */
const noise = ([px, py, pz], f) => {
  const [x, y, z] = [px * f, py * f, pz * f];
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [fade(x - i), fade(y - j), fade(z - k)];
  let sum = 0;
  for (let c = 0; c < 8; c++) {
    const [a, b, d] = [c & 1, (c >> 1) & 1, c >> 2];
    sum += (a ? u : 1 - u) * (b ? v : 1 - v) * (d ? w : 1 - w) * hash(i + a, j + b, k + d);
  }
  return sum;
};
/** Pores : distance au point le plus proche d'une grille irrégulière. */
const pores = ([px, py, pz], f) => {
  const [x, y, z] = [px * f, py * f, pz * f];
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  let best = 81;
  for (let a = i - 1; a < i + 2; a++)
    for (let b = j - 1; b < j + 2; b++)
      for (let c = k - 1; c < k + 2; c++) {
        const dx = a + hash(a, b, c) - x;
        if (dx * dx >= best) continue;
        const dy = b + hash(a + 31, b, c) - y;
        const dz = c + hash(a + 62, b, c) - z;
        best = Math.min(best, dx * dx + dy * dy + dz * dz);
      }
  return Math.sqrt(best);
};

// ---------------------------------------------------------------- lecture du corps

const verts = [];
const uvs = [];
const groups = {};
let group = "";
for (const line of readFileSync(`${source}/base.obj`, "utf8").split("\n")) {
  const [kind, ...rest] = line.trim().split(/\s+/);
  if (kind === "v") verts.push(rest.map(Number));
  else if (kind === "vt") uvs.push(rest.map(Number));
  else if (kind === "g") group = rest[0];
  else if (kind === "f")
    (groups[group] ??= []).push(rest.map((c) => c.split("/").map((n) => n - 1)));
}

const readTargets = (weights) => {
  const deltas = new Map();
  for (const [name, weight] of Object.entries(weights))
    for (const line of readFileSync(`${source}/${name}.target`, "utf8").split("\n")) {
      if (!line.trim() || line[0] === "#") continue;
      const [i, ...d] = line.trim().split(/\s+/).map(Number);
      deltas.set(i, add(deltas.get(i) ?? [0, 0, 0], d, weight));
    }
  return deltas;
};
for (const [i, d] of readTargets(SHAPE)) verts[i] = add(verts[i], d);
const blink = readTargets(BLINK);
const toScene = (p) => {
  const q = p.map((x, k) => x * SCALE + OFFSET[k]);
  // Oreilles couchées contre le crâne : elles restent sous les cheveux, même de face.
  const side = lerp(0.685, 0.745, smooth(q[1], -0.6, -0.1));
  const ear =
    smooth(q[1], -0.85, -0.6) *
    (1 - smooth(q[1], 0.1, 0.3)) *
    smooth(Math.abs(q[0]), side - 0.02, side + 0.03) *
    (1 - smooth(q[2], 0.08, 0.2));
  q[0] = lerp(q[0], Math.sign(q[0]) * (side + (Math.abs(q[0]) - side) * 0.06), ear);
  return q;
};
/** Le modèle d'origine tient les bras écartés : on les baisse le long du corps. */
const SHOULDER = [1.76, -1.84];
const ARM = [0.64, -0.77];
function relaxArm([px, py, pz]) {
  if (py > -1.2) return [px, py, pz];
  const [x, y] = [Math.abs(px) - SHOULDER[0], py - SHOULDER[1]];
  const along = x * ARM[0] + y * ARM[1];
  const beside = Math.abs(x * ARM[1] - y * ARM[0]);
  const turn = -0.6 * smooth(along, -0.4, 0.3) * (1 - smooth(beside, 0.6, 0.95));
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return [Math.sign(px) * (SHOULDER[0] + x * cos - y * sin), SHOULDER[1] + x * sin + y * cos, pz];
}
const place = verts.map((p) => relaxArm(toScene(p)));
const blinkOf = (i) => (blink.get(i) ?? [0, 0, 0]).map((x) => x * SCALE);

// ---------------------------------------------------------------- contours utiles

const isInnerMouth = (f) =>
  f.every(([, t]) => uvs[t][0] > 0.757 && uvs[t][0] < 0.925 && uvs[t][1] < 0.137);
const body = groups.body.filter((f) => f.every(([v]) => place[v][1] > BOTTOM));
const inner = new Set(
  body
    .filter(isInnerMouth)
    .flat()
    .map((c) => c[0]),
);
const neighbours = new Map();
for (const f of body.filter((f) => !isInnerMouth(f)))
  f.forEach(([v], k) => {
    const w = f[(k + 1) % 4][0];
    neighbours.set(v, (neighbours.get(v) ?? new Set()).add(w));
    neighbours.set(w, (neighbours.get(w) ?? new Set()).add(v));
  });
/** Nombre de boucles depuis l'ouverture de la bouche : le bord des lèvres est la septième. */
const lipRing = new Map([...inner].map((v) => [v, 0]));
for (let queue = [...inner].filter((v) => neighbours.has(v)); queue.length;)
  queue = queue.flatMap((v) =>
    [...neighbours.get(v)].filter(
      (w) => !lipRing.has(w) && lipRing.set(w, Math.min(lipRing.get(v) + 1, 12)),
    ),
  );

/** Les bandes de cils du modèle forment une grille : une colonne par position, de la racine à la pointe. */
function lashGrid(name) {
  const faces = groups[name].map((f) => f.map((c) => c[0]));
  const near = new Map();
  for (const f of faces)
    f.forEach((v, k) => {
      for (const w of [f[(k + 1) % 4], f[(k + 3) % 4]])
        near.set(v, (near.get(v) ?? new Set()).add(w));
    });
  const share = (a, b) => faces.filter((f) => f.includes(a) && f.includes(b)).length === 1;
  const corner = [...near].find(([, n]) => n.size === 2)[0];
  const walk = (from, to) => {
    const path = [from, to];
    for (;;) {
      const [a, b] = path.slice(-2);
      const next = [...near.get(b)].find((c) => !faces.some((f) => f.includes(a) && f.includes(c)));
      if (next === undefined || !near.get(b).has(next)) return path;
      path.push(next);
    }
  };
  const [first, second] = [...near.get(corner)].filter((n) => share(corner, n));
  let [side, other] = [walk(corner, first), walk(corner, second)];
  if (side.length < other.length) [side, other] = [other, side];
  const rows = [side];
  for (let r = 1; r < other.length; r++) {
    const row = [other[r]];
    for (let k = 1; k < side.length; k++) {
      const face = faces.find(
        (f) =>
          f.includes(row[k - 1]) && f.includes(rows[r - 1][k]) && f.includes(rows[r - 1][k - 1]),
      );
      row.push(face.find((v) => ![row[k - 1], rows[r - 1][k], rows[r - 1][k - 1]].includes(v)));
    }
    rows.push(row);
  }
  // La racine est la rangée la plus proche de la peau.
  const gap = (row) =>
    row.reduce(
      (s, v) =>
        s + Math.min(...[...neighbours.keys()].map((n) => Math.hypot(...sub(place[n], place[v])))),
      0,
    );
  if (gap(rows[0]) > gap(rows.at(-1))) rows.reverse();
  return side.map((_, k) => rows.map((row) => row[k]));
}
const lashes = [
  { grid: lashGrid("helper-l-eyelashes-2"), count: 84, upper: true },
  { grid: lashGrid("helper-r-eyelashes-2"), count: 84, upper: true },
  { grid: lashGrid("helper-l-eyelashes-1"), count: 40, upper: false },
  { grid: lashGrid("helper-r-eyelashes-1"), count: 40, upper: false },
];
/** Points serrés le long des paupières, sinon le trait de maquillage devient un pointillé. */
const lidLine = (upper) =>
  lashes
    .filter((l) => l.upper === upper)
    .flatMap(({ grid }) =>
      grid
        .slice(1)
        .flatMap(([v], k) =>
          [0, 1, 2, 3, 4, 5, 6].map((i) => mix(place[grid[k][0]], place[v], i / 6)),
        ),
    );
const [upperLid, lowerLid] = [lidLine(true), lidLine(false)];

const eyes = ["l", "r"].map((side) => {
  const points = [...new Set(groups[`helper-${side}-eye`].flat().map((c) => c[0]))].map(
    (v) => place[v],
  );
  const lo = [0, 1, 2].map((k) => Math.min(...points.map((p) => p[k])));
  const hi = [0, 1, 2].map((k) => Math.max(...points.map((p) => p[k])));
  return {
    center: mix(lo, hi, 0.5),
    radius: (hi[0] - lo[0] + hi[1] - lo[1]) / 4,
  };
});

// ---------------------------------------------------------------- lissage (Catmull-Clark, une passe)

const index = new Map();
const points = [];
let quads = body.map((f) =>
  f.map(([v]) => {
    if (!index.has(v)) {
      index.set(v, points.length);
      points.push({ p: place[v], b: blinkOf(v), lip: lipRing.get(v) ?? 12 });
    }
    return index.get(v);
  }),
);
const average = (list) => ({
  p: list.reduce((s, x) => add(s, x.p, 1 / list.length), [0, 0, 0]),
  b: list.reduce((s, x) => add(s, x.b, 1 / list.length), [0, 0, 0]),
  lip: list.reduce((s, x) => s + x.lip / list.length, 0),
});
function subdivide() {
  const count = points.length;
  const faceOf = quads.map((q) => points.push(average(q.map((v) => points[v]))) - 1);
  const edges = new Map();
  const key = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
  quads.forEach((q, f) =>
    q.forEach((a, k) => {
      const b = q[(k + 1) % 4];
      const e = edges.get(key(a, b)) ?? { a, b, faces: [] };
      e.faces.push(faceOf[f]);
      edges.set(key(a, b), e);
    }),
  );
  const around = Array.from({ length: count }, () => ({
    faces: [],
    mids: [],
    rim: [],
  }));
  quads.forEach((q, f) => q.forEach((v) => around[v].faces.push(points[faceOf[f]])));
  for (const e of edges.values()) {
    const ends = [points[e.a], points[e.b]];
    const middle = average(ends);
    const rim = e.faces.length === 1;
    e.id = points.push(rim ? middle : average([...ends, ...e.faces.map((f) => points[f])])) - 1;
    for (const v of [e.a, e.b]) (rim ? around[v].rim : around[v].mids).push(middle);
  }
  const moved = around.map(({ faces, mids, rim }, v) => {
    const old = points[v];
    if (rim.length) return average([average(rim), old]);
    const n = faces.length;
    const [f, m] = [average(faces), average(mids)];
    const blendKey = (k) => f[k].map((x, i) => (x + 2 * m[k][i] + (n - 3) * old[k][i]) / n);
    return { p: blendKey("p"), b: blendKey("b"), lip: old.lip };
  });
  moved.forEach((v, i) => (points[i] = v));
  quads = quads.flatMap((q, f) =>
    q.map((v, k) => [
      v,
      edges.get(key(v, q[(k + 1) % 4])).id,
      faceOf[f],
      edges.get(key(q[(k + 3) % 4], v)).id,
    ]),
  );
}
subdivide();

function normals(points, quads) {
  for (const v of points) v.n = [0, 0, 0];
  for (const q of quads) {
    const n = cross(sub(points[q[2]].p, points[q[0]].p), sub(points[q[3]].p, points[q[1]].p));
    for (const v of q) points[v].n = add(points[v].n, n);
  }
  for (const v of points) v.n = unit(v.n);
}
normals(points, quads);

// ---------------------------------------------------------------- rayons : ombres des creux, racines des sourcils

const triangles = quads.flatMap(([a, b, c, d]) => [
  [a, b, c],
  [a, c, d],
]);
const tris = triangles.map((t) => t.map((v) => points[v].p));
const build = (ids) => {
  const lo = [9, 9, 9];
  const hi = [-9, -9, -9];
  for (const i of ids)
    for (const p of tris[i])
      p.forEach((x, k) => {
        lo[k] = Math.min(lo[k], x);
        hi[k] = Math.max(hi[k], x);
      });
  if (ids.length <= 6) return { lo, hi, ids };
  const axis = [0, 1, 2].sort((a, b) => hi[b] - lo[b] - (hi[a] - lo[a]))[0];
  const sorted = ids
    .map((i) => [tris[i][0][axis] + tris[i][1][axis] + tris[i][2][axis], i])
    .sort((a, b) => a[0] - b[0])
    .map((x) => x[1]);
  const half = sorted.length >> 1;
  return {
    lo,
    hi,
    left: build(sorted.slice(0, half)),
    right: build(sorted.slice(half)),
  };
};
const tree = build(tris.map((_, i) => i));
function castRay(o, d, far, node = tree) {
  let near = 0;
  let limit = far;
  for (let k = 0; k < 3; k++) {
    const inv = 1 / (d[k] || 1e-9);
    const a = (node.lo[k] - o[k]) * inv;
    const b = (node.hi[k] - o[k]) * inv;
    if (a < b) {
      if (a > near) near = a;
      if (b < limit) limit = b;
    } else {
      if (b > near) near = b;
      if (a < limit) limit = a;
    }
    if (near > limit) return Infinity;
  }
  if (!node.ids) {
    const a = castRay(o, d, far, node.left);
    return Math.min(a, castRay(o, d, Math.min(far, a), node.right));
  }
  let best = Infinity;
  for (const i of node.ids) {
    const [a, b, c] = tris[i];
    const [e1, e2] = [sub(b, a), sub(c, a)];
    const h = cross(d, e2);
    const det = dot(e1, h);
    if (Math.abs(det) < 1e-12) continue;
    const s = sub(o, a);
    const u = dot(s, h) / det;
    const q = cross(s, e1);
    const v = dot(d, q) / det;
    const t = dot(e2, q) / det;
    if (u >= 0 && v >= 0 && u + v <= 1 && t > 1e-4 && t < Math.min(best, far)) best = t;
  }
  return best;
}
// ---------------------------------------------------------------- cape de coiffeur

/** Encolure : le tour du cou, un peu plus basse devant. */
const NECK_Z = -0.36;
const collarY = (a) => -1.4 - 0.11 * Math.cos(a);
const AROUND = 144;
const STEP = Array.from({ length: AROUND }, (_, i) => (i / AROUND) * Math.PI * 2);
/** Directions autour du cou, plus serrées vers les épaules, où le tissu tourne le plus. */
const TURN = STEP.map((t) => Math.atan2(1.9 * Math.sin(t), Math.cos(t)));
/** Moyenne avec les voisins, en rond autour du cou. */
const relax = (list, times) => {
  for (; times--;)
    list = list.map((x, i) => (list.at(i - 1) + 2 * x + list[(i + 1) % list.length]) / 4);
  return list;
};
const neckRadius = relax(
  TURN.map((a) => castRay([0, collarY(a) + 0.05, NECK_Z], [Math.sin(a), 0, Math.cos(a)], 2)),
  6,
);

/** Profil du tissu dans une direction : posé sur l'épaule sans creux, puis il tombe. */
const DRAPE = 36;
const profiles = TURN.map((a, i) => {
  const [sin, cos] = [Math.sin(a), Math.cos(a)];
  const top = [neckRadius[i] + 0.035, collarY(a)];
  let hull = [top];
  for (let r = top[0] + 0.05; r < 2.8; r += 0.03) {
    const y = -1.2 - castRay([r * sin, -1.2, NECK_Z + r * cos], [0, -1, 0], 3);
    if (y === -Infinity || y > top[1]) continue;
    const next = [r, y + 0.03];
    const slope = (p, q) => (q[1] - p[1]) / (q[0] - p[0]);
    while (hull.length > 1 && slope(hull.at(-2), hull.at(-1)) < slope(hull.at(-1), next))
      hull.pop();
    hull.push(next);
  }
  // Tombé : dès que la pente devient raide, le tissu ne suit plus le corps.
  const steep = hull.findIndex(
    (p, k) => k > 1 && (hull[k - 1][1] - p[1]) / (p[0] - hull[k - 1][0]) > 5,
  );
  if (steep > 0) hull = hull.slice(0, steep);
  const [r, y] = hull.at(-1);
  for (let k = 1; k <= 8; k++)
    hull.push([r + 0.05 * Math.sqrt(k / 8) + 0.012 * k, lerp(y, -3.6, k / 8)]);
  // Points répartis à distance égale le long du profil.
  const at = [0];
  for (let k = 1; k < hull.length; k++)
    at.push(at[k - 1] + Math.hypot(hull[k][0] - hull[k - 1][0], hull[k][1] - hull[k - 1][1]));
  return Array.from({ length: DRAPE }, (_, k) => {
    const d = (k / (DRAPE - 1)) ** 1.25 * at.at(-1);
    const n = Math.max(
      1,
      at.findIndex((x) => x >= d - 1e-9),
    );
    return mix(hull[n - 1], hull[n], clamp((d - at[n - 1]) / (at[n] - at[n - 1])));
  });
});
const drape = Array.from({ length: DRAPE }, (_, k) => {
  const [radii, heights] = [0, 1].map((c) =>
    relax(
      profiles.map((p) => p[k][c]),
      10,
    ),
  );
  return TURN.map((_, i) => [radii[i], heights[i]]);
});

const cape = { points: [], quads: [] };
/** Ajoute une bande de tissu : des anneaux de points, du haut vers le bas. */
function weave(rings) {
  const start = cape.points.length;
  for (const ring of rings) cape.points.push(...ring);
  for (let k = 0; k < rings.length - 1; k++)
    for (let i = 0; i < AROUND; i++) {
      const [a, b] = [start + k * AROUND + i, start + k * AROUND + ((i + 1) % AROUND)];
      cape.quads.push([a, a + AROUND, b + AROUND, b]);
    }
}
const around = (i, r, y) => [r * Math.sin(TURN[i]), y, NECK_Z + r * Math.cos(TURN[i])];
const SATIN = [178, 130, 124];
const PAPER = [250, 244, 241];
const band = (color, profile) =>
  weave(
    profile.map(([r, y]) =>
      TURN.map((a, i) => ({
        p: around(i, neckRadius[i] + r, collarY(a) + y),
        color,
      })),
    ),
  );

// Plis : fines fronces sous le col, puis de grands plis qui s'ouvrent en tombant.
weave(
  drape.map((ring) =>
    ring.map(([r, y], i) => {
      const a = TURN[i];
      const [sin, cos] = [Math.sin(a), Math.cos(a)];
      const wander = noise([sin * 1.6, cos * 1.6, y * 0.35], 1.4) * 5;
      const wave =
        Math.sin(STEP[i] * 13 + wander) * 0.6 + Math.sin(STEP[i] * 23 - wander * 1.4) * 0.4;
      const fold = 1 - (1 - (wave + 1) / 2) ** 1.7; // Crêtes rondes, creux serrés.
      const fall = smooth(collarY(a) - y, 0.12, 1.3);
      const gather = Math.sin(STEP[i] * 40 + wander) * bell(r - neckRadius[i] - 0.05, 0.16);
      const push = (fold - 0.55) * lerp(0.025, 0.2, fall) + gather * 0.011;
      const shade = lerp(1, 0.62 + 0.38 * smooth(fold, 0, 0.6), 0.35 + 0.65 * fall);
      return {
        p: add(
          around(i, r, y),
          [sin * lerp(0.5, 1, fall), 1 - fall, cos * lerp(0.5, 1, fall)],
          push,
        ),
        color: SATIN.map((x) => x * shade * (1 - 0.35 * bell(r - neckRadius[i] - 0.035, 0.03))),
      };
    }),
  ),
);
band(PAPER, [
  [-0.01, 0.05],
  [0.012, 0.128],
  [0.022, 0.13],
  [0.034, 0.05],
]);
band(
  SATIN.map((x) => x * 0.93),
  [
    [0.02, 0.05],
    [0.034, 0.085],
    [0.046, 0.088],
    [0.056, 0.076],
    [0.062, 0.03],
    [0.058, -0.012],
    [0.03, -0.025],
  ],
);
normals(cape.points, cape.quads);

// Sous la cape, le corps ne se voit plus : on ne garde que la tête et le cou.
const kept = new Map();
const isVisible = ({ p, lip }) => {
  if (lip < 0.5) return p[2] > lipFront - 0.22; // Le fond de la bouche, toujours fermée, est inutile.
  return p[1] > collarY(Math.atan2(p[0], p[2] - NECK_Z)) + 0.02;
};
const lipFront = Math.max(...points.filter((v) => v.lip < 6).map((v) => v.p[2]));
quads = quads.filter((q) => q.some((v) => isVisible(points[v])));
const visible = [];
quads = quads.map((q) =>
  q.map((v) => {
    if (!kept.has(v)) kept.set(v, visible.push(points[v]) - 1);
    return kept.get(v);
  }),
);
points.splice(0, points.length, ...visible);

const RAYS = 56;
for (const v of points) {
  if (scalp(v.p) > 0.99) {
    v.ao = 0.7;
    continue;
  }
  const side = unit(cross(v.n, Math.abs(v.n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const up = cross(v.n, side);
  const origin = add(v.p, v.n, 0.006);
  let open = 0;
  for (let i = 0; i < RAYS; i++) {
    const r = Math.sqrt((i + 0.5) / RAYS);
    const a = i * 2.399963;
    const d = add(
      add(add([0, 0, 0], side, r * Math.cos(a)), up, r * Math.sin(a)),
      v.n,
      Math.sqrt(1 - r * r),
    );
    open += Math.min(castRay(origin, d, 0.7) / 0.7, 1) / RAYS;
  }
  v.ao = open;
}

// ---------------------------------------------------------------- dépliage : cylindre autour de la tête, visage agrandi

const AXIS_Z = -0.1;
const wrapU = (a) => {
  // Les 120° de face occupent la moitié de la largeur.
  const t = a / Math.PI;
  return 0.5 + Math.sign(t) * (0.62 * Math.abs(t) - 0.12 * t * t * Math.abs(t));
};
const wrapV = (y) => clamp((y + 1.85) / 2.95);
for (const v of points) {
  v.u = wrapU(Math.atan2(v.p[0], v.p[2] - AXIS_Z));
  v.v = wrapV(v.p[1]);
}
// Couture derrière la tête : les points du bord sont dédoublés.
const twins = new Map();
quads = quads.map((q) => {
  const wide =
    Math.max(...q.map((v) => points[v].u)) - Math.min(...q.map((v) => points[v].u)) > 0.5;
  if (!wide) return q;
  return q.map((v) => {
    if (points[v].u > 0.5) return v;
    if (!twins.has(v)) twins.set(v, points.push({ ...points[v], u: points[v].u + 1 }) - 1);
    return twins.get(v);
  });
});

// ---------------------------------------------------------------- peinture de la peau

const SIZE = 1024;
const [leftEye, rightEye] = eyes;
const lipPoints = points.filter((v) => v.lip < 6);
const mouth = average(lipPoints).p;
const nose = points.reduce((a, b) => (b.p[1] > -1 && b.p[2] > a.p[2] ? b : a)).p;
const innerCorner = [...upperLid, ...lowerLid].reduce(
  (a, b) => (b[0] > 0 && b[0] < a[0] ? b : a),
  [9, 0, 0],
);
const distanceTo = (line, p) => Math.min(...line.map((q) => Math.hypot(...sub(q, p))));

/** Hauteur du sourcil au-dessus de l'œil, du nez (0) à la tempe (1). */
const browArch = (t) =>
  0.212 + 0.046 * Math.sin(Math.PI * clamp(t * 0.78)) - 0.045 * smooth(t, 0.62, 1);

/** Au-delà de la première mèche, la peau devient cuir chevelu : racines foncées, sauf la raie. */
function scalp(p) {
  const d = unit([p[0] - 0.1, p[1] - 0.13, p[2] + 0.08]);
  const [tilt, azimuth] = [0.87, 1.1];
  const from = [0, Math.cos(tilt), Math.sin(tilt)];
  const to = [Math.sin(azimuth) * Math.sign(d[0] || 1), -0.14, Math.cos(azimuth)];
  const edge = unit(cross(from, to)).map((x) => x * Math.sign(d[0] || 1));
  const behind = dot(d, edge);
  return smooth(behind, 0.0, 0.1) * smooth(p[1], -0.95, -0.6);
}

/** Grains de beauté : position sur le visage et taille. */
const MOLES = [
  [0.4, -0.5, 0.0062],
  [-0.5, -0.24, 0.0045],
];

function skin({ p, lip }) {
  const side = Math.abs(p[0]);
  const eye = p[0] > 0 ? leftEye.center : rightEye.center;
  const front = smooth(p[2], 0.1, 0.6);
  const large = noise(p, 2.2) - 0.5;
  const medium = noise(add(p, [7, 3, 1]), 9) - 0.5;
  const fine = noise(add(p, [1, 9, 4]), 42) - 0.5;
  const pore = front ? 1 - smooth(pores(p, 40), 0.1, 0.4) : 0;

  let color = [206, 167, 148];
  const tint = (rgb, amount) => (color = mix(color, rgb, clamp(amount)));
  tint([219, 180, 156], 0.6 * bell(Math.hypot(side * 0.8, p[1] - 0.55), 0.42) * front); // front
  tint([194, 147, 122], 0.5 * smooth(-p[1], 1.05, 1.5)); // cou
  tint(
    [203, 122, 112],
    0.27 * bell(Math.hypot(side - 0.46, (p[1] + 0.42) * 1.15, p[2] - 0.55), 0.3),
  ); // joues
  tint([196, 128, 112], 0.32 * bell(Math.hypot(...sub(p, nose)), 0.17)); // bout du nez
  tint(
    [194, 126, 110],
    0.35 * smooth(side, 0.72, 0.84) * smooth(0.5 - Math.abs(p[1] + 0.2), 0, 0.2),
  ); // oreilles
  tint([188, 134, 114], 0.3 * bell(Math.hypot(side, p[1] - mouth[1] + 0.33), 0.16) * front); // menton
  const lid = Math.hypot((p[0] - eye[0]) * 0.8, p[1] - eye[1] - 0.09);
  tint([182, 128, 114], 0.2 * bell(lid, 0.075) * smooth(p[1], eye[1] - 0.01, eye[1] + 0.05)); // paupières
  // Rougeurs, taches de rousseur légères et grains de beauté : une peau nue n'est jamais unie.
  const flush = noise(add(p, [3, 5, 8]), 5) - 0.5;
  tint(flush > 0 ? [205, 134, 120] : [216, 182, 152], Math.abs(flush) * 0.42 * front);
  const freckle =
    smooth(0.2 - pores(add(p, [2, 0, 6]), 17), 0, 0.1) *
    smooth(noise(add(p, [9, 2, 2]), 7), 0.45, 0.75);
  tint(
    [158, 104, 80],
    freckle * 0.34 * front * bell(Math.hypot(side * 0.7 - 0.14, p[1] + 0.2), 0.34),
  );
  for (const [x, y, size] of MOLES)
    tint(
      [112, 72, 58],
      0.7 * front * (1 - smooth(Math.hypot(p[0] - x, p[1] - y), size, size * 1.9)),
    );
  tint([184, 132, 120], 0.3 * bell(Math.hypot((p[0] - eye[0]) * 0.7, p[1] - eye[1] + 0.15), 0.07)); // cernes
  color = color.map(
    (x, k) => x * (1 + large * 0.05 + medium * [0.03, 0.06, 0.06][k] + fine * 0.035),
  );
  color = color.map((x) => x * (1 - pore * 0.05 * front));
  let wet = 0;

  if (Math.hypot(...sub(p, eye)) < 0.4) {
    // Trait fin au ras des cils, qui s'efface vers le nez ; coin interne et bord humide rosés.
    const inward = (Math.abs(eye[0]) - side) / 0.2;
    tint(
      [58, 36, 31],
      0.85 *
        (1 - smooth(distanceTo(upperLid, add(p, [0, 0.005, 0])), 0.007, 0.02)) *
        (1 - smooth(inward, 0.45, 0.95)),
    );
    wet = 1 - smooth(distanceTo(lowerLid, p), 0.006, 0.02);
    tint([196, 124, 114], 0.6 * wet);
    const corner = bell(Math.hypot(side - innerCorner[0], p[1] - innerCorner[1]), 0.02);
    tint([196, 122, 112], 0.7 * corner);
    wet = Math.max(wet, corner);
    // Ombre douce sous les poils du sourcil.
    const t = (side - Math.abs(eye[0]) + 0.17) / 0.405;
    const middle = eye[1] + browArch(t);
    const inBrow = smooth(t, -0.04, 0.2) * (1 - smooth(t, 0.8, 1.05));
    tint([128, 88, 72], 0.5 * inBrow * bell(p[1] - middle, lerp(0.034, 0.012, clamp(t))));
  }

  const roots = noise([p[0] * 50, p[1] * 14, p[2] * 14], 1);
  tint([74, 50, 44], scalp(p) * (0.82 + roots * 0.18));

  const inside = 1 - smooth(lip + (noise(p, 30) - 0.5) * 0.5, 5.9, 7.7);
  const wrinkle = noise([p[0] * 60, p[1] * 5, 0], 1) - 0.5;
  const lipColor = mix([184, 106, 102], [126, 60, 60], 1 - smooth(lip, 1.5, 4.8)).map(
    (x) => x * (1 + wrinkle * 0.16 + medium * 0.14),
  );
  tint(lipColor, inside * 0.82);

  const shine = bell(Math.hypot(side * 1.3, p[1] - 0.5), 0.4) * 0.09 + bell(side, 0.08) * 0.07;
  let rough = 0.52 - shine * front + (fine + medium) * 0.08 + pore * 0.06;
  rough = lerp(rough, 0.32 + wrinkle * 0.14, inside);
  rough = lerp(rough, 0.12, wet);
  let height = 0.62 + fine * 0.08 - pore * 0.12 * front;
  height = lerp(height, 0.6 + wrinkle * 0.4, inside);
  return { color, rough: clamp(rough), height: clamp(height) };
}

const albedo = Buffer.alloc(SIZE * SIZE * 3);
const surface = Buffer.alloc(SIZE * SIZE * 3);
const depth = new Float32Array(SIZE * SIZE).fill(-1);
const texel = new Array(SIZE * SIZE);
for (const q of quads)
  for (const t of [
    [q[0], q[1], q[2]],
    [q[0], q[2], q[3]],
  ]) {
    const [a, b, c] = t.map((v) => points[v]);
    const [ax, ay, bx, by, cx, cy] = [a, b, c].flatMap((v) => [v.u * SIZE, (1 - v.v) * SIZE]);
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(area) < 1e-9) continue;
    for (
      let y = Math.max(0, Math.floor(Math.min(ay, by, cy) - 0.5));
      y <= Math.min(SIZE - 1, Math.max(ay, by, cy) + 0.5);
      y++
    )
      for (let x = Math.floor(Math.min(ax, bx, cx) - 0.5); x <= Math.max(ax, bx, cx) + 0.5; x++) {
        const [px, py] = [x + 0.5, y + 0.5];
        const wb = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / area;
        const wc = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / area;
        const wa = 1 - wb - wc;
        if (wa < -0.02 || wb < -0.02 || wc < -0.02) continue;
        const blendOf = (k) => a[k].map((s, i) => s * wa + b[k][i] * wb + c[k][i] * wc);
        const p = blendOf("p");
        const radius = Math.hypot(p[0], p[2] - AXIS_Z);
        const id = y * SIZE + (((x % SIZE) + SIZE) % SIZE);
        // Là où la surface se replie (oreille, narine), on garde la couche visible.
        if (radius <= depth[id]) continue;
        depth[id] = radius;
        texel[id] = {
          p,
          n: blendOf("n"),
          lip: a.lip * wa + b.lip * wb + c.lip * wc,
        };
      }
  }
for (let id = 0; id < SIZE * SIZE; id++) {
  // Un texel vide reprend le voisin du dessus, déjà rempli.
  const t = (texel[id] ??= texel[id - SIZE] ??
    texel[id - 1] ?? { p: [0, 1.07, 0], n: [0, 1, 0], lip: 12 });
  const { color, rough, height } = skin(t);
  color.forEach((x, k) => (albedo[id * 3 + k] = clamp(x, 0, 255)));
  surface[id * 3] = height * 255;
  surface[id * 3 + 1] = rough * 255;
}

/** Œil vu de face : blanc légèrement rosé, iris brun strié, pupille, ombre de la paupière. */
const EYE = 512;
const eyeMap = Buffer.alloc(EYE * EYE * 3);
for (let y = 0; y < EYE; y++)
  for (let x = 0; x < EYE; x++) {
    const [dx, dy] = [(x + 0.5) / EYE - 0.5, 0.5 - (y + 0.5) / EYE];
    const r = Math.hypot(dx, dy) * 2;
    const a = Math.atan2(dy, dx);
    const vein = noise([Math.cos(a) * 9, Math.sin(a) * 9, r * 3], 1.6);
    const thread = 1 - Math.abs(noise([Math.cos(a) * 7, Math.sin(a) * 7, r * 5], 1.9) - 0.5) * 2;
    let c = mix([226, 217, 211], [205, 150, 140], smooth(r, 0.52, 0.95) * (0.3 + vein * 0.5));
    c = mix(c, [190, 96, 88], smooth(thread, 0.93, 1) * smooth(r, 0.56, 0.75) * 0.5);
    // Fibres claires et sombres qui rayonnent, collerette dorée près de la pupille, bord foncé et flou.
    const fine = noise([Math.cos(a) * 46, Math.sin(a) * 46, r * 3], 1.5);
    const broad = noise([Math.cos(a) * 11, Math.sin(a) * 11, r * 7], 1.5);
    const fibre = clamp(fine * 0.75 + broad * 0.6 - 0.18);
    let iris = mix([48, 29, 20], [112, 76, 48], fibre);
    iris = mix(iris, [134, 92, 54], bell(r - 0.235 - broad * 0.03, 0.045) * 0.55);
    // La lumière entre par le haut et éclaire le bas de l'iris.
    iris = iris.map((v) => v * lerp(0.72, 1.42, smooth(-dy, -0.16, 0.2)));
    iris = mix(iris, [30, 18, 15], smooth(r, 0.385, 0.47) * 0.85);
    c = mix(c, iris, 1 - smooth(r, 0.44, 0.495));
    c = mix(c, [7, 5, 5], 1 - smooth(r + broad * 0.012, 0.165, 0.19));
    c.forEach((v, k) => (eyeMap[(y * EYE + x) * 3 + k] = clamp(v, 0, 255)));
  }

const webp = (data, size, quality) =>
  sharp(data, { raw: { width: size, height: size, channels: 3 } })
    .webp({ quality })
    .toBuffer();
const images = await Promise.all([
  webp(albedo, SIZE, 86),
  webp(surface, SIZE, 74),
  webp(eyeMap, EYE, 88),
]);

// ---------------------------------------------------------------- cils et sourcils, poil par poil

const hairs = { points: [], faces: [] };
/** Ruban effilé le long de quelques points ; `move` est son déplacement pendant un clignement. */
function hair(path, move, width, color) {
  const start = hairs.points.length;
  path.forEach((p, k) => {
    const t = k / (path.length - 1);
    const along = unit(sub(path[Math.min(k + 1, path.length - 1)], path[Math.max(k - 1, 0)]));
    const across = unit(cross(along, [0, 0, 1]));
    const w = width * (1 - t ** 1.6) * lerp(0.45, 1, smooth(t, 0, 0.3)) * 0.5;
    for (const s of [-1, 1])
      hairs.points.push({
        p: add(p, across, s * w),
        b: move[k],
        n: unit(add([0, 0, 1], across, s * 0.6)),
        color,
      });
  });
  for (let k = 0; k < path.length - 1; k++) {
    const i = start + k * 2;
    hairs.faces.push([i, i + 1, i + 2], [i + 1, i + 3, i + 2]);
  }
}
const rnd = random(11);
/** Bord libre de la paupière : on descend (ou monte) jusqu'à ce que la peau s'arrête. */
function lidEdge([x, y, z], step) {
  let edge;
  for (let k = -6; k < 40; k++) {
    const h = y + k * step;
    const hit = 2 - castRay([x, h, 2], [0, 0, -1], 3);
    if (hit < z - 0.045 && edge) return edge;
    edge = [x, h, hit];
  }
  return [x, y, z]; // Coin de l'œil : la peau continue, le cil garde sa place.
}
for (const { grid, count, upper } of lashes) {
  const reach = [0];
  for (let k = 1; k < grid.length; k++)
    reach.push(reach[k - 1] + Math.hypot(...sub(place[grid[k][0]], place[grid[k - 1][0]])));
  for (let i = 0; i < count; i++) {
    const along = clamp((i + (rnd() - 0.5) * 0.9) / (count - 1), 0.03, 0.97) * reach.at(-1);
    const k = Math.min(
      reach.findLastIndex((x) => x <= along),
      grid.length - 2,
    );
    const at = k + (along - reach[k]) / (reach[k + 1] - reach[k]);
    const sample = (of, r) => mix(of(grid[k][r]), of(grid[k + 1][r]), at - k);
    const rim = sample((v) => place[v], 0);
    const root = upper ? lidEdge(rim, -0.002) : rim;
    // Les cils s'ouvrent en éventail, plus longs vers la tempe, et se regroupent par petites touffes.
    const eye = root[0] > 0 ? leftEye.center : rightEye.center;
    const outer = (Math.sign(root[0]) * (root[0] - eye[0])) / 0.2; // -1 côté nez, 1 côté tempe
    const length =
      (upper ? lerp(0.05, 0.086, smooth(outer, -0.9, 0.8)) : 0.032) * (0.72 + rnd() * 0.4);
    const clump = Math.sin(i * 1.45) * 0.16 + (rnd() - 0.5) * 0.2;
    const fan = Math.sign(root[0]) * (outer * 0.75 + 0.12) + clump;
    const path = [];
    const move = [];
    for (let k = 0; k < 6; k++) {
      const t = k / 5;
      const lift = upper ? -0.12 * t + 0.95 * t * t : -0.5 * t - 0.12 * t * t;
      path.push(add(root, [fan * t * 0.8, lift, 0.95 * t - 0.32 * t * t], length));
      move.push(sample(blinkOf, 0));
    }
    // Paupière fermée, les cils se couchent vers le bas.
    if (upper) move.forEach((m, k) => (move[k] = add(m, [0, -1, 0], length * (k / 5) ** 2 * 1.1)));
    hair(path, move, upper ? 0.0056 : 0.0028, [30, 21, 19]);
  }
}
for (const side of [1, -1]) {
  const eye = side > 0 ? leftEye.center : rightEye.center;
  for (let i = 0; i < 330; i++) {
    const t = rnd() ** 0.9; // 0 : près du nez, 1 : queue du sourcil
    const thick = lerp(0.05, 0.011, smooth(t, 0.35, 1)) * smooth(t, -0.12, 0.12);
    const band = (rnd() - 0.5) * 2;
    const x = eye[0] + side * lerp(-0.17, 0.235, t);
    const y = eye[1] + browArch(t) + band * thick * 0.5;
    const angle = lerp(1.25, -0.28, smooth(t, 0, 0.42)) - band * 0.3 + (rnd() - 0.5) * 0.25;
    const length = lerp(0.05, 0.075, Math.sin(Math.PI * t)) * (0.75 + rnd() * 0.5);
    const path = [];
    for (let k = 0; k < 4; k++) {
      const s = (k / 3) * length;
      const q = [x + side * Math.cos(angle) * s, y + Math.sin(angle) * s - 0.1 * s * s, 2];
      const hit = castRay(q, [0, 0, -1], 3);
      path.push([q[0], q[1], 2 - hit + 0.004 + 0.006 * Math.sin((k / 3) * Math.PI)]);
    }
    hair(
      path,
      path.map(() => [0, 0, 0]),
      0.0034,
      mix([54, 38, 32], [92, 69, 58], rnd()),
    );
  }
}

// ---------------------------------------------------------------- yeux

const eyeball = { points: [], faces: [] };
const [ROWS, COLS] = [20, 28];
for (let i = 0; i <= ROWS; i++)
  for (let j = 0; j <= COLS; j++) {
    const [a, b] = [(i / ROWS) * Math.PI * 0.62, (j / COLS) * Math.PI * 2];
    const n = [Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a)];
    // La cornée fait une légère bosse devant l'iris.
    const bulge = 1 + 0.045 * (1 - smooth(Math.sin(a), 0.2, 0.56)) * (a < 1.5 ? 1 : 0);
    eyeball.points.push({
      p: n.map((x) => x * bulge),
      n,
      u: 0.5 + n[0] / 2,
      v: 0.5 + n[1] / 2,
    });
    if (i < ROWS && j < COLS) {
      const k = i * (COLS + 1) + j;
      eyeball.faces.push([k, k + COLS + 1, k + 1], [k + 1, k + COLS + 1, k + COLS + 2]);
    }
  }

// ---------------------------------------------------------------- écriture du fichier .glb

const RANGE = 4; // Les positions tiennent sur 16 bits entre -4 et 4.
const json = {
  asset: {
    version: "2.0",
    generator: "scripts/build-mannequin.mjs, MakeHuman CC0",
  },
  extensionsUsed: ["KHR_mesh_quantization", "EXT_texture_webp"],
  extensionsRequired: ["KHR_mesh_quantization", "EXT_texture_webp"],
  scene: 0,
  scenes: [{ nodes: [0, 1, 2, 3, 4] }],
  nodes: [
    { name: "skin", mesh: 0, scale: [RANGE, RANGE, RANGE] },
    { name: "hairs", mesh: 1, scale: [RANGE, RANGE, RANGE] },
    { name: "cape", mesh: 3, scale: [RANGE, RANGE, RANGE] },
    ...eyes.map(({ center, radius }, i) => ({
      name: `eye${i}`,
      mesh: 2,
      translation: center,
      scale: [radius, radius, radius],
    })),
  ],
  meshes: [],
  materials: [
    {
      name: "skin",
      pbrMetallicRoughness: {
        baseColorTexture: { index: 0 },
        metallicRoughnessTexture: { index: 1 },
        metallicFactor: 0,
      },
    },
    {
      name: "hairs",
      doubleSided: true,
      pbrMetallicRoughness: { metallicFactor: 0 },
    },
    {
      name: "eye",
      pbrMetallicRoughness: {
        baseColorTexture: { index: 2 },
        metallicFactor: 0,
      },
    },
    {
      name: "cape",
      doubleSided: true,
      pbrMetallicRoughness: { metallicFactor: 0 },
    },
  ],
  textures: images.map((_, i) => ({
    sampler: 0,
    extensions: { EXT_texture_webp: { source: i } },
  })),
  samplers: [{ wrapS: 10497, wrapT: 33071, magFilter: 9729, minFilter: 9987 }],
  images: [],
  accessors: [],
  bufferViews: [],
  buffers: [{ byteLength: 0 }],
};
const chunks = [];
let size = 0;
const view = (data, extra = {}) => {
  const bytes = Buffer.from(data.buffer ?? data, data.byteOffset ?? 0, data.byteLength);
  const padded = Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4)]);
  json.bufferViews.push({
    buffer: 0,
    byteOffset: size,
    byteLength: bytes.length,
    ...extra,
  });
  chunks.push(padded);
  size += padded.length;
  return json.bufferViews.length - 1;
};
const colors = (list) => {
  const data = new Uint8Array(list.length * 4).fill(255);
  // Les couleurs de points sont attendues en lumière linéaire.
  list.forEach((c, i) => c.forEach((x, k) => (data[i * 4 + k] = clamp(x / 255) ** 2.2 * 255)));
  return accessor(data, "VEC4", 5121, list.length, { normalized: true }, { target: 34962 });
};
const accessor = (data, type, componentType, count, extra = {}, viewExtra = {}) =>
  json.accessors.push({
    bufferView: view(data, viewExtra),
    type,
    componentType,
    count,
    ...extra,
  }) - 1;

/** `values` : trois nombres entre -1 et 1 par point, rangés sur quatre pour l'alignement. */
const packed = (list, Type, componentType, max, extra) => {
  const data = new Type(list.length * 4);
  list.forEach((v, i) =>
    v.forEach((x, k) => (data[i * 4 + k] = Math.round(clamp(x, -1, 1) * max))),
  );
  return accessor(
    data,
    "VEC3",
    componentType,
    list.length,
    { normalized: true, ...extra },
    { byteStride: 4 * Type.BYTES_PER_ELEMENT, target: 34962 },
  );
};
const positions = (list) => {
  const scaled = list.map((p) => p.map((x) => x / RANGE));
  const fold = (f) =>
    [0, 1, 2].map((k) => Math.round(scaled.reduce((m, p) => f(m, p[k]), scaled[0][k]) * 32767));
  return packed(scaled, Int16Array, 5122, 32767, {
    min: fold(Math.min),
    max: fold(Math.max),
  });
};
/** Clignement : seuls les points qui bougent sont écrits. */
const morph = (list) => {
  const moving = list.flatMap((v, i) => (Math.hypot(...v.b) > 1e-4 ? [i] : []));
  const data = new Int16Array(moving.length * 3);
  moving.forEach((i, k) => list[i].b.forEach((x, a) => (data[k * 3 + a] = (x / RANGE) * 32767)));
  const fold = (f) => [0, 1, 2].map((a) => moving.reduce((m, _, k) => f(m, data[k * 3 + a]), 0));
  return (
    json.accessors.push({
      type: "VEC3",
      componentType: 5122,
      normalized: true,
      count: list.length,
      min: fold(Math.min),
      max: fold(Math.max),
      sparse: {
        count: moving.length,
        indices: {
          bufferView: view(new Uint16Array(moving)),
          componentType: 5123,
        },
        values: { bufferView: view(data) },
      },
    }) - 1
  );
};
const texcoord = (list) => {
  const data = new Float32Array(list.flatMap((v) => [v.u, 1 - v.v]));
  return accessor(data, "VEC2", 5126, list.length, {}, { target: 34962 });
};
const mesh = (name, attributes, faces, material, targets) => {
  const flat = new Uint16Array(faces.flat());
  const indices = accessor(flat, "SCALAR", 5123, flat.length, {}, { target: 34963 });
  const primitive = { attributes, indices, material };
  if (targets) primitive.targets = targets;
  json.meshes.push({
    name,
    primitives: [primitive],
    ...(targets && { weights: [0], extras: { targetNames: ["blink"] } }),
  });
};

const shade = new Uint8Array(points.length * 4);
points.forEach((v, i) => {
  // Dans les creux, la lumière qui traverse la peau reste un peu rouge.
  const open = smooth(v.ao, 0.02, 0.86);
  [open ** 0.72, open, open ** 1.06].forEach((x, k) => (shade[i * 4 + k] = lerp(0.12, 1, x) * 255));
  shade[i * 4 + 3] = 255;
});
mesh(
  "skin",
  {
    POSITION: positions(points.map((v) => v.p)),
    NORMAL: packed(
      points.map((v) => v.n),
      Int8Array,
      5120,
      127,
    ),
    TEXCOORD_0: texcoord(points),
    COLOR_0: accessor(shade, "VEC4", 5121, points.length, { normalized: true }, { target: 34962 }),
  },
  quads.flatMap(([a, b, c, d]) => [
    [a, b, c],
    [a, c, d],
  ]),
  0,
  [{ POSITION: morph(points) }],
);
mesh(
  "hairs",
  {
    POSITION: positions(hairs.points.map((v) => v.p)),
    NORMAL: packed(
      hairs.points.map((v) => v.n),
      Int8Array,
      5120,
      127,
    ),
    COLOR_0: colors(hairs.points.map((v) => v.color)),
  },
  hairs.faces,
  1,
  [{ POSITION: morph(hairs.points) }],
);
const ball = new Float32Array(eyeball.points.flatMap((v) => v.p));
mesh(
  "eye",
  {
    POSITION: accessor(
      ball,
      "VEC3",
      5126,
      eyeball.points.length,
      { min: [-1.1, -1.1, -1.1], max: [1.1, 1.1, 1.1] },
      { target: 34962 },
    ),
    NORMAL: packed(
      eyeball.points.map((v) => v.n),
      Int8Array,
      5120,
      127,
    ),
    TEXCOORD_0: texcoord(eyeball.points),
  },
  eyeball.faces,
  2,
);
mesh(
  "cape",
  {
    POSITION: positions(cape.points.map((v) => v.p)),
    NORMAL: packed(
      cape.points.map((v) => v.n),
      Int8Array,
      5120,
      127,
    ),
    COLOR_0: colors(cape.points.map((v) => v.color)),
  },
  cape.quads.flatMap(([a, b, c, d]) => [
    [a, b, c],
    [a, c, d],
  ]),
  3,
);
for (const image of images) json.images.push({ bufferView: view(image), mimeType: "image/webp" });

json.buffers[0].byteLength = size;
let text = Buffer.from(JSON.stringify(json));
text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
const header = Buffer.alloc(20);
header.write("glTF", 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(20 + text.length + 8 + size, 8);
header.writeUInt32LE(text.length, 12);
header.write("JSON", 16);
const binary = Buffer.alloc(8);
binary.writeUInt32LE(size, 0);
binary.write("BIN\0", 4);
writeFileSync("public/mannequin.glb", Buffer.concat([header, text, binary, ...chunks]));

console.log({
  points: points.length,
  triangles: (quads.length + cape.quads.length) * 2 + hairs.faces.length + eyeball.faces.length * 2,
  images: images.map((i) => `${Math.round(i.length / 1024)} Ko`),
  total: `${Math.round((28 + text.length + size) / 1024)} Ko`,
});
