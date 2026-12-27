import { Color, type Mesh, MeshPhysicalMaterial, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { softLight } from "./mannequin";
import { emboss, grain } from "./relief";

/** Place d'un ongle dans le repère de la main. */
export type Nail = { cuticle: Vector3; tip: Vector3; up: Vector3; width: number };

/** Peau de la main : couleur rangée dans les points, grain et plis des doigts calculés ici. */
function skinMaterial(scale: number) {
  const material = new MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.56,
    clearcoat: 0.12,
    clearcoatRoughness: 0.4,
  });
  material.defines = { ...material.defines, USE_UV: "" };
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "varying vec3 vPlace;\nvoid main() {")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>\n  vPlace = position * ${scale.toFixed(3)};`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <lights_physical_pars_fragment>", softLight)
      .replace(
        "void main() {",
        /* glsl */ `varying vec3 vPlace;
        ${grain}${emboss}
        // Losanges fins de la peau, puis plis en travers des articulations.
        float skinRelief(vec3 p, vec2 fold) {
          float fine = abs(grain(p * vec3(58.0, 34.0, 58.0)) - 0.5) + 0.6 * abs(grain(p * vec3(84.0, 70.0, 84.0) + 9.0) - 0.5);
          float line = sin(fold.x * 92.0 + grain(p * 13.0) * 5.0);
          float folds = 1.0 - pow(1.0 - abs(line), 3.0);
          return fine * 0.0036 + folds * fold.y * 0.0045;
        }
        void main() {`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        float line = sin(vUv.x * 92.0 + grain(vPlace * 13.0) * 5.0);
        diffuseColor.rgb *= 1.0 - vUv.y * pow(1.0 - abs(line), 3.0) * vec3(0.1, 0.17, 0.18);
        diffuseColor.rgb *= mix(vec3(0.93, 0.9, 0.9), vec3(1.05), grain(vPlace * 21.0));`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        /* glsl */ `#include <normal_fragment_maps>
        float here = skinRelief(vPlace, vUv);
        normal = emboss(normal, vec2(
          skinRelief(vPlace + dFdx(vPlace), vUv + dFdx(vUv)), skinRelief(vPlace + dFdy(vPlace), vUv + dFdy(vUv))) - here);`,
      );
  };
  return material;
}

/** Ongle nu, puis vernis passé de la cuticule vers le bout. */
function nailMaterial() {
  const uniforms = {
    uCoat: { value: [0, 0, 0, 0, 0] },
    uPolish: { value: new Color() },
    uGloss: { value: 0 },
  };
  const material = new MeshPhysicalMaterial({
    roughness: 0.4,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
  });
  material.defines = { ...material.defines, USE_UV: "" };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        /* glsl */ `uniform float uCoat[5];
        uniform vec3 uPolish;
        uniform float uGloss;
        ${grain}
        void main() {`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `
        int finger = int(floor(vUv.x));
        vec2 at = vec2(fract(vUv.x) * 2.0 - 1.0, vUv.y);
        float streak = grain(vec3(vUv.x * 60.0, at.y * 2.0, 1.0));
        // Ongle naturel : lunule pâle à la base, bord libre plus blanc.
        vec3 bare = mix(vec3(0.68, 0.36, 0.3), vec3(0.76, 0.45, 0.38), streak);
        bare = mix(bare, vec3(0.8, 0.56, 0.5), smoothstep(0.03, -0.03, length(at * vec2(0.17, 1.0)) - 0.15));
        bare = mix(bare, vec3(0.88, 0.78, 0.7), smoothstep(0.0, 0.035, at.y - 0.79 + 0.07 * at.x * at.x));
        // Le vernis avance en trois passages, d'abord au milieu, et laisse la cuticule libre.
        float front = uCoat[0];
        if (finger == 1) front = uCoat[1];
        if (finger == 2) front = uCoat[2];
        if (finger == 3) front = uCoat[3];
        if (finger == 4) front = uCoat[4];
        float reach = front * 1.5 - abs(at.x) * 0.35 + (streak - 0.5) * 0.05;
        float coat = smoothstep(0.0, 0.015, reach - at.y) * smoothstep(0.018, 0.034, at.y - 0.02 * at.x * at.x) * step(0.001, front);
        diffuseColor.rgb = mix(bare, uPolish, coat);`,
      )
      .replace(
        "#include <lights_physical_fragment>",
        /* glsl */ `#include <lights_physical_fragment>
        material.clearcoat = mix(0.28, mix(0.8, 1.0, uGloss), coat);
        material.clearcoatRoughness = mix(0.36, mix(0.12, 0.045, uGloss), coat);`,
      );
  };
  return { material, uniforms };
}

/** Main réaliste et ses cinq ongles. Fichier fabriqué par scripts/build-hand.mjs. */
export async function loadHand() {
  const { scene } = await new GLTFLoader().loadAsync("/hand.glb");
  const hand = scene.getObjectByName("hand") as Mesh;
  const plates = scene.getObjectByName("nails") as Mesh;
  hand.material = skinMaterial(hand.scale.x);
  const { material, uniforms } = nailMaterial();
  plates.material = material;
  for (const mesh of [hand, plates]) mesh.castShadow = mesh.receiveShadow = true;

  type Raw = { cuticle: number[]; tip: number[]; up: number[]; width: number };
  const nails: Nail[] = (plates.userData.nails as Raw[]).map(({ cuticle, tip, up, width }) => ({
    cuticle: new Vector3().fromArray(cuticle),
    tip: new Vector3().fromArray(tip),
    up: new Vector3().fromArray(up),
    width,
  }));
  return {
    scene,
    /** Du pouce à l'auriculaire. */
    nails,
    /** `coat` : part de chaque ongle déjà vernie ; `gloss` : du vernis classique au vernis permanent. */
    paint(coat: number[], color: Color, gloss: number) {
      uniforms.uCoat.value = coat;
      uniforms.uPolish.value.copy(color);
      uniforms.uGloss.value = gloss;
    },
  };
}
