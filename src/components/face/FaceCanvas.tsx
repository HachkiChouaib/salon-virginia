"use client";

import { useFrame } from "@react-three/fiber";
import { use, useRef } from "react";
import { type Group, MathUtils } from "three";
import { createCare } from "@/lib/three/care";
import { loadMannequin } from "@/lib/three/mannequin";
import { createTerry, createTurban } from "@/lib/three/towel";
import { Drops } from "../journey/Drops";
import { type SceneProps, Stage3D } from "../journey/Stage3D";
import { stageMix, type StageRef } from "../journey/stage";

const { smoothstep } = MathUtils;

/** Plus près que pour les coiffures : c'est la peau qu'on regarde. */
const FRAME = { bottom: -2.15, width: 2.35, height: 4.2, tall: 3.6 };
/** Angle de la tête : nettoyage, hydratation, masque. */
const POSES = [-0.42, 0.36, -0.2];
const DROPS = [0.9, 1.25, 0.6];

async function build() {
  const mannequin = await loadMannequin();
  const { skin, cape } = mannequin;
  // Même tissu que le turban ; les positions de la cape sont rangées à l'échelle 1/4.
  cape.material = createTerry(cape.scale.x);
  return { ...mannequin, care: createCare(skin), turban: createTurban(), terry: createTerry(1, true) };
}
let client: ReturnType<typeof build> | undefined;
/** Préparée une seule fois, même si la section est quittée puis retrouvée. */
const loadClient = () => (client ??= build());

/** Cliente en soin : turban, serviette, et les produits qui se succèdent sur sa peau. */
function Client({ stage }: { stage: StageRef }) {
  const { scene, blink, look, care, turban, terry } = use(loadClient());
  const head = useRef<Group>(null);
  const nextBlink = useRef(2);

  useFrame(({ clock, camera }) => {
    if (!head.current) return;
    const at = stage.current;
    const time = clock.elapsedTime;
    head.current.rotation.y = stageMix(at, POSES) + Math.sin(time * 0.45) * 0.05;
    head.current.rotation.x = -0.05 + Math.sin(time * 0.6) * 0.012; // Elle respire, détendue.

    care({
      foam: 1 - smoothstep(at, 0.15, 0.6),
      cream: smoothstep(at, 0.5, 0.95) * (1 - smoothstep(at, 1.15, 1.45)),
      dew: smoothstep(at, 0.45, 0.9) * (1 - 0.6 * smoothstep(at, 1.2, 1.6)),
      mask: smoothstep(at, 1.3, 1.98),
    });

    // Yeux fermés sous la mousse et le masque, ouverts pour l'hydratation.
    if (time - nextBlink.current > 0.24) nextBlink.current = time + 2 + Math.random() * 4;
    const wink = MathUtils.clamp(1 - Math.abs((time - nextBlink.current) / 0.12 - 1), 0, 1);
    blink(Math.max(smoothstep(Math.abs(at - 1), 0.3, 0.62), wink));
    look(camera);
  });

  return (
    <group ref={head}>
      <primitive object={scene} />
      <mesh geometry={turban} material={terry} castShadow receiveShadow />
    </group>
  );
}

export default function FaceCanvas({ stage, ...props }: SceneProps) {
  return (
    <Stage3D frame={FRAME} {...props}>
      <Client stage={stage} />
      <Drops stage={stage} sizes={DROPS} />
    </Stage3D>
  );
}
