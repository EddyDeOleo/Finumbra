import * as THREE from 'three';
import { DEG_TO_RAD } from '../shared/projection';
import type { Sculpture } from '../shared/sculpture';
import { INK } from './theme';
import type { Tone } from './theme';

/**
 * The 3D sculpture view, shared by the splash and the game so the sculpture
 * is built from the same Sculpture data in both places.
 */
export type SculptureView = {
  setSculpture(sculpture: Sculpture): void;
  setRotation(yawDeg: number, pitchDeg: number): void;
  setLamp(intensity: number): void;
  setTone(tone: Tone): void;
  render(): void;
  dispose(): void;
};

/** Flat three-step shading: shadow, mid, light. */
function createStepGradient(): THREE.DataTexture {
  const colors = new Uint8Array([64, 150, 255]);
  const tex = new THREE.DataTexture(colors, 3, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

export const BASE_LAMP_INTENSITY = 2.3;
export const LIT_LAMP_INTENSITY = 3.0;

/** Per-cube tones drawn from the palette: mostly cream and tan, some amber and ochre, a little vermilion. */
const CUBE_TONES: readonly [number, THREE.Color][] = [
  [0.46, new THREE.Color(0xf8f0df)],
  [0.7, new THREE.Color(0xe6cb98)],
  [0.86, new THREE.Color(0xf0b955)],
  [0.95, new THREE.Color(0xc98a3c)],
  [1, new THREE.Color(0xd8472a)],
];

const TONE_FALLBACK = new THREE.Color(0xf8f0df);

function cubeTone(x: number, y: number, z: number): THREE.Color {
  const h = (Math.imul(x + 31, 73856093) ^ Math.imul(y + 17, 19349663) ^ Math.imul(z + 23, 83492791)) >>> 0;
  const r = (h % 1000) / 1000;
  for (const [limit, color] of CUBE_TONES) {
    if (r < limit) return color;
  }
  return TONE_FALLBACK;
}

/** distance: camera distance for a square canvas. 34 shows the whole turning sculpture. */
export function createSculptureView(canvas: HTMLCanvasElement, distance = 34): SculptureView | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
  camera.position.set(0, 0, 40);

  scene.add(new THREE.AmbientLight(0xb9a7c9, 0.55));
  const keyLight = new THREE.DirectionalLight(0xfbe7bd, BASE_LAMP_INTENSITY);
  keyLight.position.set(-3, 20, 12);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0x2b2030, 0.35);
  rimLight.position.set(-10, -8, -10);
  scene.add(rimLight);

  const group = new THREE.Group();
  group.rotation.order = 'YXZ';
  scene.add(group);

  const gradient = createStepGradient();
  const disposables: { dispose(): void }[] = [];

  function clearGroup(): void {
    while (group.children.length > 0) {
      const child = group.children[0];
      if (!child) break;
      group.remove(child);
    }
    for (const d of disposables.splice(0)) d.dispose();
  }

  const resize = (): void => {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // The turning sculpture needs a view about 26 units across in both axes.
    camera.position.z = distance / Math.min(1, camera.aspect);
    camera.updateProjectionMatrix();
  };
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  return {
    setSculpture(sculpture) {
      clearGroup();
      const count = sculpture.cubes.length;

      const bodyGeo = new THREE.BoxGeometry(0.96, 0.96, 0.96);
      const bodyMat = new THREE.MeshToonMaterial({
        color: 0xffffff,
        gradientMap: gradient,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      });
      const body = new THREE.InstancedMesh(bodyGeo, bodyMat, count);

      // Inverted hull: the thick outer ink line.
      const hullGeo = new THREE.BoxGeometry(1.08, 1.08, 1.08);
      const hullMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
      const hull = new THREE.InstancedMesh(hullGeo, hullMat, count);

      // Every cube edge in ink, merged into one line buffer.
      const edgeSource = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
      const edgePos = edgeSource.getAttribute('position');
      const perCube = edgePos.count;
      const positions = new Float32Array(count * perCube * 3);
      const dummy = new THREE.Object3D();
      sculpture.cubes.forEach((c, i) => {
        dummy.position.set(c.x, c.y, c.z);
        dummy.updateMatrix();
        body.setMatrixAt(i, dummy.matrix);
        body.setColorAt(i, cubeTone(c.x, c.y, c.z));
        hull.setMatrixAt(i, dummy.matrix);
        const base = i * perCube * 3;
        for (let v = 0; v < perCube; v += 1) {
          positions[base + v * 3] = edgePos.getX(v) + c.x;
          positions[base + v * 3 + 1] = edgePos.getY(v) + c.y;
          positions[base + v * 3 + 2] = edgePos.getZ(v) + c.z;
        }
      });
      body.instanceMatrix.needsUpdate = true;
      if (body.instanceColor) body.instanceColor.needsUpdate = true;
      hull.instanceMatrix.needsUpdate = true;

      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const lineMat = new THREE.LineBasicMaterial({ color: INK });
      const lines = new THREE.LineSegments(lineGeo, lineMat);

      group.add(hull, body, lines);
      disposables.push(bodyGeo, bodyMat, hullGeo, hullMat, edgeSource, lineGeo, lineMat);
    },
    setRotation(yawDeg, pitchDeg) {
      group.rotation.y = yawDeg * DEG_TO_RAD;
      group.rotation.x = pitchDeg * DEG_TO_RAD;
    },
    setLamp(intensity) {
      keyLight.intensity = intensity;
    },
    setTone(tone) {
      keyLight.color.set(tone.lamp).lerp(new THREE.Color(0xffffff), 0.6);
    },
    render() {
      renderer.render(scene, camera);
    },
    dispose() {
      observer.disconnect();
      clearGroup();
      gradient.dispose();
      renderer.dispose();
    },
  };
}
