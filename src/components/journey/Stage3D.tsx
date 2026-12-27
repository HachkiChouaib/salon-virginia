import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { type ReactNode, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MathUtils, NeutralToneMapping, PerspectiveCamera } from "three";
import { createStudio } from "@/lib/three/studio";
import type { StageRef } from "./stage";

/** Ce que la section demande à chaque scène 3D. */
export type SceneProps = {
  stage: StageRef;
  active: boolean;
  onReady: () => void;
  onLost: () => void;
};

/** Ce qu'il faut voir : bas du cadre, largeur et hauteur minimales (la seconde sous le titre). */
export type Frame = { bottom: number; width: number; height: number; tall: number };

/** En portrait, le titre occupe le haut de l'écran : le sujet tient en dessous. */
const TEXT_HEIGHT = 235;
/** Sur un téléphone couché, le menu prend une grande part de la hauteur : le sujet reste dessous. */
const MENU_HEIGHT = 82;

function Studio() {
  const gl = useThree((state) => state.gl);
  const texture = useMemo(() => createStudio(gl), [gl]);
  useEffect(() => () => texture.dispose(), [texture]);
  return <primitive attach="environment" object={texture} />;
}

/** Cadre le sujet : posé en bas, centré sur mobile, à côté du texte sur ordinateur. */
function Framing({ frame }: { frame: Frame }) {
  const { camera, size } = useThree();
  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    const aspect = size.width / size.height;
    const height =
      aspect > 1
        ? frame.height * Math.max(1, 0.91 / (1 - MENU_HEIGHT / size.height))
        : Math.max(frame.width / aspect, frame.tall / (1 - TEXT_HEIGHT / size.height));
    const distance = height / 2 / Math.tan(MathUtils.degToRad(camera.fov / 2));
    camera.position.set(0, frame.bottom + height / 2, distance);
    // Le sujet laisse la place au texte, qui passe à droite en arabe.
    const shift = size.width * (document.dir === "rtl" ? 0.2 : -0.2);
    if (aspect > 1)
      camera.setViewOffset(size.width, size.height, shift, 0, size.width, size.height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }, [camera, size, frame]);
  return null;
}

/** Un appareil trop lent affiche moins de pixels, avant de renoncer à des cheveux ou à des détails. */
function Pace() {
  const slow = useRef(0);
  useFrame(({ setDpr, viewport }, delta) => {
    slow.current = delta > 0.024 && delta < 0.2 ? slow.current + 1 : Math.max(slow.current - 1, 0);
    if (slow.current < 30 || viewport.dpr <= 1) return;
    slow.current = 0;
    setDpr(Math.max(viewport.dpr - 0.25, 1));
  });
  return null;
}

type ContentProps = { onCompiled: () => void; onReady: () => void; children: ReactNode };

function Content({ onCompiled, onReady, children }: ContentProps) {
  const { gl, scene, camera } = useThree();
  const ready = useRef(false);

  // Les shaders se compilent en parallèle ; le rendu ne démarre qu'ensuite, sans figer la page.
  useEffect(() => {
    let alive = true;
    gl.compileAsync(scene, camera).then(() => alive && onCompiled());
    return () => {
      alive = false;
    };
  }, [gl, scene, camera, onCompiled]);

  useFrame(() => {
    if (ready.current) return;
    ready.current = true;
    onReady();
  });

  return children;
}

type Props = Omit<SceneProps, "stage"> & { frame: Frame; children: ReactNode };

/** Studio commun aux trois scènes : même lumière, même cadrage, même démarrage. */
export function Stage3D({ active, onReady, onLost, frame, children }: Props) {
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
      onCreated={({ gl }) =>
        // Une scène quittée rend sa mémoire et perd aussi son contexte, mais elle n'est plus
        // dans la page : ce n'est pas une panne.
        gl.domElement.addEventListener(
          "webglcontextlost",
          () => gl.domElement.isConnected && onLost(),
        )
      }
    >
      <Studio />
      <Framing frame={frame} />
      <Pace />
      <ambientLight intensity={0.1} />
      <directionalLight
        position={[-3, 3.7, 5.6]}
        intensity={2.1}
        color="#fffaf6"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-normalBias={0.03}
        shadow-radius={11}
        shadow-intensity={0.6}
        shadow-camera-left={-1.6}
        shadow-camera-right={1.6}
        shadow-camera-top={1.5}
        shadow-camera-bottom={-2.4}
      />
      {/* Lumière douce près de l'objectif, comme un anneau de maquilleuse : le regard s'éclaire. */}
      <directionalLight position={[1.2, 0.6, 8]} intensity={0.75} color="#fff4ee" />
      <directionalLight position={[4, 2, -4]} intensity={1.4} color="#ffe4dc" />
      <Suspense>
        <Content onCompiled={start} onReady={onReady}>
          {children}
        </Content>
      </Suspense>
    </Canvas>
  );
}
