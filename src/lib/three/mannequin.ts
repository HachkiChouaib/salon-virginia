import {
  type Camera,
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  type Matrix4,
  type Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  type MeshStandardMaterial,
  RepeatWrapping,
  ShaderChunk,
  Vector3,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

/** Relief des pores, répété sur toute la peau : la texture du visage est trop large pour eux. */
function poreTexture() {
  const [size, cells] = [256, 26];
  const dots = Array.from({ length: cells * cells }, () => [Math.random(), Math.random()]);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const [u, v] = [(x / size) * cells, (y / size) * cells];
      let nearest = 1;
      for (let j = -1; j < 2; j++)
        for (let i = -1; i < 2; i++) {
          const [cx, cy] = [Math.floor(u) + i, Math.floor(v) + j];
          const dot = dots[((cy + cells) % cells) * cells + ((cx + cells) % cells)];
          nearest = Math.min(nearest, Math.hypot(cx + dot[0] - u, cy + dot[1] - v));
        }
      data[(y * size + x) * 4] = 255 * MathUtils.smoothstep(nearest, 0, 0.55);
    }
  const texture = new DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/**
 * La lumière traverse un peu la peau : la limite entre ombre et lumière est douce et rosée.
 * Un fin duvet éclaire les contours. Approche inspirée de Humanoit (Avetis Zakharyan, licence MIT).
 */
export const softLight = /* glsl */ `
  #include <lights_physical_pars_fragment>
  void RE_Direct_Skin(const in IncidentLight light, const in vec3 position, const in vec3 normal, const in vec3 viewDir, const in vec3 clearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflected) {
    vec3 before = reflected.directDiffuse;
    RE_Direct_Physical(light, position, normal, viewDir, clearcoatNormal, material, reflected);
    vec3 wrap = vec3(0.28, 0.11, 0.07);
    float facing = dot(normal, light.direction);
    vec3 soft = clamp((facing + wrap) / (1.0 + wrap), 0.0, 1.0);
    reflected.directDiffuse = before + soft * light.color * BRDF_Lambert(material.diffuseColor);
    float fuzz = pow(1.0 - saturate(dot(normal, viewDir)), 3.0) * (0.14 + 0.86 * max(facing, 0.0));
    reflected.directSpecular += light.color * fuzz * 0.035;
  }
  #undef RE_Direct
  #define RE_Direct RE_Direct_Skin`;

const poreHeight = /* glsl */ `uniform float bumpScale;
  uniform sampler2D uPores;
  vec4 skinHeight(vec2 at) {
    return texture2D(bumpMap, at) + (texture2D(uPores, at * vec2(5.5, 9.0)) - 1.0) * 0.075;
  }`;

function skinMaterial({ map, roughnessMap }: MeshStandardMaterial) {
  const uPores = { value: poreTexture() };
  const material = new MeshPhysicalMaterial({
    map,
    roughnessMap,
    bumpMap: roughnessMap, // Le relief est rangé dans le canal rouge de la même image.
    bumpScale: 1.5,
    vertexColors: true,
    // Film de sébum : un second reflet, plus net et très léger.
    clearcoat: 0.16,
    clearcoatRoughness: 0.36,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uPores = uPores;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <lights_physical_pars_fragment>", softLight)
      .replace(
        "#include <bumpmap_pars_fragment>",
        ShaderChunk.bumpmap_pars_fragment
          .replaceAll("texture2D( bumpMap,", "skinHeight(")
          .replace("uniform float bumpScale;", poreHeight),
      );
  };
  return material;
}

/** Œil humide : ombre des paupières et reflet de fenêtre restent en place quand l'œil tourne. */
function eyeMaterial(map: MeshStandardMaterial["map"], socket: Matrix4) {
  const material = new MeshPhysicalMaterial({
    map,
    roughness: 0.4,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    envMapIntensity: 0.1,
    // Seul le film humide (clearcoat) brille : la pupille reste noire.
    specularIntensity: 0.1,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSocket = { value: socket };
    shader.vertexShader =
      "uniform mat4 uSocket;\nvarying vec3 vSocket;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n  vSocket = normalize(mat3(uSocket) * position);",
      );
    shader.fragmentShader =
      "varying vec3 vSocket;\n" +
      shader.fragmentShader
        .replace(
          "#include <color_fragment>",
          /* glsl */ `#include <color_fragment>
          float lids = smoothstep(0.34, 0.02, vSocket.y + 0.35 * vSocket.x * vSocket.x);
          float sides = 1.0 - 0.55 * smoothstep(0.5, 0.95, abs(vSocket.x));
          diffuseColor.rgb *= mix(vec3(0.3, 0.24, 0.23), vec3(1.0), lids) * mix(vec3(0.8, 0.62, 0.58), vec3(1.0), sides);`,
        )
        .replace(
          "#include <opaque_fragment>",
          /* glsl */ `
          vec3 mirror = reflect(-normalize(vViewPosition), normalize(vNormal));
          float lamp = smoothstep(1.0, 0.55, length((mirror.xy - vec2(-0.3, 0.38)) / vec2(0.12, 0.15)));
          float bounce = smoothstep(1.0, 0.0, length((mirror.xy - vec2(0.18, -0.5)) / vec2(0.34, 0.16)));
          outgoingLight += vec3(1.0, 0.98, 0.96) * (lamp * 0.9 + bounce * 0.05) * step(0.0, mirror.z);
          #include <opaque_fragment>`,
        );
  };
  return material;
}

const ahead = new Vector3();
const at = new Vector3();
const toCamera = new Vector3();

let file: ReturnType<GLTFLoader["loadAsync"]> | undefined;

/**
 * Tête réaliste et cape de coiffeur. Fichier fabriqué par scripts/build-mannequin.mjs.
 * Chaque scène reçoit sa copie ; formes et images restent partagées.
 */
export async function loadMannequin() {
  file ??= new GLTFLoader().loadAsync("/mannequin.glb");
  const scene = (await file).scene.clone();
  const part = (name: string) => scene.getObjectByName(name) as Mesh;

  const skin = part("skin");
  skin.material = skinMaterial(skin.material as MeshStandardMaterial);
  const hairs = part("hairs");
  // Cils dessinés sur une bande transparente, sans reflet : ils restent sombres et doux.
  hairs.material = new MeshBasicMaterial({
    map: (hairs.material as MeshStandardMaterial).map,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  });

  const cape = part("cape");
  cape.material = new MeshPhysicalMaterial({
    vertexColors: true,
    side: (cape.material as MeshStandardMaterial).side,
    roughness: 0.46,
    sheen: 0.35,
    sheenColor: "#f3d3ca",
    sheenRoughness: 0.45,
  });
  for (const mesh of [skin, cape]) mesh.castShadow = mesh.receiveShadow = true;

  const eyes = [part("eye0"), part("eye1")];
  const { map } = eyes[0].material as MeshStandardMaterial;
  for (const eye of eyes) {
    eye.material = eyeMaterial(map, eye.matrix);
    eye.receiveShadow = true;
  }

  return {
    scene,
    skin,
    cape,
    /** Paupières : 0 ouvertes, 1 fermées. */
    blink(amount: number) {
      for (const mesh of [skin, hairs]) mesh.morphTargetInfluences![0] = amount;
    },
    /** Le regard va vers la caméra sans jamais tourner plus qu'un œil ne le peut. */
    look(camera: Camera) {
      scene.getWorldDirection(ahead);
      for (const eye of eyes) {
        eye.getWorldPosition(at);
        toCamera.copy(camera.position).sub(at).normalize();
        const reach = MathUtils.clamp((ahead.dot(toCamera) - 0.4) / 0.45, 0, 1) * 0.68;
        eye.lookAt(at.add(toCamera.sub(ahead).multiplyScalar(reach).add(ahead)));
      }
    },
  };
}
