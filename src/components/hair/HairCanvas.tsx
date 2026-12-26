"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MathUtils, NeutralToneMapping, PerspectiveCamera, type Group } from "three";
import { createStudio } from "@/lib/three/studio";
import { Drops } from "./Drops";
import { Hair } from "./Hair";
import { Mannequin } from "./Mannequin";
import { Scissors } from "./Scissors";
import { stageMix, type StageRef } from "./stage";

/** Bas du cadre, au niveau des épaules, et taille minimale à montrer autour de la tête. */
const FRAME = { bottom: -2.75, width: 2.95, height: 4.55 };
/** En portrait, le titre et le bouton occupent le haut : le buste (4 unités) tient en dessous. */
const TEXT_HEIGHT = 235;
/** Angle de la tête à chaque étape. Le lissage se montre de dos. */
const POSES = [0.62, -0.5, 0.45, 2.75, 5.75];

function Studio() {
  const gl = useThree((state) => state.gl);
  const texture = useMemo(() => createStudio(gl), [gl]);
  return <primitive attach="environment" object={texture} />;
}

/** Cadre le buste : posé en bas, centré sur mobile, à côté du texte sur ordinateur. */
function Framing() {
  const { camera, size } = useThree();
  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    const aspect = size.width / size.height;
    const height =
      aspect > 1
        ? FRAME.height
        : Math.max(FRAME.width / aspect, 4 / (1 - TEXT_HEIGHT / size.height));
    const distance = height / 2 / Math.tan(MathUtils.degToRad(camera.fov / 2));
    camera.position.set(0, FRAME.bottom + height / 2, distance);
    // Le buste laisse la place au texte, qui passe à droite en arabe.
    const shift = size.width * (document.dir === "rtl" ? 0.2 : -0.2);
    if (aspect > 1)
      camera.setViewOffset(size.width, size.height, shift, 0, size.width, size.height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }, [camera, size]);
  return null;
}

type ModelProps = {
  stage: StageRef;
  onCompiled: () => void;
  onReady: () => void;
};

function Model({ stage, onCompiled, onReady }: ModelProps) {
  const { gl, scene, camera } = useThree();
  const head = useRef<Group>(null);
  const ready = useRef(false);

  // Les shaders se compilent en parallèle ; le rendu ne démarre qu'ensuite, sans figer la page.
  useEffect(() => {
    gl.compileAsync(scene, camera).then(onCompiled);
  }, [gl, scene, camera, onCompiled]);

  useFrame(({ clock }) => {
    if (!head.current) return;
    head.current.rotation.y =
      stageMix(stage.current, POSES) + Math.sin(clock.elapsedTime * 0.5) * 0.06;
    if (!ready.current) {
      ready.current = true;
      onReady();
    }
  });

  return (
    <>
      <group ref={head}>
        <Mannequin />
        <Hair stage={stage} />
      </group>
      <Scissors />
      <Drops stage={stage} />
    </>
  );
}

type Props = {
  stage: StageRef;
  active: boolean;
  onReady: () => void;
  onLost: () => void;
};

export default function HairCanvas({ stage, active, onReady, onLost }: Props) {
  const [compiled, setCompiled] = useState(false);
  const start = useCallback(() => setCompiled(true), []);

  return (
    <Canvas
      aria-hidden
      dpr={[1, 1.5]}
      frameloop={active && compiled ? "always" : "never"}
      shadows="percentage"
      camera={{ fov: 24, near: 1, far: 40 }}
      scene={{ environmentIntensity: 0.72 }}
      gl={{ alpha: true, antialias: true, toneMapping: NeutralToneMapping }}
      onCreated={({ gl }) => gl.domElement.addEventListener("webglcontextlost", onLost)}
    >
      <Studio />
      <Framing />
      <ambientLight intensity={0.1} />
      <directionalLight
        position={[-3, 5, 5]}
        intensity={2.5}
        color="#fff6f1"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-normalBias={0.03}
        shadow-radius={11}
        shadow-intensity={0.75}
        shadow-camera-left={-1.6}
        shadow-camera-right={1.6}
        shadow-camera-top={1.5}
        shadow-camera-bottom={-2.4}
      />
      <directionalLight position={[4, 2, -4]} intensity={1.4} color="#ffe4dc" />
      <Suspense>
        <Model stage={stage} onCompiled={start} onReady={onReady} />
      </Suspense>
    </Canvas>
  );
}
