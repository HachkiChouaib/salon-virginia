import {
  BackSide,
  Color,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  SphereGeometry,
  type WebGLRenderer,
} from "three";

type Vector = [number, number, number];
type Panel = [color: string, power: number, size: [number, number], position: Vector];

/** Éclairage généré en code : une pièce et des panneaux lumineux, sans image HDR à télécharger. */
function bake(renderer: WebGLRenderer, room: Color, panels: Panel[], blur: number) {
  const scene = new Scene();
  const walls = new MeshBasicMaterial({ color: room, side: BackSide });
  scene.add(new Mesh(new SphereGeometry(10, 24, 16), walls));
  for (const [color, power, size, position] of panels) {
    const material = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) });
    const panel = new Mesh(new PlaneGeometry(...size), material);
    panel.position.set(...position);
    panel.lookAt(0, 0, 0);
    scene.add(panel);
  }

  const generator = new PMREMGenerator(renderer);
  const { texture } = generator.fromScene(scene, blur);
  generator.dispose();
  scene.traverse((child) => {
    if (child instanceof Mesh) {
      child.geometry.dispose();
      child.material.dispose();
    }
  });
  return texture;
}

/** Studio rose et doux, pour la peau, les cheveux et la cape. */
export const createStudio = (renderer: WebGLRenderer) =>
  bake(
    renderer,
    new Color("#d9b4aa").multiplyScalar(0.62),
    [
      ["#ffffff", 7, [5, 3], [-3, 6, 4]],
      ["#fff3ef", 5, [1.6, 8], [7, 1, 1]],
      ["#ffffff", 4, [1.4, 7], [-7, 1, -1]],
      ["#e7d2cb", 2, [8, 3], [0, -6, 3]],
      ["#fef7f5", 1.1, [9, 6], [0, 1, 9]],
    ],
    0.03,
  );

/** Le chrome n'a pas de couleur à lui : il lui faut des panneaux très clairs contre une pièce sombre. */
export const createChromeStudio = (renderer: WebGLRenderer) =>
  bake(
    renderer,
    new Color("#4b3a37").multiplyScalar(0.5),
    [
      ["#ffffff", 5, [6, 2.2], [-2, 7, 3]],
      ["#ffffff", 4, [1.1, 9], [6, 0, 5]],
      ["#ffffff", 4, [1.6, 9], [-6, 1, 5]],
      ["#ffffff", 1.6, [2.4, 3.4], [1, 2.5, 8]],
      ["#ffffff", 3, [1.2, 8], [-5, 0, -6]],
      ["#ffffff", 3, [1.2, 8], [6, 2, -5]],
      ["#d9b4aa", 1, [12, 5], [0, -7, 1]],
    ],
    0,
  );
