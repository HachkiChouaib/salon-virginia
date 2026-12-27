"use client";

import { useFrame } from "@react-three/fiber";
import { use, useRef } from "react";
import { Color, type Group, MathUtils } from "three";
import { loadHand } from "@/lib/three/hand";
import { Drops } from "../journey/Drops";
import { type SceneProps, Stage3D } from "../journey/Stage3D";
import { stageMix, type StageRef } from "../journey/stage";
import { File, Lamp, Polish } from "./Tools";

const { clamp, smoothstep } = MathUtils;

const FRAME = { bottom: -2.2, width: 2.5, height: 4.75, tall: 4.1 };
/** Orientation de la main : manucure, pose du vernis, vernis permanent. */
const YAW = [0.42, -0.3, 0.12];
const ROLL = [-0.16, 0.12, -0.04];
const DROPS = [0.7, 0.8, 0.6];
/** Bois de rose au pinceau, puis bordeaux profond sous la lampe. */
const COLORS = [new Color("#a63f52"), new Color("#6d0f27")];

let model: ReturnType<typeof loadHand> | undefined;
/** Préparée une seule fois, même si la section est quittée puis retrouvée. */
const loadOnce = () => (model ??= loadHand());

function Hand({ stage }: { stage: StageRef }) {
  const { scene, nails, paint } = use(loadOnce());
  const root = useRef<Group>(null);
  const coat = useRef([0, 0, 0, 0, 0]);
  const color = useRef(COLORS[0].clone());

  // Avant les outils, qui lisent la couleur et l'avancement du vernis.
  useFrame(({ clock }) => {
    if (!root.current) return;
    const at = stage.current;
    const time = clock.elapsedTime;
    root.current.rotation.set(
      0.3 + Math.sin(time * 0.6) * 0.02,
      stageMix(at, YAW) + Math.sin(time * 0.45) * 0.05,
      stageMix(at, ROLL),
    );
    const painted = smoothstep(at, 0.42, 1.0) * 5;
    coat.current = coat.current.map((_, i) => clamp(painted - i, 0, 1));
    color.current.lerpColors(COLORS[0], COLORS[1], smoothstep(at, 1.35, 1.9));
    paint(coat.current, color.current, smoothstep(at, 1.3, 1.9));
  });

  return (
    <group ref={root} position={[0, -0.95, -0.1]} scale={0.94}>
      <primitive object={scene} />
      <File stage={stage} nails={nails} />
      <Polish stage={stage} nails={nails} coat={coat} color={color} />
    </group>
  );
}

export default function NailsCanvas({ stage, ...props }: SceneProps) {
  return (
    <Stage3D frame={FRAME} {...props}>
      <Hand stage={stage} />
      <Lamp stage={stage} />
      <Drops stage={stage} sizes={DROPS} />
    </Stage3D>
  );
}
