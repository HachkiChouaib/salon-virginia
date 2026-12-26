import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Float32BufferAttribute,
  type Group,
  MathUtils,
  Matrix4,
  MeshStandardMaterial,
  type PerspectiveCamera,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import { createChromeStudio } from "@/lib/three/studio";

const { clamp, degToRad, smoothstep } = MathUtils;

/** Un tour complet autour de la tête, en secondes. */
const LAP = 14;
/** L'orbite est penchée : devant, les ciseaux passent sous le menton et ne cachent jamais le visage. */
const ORBIT = { center: new Vector3(0, -0.2, -0.1), depth: 1.5, tilt: 1.12, width: 1.75 };
const SIZE = 0.62;

/** Lame bombée, plate du côté où les deux se touchent : sa courbure fait courir les reflets. */
function createBlade() {
  const [rows, columns] = [40, 14];
  const position: number[] = [];
  const index: number[] = [];
  for (const domed of [true, false]) {
    const start = position.length / 3;
    for (let i = 0; i <= rows; i++) {
      const s = i / rows;
      const [edge, spine] = [-0.056 + 0.028 * s ** 2, 0.056 - 0.072 * s ** 1.6];
      const middle = (edge + spine) / 2;
      const half = ((spine - edge) / 2) * Math.sqrt(1 - s ** 8);
      for (let j = 0; j <= columns; j++) {
        const c = j / columns;
        const dome = Math.sin(Math.PI * c ** 0.75) ** 0.6 * 0.04 * (1 - 0.6 * s);
        position.push(middle + half * (2 * c - 1), -0.14 + 1.2 * s, domed ? dome : 0);
        if (i === rows || j === columns) continue;
        const q = start + i * (columns + 1) + j;
        const up = q + columns + 1;
        index.push(
          ...(domed ? [q, q + 1, up, q + 1, up + 1, up] : [q, up, q + 1, q + 1, up, up + 1]),
        );
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const tube = (points: [number, number][], radius: number) =>
  new TubeGeometry(
    new CatmullRomCurve3(points.map(([x, y]) => new Vector3(x, y, 0.02))),
    28,
    radius,
    16,
  );

/** Une branche, la pointe en haut et la vis à l'origine : lame, tige courbe, anneau, repose-doigt. */
function createBranch(rest: boolean) {
  const parts: BufferGeometry[] = [
    createBlade(),
    tube(
      [
        [0.005, -0.06],
        [-0.025, -0.3],
        [-0.075, -0.54],
        [-0.1, -0.7],
      ],
      0.036,
    ),
    new TorusGeometry(0.13, 0.029, 20, 56).scale(0.9, 1.12, 1).translate(-0.165, -0.8, 0.02),
  ];
  if (rest)
    parts.push(
      tube(
        [
          [-0.2, -0.93],
          [-0.25, -1.03],
          [-0.36, -1.08],
        ],
        0.02,
      ),
      new SphereGeometry(0.025, 16, 12).translate(-0.36, -1.08, 0.02),
    );
  return parts;
}

const radial = new Vector3();
const ahead = new Vector3();
const facing = new Vector3();
const across = new Vector3();
const basis = new Matrix4();

/** Ciseaux de coiffure chromés, en orbite autour de la tête, pointe en avant. */
export function Scissors() {
  const root = useRef<Group>(null);
  const branches = useRef<(Group | null)[]>([]);
  const gl = useThree((state) => state.gl);
  const { chrome, parts, screw } = useMemo(
    () => ({
      chrome: new MeshStandardMaterial({
        color: "#f7f5f4",
        metalness: 1,
        roughness: 0.06,
        envMap: createChromeStudio(gl),
      }),
      parts: [createBranch(false), createBranch(true)],
      screw: new CylinderGeometry(0.034, 0.038, 0.096, 32).rotateX(Math.PI / 2),
    }),
    [gl],
  );
  useEffect(
    () => () => {
      chrome.envMap?.dispose();
      chrome.dispose();
      for (const geometry of [...parts.flat(), screw]) geometry.dispose();
    },
    [chrome, parts, screw],
  );

  useFrame(({ clock, camera, size }) => {
    if (!root.current) return;
    const time = clock.elapsedTime;
    // Sur téléphone, l'orbite se resserre pour que les ciseaux restent dans l'écran.
    const { fov } = camera as PerspectiveCamera;
    const aspect = Math.min(size.width / size.height, 1);
    const half = Math.tan(degToRad(fov / 2)) * camera.position.z * aspect;
    const width = clamp(half - 0.25, 1.1, ORBIT.width);

    const angle = (time / LAP) * Math.PI * 2;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    root.current.position.set(sin * width, -cos * ORBIT.tilt, cos * ORBIT.depth).add(ORBIT.center);

    // La pointe suit la trajectoire ; le plat des lames reste tourné vers la visiteuse.
    ahead.set(cos * width, sin * ORBIT.tilt, -sin * ORBIT.depth).normalize();
    radial.set(sin, 0, cos);
    facing.set(0, 0.3, 0.9).addScaledVector(radial, 0.45);
    facing.addScaledVector(ahead, -facing.dot(ahead)).normalize();
    across.crossVectors(ahead, facing);
    root.current.quaternion.setFromRotationMatrix(basis.makeBasis(across, ahead, facing));

    // Deux coups de ciseaux, puis une pause.
    const beat = (time % 2.6) / 0.42;
    const snip = beat < 2 ? Math.sin((beat % 1) * Math.PI) : 0;
    const opening = 0.05 + 0.2 * smoothstep(snip, 0, 1);
    branches.current.forEach((b, i) => b && (b.rotation.z = i ? opening : -opening));
  });

  return (
    <group ref={root} scale={SIZE}>
      {parts.map((pieces, i) => (
        <group key={i} ref={(branch) => void (branches.current[i] = branch)}>
          <group rotation-y={i ? Math.PI : 0}>
            {pieces.map((geometry) => (
              <mesh key={geometry.uuid} geometry={geometry} material={chrome} castShadow />
            ))}
          </group>
        </group>
      ))}
      <mesh geometry={screw} material={chrome} />
    </group>
  );
}
