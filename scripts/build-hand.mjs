/**
 * Fabrique public/hand.glb : main et avant-bras de MakeHuman (CC0), posés avec leur squelette,
 * peau colorée point par point d'après la photo de peau, et cinq ongles séparés, prêts à vernir.
 *
 *   node scripts/build-hand.mjs <dossier MakeHuman> [fichier .glb à écrire]
 *
 * Mêmes fichiers que build-mannequin.mjs, plus rigs/default.mhskel et rigs/default_weights.mhw.
 */
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { add, bell, clamp, cross, dot, lerp, mix, noise, smooth, sub, unit } from "./outils.mjs";

const source = process.argv[2];
if (!source) throw new Error("Indiquez le dossier des fichiers MakeHuman.");
const output = process.argv[3] ?? "public/hand.glb";

/** Main fine et longue, avant-bras mince. */
const SHAPE = {
  "caucasian-female-young": 0.8,
  "african-female-young": 0.2,
  "l-hand-fingers-diameter-decr": 0.55,
  "l-hand-fingers-length-incr": 0.25,
  "l-lowerarm-scale-horiz-decr": 0.35,
  "l-lowerarm-scale-depth-decr": 0.35,
};
const SCALE = 1.42;
const RAD = Math.PI / 180;
/** Pose : ouverture de chaque doigt en degrés (+ vers le pouce), puis pliure de ses trois os. */
const POSE = {
  2: { spread: 6, bend: [2, 9, 13] },
  3: { spread: 1, bend: [7, 21, 24] },
  4: { spread: -4, bend: [12, 28, 32] },
  5: { spread: -12, bend: [5, 20, 25] },
};

// ---------------------------------------------------------------- lecture du corps et du squelette

const verts = [];
const uvs = [];
const body = [];
let group = "";
for (const line of readFileSync(`${source}/base.obj`, "utf8").split("\n")) {
  const [kind, ...rest] = line.trim().split(/\s+/);
  if (kind === "v") verts.push(rest.map(Number));
  else if (kind === "vt") uvs.push(rest.map(Number));
  else if (kind === "g") group = rest[0];
  else if (kind === "f" && group === "body")
    body.push(rest.map((c) => c.split("/").map((n) => n - 1)));
}
for (const [name, weight] of Object.entries(SHAPE))
  for (const line of readFileSync(`${source}/${name}.target`, "utf8").split("\n")) {
    if (!line.trim() || line[0] === "#") continue;
    const [i, ...d] = line.trim().split(/\s+/).map(Number);
    verts[i] = add(verts[i], d, weight);
  }
const { bones, joints } = JSON.parse(readFileSync(`${source}/default.mhskel`, "utf8"));
const { weights } = JSON.parse(readFileSync(`${source}/default_weights.mhw`, "utf8"));
const joint = (name) =>
  joints[name].reduce((s, i) => add(s, verts[i], 1 / joints[name].length), [0, 0, 0]);
const bone = (name) => ({
  head: joint(bones[`${name}.L`].head),
  tail: joint(bones[`${name}.L`].tail),
});

// Repère de la main : poignet à l'origine, doigts vers le haut (y), dos de la main vers nous (z).
const wrist = bone("wrist").head;
const knuckle = (f) => bone(`finger${f}-1`).head;
const upward = unit(sub(knuckle(3), wrist));
const palmward = sub(bone("finger3-3").tail, knuckle(3));
let backward = unit(cross(sub(knuckle(2), knuckle(5)), upward));
if (dot(backward, palmward) > 0) backward = backward.map((x) => -x);
const sideward = cross(upward, backward);
const place = (p) =>
  [sideward, upward, backward].map((axis) => dot(sub(p, wrist), axis) * SCALE);
/** Le pouce doit être du côté x > 0 ou x < 0 ; les ouvertures de POSE suivent ce sens. */
const THUMB = Math.sign(place(knuckle(2))[0] - place(knuckle(5))[0]);

// ---------------------------------------------------------------- pose

const turn = (axis, angle) => (v) => {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return add(
    add(
      v.map((x) => x * c),
      cross(axis, v),
      s,
    ),
    axis,
    dot(axis, v) * (1 - c),
  );
};
const moves = new Map(); // os → déplacement d'un point
const fingers = [];
for (let f = 1; f <= 5; f++) {
  const chain = [1, 2, 3].map((k) => {
    const { head, tail } = bone(`finger${f}-${k}`);
    return { head: place(head), tail: place(tail) };
  });
  let at = chain[0].head;
  const posed = chain.map(({ head, tail }, k) => {
    const along = unit(sub(tail, head));
    let move;
    if (f === 1) {
      // Pouce : il s'écarte un peu et tourne pour montrer son ongle.
      const roll = turn(along, -THUMB * [10, 16, 20][k] * RAD);
      const open = turn([0, 0, 1], -THUMB * [2, -4, -10][k] * RAD);
      move = (v) => open(roll(v));
    } else {
      const { spread, bend } = POSE[f];
      const level = unit([along[0], along[1], 0]);
      const now = Math.asin(clamp(-along[2], -1, 1));
      const flex = turn(unit(cross(along, [0, 0, -1])), bend[k] * RAD - now);
      const heading = Math.atan2(level[0], level[1]) * THUMB;
      const fan = turn([0, 0, 1], -THUMB * (spread * RAD - heading));
      move = (v) => fan(flex(v));
    }
    const from = at;
    const apply = (p) => add(from, move(sub(p, head)));
    moves.set(`finger${f}-${k + 1}.L`, apply);
    at = apply(tail);
    return { head: from, tail: at, move };
  });
  fingers.push(posed);
}

const ARM = ["lowerarm01.L", "lowerarm02.L", "wrist.L", ...[1, 2, 3, 4].map((k) => `metacarpal${k}.L`)];
const binding = new Map();
for (const name of [...ARM, ...moves.keys()])
  for (const [v, w] of weights[name]) {
    if (!binding.has(v)) binding.set(v, []);
    binding.get(v).push([moves.get(name), w, name]);
  }
const posed = (v) => {
  const rest = place(verts[v]);
  const list = binding.get(v);
  const total = list.reduce((s, x) => s + x[1], 0);
  return list.reduce((s, [move, w]) => add(s, move ? move(rest) : rest, w / total), [0, 0, 0]);
};

// ---------------------------------------------------------------- surface

const photo = await sharp(`${source}/tex/young_lightskinned_female_diffuse2.png`)
  .removeAlpha()
  .blur(2.2)
  .raw()
  .toBuffer({ resolveWithObject: true });
function look([u, v]) {
  const { data, info } = photo;
  const [x, y] = [u * info.width - 0.5, (1 - v) * info.height - 0.5];
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const at = (a, b) => {
    const k = (clamp(b, 0, info.height - 1) * info.width + clamp(a, 0, info.width - 1)) * 3;
    return [data[k], data[k + 1], data[k + 2]];
  };
  return mix(mix(at(i, j), at(i + 1, j), x - i), mix(at(i, j + 1), at(i + 1, j + 1), x - i), y - j);
}

const index = new Map();
/** Chaque point porte sa position (3) et sa couleur (3). */
let points = [];
let quads = body
  .filter((f) => f.every(([v]) => binding.has(v) && place(verts[v])[1] > -3.3))
  .map((f) =>
    f.map(([v, t]) => {
      if (!index.has(v)) index.set(v, points.push([...posed(v), ...look(uvs[t])]) - 1);
      return index.get(v);
    }),
  );
const mean = (list) => list[0].map((_, k) => list.reduce((s, p) => s + p[k], 0) / list.length);
/** Lissage de Catmull-Clark : chaque face devient quatre faces, les angles s'arrondissent. */
function subdivide() {
  const count = points.length;
  const centers = quads.map((q) => points.push(mean(q.map((v) => points[v]))) - 1);
  const edges = new Map();
  const key = (a, b) => (a < b ? a * 1e6 + b : b * 1e6 + a);
  quads.forEach((q, f) =>
    q.forEach((a, k) => {
      const b = q[(k + 1) % 4];
      const e = edges.get(key(a, b)) ?? { a, b, faces: [] };
      e.faces.push(centers[f]);
      edges.set(key(a, b), e);
    }),
  );
  const near = Array.from({ length: count }, () => ({ faces: [], middles: [], rim: [] }));
  quads.forEach((q, f) => q.forEach((v) => near[v].faces.push(points[centers[f]])));
  for (const e of edges.values()) {
    const ends = [points[e.a], points[e.b]];
    const rim = e.faces.length === 1;
    const middle = mean(ends);
    e.id = points.push(rim ? middle : mean([...ends, ...e.faces.map((f) => points[f])])) - 1;
    for (const v of [e.a, e.b]) near[v][rim ? "rim" : "middles"].push(middle);
  }
  const moved = near.map(({ faces, middles, rim }, v) => {
    if (rim.length) return mean([mean(rim), points[v]]);
    const [f, m, n] = [mean(faces), mean(middles), faces.length];
    return points[v].map((x, k) => (f[k] + 2 * m[k] + (n - 3) * x) / n);
  });
  moved.forEach((p, v) => (points[v] = p));
  quads = quads.flatMap((q, f) =>
    q.map((v, k) => [
      v,
      edges.get(key(v, q[(k + 1) % 4])).id,
      centers[f],
      edges.get(key(q[(k + 3) % 4], v)).id,
    ]),
  );
}
const normalsOf = (points, faces) => {
  const list = points.map(() => [0, 0, 0]);
  for (const f of faces) {
    const [a, b] = [sub(points[f[2]], points[f[0]]), sub(points[f[3] ?? f[0]], points[f[1]])];
    const n = f.length === 4 ? cross(a, b) : cross(sub(points[f[1]], points[f[0]]), a);
    for (const v of f) list[v] = add(list[v], n);
  }
  return list.map(unit);
};

/** Première rencontre d'un rayon avec la main : [distance, couleur ignorée]. */
function castRay(o, d, far) {
  let best = far;
  for (const q of quads)
    for (const [i, j, k] of [
      [0, 1, 2],
      [0, 2, 3],
    ]) {
      const [a, b, c] = [points[q[i]], points[q[j]], points[q[k]]];
      const [e1, e2] = [sub(b, a), sub(c, a)];
      const h = cross(d, e2);
      const det = dot(e1, h);
      if (Math.abs(det) < 1e-12) continue;
      const s = sub(o, a);
      const u = dot(s, h) / det;
      if (u < 0 || u > 1) continue;
      const w = cross(s, e1);
      const v = dot(d, w) / det;
      const t = dot(e2, w) / det;
      if (v >= 0 && u + v <= 1 && t > 1e-4 && t < best) best = t;
    }
  return best;
}
subdivide();

// ---------------------------------------------------------------- ongles

/** Largeur, longueur et place de la cuticule sur la dernière phalange, du pouce à l'auriculaire. */
const NAILS = [
  { width: 0.1, length: 0.36, from: 0.36 },
  { width: 0.077, length: 0.35, from: 0.4 },
  { width: 0.08, length: 0.365, from: 0.41 },
  { width: 0.076, length: 0.35, from: 0.4 },
  { width: 0.062, length: 0.29, from: 0.38 },
];
const [ROWS, COLUMNS] = [22, 14];
const nails = { points: [], uv: [], faces: [] };
const frames = [];
NAILS.forEach(({ width, length, from }, f) => {
  const [, middle, end] = fingers[f];
  const along = unit(sub(end.tail, end.head));
  // Dos du doigt : à l'opposé du sens dans lequel il se plie.
  const before = unit(sub(middle.tail, middle.head));
  const rest = f ? [0, 0, 1] : end.move(place(add(wrist, backward)));
  let up = f ? rest : sub(before, along.map((x) => x * dot(before, along)));
  up = unit(sub(up, along.map((x) => x * dot(up, along))));
  const across = cross(along, up);
  const start = add(end.head, sub(end.tail, end.head), from);
  /** Hauteur de la peau au-dessus de l'axe du doigt, à une distance donnée de la cuticule. */
  const skinAt = (y, x = 0) => {
    const o = add(add(add(start, along, y), across, x), up, 0.5);
    const hit = castRay(o, up.map((v) => -v), 0.9);
    return hit < 0.9 ? 0.5 - hit : undefined;
  };
  const low = skinAt(0.03) ?? 0.09;
  const high = skinAt(length * 0.42) ?? low;
  const slope = clamp((high - low) / (length * 0.42 - 0.03), -0.35, 0.1);
  const height = (y) => low + slope * y - 0.16 * Math.max(y - length * 0.5, 0) ** 2 * 6;
  const first = nails.points.length;
  for (const layer of [1, 0])
    for (let i = 0; i <= ROWS; i++)
      for (let j = 0; j <= COLUMNS; j++) {
        const [v, u] = [i / ROWS, (j / COLUMNS) * 2 - 1];
        const y = v * length;
        // Cuticule arrondie, bords parallèles, puis bout en amande.
        const root = Math.sqrt(clamp(1 - (1 - clamp(v / 0.2)) ** 2, 0.02, 1));
        const tip = Math.sqrt(clamp(1 - clamp((v - 0.56) / 0.445) ** 2.3));
        const half = width * Math.min(lerp(0.62, 1, root), 1) * lerp(0.12, 1, tip);
        // Le contour de la cuticule recule vers les côtés.
        const back = (1 - Math.sqrt(1 - u * u * 0.96)) * 0.06 * (1 - smooth(v, 0, 0.35));
        const curl = u * 1.02;
        const x = Math.sin(curl) * half * 1.17;
        const sink = (1 - Math.cos(curl)) * half * 1.15;
        const rim = Math.min(1 - Math.abs(u), v * 2.5, (1 - v) * 4);
        const thick = layer ? 0.013 * Math.sqrt(clamp(rim * 5)) : -0.012;
        const p = add(add(add(start, along, y + back), across, x), up, height(y) - sink + thick - 0.004);
        nails.points.push(p);
        nails.uv.push([f + (u + 1) / 2.02 + 0.005, v]);
        if (i === ROWS || j === COLUMNS) continue;
        const k = first + (layer ? 0 : (ROWS + 1) * (COLUMNS + 1)) + i * (COLUMNS + 1) + j;
        const face = [k, k + 1, k + COLUMNS + 2, k + COLUMNS + 1];
        nails.faces.push(layer ? face : face.reverse());
      }
  frames.push({
    start,
    along,
    across,
    height,
    length,
    cuticle: add(start, up, height(0) + 0.02),
    tip: add(add(start, along, length), up, height(length) + 0.02),
    up,
    width,
  });
});

// Une face tournée vers l'intérieur assombrirait l'ongle : on vérifie le sens de chaque ongle.
let nailNormals = normalsOf(nails.points, nails.faces);
const PER = (ROWS + 1) * (COLUMNS + 1) * 2;
frames.forEach(({ up }, f) => {
  const middle = nailNormals[f * PER + Math.floor(ROWS / 2) * (COLUMNS + 1) + COLUMNS / 2];
  if (dot(middle, up) < 0)
    for (let i = f * ROWS * COLUMNS * 2; i < (f + 1) * ROWS * COLUMNS * 2; i++) nails.faces[i].reverse();
});
nailNormals = normalsOf(nails.points, nails.faces);

// ---------------------------------------------------------------- ombres des creux et teintes

let normals = normalsOf(points, quads);
// Le sens des faces de MakeHuman est connu ; la pose ne le change pas, le repère peut-être.
const outward = points.reduce((s, p, i) => s + (p[2] > 0.1 ? normals[i][2] : 0), 0) > 0;
if (!outward) quads.forEach((q) => q.reverse());
normals = normalsOf(points, quads);

const RAYS = 28;
/** Grille simple : assez rapide pour quelques milliers de points. */
const solid = quads.map((q) => {
  const c = mean(q.map((v) => points[v])).slice(0, 3);
  return { c, r: Math.max(...q.map((v) => Math.hypot(...sub(points[v], c)))) };
});
const shade = points.map((p, i) => {
  const n = normals[i];
  const side = unit(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const up = cross(n, side);
  const near = solid.filter(({ c }) => Math.hypot(...sub(c, p)) < 0.62);
  let open = 0;
  for (let k = 0; k < RAYS; k++) {
    const r = Math.sqrt((k + 0.5) / RAYS);
    const a = k * 2.399963;
    const d = add(
      add(side.map((x) => x * r * Math.cos(a)), up, r * Math.sin(a)),
      n,
      Math.sqrt(1 - r * r),
    );
    let free = 1;
    for (const { c, r: size } of near) {
      const v = sub(c, p);
      const t = dot(v, d);
      if (t < 0.03 || t / 0.6 > free) continue;
      if (Math.hypot(...sub(v, d.map((x) => x * t))) < size * 0.8) free = Math.min(free, t / 0.6);
    }
    open += free / RAYS;
  }
  return open;
});
// Tendons : une crête douce du poignet à la base de chaque doigt, et l'os qui affleure au bout.
points = points.map((p, i) => {
  let raise = 0;
  for (const [{ head }] of fingers.slice(1)) {
    const t = clamp(p[1] / head[1], 0.12, 1);
    const beside = Math.hypot(p[0] - head[0] * lerp(0.35, 1, t), p[1] - head[1] * t);
    raise += bell(beside, 0.05) * 0.016 * smooth(t, 0.2, 0.7);
    raise += bell(Math.hypot(p[0] - head[0], p[1] - head[1] - 0.02), 0.1) * 0.022;
  }
  return [...add(p, normals[i], raise * smooth(normals[i][2], 0.35, 0.85)), ...p.slice(3), shade[i]];
});
subdivide();
// Sous chaque ongle, la peau s'aplatit ; autour, elle forme un léger bourrelet.
points = points.map((p) => {
  let q = p.slice(0, 3);
  for (const { start, along, across, up, height, length, width } of frames) {
    const v = sub(q, start);
    const [y, x, z] = [dot(v, along), dot(v, across), dot(v, up)];
    if (z < 0 || Math.abs(x) > width * 1.7 || y < -0.09 || y > length * 1.1) continue;
    const plate = height(Math.max(y, 0)) - (1 - Math.cos(clamp(x / width, -1, 1) * 1.02)) * width * 1.15;
    const inside = smooth(width * 1.06 - Math.abs(x), -0.004, 0.012) * smooth(y, -0.004, 0.018);
    const fold = bell(Math.abs(x) - width * 1.2, width * 0.22) * smooth(y, 0, 0.06) * (1 - smooth(y, length * 0.45, length * 0.7));
    const cuticle = bell(y + 0.022, 0.018) * (1 - smooth(Math.abs(x), width * 0.8, width * 1.3));
    const wanted = lerp(z + (fold + cuticle) * 0.012, Math.min(z, plate - 0.02), inside);
    q = add(q, up, wanted - z);
  }
  return [...q, ...p.slice(3)];
});
normals = normalsOf(points, quads);

/** Repère le long du doigt le plus proche : avancement, et distance à ses plis. */
const segments = fingers.flatMap((chain, f) => chain.map((b, k) => ({ ...b, f, k })));
const detail = points.map(([x, y, z], i) => {
  let best = { d: 9 };
  for (const { head, tail, f, k } of segments) {
    const axis = sub(tail, head);
    const long = Math.hypot(...axis);
    const t = clamp(dot(sub([x, y, z], head), axis) / long ** 2, k ? -0.5 : 0, 1.3);
    const d = Math.hypot(...sub([x, y, z], add(head, axis, t)));
    if (d < best.d) best = { d, f, k, along: t * long, long };
  }
  const { f, k, along, long, d } = best;
  if (d > 0.3) return { crease: 0, along: 0, tip: 0, joint: 0 };
  // Plis au dos des deux articulations de chaque doigt.
  const near = Math.min(k ? Math.abs(along) : 9, k < 2 ? Math.abs(long - along) : 9);
  const back = smooth(dot(normals[i], f ? [0, 0, 1] : frames[0].up), 0.1, 0.7);
  return {
    crease: bell(near, 0.075) * back,
    along: k && Math.abs(along) < Math.abs(long - along) ? along : along - long,
    joint: bell(near, 0.12),
    tip: k === 2 ? smooth(along / long, 0.35, 1.05) : 0,
  };
});
const colors = points.map(([x, y, z, r, g, b, open], i) => {
  const { joint, tip } = detail[i];
  const n = normals[i];
  let c = [r * 0.86, g * 0.845, b * 0.83];
  c = mix(c, [196, 142, 118], 0.45); // La photo de la main est inégale : on la calme.
  c = mix(c, [196, 118, 102], joint * 0.26 * smooth(n[2], -0.2, 0.6));
  c = mix(c, [208, 126, 112], tip * 0.42);
  const patch = noise([x, y, z], 5) - 0.5;
  c = mix(c, patch > 0 ? [190, 116, 100] : [214, 176, 148], Math.abs(patch) * 0.3);
  // Veines à peine visibles au dos de la main.
  const vein =
    bell(Math.abs(noise([x * 1.5 + 3, y * 0.75, 1], 2.1) - 0.5), 0.028) *
    smooth(n[2], 0.3, 0.8) *
    smooth(y, -1.4, -0.4) *
    (1 - smooth(y, 0.75, 1.15));
  c = mix(c, [138, 122, 118], vein * 0.16);
  const light = smooth(open, 0.02, 0.8);
  return c.map((v, k) => clamp(v / 255) ** 2.2 * lerp(0.2, 1, light ** [0.5, 0.75, 0.82][k]));
});

// ---------------------------------------------------------------- écriture du fichier .glb

const RANGE = 4; // Les positions tiennent sur 16 bits entre -4 et 4.
const round = (p) => p.map((x) => Number(x.toFixed(4)));
const json = {
  asset: { version: "2.0", generator: "scripts/build-hand.mjs, MakeHuman CC0" },
  extensionsUsed: ["KHR_mesh_quantization"],
  extensionsRequired: ["KHR_mesh_quantization"],
  scene: 0,
  scenes: [{ nodes: [0, 1] }],
  nodes: [
    { name: "hand", mesh: 0, scale: [RANGE, RANGE, RANGE] },
    {
      name: "nails",
      mesh: 1,
      scale: [RANGE, RANGE, RANGE],
      // Place de chaque ongle, pour la lime et le pinceau.
      extras: {
        nails: frames.map((n) => ({
          cuticle: round(n.cuticle),
          tip: round(n.tip),
          up: round(n.up),
          width: n.width,
        })),
      },
    },
  ],
  meshes: [],
  accessors: [],
  bufferViews: [],
  buffers: [{ byteLength: 0 }],
};
const chunks = [];
let size = 0;
function accessor(data, type, componentType, count, extra = {}, viewExtra = {}) {
  const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  const padding = Buffer.alloc((4 - (bytes.length % 4)) % 4);
  json.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: bytes.length, ...viewExtra });
  chunks.push(bytes, padding);
  size += bytes.length + padding.length;
  return (
    json.accessors.push({
      bufferView: json.bufferViews.length - 1,
      type,
      componentType,
      count,
      ...extra,
    }) - 1
  );
}
/** Trois nombres entre -1 et 1 par point, rangés sur quatre pour l'alignement. */
const packed = (list, Type, componentType, max, extra) => {
  const data = new Type(list.length * 4);
  list.forEach((v, i) => {
    for (let k = 0; k < 3; k++) data[i * 4 + k] = Math.round(clamp(v[k], -1, 1) * max);
  });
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
  const scaled = list.map((p) => p.slice(0, 3).map((x) => x / RANGE));
  const fold = (f) =>
    [0, 1, 2].map((k) => Math.round(scaled.reduce((m, p) => f(m, p[k]), scaled[0][k]) * 32767));
  return packed(scaled, Int16Array, 5122, 32767, { min: fold(Math.min), max: fold(Math.max) });
};
const pairs = (list) =>
  accessor(new Float32Array(list.flat()), "VEC2", 5126, list.length, {}, { target: 34962 });
const mesh = (name, attributes, faces) => {
  const flat = new Uint16Array(faces.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]));
  const indices = accessor(flat, "SCALAR", 5123, flat.length, {}, { target: 34963 });
  json.meshes.push({ name, primitives: [{ attributes, indices }] });
};
const paint = new Uint8Array(points.length * 4).fill(255);
colors.forEach((c, i) => c.forEach((x, k) => (paint[i * 4 + k] = clamp(x) * 255)));
mesh(
  "hand",
  {
    POSITION: positions(points),
    NORMAL: packed(normals, Int8Array, 5120, 127),
    // Avancement le long du doigt et force des plis de peau.
    TEXCOORD_0: pairs(detail.map((d) => [d.along, d.crease])),
    COLOR_0: accessor(paint, "VEC4", 5121, points.length, { normalized: true }, { target: 34962 }),
  },
  quads,
);
mesh(
  "nails",
  {
    POSITION: positions(nails.points),
    NORMAL: packed(nailNormals, Int8Array, 5120, 127),
    // Numéro du doigt + place en largeur, puis place en longueur.
    TEXCOORD_0: pairs(nails.uv),
  },
  nails.faces,
);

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
  points: points.length + nails.points.length,
  triangles: (quads.length + nails.faces.length) * 2,
  total: `${Math.round((28 + text.length + size) / 1024)} Ko`,
});
