import {
  Color,
  CustomBlending,
  DataTexture,
  DataUtils,
  DoubleSide,
  HalfFloatType,
  LinearFilter,
  MeshDepthMaterial,
  MeshStandardMaterial,
  OneFactor,
  RGBAFormat,
  Vector4,
  type WebGLProgramParametersWithUniforms,
} from "three";
import {
  type createHair,
  DOWN,
  GUIDES,
  hairStyles,
  LOCKS,
  SCALP,
  SEGMENTS,
  SPLIT,
  STRANDS,
} from "./hair";

const ROWS = GUIDES.front + GUIDES.back;
const STYLES = hairStyles.length;
const float = (x: number) => x.toFixed(5);

/** La carte graphique lit les guides comme une image et passe en douceur de l'un à l'autre. */
function guideTexture(guides: Float32Array) {
  const texture = new DataTexture(
    Uint16Array.from(guides, DataUtils.toHalfFloat),
    GUIDES.points,
    ROWS * 2 * STYLES,
    RGBAFormat,
    HalfFloatType,
  );
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Chaque cheveu suit son guide, rejoint sa mèche, boucle et s'arrête à sa propre longueur. */
const grow = /* glsl */ `
  attribute vec4 root; // place du cheveu, de sa mèche et de sa petite mèche (0 devant, 1 derrière), côté
  attribute vec4 trait; // départ sur le guide, couche (0 dessous, 1 dessus), hasard du cheveu, de la mèche
  uniform sampler2D uGuides;
  uniform float uWeights[${STYLES}];
  uniform vec4 uShape[${STYLES}]; // épaisseur, regroupement, rayon et tours des boucles
  uniform vec4 uCut[${STYLES}]; // dégradé, irrégularité, frisottis, part de reflets
  uniform vec3 uRoot[${STYLES}];
  uniform vec3 uMiddle[${STYLES}];
  uniform vec3 uTip[${STYLES}];
  uniform float uTime;
  uniform vec2 uSwing;
  uniform float uLoose;
  uniform float uWidth;
  uniform float uPixel;

  float chance(float seed, float k) { return fract(seed * k); }

  vec3 guide(int style, float band, float t) {
    float row = band < ${float(SPLIT)}
      ? (band - ${float(DOWN)}) / ${float(SPLIT - DOWN)} * ${float(GUIDES.front - 1)}
      : ${float(GUIDES.front)} + (band - ${float(SPLIT)}) / ${float(1 - SPLIT)} * ${float(GUIDES.back - 1)};
    float line = (float(style) * 2.0 + step(0.0, root.w)) * ${float(ROWS)} + row + 0.5;
    float column = clamp(t, 0.0, 1.0) * ${float(GUIDES.points - 1)} + 0.5;
    return texture2D(uGuides, vec2(column / ${float(GUIDES.points)}, line / ${float(ROWS * 2 * STYLES)})).xyz;
  }

  bool isLining() { return position.z > 0.5; }
  bool isDown() { return root.x < 0.0; }

  float along01(int style, float s) {
    if (isLining()) return mix(trait.x, (root.x < ${float(SPLIT)} ? 0.5 : 0.78) + 0.1 * trait.z, s);
    // Points décalés d'un cheveu à l'autre, sinon le contour montre des facettes.
    s += (trait.z - 0.5) * s * (1.0 - s) * ${float(3.6 / SEGMENTS)};
    vec4 cut = uCut[style];
    float stray = chance(trait.z, 57.31);
    float size = 1.0 - cut.x * trait.y * (0.35 + 0.65 * trait.w) - cut.y * stray * stray
      - cut.y * 0.7 * abs(root.x - root.y) * ${float(LOCKS)};
    float end = ${float(SCALP)} + ${float(1 - SCALP)} * size;
    return mix(trait.x, isDown() ? trait.x + 0.1 + 0.2 * stray : end, s);
  }

  vec3 outwardOf(vec3 p) { return normalize(p - vec3(0.0, min(p.y, 0.13), -0.08)); }

  vec3 liningAt(int style, float s) {
    float t = along01(style, s);
    float curl = uShape[style].z * smoothstep(0.02, 0.45, smoothstep(${float(SCALP)}, 1.0, t));
    vec3 p = guide(style, root.x, t);
    return p - outwardOf(p) * (0.012 + curl * 0.9);
  }

  vec3 hairAt(int style, float s) {
    vec4 shape = uShape[style];
    float t = along01(style, s);
    float fall = smoothstep(${float(SCALP)}, 1.0, t);
    float loose = smoothstep(${float(SCALP * 0.8)}, 0.62, t);
    float curl = shape.z * smoothstep(0.02, 0.45, fall);

    float rebel = isDown() ? 0.0 : smoothstep(0.97, 1.0, trait.z);
    float big = shape.y * mix(0.12, 1.0, loose) * (1.0 - rebel * 0.8);
    float small = mix(0.55, 0.75, loose) * smoothstep(0.0, 0.14, t - trait.x) * (1.0 - rebel);
    if (isDown()) { big = 0.0; small = smoothstep(0.0, 0.2, t - trait.x); }
    vec3 p = guide(style, mix(mix(root.x, root.z, small), root.y, big), t);
    vec3 outward = outwardOf(p);
    vec3 sideways = normalize(cross(vec3(0.0, 1.0, 0.0), outward) + 1e-5) * root.w;

    // Les cheveux sortent de la peau puis se posent sur les autres.
    float raise = 1.0 - exp(-(t - trait.x) * 15.0);
    float layer = mix(trait.y, 0.15 + 0.85 * trait.w, big * 0.75);
    float high = shape.x * layer * raise;
    // Les mèches voisines ondulent presque ensemble, comme après un brushing.
    float turn = fall * shape.w * 6.2832 + trait.w * 2.4 + root.y * 3.0 + (trait.z - 0.5) * mix(1.6, 0.5, shape.y);
    vec2 wave = curl * vec2(sin(turn), cos(turn));
    // Petits défauts : chaque cheveu ondule un peu, quelques-uns s'échappent.
    float messy = (uCut[style].z * 0.013 + rebel * 0.018) * smoothstep(0.0, 0.3, t - trait.x);
    wave += messy * vec2(sin(t * 19.0 + trait.z * 80.0), cos(t * 14.0 + trait.z * 130.0));
    // Vers les pointes, les cheveux se croisent un peu au lieu de rester alignés comme un peigne.
    if (!isDown()) wave.y += (chance(trait.z, 149.3) - 0.5) * 0.09 * fall * fall;
    return p + outward * (high + wave.x + rebel * 0.045 * chance(trait.z, 211.0) * raise) + sideways * wave.y;
  }

  /** Les mèches suivent la tête avec du retard, de plus en plus vers les pointes ; la cape les freine. */
  vec3 sway(vec3 p, float t) {
    float fall = smoothstep(0.34, 1.0, t) * (isDown() ? 0.0 : 1.0);
    float held = 1.0 - 0.55 * smoothstep(1.2, 2.0, -p.y);
    float lag = mix(uSwing.x, uSwing.y, fall) * fall * held * (0.8 + 0.4 * trait.w);
    lag += sin(uTime * (1.1 + trait.w * 0.5) + trait.w * 6.3 + t * 2.6) * 0.016 * fall * uLoose;
    p.xz = vec2(0.0, -0.08) + mat2(cos(lag), -sin(lag), sin(lag), cos(lag)) * (p.xz - vec2(0.0, -0.08))
      * (1.0 + min(abs(uSwing.y) * 0.32, 0.16) * fall * fall * uLoose);
    p.y += min(abs(uSwing.y) * 0.12, 0.06) * fall * fall * uLoose;
    return p;
  }

  void growHair(out vec3 here, out vec3 direction) {
    float s = position.y;
    float next = s < 0.5 ? ${float(1 / SEGMENTS)} : -${float(1 / SEGMENTS)};
    vec3 there = vec3(0.0);
    here = vec3(0.0);
    vec2 reach = vec2(0.0); // avancement sur le guide, pour les deux points
    for (int i = 0; i < ${STYLES}; i++) {
      if (uWeights[i] < 0.001) continue;
      reach += uWeights[i] * vec2(along01(i, s), along01(i, s + next));
      here += uWeights[i] * (isLining() ? liningAt(i, s) : hairAt(i, s));
      there += uWeights[i] * (isLining() ? liningAt(i, s + next) : hairAt(i, s + next));
    }
    here = sway(here, reach.x);
    direction = normalize((sway(there, reach.y) - here) * sign(next) + 1e-6);
  }`;

const paint = /* glsl */ `
  varying vec3 vAlong;
  varying vec3 vOutward;
  varying vec3 vTint;
  varying vec2 vStrand; // décalage du reflet, lumière qui arrive jusqu'ici
  varying float vFade;

  void paintHair() {
    vTint = vec3(0.0);
    float tuft = fract(root.z * 91.7 + trait.w * 7.3 + root.w * 0.31);
    float ends = 0.0;
    for (int i = 0; i < ${STYLES}; i++) {
      if (uWeights[i] < 0.001) continue;
      float t = along01(i, position.y);
      vec3 tint = t < 0.5
        ? mix(uRoot[i], uMiddle[i], smoothstep(0.05, 0.5, t))
        : mix(uMiddle[i], uTip[i], smoothstep(0.5, 0.95, t));
      // Les reflets éclaircissent des petites mèches entières, comme un balayage.
      tint = mix(tint, uTip[i], smoothstep(uCut[i].w * 1.5, 0.0, mix(tuft, chance(trait.z, 91.3), 0.5)) * 0.55 * smoothstep(0.02, 0.4, t));
      vTint += uWeights[i] * tint;
      ends += uWeights[i] * smoothstep(0.3, 0.8, t);
    }
    float deep = mix(trait.y, 0.15 + 0.85 * trait.w, 0.45);
    float light = isLining() ? 0.4 : isDown() ? 0.8 : mix(mix(0.3, 0.45, ends), 1.0, smoothstep(0.05, 0.75, deep));
    vTint *= light * mix(0.62, 1.42, chance(trait.z, 17.7)) * mix(0.95, 1.05, tuft);
    // Entre deux mèches, la lumière entre moins : le volume se lit.
    if (!isLining() && !isDown()) {
      float gap = abs(root.x - root.y) * ${float(LOCKS)};
      vTint *= mix(1.0, 0.42, smoothstep(0.22, 0.62, gap) * smoothstep(0.12, 0.5, position.y) * (1.0 - 0.6 * trait.y));
    }
    vStrand = vec2(0.7 * chance(trait.z, 33.1) + 0.15 * tuft + 0.15 * trait.w, light * mix(0.45, 1.35, chance(trait.z, 47.9)));
  }`;

/**
 * Reflets d'un cheveu : un éclat blanc, un second teinté de sa couleur, et la lumière qui traverse.
 * Inspiré du modèle d'éclairage de Humanoit (Avetis Zakharyan, licence MIT).
 */
const shine = /* glsl */ `
  #include <lights_physical_pars_fragment>
  uniform float uShine;
  varying vec3 vAlong;
  varying vec3 vOutward;
  varying vec3 vTint;
  varying vec2 vStrand;
  varying float vFade;
  float glint(vec3 along, vec3 middle, float sharpness) {
    float c = dot(along, middle);
    return smoothstep(-1.0, 0.0, c) * pow(sqrt(max(1.0 - c * c, 0.0)), sharpness);
  }
  void RE_Direct_Hair(const in IncidentLight light, const in vec3 position, const in vec3 normal, const in vec3 viewDir, const in vec3 clearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflected) {
    vec3 along = normalize(vAlong);
    vec3 middle = normalize(light.direction + viewDir);
    float shift = (vStrand.x - 0.5) * 0.5;
    float facing = dot(normal, light.direction);
    float lit = clamp(facing * 0.8 + 0.2, 0.0, 1.0);
    float first = glint(normalize(along + normal * (shift - 0.06)), middle, 90.0);
    float second = glint(normalize(along + normal * (shift + 0.12)), middle, 18.0);
    float through = pow(clamp(dot(viewDir, -light.direction), 0.0, 1.0), 3.0) * (1.0 - abs(dot(normal, viewDir)));
    vec3 tint = material.diffuseColor;
    reflected.directDiffuse += light.color * BRDF_Lambert(tint) * lit;
    reflected.directSpecular += light.color * uShine * vStrand.y * clamp(facing + 0.35, 0.0, 1.0) * (vec3(0.06, 0.056, 0.053) * first + 0.3 * second * sqrt(tint) * tint);
    reflected.directDiffuse += light.color * tint * through * 0.35;
  }
  #undef RE_Direct
  #define RE_Direct RE_Direct_Hair`;

/**
 * Au cœur de la chevelure, moins de lumière ambiante. Le reflet de la pièce devient
 * une bande de lumière douce en travers des cheveux, comme sous une boîte à lumière.
 */
const depth = /* glsl */ `
  #include <lights_fragment_end>
  vec3 toEye = normalize(vViewPosition);
  float outside = smoothstep(-0.15, 0.55, dot(normal, toEye));
  float sky = dot(normalize(vAlong) + normal * (vStrand.x - 0.5) * 0.3, normalize(toEye + vec3(-0.2, 0.62, 0.3)));
  reflectedLight.indirectDiffuse *= mix(0.35, 1.0, outside);
  reflectedLight.indirectSpecular = vec3(0.072, 0.061, 0.054) * exp2(-11.0 * sky * sky) * outside * uShine * vStrand.y
    * (0.12 + 0.88 * sqrt(material.diffuseColor.r)) * mix(vec3(1.0), material.diffuseColor / max(material.diffuseColor.r, 0.01), 0.8);`;

/** Le ruban fait toujours face à la caméra, et s'affine à la racine comme à la pointe. */
const thread = /* glsl */ `
  #include <project_vertex>
  vAlong = normalize(normalMatrix * hairDirection);
  vOutward = normalMatrix * objectNormal;
  float thin = uWidth * mix(0.7, 1.25, chance(trait.z, 71.9)) * (isDown() ? 0.5 : 1.0)
    * mix(0.3, 1.0, smoothstep(0.0, 0.12, position.y)) * (1.0 - 0.7 * smoothstep(0.75, 1.0, position.y))
    * (1.0 - 0.45 * smoothstep(0.97, 1.0, trait.z));
  // Un cheveu plus fin qu'un pixel garde un pixel de large mais devient translucide.
  float pixel = -mvPosition.z * uPixel;
  if (isLining()) {
    vFade = 1.0;
  } else {
    // Chaque pointe s'éclaircit à sa hauteur : ensemble, elles s'effilent sans ligne visible.
    float taper = mix(0.62, 0.95, chance(trait.z, 133.7));
    vFade = clamp(thin / pixel, 0.0, 1.0) * (1.0 - 0.75 * smoothstep(taper, 1.0, position.y));
    vFade *= 1.0 - 0.6 * smoothstep(0.97, 0.99, trait.z); // Cheveux échappés, presque invisibles.
  }
  // À la lisière du front, chaque cheveu sort de la peau en fondu.
  if (isDown()) vFade *= smoothstep(0.0, 0.3, position.y) * mix(0.3, 1.0, smoothstep(-0.075, -0.01, root.x));
  mvPosition.xy += normalize(vec2(-vAlong.y, vAlong.x) + 1e-5) * position.x * max(thin, pixel);
  gl_Position = projectionMatrix * mvPosition;`;

/** Sur un petit écran, moins de cheveux mais un peu plus larges : le rendu est le même. */
const PHONE = { strands: 10000, width: 1.3 };

type Hair = ReturnType<typeof createHair>;
type Frame = {
  time: number;
  delta: number;
  /** Part de chaque coiffure. */
  weights: number[];
  /** Retard des mèches sur la tête, en radians : au milieu et aux pointes. */
  swing: [number, number];
  loose: number;
  shine: number;
  /** Taille d'un demi-pixel à une unité de la caméra. */
  pixel: number;
};

export function createHairMaterial({ guides, strands }: Hair, phone: boolean) {
  const colors = (i: number) => hairStyles.map((style) => new Color(style.colors[i]));
  const uniforms = {
    uGuides: { value: guideTexture(guides) },
    uWeights: { value: hairStyles.map((_, i) => Number(!i)) },
    uShape: {
      value: hairStyles.map((s) => new Vector4(s.thickness, s.clump, s.curl, s.turns)),
    },
    uCut: { value: hairStyles.map((s) => new Vector4(s.layers, s.uneven, s.frizz, s.highlights)) },
    uRoot: { value: colors(0) },
    uMiddle: { value: colors(1) },
    uTip: { value: colors(2) },
    uTime: { value: 0 },
    uSwing: { value: [0, 0] },
    uLoose: { value: 1 },
    uShine: { value: 1 },
    uPixel: { value: 0.0002 },
    /** Demi-largeur d'un cheveu : environ un pixel à l'écran. */
    uWidth: { value: 0.0031 * (phone ? PHONE.width : 1) },
  };
  strands.instanceCount = phone ? PHONE.strands : STRANDS;
  const plant = (shader: WebGLProgramParametersWithUniforms, pars: string) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace("void main() {", `${pars}\nvoid main() {`);
  };

  const material = new MeshStandardMaterial({
    roughness: 0.5,
    side: DoubleSide,
    // Bords fondus sans tri : la transparence agit deux fois (part du pixel couverte, puis mélange),
    // d'où la racine carrée plus bas.
    alphaToCoverage: true,
    blending: CustomBlending,
    blendSrcAlpha: OneFactor,
  });
  material.onBeforeCompile = (shader) => {
    plant(shader, grow + paint);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <beginnormal_vertex>",
        /* glsl */ `
        vec3 hairPoint, hairDirection;
        growHair(hairPoint, hairDirection);
        paintHair();
        // Au bord d'une mèche, la lumière tourne : chaque mèche paraît ronde.
        vec3 objectNormal = outwardOf(hairPoint);
        objectNormal += normalize(cross(vec3(0.0, 1.0, 0.0), objectNormal) + 1e-5) * root.w
          * clamp((root.x - root.y) * ${float(LOCKS)}, -0.6, 0.6) * smoothstep(0.1, 0.6, position.y);
        objectNormal = normalize(objectNormal - hairDirection * dot(objectNormal, hairDirection));`,
      )
      .replace("#include <begin_vertex>", "vec3 transformed = hairPoint;")
      .replace("#include <project_vertex>", thread);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <lights_physical_pars_fragment>", shine)
      // La lumière de la pièce, résumée en deux teintes : lire l'image du studio pour chaque cheveu coûte trop cher.
      .replace(
        "#include <lights_fragment_maps>",
        "irradiance += mix(vec3(1.05, 0.82, 0.76), vec3(2.5, 2.3, 2.22), normal.y * 0.5 + 0.5) * 0.9;",
      )
      .replace("#include <lights_fragment_end>", depth)
      .replace("#include <map_fragment>", "diffuseColor = vec4(vTint, sqrt(vFade));")
      .replace("#include <normal_fragment_maps>", "normal = normalize(vOutward);");
  };

  /** Même forme pour l'ombre portée. */
  const shadow = new MeshDepthMaterial({ side: DoubleSide });
  shadow.onBeforeCompile = (shader) => {
    plant(shader, grow);
    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      "vec3 transformed, hairDirection;\n  growHair(transformed, hairDirection);",
    );
  };

  let slow = 0;
  return {
    material,
    shadow,
    animate({ time, delta, weights, swing, loose, shine, pixel }: Frame) {
      uniforms.uPixel.value = pixel;
      uniforms.uTime.value = time;
      uniforms.uWeights.value = weights;
      uniforms.uSwing.value = swing;
      uniforms.uLoose.value = loose;
      uniforms.uShine.value = shine;
      // Un appareil trop lent (moins de 40 images par seconde) dessine moins de cheveux.
      slow = delta > 0.025 && delta < 0.2 ? slow + 1 : Math.max(slow - 1, 0);
      if (slow > 120 && strands.instanceCount > 4000) {
        slow = 0;
        strands.instanceCount = Math.round(strands.instanceCount * 0.8);
        uniforms.uWidth.value *= 1.1;
      }
    },
  };
}

/** Deux ressorts en chaîne : le milieu suit la tête, les pointes suivent le milieu. */
export function createSway() {
  const middle = { lag: 0, speed: 0 };
  const tip = { lag: 0, speed: 0 };
  return (delta: number, headSpeed: number): [number, number] => {
    // Pas courts et bornés : stable même si une image met longtemps à s'afficher.
    const time = Math.min(delta, 0.1);
    const steps = Math.ceil(time / 0.008);
    for (let i = 0; i < steps; i++) {
      const dt = time / steps;
      middle.speed += (-70 * middle.lag - 6 * (middle.speed - headSpeed)) * dt;
      middle.lag += (middle.speed - headSpeed) * dt;
      tip.speed += (-38 * (tip.lag - middle.lag * 0.4) - 3.6 * (tip.speed - headSpeed)) * dt;
      tip.lag += (tip.speed - headSpeed) * dt;
    }
    const limit = (x: number) => 0.62 * Math.tanh(x / 0.62);
    return [limit(middle.lag), limit(tip.lag)];
  };
}
