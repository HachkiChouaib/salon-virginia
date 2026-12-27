import { useFrame, useThree } from "@react-three/fiber";
import { type RefObject, useMemo, useRef } from "react";
import {
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  type Group,
  LatheGeometry,
  MathUtils,
  Matrix4,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type PointLight,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import type { Nail } from "@/lib/three/hand";
import { stageWeight, type StageRef } from "../journey/stage";

const { smoothstep } = MathUtils;

/** Un objet entre en scène quand son étape arrive, et s'efface ensuite. */
const presence = (stage: number, step: number) => smoothstep(stageWeight(stage, step), 0.3, 0.75);

/**
 * Visible, mais minuscule, pendant les premières images : la carte graphique prépare l'objet d'avance,
 * et la page ne se fige pas quand son étape arrive.
 */
function useShown() {
  const frames = useRef(0);
  return (show: number) => frames.current++ < 4 || show > 0.01;
}

const across = new Vector3();
const along = new Vector3();
const basis = new Matrix4();

type ToolProps = { stage: StageRef; nails: Nail[] };

/** Lime émeri : elle va et vient au bout de l'index. */
export function File({ stage, nails }: ToolProps) {
  const root = useRef<Group>(null);
  const isShown = useShown();
  const { board, grit, core } = useMemo(() => {
    const shape = new CapsuleGeometry(0.105, 1.35, 8, 24);
    return {
      board: shape,
      grit: new MeshStandardMaterial({ color: "#e7b9b3", roughness: 1 }),
      core: new MeshStandardMaterial({ color: "#f7efe9", roughness: 0.8 }),
    };
  }, []);

  useFrame(({ clock }) => {
    if (!root.current) return;
    const show = presence(stage.current, 0);
    root.current.visible = isShown(show);
    const { tip, up } = nails[2];
    const stroke = Math.sin(clock.elapsedTime * 2.6);
    root.current.position
      .copy(tip)
      .addScaledVector(up, 0.02)
      .add(across.set(0.3 + stroke * 0.22, 0.03 - stroke * 0.03 + (1 - show) * 0.6, 0));
    root.current.rotation.set(-0.5, 0.25, -1.44);
    root.current.scale.setScalar(Math.max(show, 0.001));
  });

  return (
    <group ref={root}>
      <mesh geometry={board} material={grit} scale-z={0.13} castShadow />
      <mesh geometry={board} material={core} scale={[1.02, 1.005, 0.07]} />
    </group>
  );
}

/** Flacon ouvert et pinceau qui passe d'un ongle à l'autre. */
export function Polish({
  stage,
  nails,
  coat,
  color,
}: ToolProps & { coat: RefObject<number[]>; color: RefObject<Color> }) {
  const brush = useRef<Group>(null);
  const isShown = useShown();
  const bottle = useRef<Group>(null);
  // Sur téléphone, le flacon se rapproche du poignet pour rester dans l'écran.
  const narrow = useThree(({ size }) => size.width < size.height);
  const parts = useMemo(() => {
    const lacquer = new MeshPhysicalMaterial({ roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.03 });
    return {
      lacquer,
      cap: new MeshPhysicalMaterial({ color: "#241c1b", roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.12 }),
      glass: new MeshPhysicalMaterial({
        color: "#fff5f2",
        roughness: 0.03,
        clearcoat: 1,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
      }),
      handle: new CylinderGeometry(0.075, 0.095, 0.78, 32),
      stem: new CylinderGeometry(0.014, 0.014, 0.34, 12),
      hair: new CapsuleGeometry(0.032, 0.09, 6, 16),
      body: new LatheGeometry(
        [
          [0, 0],
          [0.27, 0],
          [0.31, 0.03],
          [0.32, 0.1],
          [0.32, 0.46],
          [0.29, 0.55],
          [0.15, 0.61],
          [0.13, 0.64],
          [0.13, 0.76],
        ].map(([x, y]) => new Vector2(x, y)),
        48,
      ),
      inside: new CylinderGeometry(0.285, 0.275, 0.44, 48).translate(0, 0.26, 0),
      ring: new TorusGeometry(0.13, 0.014, 12, 40).rotateX(Math.PI / 2).translate(0, 0.76, 0),
    };
  }, []);

  useFrame(({ clock }) => {
    if (!brush.current || !bottle.current) return;
    const show = presence(stage.current, 1);
    const time = clock.elapsedTime;
    brush.current.visible = bottle.current.visible = isShown(show);
    parts.lacquer.color.copy(color.current);

    // Le pinceau est sur l'ongle en cours ; une fois tout verni, il repasse doucement sur le dernier.
    const total = coat.current.reduce((s, x) => s + x, 0);
    const finger = Math.min(Math.floor(total), 4);
    const { cuticle, tip, up } = nails[finger];
    const part = total < 5 ? total - finger : 0.62 + 0.3 * Math.sin(time * 1.4);
    along.copy(tip).sub(cuticle).normalize();
    across.crossVectors(along, up).normalize();
    brush.current.position.copy(cuticle).lerp(tip, 0.1 + part * 0.85).addScaledVector(up, 0.035 + (1 - show) * 0.8);
    // Tenu penché, le manche au-dessus de l'ongle et vers l'extérieur.
    const lean = along.clone().multiplyScalar(0.55).addScaledVector(up, 0.75).addScaledVector(across, 0.45).normalize();
    across.crossVectors(lean, up).normalize();
    brush.current.quaternion.setFromRotationMatrix(
      basis.makeBasis(across, lean, up.clone().crossVectors(across, lean)),
    );
    brush.current.scale.setScalar(Math.max(show, 0.001));
    bottle.current.scale.setScalar(Math.max(show, 0.001));
    bottle.current.position.y = (narrow ? -0.35 : 0.02) + Math.sin(time * 0.9) * 0.03;
  });

  return (
    <>
      <group ref={brush}>
        <mesh geometry={parts.hair} material={parts.lacquer} position-y={0.05} scale-z={0.55} castShadow />
        <mesh geometry={parts.stem} material={parts.cap} position-y={0.27} />
        <mesh geometry={parts.handle} material={parts.cap} position-y={0.8} castShadow />
      </group>
      <group ref={bottle} position={[narrow ? -0.78 : -0.98, 0, 0.35]} rotation={[0.12, 0, 0.1]}>
        <mesh geometry={parts.inside} material={parts.lacquer} castShadow />
        <mesh geometry={parts.body} material={parts.glass} />
        <mesh geometry={parts.ring} material={parts.glass} />
      </group>
    </>
  );
}

/** Lampe LED : une arche derrière les doigts, dont la lumière violette fige le vernis. */
export function Lamp({ stage }: { stage: StageRef }) {
  const root = useRef<Group>(null);
  const isShown = useShown();
  const light = useRef<PointLight>(null);
  const glow = useRef<MeshStandardMaterial>(null);
  const parts = useMemo(() => {
    const arch = new TorusGeometry(1.02, 0.15, 24, 96, Math.PI);
    return {
      arch,
      shell: new MeshPhysicalMaterial({ color: "#fbf4f1", roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.15 }),
      end: new SphereGeometry(0.15, 24, 16),
      strip: new TorusGeometry(0.93, 0.05, 12, 96, Math.PI),
    };
  }, []);

  useFrame(({ clock }) => {
    if (!root.current || !light.current || !glow.current) return;
    const show = presence(stage.current, 2);
    const pulse = 0.85 + 0.15 * Math.sin(clock.elapsedTime * 2.2);
    root.current.visible = isShown(show);
    root.current.position.y = 0.6 + (1 - show) * 1.2;
    root.current.scale.setScalar(show > 0.01 ? MathUtils.lerp(0.7, 1, show) : 0.001);
    glow.current.emissiveIntensity = 2.4 * pulse * show;
    light.current.intensity = 5 * pulse * show;
  });

  return (
    <>
      <group ref={root} position={[0, 0.6, -0.35]}>
        <mesh geometry={parts.arch} material={parts.shell} scale-z={1.6} />
        <mesh geometry={parts.strip} position-z={0.12}>
          <meshStandardMaterial ref={glow} color="#1a1030" emissive="#8f6bff" />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh
            key={side}
            geometry={parts.end}
            material={parts.shell}
            position-x={side * 1.02}
            scale-z={1.6}
          />
        ))}
      </group>
      <pointLight ref={light} position={[0, 1.7, 0.5]} color="#8f6bff" intensity={0} distance={3.4} />
    </>
  );
}
