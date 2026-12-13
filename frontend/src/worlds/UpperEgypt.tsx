import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { FollowSun, useCollision } from "../components/exploration/ExplorationCanvas";
import { SkyLighting, usePbr, worldBox } from "../components/world/realism";
import type { V3, WorldDef } from "../features/exploration/types";
import type { SpotDef } from "./MohenjoDaroWorld";

export type Site = "karnak" | "aswan";

const KARNAK: WorldDef = {
  id: "karnak", title: "Karnak Hypostyle Hall", subject: "history",
  intro: "Follow the wide aisle towards the morning light. Look up at the open papyrus flowers, then turn between the shorter columns to find their closed buds.",
  spawn: { pos: [-25, 0.1, 0], yaw: 90, pitch: 0.28 },
  scaleNote: "An architectural study of the central aisle and adjoining bays. The model shows a section of the hall and a surviving-style roof fragment. Surface decoration and the surrounding temple are omitted.",
  waypoints: [
    { id: "nave", label: "Central aisle", pos: [-14, 0.1, 0], yaw: 53, pitch: 0.65 },
    { id: "buds", label: "Papyrus capitals", pos: [0, 0.1, 11], yaw: 118, pitch: 0.72 },
    { id: "windows", label: "Clerestory windows", pos: [3, 0.1, 0], yaw: 140, pitch: 0.95 },
  ],
};

const ASWAN: WorldDef = {
  id: "aswan", title: "Aswan Obelisk Quarry", subject: "history",
  intro: "Follow the pink granite shaft along the quarry floor. Look for the fissure crossing its surface and follow the narrowing stone to its tip.",
  spawn: { pos: [-6.3, 5.35, 24], yaw: 20, pitch: -0.30 },
  scaleNote: "A schematic quarry with a roughly 42-metre obelisk. The trench, fissure and surrounding outcrops illustrate features of the site. Their positions are approximate.",
  waypoints: [
    { id: "shaft", label: "Obelisk shaft", pos: [-5, 0.1, 17], yaw: 62 },
    { id: "fissure", label: "Fissure in the stone", pos: [-4, 0.1, 4], yaw: 71, pitch: 0.08 },
    { id: "tip", label: "Tapered tip", pos: [3.4, 0.1, -22], yaw: 233 },
  ],
};

export const UPPER_WORLDS: Record<Site, WorldDef> = { karnak: KARNAK, aswan: ASWAN };

export const UPPER_SPOTS: Record<Site, SpotDef[]> = {
  karnak: [
    { id: "nave", title: "Central aisle", prompt: "Inspect an open papyrus column", pos: [-12, 4.6, -4.5], range: 13, facts: ["nave"], through: true },
    { id: "buds", title: "Papyrus capitals", prompt: "Compare the closed papyrus buds", pos: [4, 7, 13.5], range: 15, facts: ["buds"], through: true },
    { id: "windows", title: "Clerestory windows", prompt: "Inspect the high stone grilles", pos: [8, 15.6, 10], range: 23, facts: ["windows"], through: true },
  ],
  aswan: [
    { id: "shaft", title: "Obelisk shaft", prompt: "Inspect the single stone shaft", pos: [-1.9, 1.2, 15], range: 8, facts: ["shaft"], through: true },
    { id: "fissure", title: "Fissure in the stone", prompt: "Trace the fissure", pos: [-1.65, 1.6, 3], range: 7, facts: ["fissure"], through: true },
    { id: "tip", title: "Tapered tip", prompt: "Inspect the pyramidion", pos: [0, 1, -20], range: 7, facts: ["tip"], through: true },
  ],
};

const box = (w: number, h: number, d: number, x: number, y: number, z: number) =>
  worldBox(w, h, d, 3).clone().translate(x, y, z);

function column(tall: boolean) {
  // Profile in metres. Narrow grooves separate drums, bands and the lip of each capital.
  const h = tall ? 21 : 12;
  const r = tall ? 1.55 : 1.14;
  const profile = [[0, 0], [1.24, 0], [1.24, 0.024], [1.1, 0.035], [1.03, 0.042]];
  for (let i = 1; i <= 7; i++) {
    const y = i * 0.098;
    const radius = 1.05 - i * 0.025;
    profile.push([radius, y - 0.002], [radius - 0.016, y], [radius, y + 0.002]);
  }
  profile.push([0.86, 0.72], [0.94, 0.73], [0.94, 0.744], [0.87, 0.75], [0.94, 0.758], [0.94, 0.77],
    ...(tall ? [[0.88, 0.78], [1.02, 0.83], [1.37, 0.90], [1.72, 0.955], [1.75, 0.966], [1.72, 0.976]]
               : [[1.08, 0.80], [1.19, 0.85], [1.14, 0.9], [0.86, 0.97]]), [0.78, 0.985], [0.78, 1], [0, 1]);
  const geometry = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x * r, y * h)), 48);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, geometry.attributes.position.getY(i) / 3);
  return geometry;
}

function hall() {
  const stone: THREE.BufferGeometry[] = [];
  const solids: THREE.BufferGeometry[] = [];
  const tall = column(true), short = column(false);
  for (const x of [-20, -12, -4, 4, 12, 20]) {
    for (const z of [-22, -16, -10, -4.5, 4.5, 10, 16, 22]) {
      const central = Math.abs(z) < 5;
      stone.push((central ? tall : short).clone().translate(x, 0, z));
      solids.push(new THREE.CylinderGeometry(central ? 1.6 : 1.2, central ? 1.75 : 1.3, 12, 12).translate(x, 6, z));
    }
  }
  for (const z of [-4.5, 4.5]) stone.push(box(42, 1.4, 1.7, 0, 21.7, z));
  for (const z of [-10, 10]) {
    stone.push(box(25, 1, 1.7, 8, 12.5, z), box(24.5, 0.8, 1, 8, 17.7, z));
    for (let x = -4; x <= 20; x += 0.8) stone.push(box(0.25, 4.4, 0.8, x, 15.15, z));
    for (const x of [-4, 4, 12, 20]) stone.push(box(1.25, 5, 1.55, x, 15, z));
  }
  // Preserve a roof section at the far end, leaving the profiles visible from the aisle.
  for (const x of [4, 12, 20]) stone.push(box(7.97, 0.8, 11, x, 22.8, 0));
  const walls = [box(1.6, 7, 16, 25.8, 3.5, -15), box(1.6, 7, 16, 25.8, 3.5, 15)];
  return { stone: mergeGeometries([...stone, ...walls]), collision: [...solids, ...walls], obelisk: null, detail: null };
}

// A sequence of rectangular cross sections makes a single tapered shaft continuous with its bed.
function shaft() {
  const rings = [[21, 2.12, 2.75], [4, 1.8, 2.42], [-17.2, 1.38, 2.08], [-21, 0.035, 1.02]];
  const positions: number[] = [], uv: number[] = [];
  const faces = rings.map(([z, w, h]): V3[] => [[-w, -0.25, z], [w, -0.25, z], [w, h, z], [-w, h, z]]);
  const tri = (a: V3, b: V3, c: V3, axis: number) => {
    for (const v of [a, b, c]) { positions.push(...v); uv.push(v[axis === 0 ? 2 : 0] / 3, v[axis === 1 ? 2 : 1] / 3); }
  };
  for (let j = 0; j < faces.length - 1; j++) {
    for (let i = 0; i < 4; i++) {
      const n = (i + 1) % 4, a = faces[j], b = faces[j + 1];
      tri(a[i], b[i], b[n], (i + 1) % 2); tri(a[i], b[n], a[n], (i + 1) % 2);
    }
  }
  const f = faces[0]; tri(f[0], f[1], f[2], 2); tri(f[0], f[2], f[3], 2);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geom.computeVertexNormals();
  return geom;
}

function quarry() {
  const stone = shaft();
  // A shelf above the trench slopes down to the inspection path beside the shaft.
  const shelf = new THREE.BoxGeometry(5.4, 1, 28, 1, 1, 28).toNonIndexed();
  const vertices = shelf.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const z = vertices.getZ(i) + 20;
    const height = Math.min(5.25, Math.max(0, (z - 6) * 0.32));
    vertices.setXYZ(i, vertices.getX(i) - 7.1, vertices.getY(i) > 0 ? height : -0.15, z);
  }
  shelf.computeVertexNormals();
  const outcrops: THREE.BufferGeometry[] = [shelf];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      const z = i * 4.9 - 32, wave = Math.sin(i * 2.92 + side);
      const height = 4 + Math.sin(i * 0.82 + side) * 2.1;
      // Overlapping, irregular outcrops form the quarry walls, with ledges at the floor.
      for (let tier = 0; tier < 2; tier++) {
        const rock = new THREE.IcosahedronGeometry(1, 1);
        rock.rotateY(i * 0.81).scale(3.8 + tier, height * (0.48 + tier * 0.53), 4.2);
        rock.translate(side * (11 + wave + tier * 3), 0.05, z);
        outcrops.push(rock);
      }
    }
  }
  // A fissure crosses the top and continues down the face nearest the path.
  const crack = new THREE.CatmullRomCurve3([[-1.825, 0.15, 3.5], [-1.80, 1.43, 3.25], [-1.79, 2.421, 3.8], [-1.25, 2.422, 3.62], [-0.6, 2.416, 3.0], [0.2, 2.408, 2.58], [1, 2.41, 2.75], [1.77, 2.4, 2.1]].map((v) => new THREE.Vector3(...v)), false, "centripetal", 0.2);
  for (const rock of outcrops) {
    const { position, normal, uv } = rock.attributes;
    for (let i = 0; i < position.count; i++) {
      const top = Math.abs(normal.getY(i)) > 0.65;
      const side = Math.abs(normal.getX(i)) > Math.abs(normal.getZ(i));
      uv.setXY(i, (top || !side ? position.getX(i) : position.getZ(i)) / 3, (top ? position.getZ(i) : position.getY(i)) / 3);
    }
  }
  return { stone: mergeGeometries(outcrops), obelisk: stone, collision: [stone, ...outcrops], detail: new THREE.TubeGeometry(crack, 24, 0.034, 5, false) };
}

function ObeliskStone({ geometry }: { geometry: THREE.BufferGeometry }) {
  // Mottled feldspar, quartz and small dark inclusions at a centimetre-scale repeat.
  const granite = useMemo(() => {
    const size = 192;
    const data = new Uint8Array(size * size * 4);
    let seed = 291;
    const random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < data.length; i += 4) {
      const grain = random();
      const [r, g, b] = grain < 0.12 ? [108, 92, 85] : grain > 0.76 ? [217, 199, 184] : [196, 149, 131];
      const shade = 0.85 + 0.15 * random();
      data.set([r * shade, g * shade, b * shade, 255], i);
    }
    const map = new THREE.DataTexture(data, size, size);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(3, 3);
    map.colorSpace = THREE.SRGBColorSpace;
    map.generateMipmaps = true;
    map.minFilter = THREE.LinearMipMapLinearFilter;
    map.magFilter = THREE.LinearFilter;
    map.needsUpdate = true;
    return map;
  }, []);
  useEffect(() => () => granite.dispose(), [granite]);
  return <mesh geometry={geometry} castShadow receiveShadow><meshStandardMaterial map={granite} roughness={0.94} /></mesh>;
}

export function UpperEgyptScene({ site }: { site: Site }) {
  const karnak = site === "karnak";
  const kit = useMemo(() => karnak ? hall() : quarry(), [karnak]);
  const stone = usePbr(karnak ? "old_sandstone_02" : "sandstone_cracks");
  const ground = usePbr(karnak ? "sandstone_blocks_08" : "aerial_sand", [36, 36]);
  const collision = useMemo(() => [box(72, 1, 78, 0, -0.51, 0), ...kit.collision,
    box(1, 9, 78, -36, 4, 0), box(1, 9, 78, 36, 4, 0), box(72, 9, 1, 0, 4, -39), box(72, 9, 1, 0, 4, 39)], [kit]);
  useCollision(collision);
  return <>
    <SkyLighting intensity={0.62} />
    <hemisphereLight args={["#fff0d3", "#997356", 0.52]} />
    <FollowSun dir={karnak ? [-0.55, 0.85, -0.55] : [-0.54, 0.65, 0.63]} intensity={3.1} color="#ffe5bd" range={62} />
    <mesh rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[230, 230]} /><meshStandardMaterial {...ground} color={karnak ? "#ead5b0" : "#cfa18a"} /></mesh>
    <mesh geometry={kit.stone} castShadow receiveShadow><meshStandardMaterial {...stone} color={karnak ? "#efd6ab" : "#cdaba7"} roughness={0.92} /></mesh>
    {kit.obelisk && <ObeliskStone geometry={kit.obelisk} />}
    {kit.detail && <mesh geometry={kit.detail}><meshStandardMaterial color="#513d38" roughness={1} /></mesh>}
  </>;
}
