import {
  BufferGeometry,
  CatmullRomCurve3,
  DoubleSide,
  Float32BufferAttribute,
  MathUtils,
  MeshPhysicalMaterial,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { emboss, grain } from "./relief";

const { clamp, lerp, smoothstep } = MathUtils;

/** Tissu éponge blanc : petites boucles en relief, sans brillance. `scale` : taille du modèle. */
export function createTerry(scale = 1, vertexColors = false) {
  const material = new MeshPhysicalMaterial({
    color: "#f4eeea",
    roughness: 1,
    sheen: 0.5,
    sheenColor: "#fff8f4",
    sheenRoughness: 0.7,
    side: DoubleSide,
    vertexColors,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "varying vec3 vCloth;\nvoid main() {")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>\n  vCloth = position * ${scale.toFixed(3)};`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        /* glsl */ `varying vec3 vCloth;
        ${grain}${emboss}
        float loops(vec3 p) { return grain(p * 88.0) * 0.6 + grain(p * 170.0) * 0.4; }
        void main() {`,
      )
      .replace(
        "#include <color_fragment>",
        "#include <color_fragment>\n  float loop = loops(vCloth);\n  diffuseColor.rgb *= mix(0.8, 1.08, loop);",
      )
      .replace(
        "#include <normal_fragment_maps>",
        /* glsl */ `#include <normal_fragment_maps>
        normal = emboss(normal, 0.007 * vec2(
          loops(vCloth + dFdx(vCloth)) - loop, loops(vCloth + dFdy(vCloth)) - loop));`,
      );
  };
  material.customProgramCacheKey = () => `terry${scale}${vertexColors}`;
  return material;
}

/** Pli de serviette : crête ronde, creux serré. */
const crease = (phase: number) => 1 - (1 - (Math.sin(phase) + 1) / 2) ** 1.8;

/** Surface en grille ; `shape` place un point et donne sa part de lumière (creux plus sombres). */
function sheet(rows: number, columns: number, shape: (v: number, u: number, p: Vector3) => number) {
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  const p = new Vector3();
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j <= columns; j++) {
      const light = shape(i / rows, (j % columns) / columns, p);
      position.push(p.x, p.y, p.z);
      color.push(light, light * 0.985, light * 0.97);
      if (i === rows || j === columns) continue;
      const k = i * (columns + 1) + j;
      index.push(k, k + 1, k + columns + 1, k + 1, k + columns + 2, k + columns + 1);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(color, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Serviette nouée autour des cheveux : elle suit le crâne, se croise au front et se rabat derrière. */
export function createTurban() {
  const wrap = sheet(90, 200, (v, u, p) => {
    const a = (u - 0.5) * Math.PI * 2; // 0 devant
    const front = (1 + Math.cos(a)) / 2;
    const rim = lerp(-0.62, 0.6, smoothstep(front, 0.42, 1));
    const from = Math.asin(clamp((rim - 0.13) / 0.95, -1, 1));
    const lift = lerp(from, Math.PI / 2, v);
    // Bord roulé, puis la serviette gonfle au-dessus des cheveux.
    const roll = Math.sqrt(clamp(v / 0.05, 0, 1));
    const fold = crease(v * 25 - front * 9 + Math.sin(a * 3) * 0.5 + Math.sin(a * 7 + v * 9) * 0.35);
    const thick =
      -0.03 + roll * 0.11 + 0.13 * Math.sin(Math.PI * Math.min(v * 0.9 + 0.05, 1)) ** 0.8;
    const push = thick + fold * 0.05 * roll * (1 - v ** 3);
    p.set(
      Math.sin(a) * Math.cos(lift) * (0.79 + push),
      0.13 + Math.sin(lift) * (0.95 + push),
      -0.08 + Math.cos(a) * Math.cos(lift) * (0.96 + push),
    );
    return lerp(0.52, 1, smoothstep(fold, 0, 0.5)) * lerp(0.6, 1, roll);
  });

  // Le bout de la serviette, tordu, part du front et passe par-dessus la tête.
  const path = new CatmullRomCurve3(
    [
      [0.0, 0.66, 0.8],
      [0.02, 0.86, 0.9],
      [0.05, 1.12, 0.78],
      [0.06, 1.3, 0.38],
      [0.04, 1.31, -0.12],
      [0.02, 1.12, -0.62],
      [0.0, 0.78, -0.96],
    ].map(([x, y, z]) => new Vector3(x, y, z)),
  );
  const side = new Vector3(1, 0, 0);
  const [at, along, up] = [new Vector3(), new Vector3(), new Vector3()];
  const twist = sheet(110, 56, (v, u, p) => {
    path.getPoint(v, at);
    path.getTangent(v, along);
    up.crossVectors(side, along).normalize();
    const a = u * Math.PI * 2;
    const fold = crease(a * 3 + v * 15);
    const size = 0.225 * Math.sin(Math.PI * clamp(v * 0.86 + 0.1, 0, 1)) ** 0.75 * (0.8 + 0.2 * fold);
    p.copy(at)
      .addScaledVector(side, Math.cos(a) * size * 1.15)
      .addScaledVector(up, Math.sin(a) * size);
    return lerp(0.5, 1, smoothstep(fold, 0, 0.5));
  });
  const turban = mergeGeometries([wrap, twist]);
  wrap.dispose();
  twist.dispose();
  return turban;
}
