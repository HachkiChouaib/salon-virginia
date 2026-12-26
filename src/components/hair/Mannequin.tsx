import { useFrame } from "@react-three/fiber";
import { use, useRef } from "react";
import { MathUtils } from "three";
import { loadModel } from "@/lib/three/model";

/** Visage vivant : les yeux suivent la visiteuse et clignent à intervalles irréguliers. */
export function Mannequin() {
  const { mannequin } = use(loadModel());
  const nextBlink = useRef(2);

  useFrame(({ clock, camera }) => {
    const since = clock.elapsedTime - nextBlink.current;
    if (since > 0.24) nextBlink.current = clock.elapsedTime + 2 + Math.random() * 4;
    mannequin.blink(MathUtils.clamp(1 - Math.abs(since / 0.12 - 1), 0, 1));
    mannequin.look(camera);
  });

  return <primitive object={mannequin.scene} />;
}
