import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import { Color, type InstancedMesh, Object3D } from "three";
import { stageMix, type StageRef } from "./stage";

type Props = { stage: StageRef };
type Placement = { at: [number, number, number]; size: number; spin: number };

/** Sur téléphone, les objets se rapprochent pour rester dans l'écran. */
const useSpread = () => useThree(({ size }) => (size.width < size.height ? 1 : 1.35));

const drops: Placement[] = [
  { at: [-1.02, 1.12, 0.3], size: 0.11, spin: 0 },
  { at: [-1.28, -0.35, 0.5], size: 0.15, spin: 1 },
  { at: [1.2, 0.72, 0.4], size: 0.13, spin: 2 },
  { at: [1.3, -0.45, 0.2], size: 0.08, spin: 3 },
  { at: [0.72, 1.32, -0.2], size: 0.07, spin: 4 },
  { at: [-0.85, -1.05, 1.0], size: 0.09, spin: 5 },
  { at: [1.12, -1.75, 0.6], size: 0.12, spin: 6 },
  { at: [-1.32, -1.0, -0.2], size: 0.06, spin: 7 },
  { at: [-0.35, 1.4, 0.1], size: 0.055, spin: 8 },
];

const dropShader = {
  uniforms: {
    rose: { value: new Color("#ce9893") },
    light: { value: new Color("#fef7f5") },
  },
  vertexShader: /* glsl */ `
    varying vec3 vNormal;
    varying vec3 vView;
    void main() {
      vec4 view = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      vNormal = normalize(normalMatrix * mat3(instanceMatrix) * normal);
      vView = normalize(-view.xyz);
      gl_Position = projectionMatrix * view;
    }`,
  // Fausse réfraction : bord foncé, reflet net en haut, lumière concentrée à l'opposé. Bien moins lourd que « transmission ».
  fragmentShader: /* glsl */ `
    uniform vec3 rose;
    uniform vec3 light;
    varying vec3 vNormal;
    varying vec3 vView;
    void main() {
      vec3 n = normalize(vNormal);
      vec3 v = normalize(vView);
      float rim = pow(1.0 - max(dot(n, v), 0.0), 2.2);
      float spark = smoothstep(0.93, 0.97, dot(n, normalize(vec3(-0.45, 0.62, 0.65))));
      float caustic = pow(max(dot(n, normalize(vec3(0.4, -0.62, 0.68))), 0.0), 4.0);
      vec3 color = mix(rose * 1.05, rose * 0.72, rim);
      color = mix(color, light, clamp(spark + caustic * 0.75, 0.0, 1.0));
      gl_FragColor = vec4(color, clamp(0.3 + rim * 0.6 + spark + caustic * 0.35, 0.0, 1.0));
      #include <colorspace_fragment>
    }`,
};

const dummy = new Object3D();

export function Drops({ stage }: Props) {
  const mesh = useRef<InstancedMesh>(null);
  const spread = useSpread();

  useFrame(({ clock }) => {
    if (!mesh.current) return;
    // Les gouttes grossissent pour la coloration et le soin protéiné.
    const swell = stageMix(stage.current, [0.8, 0.8, 1.15, 0.8, 1.45]);
    drops.forEach(({ at, size, spin }, i) => {
      const time = clock.elapsedTime * 0.8 + spin * 1.7;
      const wobble = Math.sin(time * 2.1) * 0.06;
      dummy.position.set(at[0] * spread, at[1] + Math.sin(time) * 0.08, at[2]);
      dummy.scale.set(1 + wobble, 1 - wobble, 1 + wobble).multiplyScalar(size * swell);
      dummy.updateMatrix();
      mesh.current!.setMatrixAt(i, dummy.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, drops.length]} frustumCulled={false}>
      <sphereGeometry args={[1, 32, 24]} />
      <shaderMaterial args={[dropShader]} transparent depthWrite={false} />
    </instancedMesh>
  );
}
