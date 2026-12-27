"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import { Drops } from "../journey/Drops";
import { type SceneProps, Stage3D } from "../journey/Stage3D";
import { stageMix, type StageRef } from "../journey/stage";
import { Hair } from "./Hair";
import { Mannequin } from "./Mannequin";
import { Scissors } from "./Scissors";

/** Le buste, des épaules au sommet des cheveux. */
const FRAME = { bottom: -2.75, width: 2.95, height: 4.55, tall: 4 };
/** Angle de la tête à chaque étape. Le lissage se montre de dos. */
const POSES = [0.62, -0.5, 0.45, 2.75, 5.75];
/** Les gouttes grossissent pour la coloration et le soin protéiné. */
const DROPS = [0.8, 0.8, 1.15, 0.8, 1.45];

function Head({ stage }: { stage: StageRef }) {
  const head = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!head.current) return;
    head.current.rotation.y =
      stageMix(stage.current, POSES) + Math.sin(clock.elapsedTime * 0.5) * 0.06;
  });
  return (
    <group ref={head}>
      <Mannequin />
      <Hair stage={stage} />
    </group>
  );
}

export default function HairCanvas({ stage, ...props }: SceneProps) {
  return (
    <Stage3D frame={FRAME} {...props}>
      <Head stage={stage} />
      <Scissors />
      <Drops stage={stage} sizes={DROPS} />
    </Stage3D>
  );
}
