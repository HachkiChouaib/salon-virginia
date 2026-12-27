/** Bruit doux entre 0 et 1, et relief calculé à l'écran : partagés par la mousse, les tissus et la main. */
export const grain = /* glsl */ `
  float dice(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1137, 0.0973));
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float grain(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(dice(i), dice(i + vec3(1, 0, 0)), f.x), mix(dice(i + vec3(0, 1, 0)), dice(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(dice(i + vec3(0, 0, 1)), dice(i + vec3(1, 0, 1)), f.x), mix(dice(i + vec3(0, 1, 1)), dice(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }`;

/** Incline la normale selon la pente du relief ; `slope` est l'écart de hauteur entre pixels voisins. */
export const emboss = /* glsl */ `
  vec3 emboss(vec3 n, vec2 slope) {
    vec3 across = dFdx(-vViewPosition);
    vec3 up = dFdy(-vViewPosition);
    vec3 r1 = cross(up, n);
    vec3 r2 = cross(n, across);
    float area = dot(across, r1);
    return normalize(abs(area) * n - sign(area) * (slope.x * r1 + slope.y * r2));
  }`;
