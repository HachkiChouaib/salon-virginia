import type { Mesh, MeshPhysicalMaterial } from "three";
import { emboss, grain } from "./relief";

/**
 * Produits posés sur le visage : mousse, touches de crème, masque à l'argile.
 * Les zones sont décrites en coordonnées du mannequin, mesurées sur le modèle.
 */
const products = /* glsl */ `
  uniform mat4 uPlace;
  uniform float uFoam;
  uniform float uCream;
  uniform float uMask;

  float oval(vec2 p, vec2 center, vec2 radii) { return length((p - center) / radii); }

  float foamOn(vec3 p) {
    if (uFoam < 0.01 || p.z < 0.1) return 0.0;
    vec2 q = vec2(abs(p.x), p.y);
    float d = min(oval(q, vec2(0.44, -0.44), vec2(0.27, 0.27)), oval(q, vec2(0.0, 0.43), vec2(0.4, 0.17)));
    d = min(d, oval(q, vec2(0.0, -1.0), vec2(0.27, 0.12)));
    d += (grain(p * 9.0) - 0.5) * 0.55 + (grain(p * 23.0) - 0.5) * 0.22;
    return smoothstep(1.02, 0.62, d + (1.0 - uFoam) * 1.3);
  }

  float dab(vec2 p, vec2 center, float size) {
    float d = length(p - center) / (size * uCream);
    return sqrt(max(1.0 - d * d, 0.0));
  }
  float creamOn(vec3 p) {
    if (uCream < 0.01 || p.z < 0.1) return 0.0;
    vec2 q = vec2(abs(p.x), p.y) + (vec2(grain(p * 9.0), grain(p * 9.0 + 7.0)) - 0.5) * 0.022;
    float c = max(dab(q, vec2(0.0, 0.46), 0.06), dab(q, vec2(0.22, 0.41), 0.055));
    c = max(c, max(dab(q, vec2(0.46, -0.31), 0.068), dab(q, vec2(0.35, -0.47), 0.056)));
    c = max(c, max(dab(q, vec2(0.52, -0.52), 0.05), dab(q, vec2(0.0, -1.0), 0.056)));
    return max(c, dab(q, vec2(0.0, -0.17), 0.04));
  }

  float maskOn(vec3 p) {
    if (uMask < 0.01 || p.z < 0.1) return 0.0;
    vec2 q = vec2(abs(p.x), p.y);
    float rough = (grain(p * vec3(14.0, 7.0, 14.0)) - 0.5) * 0.09 + (grain(p * 34.0) - 0.5) * 0.035;
    // Le masque évite les yeux, les sourcils, les lèvres et les narines.
    float eyes = oval(q, vec2(0.33, 0.045), vec2(0.285, 0.235));
    float lips = oval(q, vec2(0.0, -0.69), vec2(0.31, 0.17));
    float nostrils = length(p - vec3(sign(p.x) * 0.065, -0.475, 0.94)) / 0.075;
    float edge = oval(q, vec2(0.0, -0.2), vec2(0.72, 0.86));
    float on = smoothstep(1.0, 1.05, min(eyes, min(lips, nostrils)) + rough) * smoothstep(1.0, 0.96, edge + rough);
    // Le pinceau descend du front au menton.
    float down = (0.72 - p.y) / 1.95 + (grain(vec3(p.x * 9.0, 1.0, 1.0)) - 0.5) * 0.16;
    return on * smoothstep(down, down + 0.03, uMask * 1.25);
  }

  float thickness(vec3 p) {
    float foam = foamOn(p);
    float height = sqrt(foam) * (0.03 + 0.03 * grain(p * 8.0));
    height += creamOn(p) * 0.03;
    float mask = maskOn(p);
    if (mask > 0.0) height += mask * (0.008 + 0.006 * grain(vec3(p.x * 9.0 + p.y * 5.0, p.y * 46.0 - abs(p.x) * 22.0, p.z * 9.0)));
    return height;
  }`;

const cover = /* glsl */ `
  #include <color_fragment>
  float foam = foamOn(vFace);
  float cream = smoothstep(0.0, 0.35, creamOn(vFace));
  float clay = maskOn(vFace);
  float bubbles = grain(vFace * 95.0) * 0.6 + grain(vFace * 190.0) * 0.4;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.88, 0.89) * mix(0.84, 1.05, bubbles), smoothstep(0.02, 0.55, foam) * 0.95);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.86, 0.8), cream);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.4, 0.27) * mix(0.86, 1.12, grain(vFace * 26.0)), clay * 0.95);
  float product = max(max(smoothstep(0.02, 0.4, foam), cream), clay);`;

const relief = /* glsl */ `
  #include <normal_fragment_maps>
  // Une seule lecture du relief, comparée aux pixels voisins : trois fois moins de calculs.
  float raised = thickness(vFace) + foam * bubbles * 0.005;
  vec2 slope = vec2(dFdx(raised), dFdy(raised));
  // Sous le produit, les pores de la peau ne se voient plus.
  normal = normalize(mix(normal, emboss(nonPerturbedNormal, slope), product));`;

const finish = /* glsl */ `
  #include <lights_physical_fragment>
  material.roughness = mix(mix(material.roughness, material.roughness * 0.86, uDew), 0.72, product);
  material.clearcoat = mix(mix(material.clearcoat, 0.3, uDew), cream * 0.5 + clay * 0.12, product);
  material.clearcoatRoughness = mix(mix(material.clearcoatRoughness, 0.26, uDew), 0.35, product);`;

export function createCare(skin: Mesh) {
  const material = skin.material as MeshPhysicalMaterial;
  const uniforms = {
    uPlace: { value: skin.matrix },
    uFoam: { value: 0 },
    uCream: { value: 0 },
    uDew: { value: 0 },
    uMask: { value: 0 },
  };
  const skinShader = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    skinShader.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", `varying vec3 vFace;\n${grain}${products}\nvoid main() {`)
      .replace(
        "#include <project_vertex>",
        /* glsl */ `
        vFace = (uPlace * vec4(position, 1.0)).xyz;
        // La mousse, la crème et l'argile ont une vraie épaisseur.
        transformed += normalize(objectNormal) * thickness(vFace) / length(uPlace[0].xyz);
        #include <project_vertex>`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        `uniform float uDew;\nvarying vec3 vFace;\n${grain}${products}${emboss}\nvoid main() {`,
      )
      .replace("#include <color_fragment>", cover)
      .replace("#include <normal_fragment_maps>", relief)
      .replace("#include <lights_physical_fragment>", finish);
  };
  material.customProgramCacheKey = () => "care";

  /** Quantité de chaque produit, de 0 à 1 ; `dew` est l'éclat de la peau hydratée. */
  return (amounts: { foam: number; cream: number; dew: number; mask: number }) => {
    uniforms.uFoam.value = amounts.foam;
    uniforms.uCream.value = amounts.cream;
    uniforms.uDew.value = amounts.dew;
    uniforms.uMask.value = amounts.mask;
  };
}
