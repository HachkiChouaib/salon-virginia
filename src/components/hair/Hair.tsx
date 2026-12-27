import { useFrame } from "@react-three/fiber";
import { use, useMemo, useRef, useState } from "react";
import { type Group, MathUtils, type PerspectiveCamera } from "three";
import { createHairMaterial, createSway } from "@/lib/three/hairMaterial";
import { loadModel } from "@/lib/three/model";
import { stageMix, stageWeight, type StageRef } from "../journey/stage";

/** Du mat de la coupe au brillant du soin protéiné. */
const SHINE = [0.7, 0.9, 0.95, 1.25, 1.35];
/** Plus les cheveux sont longs et souples, plus ils bougent. */
const LOOSENESS = [0.95, 0.9, 1, 0.95, 1.1];

export function Hair({ stage }: { stage: StageRef }) {
  const group = useRef<Group>(null);
  const heading = useRef<number>(null);
  const { hair } = use(loadModel());
  const { material, shadow, animate } = useMemo(
    () => createHairMaterial(hair, window.innerWidth < 768),
    [hair],
  );
  const [sway] = useState(createSway);

  useFrame(({ clock, camera, size, viewport }, delta) => {
    if (!group.current) return;
    // Les mèches réagissent à la vitesse de rotation de la tête, leur parent.
    const angle = group.current.parent!.rotation.y;
    const speed = delta ? (angle - (heading.current ?? angle)) / delta : 0;
    heading.current = angle;
    const loose = stageMix(stage.current, LOOSENESS);
    const [middle, tips] = sway(delta, speed);
    animate({
      time: clock.elapsedTime,
      delta,
      weights: SHINE.map((_, step) => stageWeight(stage.current, step)),
      swing: [middle * loose, tips * loose],
      loose,
      shine: stageMix(stage.current, SHINE),
      pixel:
        Math.tan(MathUtils.degToRad((camera as PerspectiveCamera).fov / 2)) /
        (size.height * viewport.dpr),
    });
  });

  return (
    <group ref={group}>
      <mesh args={[hair.strands, material]} receiveShadow frustumCulled={false} />
      <mesh
        args={[hair.lining, material]}
        customDepthMaterial={shadow}
        castShadow
        receiveShadow
        frustumCulled={false}
      />
    </group>
  );
}
