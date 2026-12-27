/**
 * Fabrique public/mannequin.glb à partir du corps humain libre MakeHuman (licence CC0).
 *
 *   node scripts/build-mannequin.mjs <dossier MakeHuman> [fichier .glb à écrire] [taille de la peau]
 *
 * Sources : https://github.com/makehumancommunity/makehuman/tree/master/makehuman/data
 *           (3dobjs/base.obj et targets/**, voir SHAPE ci-dessous)
 *           Peau photographiée : tex/young_lightskinned_female_diffuse2.png, du paquet
 *           « makehuman_system_assets » (CC0) sur static.makehumancommunity.org
 */
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { sub, add, dot, cross, unit, lerp, mix, clamp, smooth, bell, random, noise, pores } from "./outils.mjs";

const source = process.argv[2];
if (!source) throw new Error("Indiquez le dossier des fichiers MakeHuman.");
const output = process.argv[3] ?? "public/mannequin.glb";

/** Morphologie : chaque forme déplace les points du corps de base. */
const both = (name, weight) => ({ [`l-${name}`]: weight, [`r-${name}`]: weight });
const SHAPE = {
  "caucasian-female-young": 0.8,
  "african-female-young": 0.2,
  "head-oval": 0.7,
  "head-scale-horiz-decr": 0.5,
  "head-fat-decr": 0.3,
  ...both("cheek-volume-decr", 0.25),
  ...both("cheek-bones-incr", 0.35),
  "eyebrows-trans-backward": 0.5,
  ...both("eye-scale-incr", 1.3),
  ...both("eye-height2-incr", 0.65),
  ...both("eye-corner2-up", 0.6),
  "nose-scale-horiz-decr": 0.6,
  "nose-width3-decr": 0.4,
  "nose-flaring-decr": 0.35,
  "nose-point-width-decr": 0.25,
  "nose-scale-vert-decr": 0.35,
  "nose-point-up": 0.35,
  "mouth-upperlip-volume-incr": 0.3,
  "mouth-upperlip-height-incr": 0.2,
  "mouth-lowerlip-volume-incr": 0.3,
  "mouth-corner-puller": 0.45, // Léger sourire.
  "mouth-cupidsbow-incr": 0.4,
  "mouth-trans-up": 0.25,
  "chin-width-decr": 0.85,
  "chin-bones-decr": 0.95,
  "chin-triangle": 0.4,
  "chin-height-decr": 0.3,
  "chin-jaw-drop-decr": 0.7,
  "neck-scale-horiz-decr": 0.5,
};
const BLINK = { "eye-left-closure": 1, "eye-right-closure": 1 };

/** Passage aux unités de la scène, où le crâne est centré près de l'origine. */
const SCALE = 1.05;
const OFFSET = [0, -7.35, -0.57];
/** Le buste s'arrête sous le bas du cadre. */
const BOTTOM = -3.45;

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
/** Chaque face garde ses coordonnées dans la photo de peau, coin par coin. */
const withPhoto = (quad, photo) => Object.assign(quad, { photo });
let quads = body.map((f) =>
  withPhoto(
    f.map(([v]) => {
      if (!index.has(v)) {
        index.set(v, points.length);
        points.push({ p: place[v], b: blinkOf(v), lip: lipRing.get(v) ?? 12 });
      }
      return index.get(v);
    }),
    f.map(([, t]) => uvs[t]),
  ),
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
    q.map((v, k) => {
      const [here, next, , last] = [0, 1, 2, 3].map((i) => q.photo[(k + i) % 4]);
      const middle = [0, 1].map((c) => q.photo.reduce((sum, uv) => sum + uv[c] / 4, 0));
      return withPhoto(
        [
          v,
          edges.get(key(v, q[(k + 1) % 4])).id,
          faceOf[f],
          edges.get(key(q[(k + 3) % 4], v)).id,
        ],
        [here, mix(here, next, 0.5), middle, mix(here, last, 0.5)],
      );
    }),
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
  withPhoto(
    q.map((v) => {
      if (!kept.has(v)) kept.set(v, visible.push(points[v]) - 1);
      return kept.get(v);
    }),
    q.photo,
  ),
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
  return withPhoto(
    q.map((v) => {
      if (points[v].u > 0.5) return v;
      if (!twins.has(v)) twins.set(v, points.push({ ...points[v], u: points[v].u + 1 }) - 1);
      return twins.get(v);
    }),
    q.photo,
  );
});

// ---------------------------------------------------------------- peinture de la peau

const SIZE = Number(process.argv[4] ?? 2048);
const PHOTO = `${source}/tex/young_lightskinned_female_diffuse2.png`;
const readPhoto = async (blur) => {
  const image = sharp(PHOTO).removeAlpha();
  return (blur ? image.blur(blur) : image).raw().toBuffer({ resolveWithObject: true });
};
const [photo, soft] = await Promise.all([readPhoto(0), readPhoto(5)]);
/** Couleur de la photo entre quatre pixels. */
function look({ data, info }, [u, v]) {
  const [x, y] = [u * info.width - 0.5, (1 - v) * info.height - 0.5];
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const at = (a, b) => {
    const k = (clamp(b, 0, info.height - 1) * info.width + clamp(a, 0, info.width - 1)) * 3;
    return [data[k], data[k + 1], data[k + 2]];
  };
  return mix(mix(at(i, j), at(i + 1, j), x - i), mix(at(i, j + 1), at(i + 1, j + 1), x - i), y - j);
}
const [leftEye, rightEye] = eyes;
const nose = points.reduce((a, b) => (b.p[1] > -1 && b.p[2] > a.p[2] ? b : a)).p;
const innerCorner = [...upperLid, ...lowerLid].reduce(
  (a, b) => (b[0] > 0 && b[0] < a[0] ? b : a),
  [9, 0, 0],
);
function distanceTo(line, [x, y, z]) {
  let best = Infinity;
  for (const q of line) best = Math.min(best, (q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2);
  return Math.sqrt(best);
}

/** Hauteur du sourcil au-dessus de l'œil, du nez (0) à la tempe (1). */
const browArch = (t) =>
  0.212 + 0.05 * Math.sin(Math.PI * clamp(t * 0.76)) - 0.06 * smooth(t, 0.66, 1);

/** Au-delà de la première mèche, la peau devient cuir chevelu : racines foncées, sauf la raie. */
function scalp(p) {
  const d = unit([p[0] - 0.1, p[1] - 0.13, p[2] + 0.08]);
  const [tilt, azimuth] = [0.87, 0.95];
  const from = [0, Math.cos(tilt), Math.sin(tilt)];
  const to = [Math.sin(azimuth) * Math.sign(d[0] || 1), -0.14, Math.cos(azimuth)];
  const edge = unit(cross(from, to)).map((x) => x * Math.sign(d[0] || 1));
  // Lisière arrondie : plus haute au milieu de l'arc, comme les guides de hair.ts.
  const along = Math.acos(clamp(dot(d, from))) / Math.acos(clamp(dot(unit(to), from)));
  const behind = dot(d, edge) - 0.15 * Math.sin(Math.PI * clamp(along)) ** 1.5;
  return smooth(behind, -0.02, 0.16) * smooth(p[1], -0.95, -0.6);
}

/** Grains de beauté : position sur le visage et taille. */
const MOLES = [[0.36, -0.42, 0.005]];

/** Teinte de la photo, un peu plus dorée et moins rose que l'original. */
const GRADE = [0.86, 0.85, 0.83];

function skin({ p, lip, photo: uv }) {
  const side = Math.abs(p[0]);
  const eye = p[0] > 0 ? leftEye.center : rightEye.center;
  const front = smooth(p[2], 0.1, 0.6);
  const medium = noise(add(p, [7, 3, 1]), 9) - 0.5;
  const fine = noise(add(p, [1, 9, 4]), 42) - 0.5;
  const pore = front ? 1 - smooth(pores(p, 40), 0.1, 0.4) : 0;

  const real = look(photo, uv);
  const blurred = look(soft, uv);
  // Au bord du nez, la photo est étirée : on n'y garde que la couleur.
  const crisp = 1 - bell(Math.hypot((side - 0.14) * 1.3, p[1] + 0.16), 0.17);
  const sum = (rgb) => rgb[0] + rgb[1] + rgb[2];
  const detail = (crisp * (sum(real) - sum(blurred))) / 765;
  let color = real.map((x, k) => lerp(blurred[k], x + (x - blurred[k]) * 0.75, crisp) * GRADE[k]);
  // Teint unifié, comme après un fond de teint léger : la photo garde ses nuances, pas ses rougeurs.
  color = mix(color, [207, 163, 142], 0.3 * front);
  const tint = (rgb, amount) => (color = mix(color, rgb, clamp(amount)));
  tint([176, 126, 104], 0.45 * smooth(-p[1], 1.0, 1.5)); // cou, dans l'ombre du menton
  tint(
    [214, 122, 112],
    0.26 * bell(Math.hypot(side - 0.46, (p[1] + 0.4) * 1.15, p[2] - 0.55), 0.26),
  ); // joues
  tint([194, 124, 108], 0.12 * bell(Math.hypot(...sub(p, nose)), 0.13)); // bout du nez
  // Sous les sourcils et au coin externe de l'œil, la photo garde du fard et des cils.
  const socket = Math.hypot((side - Math.abs(eye[0]) - 0.03) / 0.3, (p[1] - eye[1] - 0.05) / 0.17);
  tint([200, 154, 132], 0.97 * (1 - smooth(socket, 0.75, 1.3)) * front);
  // L'arcade fait déjà de l'ombre : la peau y est un peu plus claire, comme avec un anticerne.
  tint(
    [242, 206, 188],
    0.85 * front * bell(Math.hypot((side - Math.abs(eye[0])) / 0.24, (p[1] - eye[1] - 0.125) / 0.075), 0.85),
  );
  tint(
    [226, 180, 158],
    0.6 * front * bell(Math.hypot((side - Math.abs(eye[0]) + 0.03) / 0.2, (p[1] - eye[1] + 0.13) / 0.07), 0.8),
  );
  // L'arête du nez aussi est étirée dans la photo.
  tint([200, 154, 130], 0.75 * front * bell(Math.hypot(side - 0.12, (p[1] + 0.2) * 0.7), 0.11));
  tint([186, 136, 116], 0.9 * front * bell(Math.hypot(side - Math.abs(eye[0]) - 0.25, (p[1] - eye[1]) * 0.8), 0.075));
  const flush = noise(add(p, [3, 5, 8]), 5) - 0.5;
  tint(flush > 0 ? [198, 126, 112] : [212, 176, 146], Math.abs(flush) * 0.2 * front);
  const freckle =
    smooth(0.2 - pores(add(p, [2, 0, 6]), 17), 0, 0.1) *
    smooth(noise(add(p, [9, 2, 2]), 7), 0.45, 0.75);
  tint(
    [150, 98, 76],
    freckle * 0.12 * front * bell(Math.hypot(side * 0.7 - 0.14, p[1] + 0.2), 0.34),
  );
  for (const [x, y, size] of MOLES)
    tint(
      [112, 72, 58],
      0.6 * front * (1 - smooth(Math.hypot(p[0] - x, p[1] - y), size, size * 1.9)),
    );
  color = color.map((x, k) => x * (1 + medium * [0.02, 0.035, 0.035][k] + fine * 0.03));
  color = color.map((x) => x * (1 - pore * 0.045 * front));
  let wet = 0;

  if (Math.hypot(...sub(p, eye)) < 0.4) {
    // La photo a gardé les cils et l'iris de la personne : la paupière redevient nue.
    const lid = Math.min(distanceTo(upperLid, p), distanceTo(lowerLid, p));
    tint([200, 148, 128], 0.92 * (1 - smooth(lid, 0.02, 0.075)));
    // Trait fin au ras des cils, qui s'efface vers le nez ; coin interne et bord humide rosés.
    const inward = (Math.abs(eye[0]) - side) / 0.2;
    tint(
      [52, 34, 29],
      0.9 *
        (1 - smooth(distanceTo(upperLid, add(p, [0, 0.004, 0])), 0.008, 0.026)) *
        (1 - smooth(inward, 0.5, 1)),
    );
    // Pli de la paupière mobile, légèrement plus foncé.
    const fold = distanceTo(upperLid, add(p, [0, -0.05, 0.015]));
    tint([134, 84, 70], 0.55 * bell(fold, 0.013) * smooth(p[1], eye[1], eye[1] + 0.05));
    wet = 1 - smooth(distanceTo(lowerLid, p), 0.006, 0.02);
    tint([200, 134, 122], 0.6 * wet);
    const corner = bell(Math.hypot(side - innerCorner[0], p[1] - innerCorner[1]), 0.02);
    tint([196, 122, 112], 0.7 * corner);
    wet = Math.max(wet, corner);
  }

  const roots = noise([p[0] * 50, p[1] * 14, p[2] * 14], 1);
  tint([62, 47, 41], scalp(p) * (0.72 + roots * 0.28));

  const inside = 1 - smooth(lip + (noise(p, 30) - 0.5) * 0.5, 5.7, 7.9);
  const wrinkle = noise([p[0] * 60, p[1] * 5, 0], 1) - 0.5;
  const lipColor = mix([192, 108, 102], [134, 62, 60], 1 - smooth(lip, 1.5, 4.6)).map(
    (x) => x * (1 + wrinkle * 0.16 + medium * 0.14),
  );
  tint(lipColor, inside * 0.72);

  const shine = bell(Math.hypot(side * 1.3, p[1] - 0.5), 0.4) * 0.09 + bell(side, 0.08) * 0.07;
  let rough = 0.54 - shine * front + (fine + medium) * 0.08 + pore * 0.06 - detail * 0.6;
  rough = lerp(rough, 0.34 + wrinkle * 0.14, inside);
  rough = lerp(rough, 0.12, wet);
  let height = 0.6 + fine * 0.07 - pore * 0.11 * front + clamp(detail * 2.4, -0.25, 0.25) * front;
  height = lerp(height, 0.6 + wrinkle * 0.4, inside);
  return { color, rough: clamp(rough), height: clamp(height) };
}

const albedo = Buffer.alloc(SIZE * SIZE * 3);
const surface = Buffer.alloc(SIZE * SIZE * 3);
const depth = new Float32Array(SIZE * SIZE).fill(-1);
/** Par pixel : position (3), distance aux lèvres, place dans la photo (2). */
const TEXEL = 6;
const texel = new Float32Array(SIZE * SIZE * TEXEL);
const corner = (v, [u, w]) => [...v.p, v.lip, u, w];
for (const q of quads)
  for (const t of [
    [0, 1, 2],
    [0, 2, 3],
  ]) {
    const [a, b, c] = t.map((k) => points[q[k]]);
    const [ka, kb, kc] = t.map((k) => corner(points[q[k]], q.photo[k]));
    const [ax, ay, bx, by, cx, cy] = [a, b, c].flatMap((v) => [v.u * SIZE, (1 - v.v) * SIZE]);
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(area) < 1e-9) continue;
    const bottom = Math.min(SIZE - 1, Math.max(ay, by, cy) + 0.5);
    const right = Math.max(ax, bx, cx) + 0.5;
    for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy) - 0.5)); y <= bottom; y++)
      for (let x = Math.floor(Math.min(ax, bx, cx) - 0.5); x <= right; x++) {
        const [px, py] = [x + 0.5, y + 0.5];
        const wb = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / area;
        const wc = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / area;
        const wa = 1 - wb - wc;
        if (wa < -0.02 || wb < -0.02 || wc < -0.02) continue;
        const at = (k) => ka[k] * wa + kb[k] * wb + kc[k] * wc;
        const radius = Math.hypot(at(0), at(2) - AXIS_Z);
        const id = y * SIZE + (((x % SIZE) + SIZE) % SIZE);
        // Là où la surface se replie (oreille, narine), on garde la couche visible.
        if (radius <= depth[id]) continue;
        depth[id] = radius;
        for (let k = 0; k < TEXEL; k++) texel[id * TEXEL + k] = at(k);
      }
  }
texel.set([0, 1.07, 0, 12, 0.9, 0.6]);
for (let id = 0; id < SIZE * SIZE; id++) {
  // Un texel vide reprend le voisin du dessus, déjà rempli.
  if (depth[id] < 0 && id) {
    const from = (id < SIZE ? id - 1 : id - SIZE) * TEXEL;
    texel.copyWithin(id * TEXEL, from, from + TEXEL);
  }
  const [x, y, z, lip, u, v] = texel.subarray(id * TEXEL, (id + 1) * TEXEL);
  // Hors du visage, un pixel sur quatre suffit : les autres reprennent leur voisin.
  const twin = id - (id % 2) - ((Math.floor(id / SIZE) % 2) * SIZE);
  if (z < 0.05 && twin !== id) {
    albedo.copyWithin(id * 3, twin * 3, twin * 3 + 3);
    surface.copyWithin(id * 3, twin * 3, twin * 3 + 3);
    continue;
  }
  const { color, rough, height } = skin({ p: [x, y, z], lip, photo: [u, v] });
  color.forEach((c, k) => (albedo[id * 3 + k] = clamp(c, 0, 255)));
  surface[id * 3] = height * 255;
  surface[id * 3 + 1] = rough * 255;
}

/** Œil vu de face : blanc légèrement rosé, iris brun strié, pupille, ombre de la paupière. */
const EYE = 512;
const eyeMap = Buffer.alloc(EYE * EYE * 3);
for (let y = 0; y < EYE; y++)
  for (let x = 0; x < EYE; x++) {
    const [dx, dy] = [(x + 0.5) / EYE - 0.5, 0.5 - (y + 0.5) / EYE];
    const r = Math.hypot(dx, dy) * 2.22; // Iris un peu plus petit que nature : le regard est plus calme.
    const a = Math.atan2(dy, dx);
    const vein = noise([Math.cos(a) * 9, Math.sin(a) * 9, r * 3], 1.6);
    const thread = 1 - Math.abs(noise([Math.cos(a) * 7, Math.sin(a) * 7, r * 5], 1.9) - 0.5) * 2;
    let c = mix([216, 208, 203], [200, 150, 141], smooth(r, 0.52, 0.95) * (0.3 + vein * 0.5));
    c = mix(c, [190, 96, 88], smooth(thread, 0.93, 1) * smooth(r, 0.56, 0.75) * 0.5);
    // Fibres claires et sombres qui rayonnent, collerette dorée près de la pupille, bord foncé et flou.
    const fine = noise([Math.cos(a) * 46, Math.sin(a) * 46, r * 3], 1.5);
    const broad = noise([Math.cos(a) * 11, Math.sin(a) * 11, r * 7], 1.5);
    const fibre = clamp(fine * 0.75 + broad * 0.6 - 0.18);
    let iris = mix([44, 30, 22], [104, 75, 53], fibre);
    iris = mix(iris, [126, 91, 60], bell(r - 0.235 - broad * 0.03, 0.045) * 0.5);
    // La lumière entre par le haut et éclaire le bas de l'iris.
    iris = iris.map((v) => v * lerp(0.72, 1.42, smooth(-dy, -0.16, 0.2)));
    iris = mix(iris, [30, 18, 15], smooth(r, 0.385, 0.47) * 0.85);
    c = mix(c, iris, 1 - smooth(r, 0.44, 0.495));
    c = mix(c, [7, 5, 5], 1 - smooth(r + broad * 0.012, 0.165, 0.19));
    c.forEach((v, k) => (eyeMap[(y * EYE + x) * 3 + k] = clamp(v, 0, 255)));
  }


// ---------------------------------------------------------------- sourcils peints et cils

const rnd = random(11);
/** Poil effilé, en SVG : large à la racine, pointu au bout. */
function stroke(path, width, color, opacity) {
  const sides = path.map(([x, y], k) => {
    const [a, b] = [path[Math.max(k - 1, 0)], path[Math.min(k + 1, path.length - 1)]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const w = (width / 2) * (1 - (k / (path.length - 1)) ** 1.5);
    return [
      [x - ((b[1] - a[1]) / l) * w, y + ((b[0] - a[0]) / l) * w],
      [x + ((b[1] - a[1]) / l) * w, y - ((b[0] - a[0]) / l) * w],
    ];
  });
  const outline = [...sides.map((s) => s[0]), ...sides.map((s) => s[1]).reverse()];
  const d = outline.map((q) => q.map((x) => x.toFixed(2)).join(" ")).join("L");
  return `<path d="M${d}Z" fill="rgb(${color.map(Math.round)})" fill-opacity="${opacity.toFixed(2)}"/>`;
}
const drawing = (width, height, shapes) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${shapes.join("")}</svg>`,
    ),
  ).ensureAlpha();

/** Place d'un point du visage dans la texture de peau, en pixels. */
const toTexture = ([x, y, z]) => [
  wrapU(Math.atan2(x, z - AXIS_Z)) * SIZE,
  (1 - wrapV(y)) * SIZE,
];
const brows = [];
for (const side of [1, -1]) {
  const eye = side > 0 ? leftEye.center : rightEye.center;
  for (let i = 0; i < 620; i++) {
    const t = rnd() ** 0.92; // 0 : près du nez, 1 : queue du sourcil
    const thick = lerp(0.06, 0.012, smooth(t, 0.4, 1)) * smooth(t, -0.14, 0.14);
    const band = (rnd() - 0.5) * 2;
    const x = eye[0] + side * lerp(-0.17, 0.235, t);
    const y = eye[1] + browArch(t) + band * thick * 0.5;
    const angle = lerp(1.12, -0.3, smooth(t, -0.02, 0.42)) - band * 0.42 + (rnd() - 0.5) * 0.3;
    const length = lerp(0.04, 0.062, Math.sin(Math.PI * t)) * (0.7 + rnd() * 0.5);
    const path = [0, 1, 2, 3].map((k) => {
      const l = (k / 3) * length;
      const q = [x + side * Math.cos(angle) * l, y + Math.sin(angle) * l - 1.4 * l * l, 2];
      return toTexture([q[0], q[1], 2 - castRay(q, [0, 0, -1], 3)]);
    });
    const dark = mix([46, 31, 24], [88, 64, 50], rnd());
    const opacity = lerp(0.26, 0.72, smooth(t, 0, 0.3)) * (0.7 + rnd() * 0.3);
    brows.push(stroke(path, (SIZE / 2048) * lerp(2.1, 3.1, rnd()), dark, opacity));
  }
}
const painted = await drawing(SIZE, SIZE, brows).raw().toBuffer();
for (let id = 0; id < SIZE * SIZE; id++) {
  const alpha = painted[id * 4 + 3] / 255;
  if (!alpha) continue;
  for (let k = 0; k < 3; k++)
    albedo[id * 3 + k] = lerp(albedo[id * 3 + k], painted[id * 4 + k], alpha);
  surface[id * 3] = clamp(surface[id * 3] + alpha * 26, 0, 255);
  surface[id * 3 + 1] = lerp(surface[id * 3 + 1], 225, alpha); // Un sourcil ne brille pas comme la peau.
}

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
/** Frange de cils : une bande courbe et transparente, sur laquelle les cils sont dessinés. */
const LASH = { width: 1024, upper: 200, lower: 120 };
const hairs = { points: [], faces: [] };
for (const { grid, upper } of lashes) {
  const [columns, rows] = [28, 6];
  const reach = [0];
  for (let k = 1; k < grid.length; k++)
    reach.push(reach[k - 1] + Math.hypot(...sub(place[grid[k][0]], place[grid[k - 1][0]])));
  const eye = place[grid[0][0]][0] > 0 ? leftEye.center : rightEye.center;
  const sign = Math.sign(eye[0]);
  let line = Array.from({ length: columns + 1 }, (_, i) => {
    const along = lerp(0.02, 0.98, i / columns) * reach.at(-1);
    const k = Math.min(
      reach.findLastIndex((x) => x <= along),
      grid.length - 2,
    );
    const t = (along - reach[k]) / (reach[k + 1] - reach[k]);
    const rim = mix(place[grid[k][0]], place[grid[k + 1][0]], t);
    return {
      root: upper ? lidEdge(rim, -0.002) : rim,
      move: mix(blinkOf(grid[k][0]), blinkOf(grid[k + 1][0]), t),
    };
  });
  for (let pass = 0; pass < 3; pass++)
    line = line.map(({ root, move }, i) => ({
      root: mix(root, mix((line[i - 1] ?? line[i]).root, (line[i + 1] ?? line[i]).root, 0.5), 0.5),
      move,
    }));
  if ((line[0].root[0] - line.at(-1).root[0]) * sign > 0) line.reverse(); // Du nez vers la tempe.
  const start = hairs.points.length;
  line.forEach(({ root, move }, i) => {
    const outer = clamp((sign * (root[0] - eye[0])) / 0.2, -1, 1);
    const away = unit([(root[0] - eye[0]) * 0.7, 0, 1]);
    const length = upper ? lerp(0.075, 0.14, smooth(outer, -0.9, 0.8)) : 0.045;
    for (let r = 0; r < rows; r++) {
      const t = r / (rows - 1);
      const shape = (forward, lift) =>
        add(
          add([sign * outer * 0.3 * t * length, 0, 0], away, forward * length),
          [0, 1, 0],
          lift * length,
        );
      const open = upper
        ? shape(0.95 * t - 0.4 * t * t, -0.2 * t + 0.82 * t * t)
        : shape(0.55 * t, -0.62 * t);
      const closed = upper ? shape(0.8 * t, -0.55 * t + 0.18 * t * t) : open;
      hairs.points.push({
        p: add(root, open),
        b: add(move, sub(closed, open)),
        n: unit([away[0], 0.5, away[2]]),
        u: i / columns,
        v: (upper ? LASH.upper * t : -LASH.lower * t) / (LASH.upper + LASH.lower) + LASH.lower / (LASH.upper + LASH.lower),
      });
      if (i && r) {
        const k = start + i * rows + r;
        hairs.faces.push([k, k - 1, k - rows], [k - 1, k - rows - 1, k - rows]);
      }
    }
  });
}
const fringe = [];
for (const [count, height, down] of [
  [250, LASH.upper, 0],
  [80, LASH.lower, 1],
])
  for (let i = 0; i < count; i++) {
    const t = (i + (rnd() - 0.5) * 0.8) / count;
    const x = lerp(14, LASH.width - 30, t);
    // Les pointes se rejoignent par petites touffes, et s'ouvrent vers la tempe.
    const tuft = (Math.floor(t * 21) + 0.5) / 21;
    const fan = lerp(-26, 46, t) * (down ? 0.5 : 1);
    const tip = lerp(x, lerp(14, LASH.width - 30, tuft), 0.42) + fan + (rnd() - 0.5) * 18;
    const length = height * (0.45 + rnd() * 0.5) * lerp(0.7, 1, smooth(t, 0, 0.25));
    const path = [0, 1, 2, 3, 4].map((k) => {
      const s = k / 4;
      return [lerp(x, tip, s ** 1.4), LASH.upper + (down ? 1 : -1) * length * s];
    });
    fringe.push(stroke(path, down ? 4 : 6, [24, 17, 15], down ? 0.7 : 0.9));
  }

const webp = (data, size, quality) =>
  sharp(data, { raw: { width: size, height: size, channels: 3 } }).webp({ quality });
const images = await Promise.all(
  [
    webp(albedo, SIZE, 84),
    webp(surface, SIZE, 74).resize(SIZE / 2),
    webp(eyeMap, EYE, 88),
    drawing(LASH.width, LASH.upper + LASH.lower, fringe).webp({ quality: 80 }),
  ].map((image) => image.toBuffer()),
);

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
      alphaMode: "BLEND",
      pbrMetallicRoughness: { baseColorTexture: { index: 3 }, metallicFactor: 0 },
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
  // La lumière rebondit d'une joue à l'autre, et la photo contient déjà une part de ces ombres.
  [open ** 0.42, open ** 0.6, open ** 0.66].forEach(
    (x, k) => (shade[i * 4 + k] = lerp(0.12, 1, x) * 255),
  );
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
    TEXCOORD_0: texcoord(hairs.points),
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
writeFileSync(output, Buffer.concat([header, text, binary, ...chunks]));

console.log({
  points: points.length,
  triangles: (quads.length + cape.quads.length) * 2 + hairs.faces.length + eyeball.faces.length * 2,
  images: images.map((i) => `${Math.round(i.length / 1024)} Ko`),
  total: `${Math.round((28 + text.length + size) / 1024)} Ko`,
});
