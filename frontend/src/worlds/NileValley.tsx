import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { FollowSun, useCollision } from "../components/exploration/ExplorationCanvas";
import { SkyLighting, usePbr, worldBox } from "../components/world/realism";
import type { Season } from "../components/history/EgyptScenes";
import type { WorldDef } from "../features/exploration/types";
import type { SpotDef } from "./MohenjoDaroWorld";

const smooth = THREE.MathUtils.smoothstep;
export const WATER_LEVEL = { akhet: 0.85, peret: -0.18, shemu: -0.62 };
export const SEASON_VIEW = {
  akhet: "Water covers the low fields. The village lane stays dry.",
  peret: "The flood has receded. Green shoots line the damp fields.",
  shemu: "Golden grain stands beside cut stubble. Cut sheaves stand in the field.",
};

export function nileHeight(x: number, z: number) {
  const riverX = x + 2 * Math.sin(z / 19);
  const distantBank = smooth(Math.abs(z), 42, 82) * smooth(x, -27, -18) * (1.8 + Math.sin(z / 8));
  const riverbed = -2.4 + 2.63 * smooth(riverX, -35, -19) + 4.6 * (1 - smooth(riverX, -97, -75));
  const cliffs = smooth(-riverX, 102, 133) * (9 + 3.2 * Math.sin(z / 17) + 1.7 * Math.cos(z / 6.2));
  const village = 2.4 * smooth(x, 10, 24);
  const path = (1 - smooth(Math.abs(z), 1.4, 4.4)) * smooth(x, -30, -21) * (1 - smooth(x, 11, 22));
  return riverbed + distantBank + cliffs + village + path * 1.15 + 0.035 * Math.sin(x * 0.47) * Math.cos(z * 0.38);
}

export const NILE_WORLD: WorldDef = {
  id: "egypt-nile",
  title: "The Nile Valley",
  subject: "history",
  intro:
    "Walk inland from the river along the raised path between the farms and into the village. Change the season while you stand on the field path, then follow the harvest back to the grain store.",
  spawn: { pos: [-17, 1.54, 0], yaw: 101, pitch: -0.03 },
  scaleNote:
    "An illustrative ancient Egyptian settlement. The houses, field boundaries and water levels are arranged to compare the seasons. The raised path stays above the flood.",
  waypoints: [
    { id: "village", label: "Village lane", pos: [24, 2.8, 5], yaw: 154 },
    { id: "fields", label: "Farm path", pos: [3, 1.47, 0], yaw: 121, pitch: -0.08 },
    { id: "landing", label: "River landing", pos: [-21, 1.48, 0], yaw: 301 },
    { id: "granary", label: "Grain store", pos: [22, 2.76, -13], yaw: 39 },
  ],
};

export const NILE_SPOTS: SpotDef[] = [
  {
    id: "village",
    title: "Village lane",
    prompt: "Inspect the village and its farmland",
    pos: [26, 4, 10],
    range: 12,
    facts: ["kemet", "seasons"],
    through: true,
  },
  {
    id: "fields",
    title: "Farm plots",
    prompt: "Inspect the seasonal fields",
    pos: [0, 1.05, 7],
    range: 16,
    facts: ["seasons", "kemet"],
    through: true,
  },
  {
    id: "landing",
    title: "River landing",
    prompt: "Inspect the Nile landing",
    pos: [-26, 1, -3],
    range: 12,
    facts: ["merer", "kemet"],
    through: true,
  },
  {
    id: "granary",
    title: "Village grain store",
    prompt: "Inspect the grain store",
    pos: [25, 4.1, -18],
    range: 12,
    facts: ["grain_store"],
    through: true,
  },
];

function seeded(seed: number) {
  return () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
}

const block = (x: number, y: number, z: number, w: number, h: number, d: number) => worldBox(w, h, d, 2.8).clone().translate(x, y, z);

function terrain(width: number, depth: number, cols: number, rows: number) {
  const ground = new THREE.PlaneGeometry(width, depth, cols, rows).rotateX(-Math.PI / 2);
  const pos = ground.attributes.position;
  const shades: number[] = [];
  const sand = new THREE.Color("#ddbd96"),
    silt = new THREE.Color("#543e30");
  const mix = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    pos.setY(i, nileHeight(x, z));
    const field = smooth(x, -29, -18) * (1 - smooth(x, 9, 22)) * smooth(Math.abs(z), 1.3, 4);
    mix.copy(sand).lerp(silt, field);
    shades.push(mix.r, mix.g, mix.b);
  }
  ground.setAttribute("color", new THREE.Float32BufferAttribute(shades, 3));
  ground.computeVertexNormals();
  return ground;
}

type Parts = THREE.BufferGeometry[];
function settlement() {
  const masonry: Parts = [],
    wood: Parts = [],
    clay: Parts = [],
    thatch: Parts = [],
    sacks: Parts = [],
    solid: Parts = [];
  const wall = (x: number, y: number, z: number, w: number, h: number, d: number) => {
    const g = block(x, y, z, w, h, d);
    masonry.push(g);
    solid.push(g);
  };
  function house(x: number, z: number, w: number, d: number, h: number) {
    const base = nileHeight(x, z) - 0.15,
      mid = base + h / 2;
    const opening = 1.4,
      wing = (d - opening) / 2;
    // West-facing doorway, thick jambs and roof beams visible from the lane.
    for (const sign of [-1, 1]) {
      wall(x, mid, z + (sign * d) / 2, w, h, 0.42);
      wall(x - w / 2, mid, z + (sign * (opening + wing)) / 2, 0.45, h, wing);
    }
    wall(x + w / 2, mid, z, 0.42, h, d);
    wall(x - w / 2, base + (2 + h) / 2, z, 0.48, h - 2, opening);
    wall(x, base + h, z, w + 0.3, 0.33, d + 0.3);
    for (const sign of [-1, 1]) masonry.push(block(x, base + h + 0.29, z + (sign * d) / 2, w + 0.2, 0.38, 0.3));
    for (let dz = -d / 2 + 0.45; dz < d / 2; dz += 0.69) wood.push(block(x - w / 2 - 0.2, base + h - 0.22, z + dz, 0.6, 0.14, 0.15));
    const porch = x - w / 2 - 1.4;
    thatch.push(block(porch, base + 2.48, z, 2.7, 0.11, 3.3));
    for (const sign of [-1, 1]) wood.push(block(porch - 1.22, base + 1.2, z + sign * 1.46, 0.1, 2.5, 0.1));
    for (const offset of [1.4, 1.95]) {
      const jar = new THREE.LatheGeometry(
        [
          [0, 0],
          [0.2, 0.06],
          [0.34, 0.35],
          [0.27, 0.64],
          [0.15, 0.71],
          [0.17, 0.77],
        ].map(([r, y]) => new THREE.Vector2(r, y)),
        12,
      );
      clay.push(jar.translate(x - w / 2 - 0.8, base + 0.12, z + offset));
    }
  }
  for (const [x, z, w, d, h] of [
    [31, 11, 6, 6, 3.5],
    [22, 19, 5, 5, 3.1],
    [37, -1, 6, 7, 3.8],
    [29, -5, 5, 5, 3.1],
    [39, 22, 7, 6, 4.1],
    [31, 31, 5, 5, 3.4],
    [38, -25, 7, 6, 3.7],
    [24, -34, 6, 5, 3.2],
  ])
    house(x, z, w, d, h);

  // Open courtyard and storage bins, visible and approachable through the western gate.
  const base = nileHeight(27, -18);
  wall(29, base + 0.82, -22, 9, 1.64, 0.45);
  wall(33.5, base + 0.82, -18.5, 0.45, 1.64, 7);
  wall(29, base + 0.62, -15, 9, 1.24, 0.45);
  for (const x of [27.2, 30.5]) {
    const bin = new THREE.LatheGeometry(
      [
        [1.15, 0],
        [1.2, 0.3],
        [1.12, 1.65],
        [0.85, 2.05],
        [0.34, 2.35],
        [0.33, 2.2],
      ].map(([r, y]) => new THREE.Vector2(r, y)),
      20,
    ).translate(x, base - 0.08, -19.5);
    masonry.push(bin);
    solid.push(new THREE.CylinderGeometry(1.14, 1.2, 2, 12).translate(x, base + 0.95, -19.5));
    for (let i = 0; i < 3; i++)
      sacks.push(
        new THREE.SphereGeometry(1, 10, 8)
          .scale(0.38, 0.62, 0.3)
          .rotateZ(0.18 * i)
          .translate(x - 0.65 + i * 0.45, base + 0.43, -17.5),
      );
  }
  // The landing meets the raised field path and stays above the seasonal high water.
  for (let i = 0; i < 14; i++) wood.push(block(-24.5 + i * 0.31, 1.33, 0, 0.3, 0.16, 2.15));
  solid.push(block(-22.5, 1.33, 0, 4.35, 0.16, 2.15));
  for (const x of [-24.45, -22.3, -20.55])
    for (const z of [-1.15, 1.15]) wood.push(new THREE.CylinderGeometry(0.08, 0.11, 3.3, 8).translate(x, 0.37, z));
  // Only the deep channel and the outer edges of the study area are out of bounds.
  for (const [x, z, w, d] of [
    [-25, 0, 0.5, 86],
    [46, 0, 0.5, 86],
    [10, -42, 72, 0.5],
    [10, 42, 72, 0.5],
  ])
    solid.push(block(x, 3, z, w, 16, d));
  return {
    walls: mergeGeometries(masonry),
    wood: mergeGeometries(wood),
    pottery: mergeGeometries(clay),
    roofs: mergeGeometries(thatch),
    harvest: mergeGeometries(sacks),
    solid,
  };
}

function palms() {
  const trunks: Parts = [],
    solid: Parts = [];
  const leaves: number[] = [],
    colors: number[] = [];
  const random = seeded(81);
  for (const [x, z, h] of [
    [18, 14, 6],
    [21, -7, 7],
    [35, 17, 7],
    [17, -24, 6],
    [40, -16, 8],
    [-21, 11, 6],
    [-20, -19, 5],
    [-89, 16, 8],
    [-87, -12, 7],
    [30, 34, 7],
  ]) {
    const y = nileHeight(x, z);
    if (x > -25) solid.push(new THREE.CylinderGeometry(0.28, 0.34, h, 8).translate(x, y + h / 2, z));
    trunks.push(new THREE.CylinderGeometry(0.21, 0.34, h, 10).translate(x, y + h / 2, z));
    for (let ring = 1; ring < h; ring += 0.53) trunks.push(new THREE.CylinderGeometry(0.24, 0.29, 0.16, 8).translate(x, y + ring, z));
    for (let frond = 0; frond < 16; frond++) {
      const a = frond * 2.4 + random() * 0.25,
        len = 2.6 + random() * 1.6,
        arch = 0.65 + random() * 0.75;
      const along = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)),
        side = new THREE.Vector3(-along.z, 0, along.x);
      const spine = (t: number) => new THREE.Vector3(x, y + h + Math.sin(t * Math.PI) * arch - 1.15 * t * t, z).addScaledVector(along, len * t);
      const shade = new THREE.Color("#5b7037").multiplyScalar(0.7 + random() * 0.5);
      const triangle = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
        for (const v of [a, b, c]) {
          leaves.push(v.x, v.y, v.z);
          colors.push(shade.r, shade.g, shade.b);
        }
      };
      for (let i = 0; i < 15; i++) {
        const t = i / 15,
          p = spine(t),
          q = spine((i + 1) / 15);
        const width = 0.58 * Math.sin(Math.PI * (t * 0.85 + 0.07));
        triangle(p.clone().addScaledVector(side, 0.035), q, p.clone().addScaledVector(side, -0.035));
        for (const sign of [-1, 1]) {
          const tip = q
            .clone()
            .addScaledVector(side, width * sign)
            .addScaledVector(along, 0.23);
          tip.y -= 0.24;
          triangle(p, q, tip);
        }
      }
    }
  }
  const foliage = new THREE.BufferGeometry();
  foliage.setAttribute("position", new THREE.Float32BufferAttribute(leaves, 3));
  foliage.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  foliage.computeVertexNormals();
  return { trunks: mergeGeometries(trunks), foliage, solid };
}

function earthRidge(x0: number, z0: number, x1: number, z1: number) {
  const positions: number[] = [];
  const length = Math.hypot(x1 - x0, z1 - z0),
    nx = (z1 - z0) / length,
    nz = (x0 - x1) / length;
  const segments = Math.ceil(length / 1.2);
  const point = (i: number, offset: number) => {
    const t = i / segments;
    const x = THREE.MathUtils.lerp(x0, x1, t) + nx * offset,
      z = THREE.MathUtils.lerp(z0, z1, t) + nz * offset;
    return [x, nileHeight(x, z) + (offset === 0 ? 0.15 + 0.025 * Math.sin(i * 1.5) : -0.018), z];
  };
  for (let i = 0; i < segments; i++)
    for (const [a, b] of [
      [-0.23, 0],
      [0, 0.23],
    ]) {
      positions.push(...point(i, a), ...point(i + 1, b), ...point(i, b), ...point(i, a), ...point(i + 1, a), ...point(i + 1, b));
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function fieldEdges() {
  const ridges: Parts = [],
    sheaves: Parts = [];
  for (const x of [-17, -7, 3])
    for (const z of [-34, -18, 5, 21]) {
      for (const side of [-1, 1]) {
        const edgeX = x + 3.4 + side * 4.1;
        const edgeZ = z + 6.3 + side * 6.9;
        ridges.push(earthRidge(edgeX, z - 0.7, edgeX, z + 13.3));
        ridges.push(earthRidge(x - 0.7, edgeZ, x + 7.5, edgeZ));
      }
    }
  const random = seeded(924);
  // Small tied shocks of cut stalks remain on the harvested plot.
  for (const [x, z] of [
    [4.4, 7],
    [6.2, 13],
    [8.2, 8.8],
    [5.4, 16],
  ]) {
    const y = nileHeight(x, z);
    for (let i = 0; i < 26; i++) {
      const a = random() * Math.PI * 2,
        r = Math.sqrt(random()) * 0.32;
      sheaves.push(
        new THREE.CylinderGeometry(0.025, 0.017, 1.05 + random() * 0.22, 4)
          .rotateZ(Math.cos(a) * r * 1.2)
          .rotateX(-Math.sin(a) * r * 1.2)
          .translate(x + Math.cos(a) * r * 0.6, y + 0.52, z + Math.sin(a) * r * 0.6),
      );
    }
  }
  return { ridges: mergeGeometries(ridges), sheaves: mergeGeometries(sheaves) };
}

function crops(ripe: boolean) {
  const random = seeded(64),
    positions: number[] = [],
    colors: number[] = [];
  const green = new THREE.Color(),
    ear = new THREE.Color("#e2bb63");
  const tri = (points: number[], c: THREE.Color) => {
    positions.push(...points);
    for (let i = 0; i < 3; i++) colors.push(c.r, c.g, c.b);
  };
  for (const x0 of [-17, -7, 3])
    for (const z0 of [-34, -18, 5, 21]) {
      for (let row = 0; row < 17; row++)
        for (let plant = 0; plant < 35; plant++) {
          const x = x0 + row * 0.43 + (random() - 0.5) * 0.18,
            z = z0 + plant * 0.37 + (random() - 0.5) * 0.23,
            y = nileHeight(x, z);
          const cut = ripe && x0 === 3 && z0 === 5;
          const h = (cut ? 0.16 : ripe ? 1.05 : 0.48) * (0.79 + 0.35 * random());
          green.set(ripe ? "#b49840" : "#527b37").multiplyScalar(0.64 + random() * 0.68);
          const twist = random() * 2 * Math.PI;
          for (let k = 0; k < 3; k++) {
            const angle = twist + k * 2.1,
              dx = Math.cos(angle),
              dz = Math.sin(angle);
            const bend = (ripe ? 0.16 : 0.11) * h,
              halfWidth = ripe ? 0.022 : 0.038;
            const mx = x + dx * bend * 0.35,
              mz = z + dz * bend * 0.35;
            const left = [mx - dz * halfWidth, y + h * 0.54, mz + dx * halfWidth];
            const right = [mx + dz * halfWidth, y + h * 0.54, mz - dx * halfWidth];
            tri([x, y, z, ...left, ...right], green);
            tri([...left, x + dx * bend, y + h * (0.86 + k * 0.05), z + dz * bend, ...right], green);
          }
          if (ripe && !cut) {
            const ex = x + 0.08,
              ez = z + 0.04;
            tri([x, y + h * 0.72, z, ex - 0.029, y + h, ez, ex + 0.03, y + h, ez], ear);
            tri([ex - 0.029, y + h, ez, ex + 0.055, y + h + 0.12, ez + 0.02, ex + 0.03, y + h, ez], ear);
          }
        }
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

const RIPPLE_SCALE = new THREE.Vector2(0.18, 0.13);

function boatHull() {
  // Variable-width sections rise towards the bow and stern. Leave the deck open above the ribs.
  const positions: number[] = [];
  const sections = [
    [-3.6, 0.045, 0.92],
    [-2.8, 0.61, 0.6],
    [-1.6, 1.03, 0.47],
    [0, 1.17, 0.43],
    [1.6, 1.03, 0.48],
    [2.9, 0.53, 0.65],
    [3.5, 0.05, 0.93],
  ];
  const frames = sections.map(([z, w, rim]) => [
    [-w, rim, z],
    [-0.72 * w, 0.08, z],
    [-0.14 * w, -0.23, z],
    [0.14 * w, -0.23, z],
    [0.72 * w, 0.08, z],
    [w, rim, z],
  ]);
  for (let j = 0; j < frames.length - 1; j++)
    for (let i = 0; i < 5; i++) {
      const a = frames[j],
        b = frames[j + 1];
      positions.push(...a[i], ...b[i], ...b[i + 1], ...a[i], ...b[i + 1], ...a[i + 1]);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function River({ season }: { season: Season }) {
  const water = useRef<THREE.Group>(null);
  const float = useRef<THREE.Group>(null);
  const initial = useRef(WATER_LEVEL[season]);
  const hull = useMemo(boatHull, []);
  const ripples = useMemo(() => {
    const n = 128,
      data = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const u = (2 * Math.PI * x) / n,
          v = (2 * Math.PI * y) / n,
          index = (y * n + x) * 4;
        data.set([128 + 39 * Math.cos(3 * u + 5 * v + Math.sin(2 * v)), 128 + 52 * Math.sin(8 * v + Math.cos(u)), 246, 255], index);
      }
    const map = new THREE.DataTexture(data, n, n);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(24, 60);
    map.generateMipmaps = true;
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.needsUpdate = true;
    return map;
  }, []);
  useEffect(() => () => ripples.dispose(), [ripples]);
  useFrame((_, dt) => {
    if (!water.current || !float.current) return;
    water.current.position.y = THREE.MathUtils.damp(water.current.position.y, WATER_LEVEL[season], 3, dt);
    float.current.position.y = water.current.position.y + 0.12;
    ripples.offset.y = (ripples.offset.y + dt * 0.027) % 1;
  });
  return (
    <>
      <group ref={water} position={[0, initial.current, 0]}>
        <mesh rotation-x={-Math.PI / 2} position={[-43, 0, 0]}>
          <planeGeometry args={[125, 320]} />
          <meshStandardMaterial
            color={season === "akhet" ? "#4b7472" : "#3b7982"}
            normalMap={ripples}
            normalScale={RIPPLE_SCALE}
            roughness={0.49}
            metalness={0.08}
          />
        </mesh>
      </group>
      <group ref={float} position={[-30, initial.current + 0.12, -4]} rotation-y={-0.24}>
        <mesh geometry={hull} castShadow>
          <meshStandardMaterial color="#805434" side={THREE.DoubleSide} />
        </mesh>
        {[-1.6, 0, 1.6].map((z) => (
          <mesh key={z} position={[0, 0.39, z]}>
            <boxGeometry args={[1.92, 0.11, 0.32]} />
            <meshStandardMaterial color="#ac865a" />
          </mesh>
        ))}
        <mesh position={[0, 2, 0]}>
          <cylinderGeometry args={[0.055, 0.075, 4, 8]} />
          <meshStandardMaterial color="#725137" />
        </mesh>
        <mesh position={[0, 2.65, 0]} rotation-y={0.23}>
          <planeGeometry args={[2.7, 2]} />
          <meshStandardMaterial color="#e8d8af" side={THREE.DoubleSide} />
        </mesh>
      </group>
    </>
  );
}

export function NileWalkScene({ season }: { season: Season }) {
  const ground = useMemo(() => terrain(350, 320, 196, 192), []);
  const village = useMemo(settlement, []),
    trees = useMemo(palms, []),
    fields = useMemo(fieldEdges, []);
  const plants = useMemo(() => ({ peret: crops(false), shemu: crops(true) }), []);
  const collision = useMemo(() => [terrain(96, 90, 96, 90), ...village.solid, ...trees.solid], [village, trees]);
  useCollision(collision);
  const soil = usePbr("aerial_sand", [94, 86]),
    plaster = usePbr("white_plaster_02"),
    timber = usePbr("wood_table_001");
  return (
    <>
      <SkyLighting intensity={0.72} />
      <hemisphereLight args={["#fff3da", "#96826b", 0.58]} />
      <FollowSun dir={[-0.55, 0.75, 0.48]} color="#ffedcd" intensity={2.6} range={62} />
      <mesh geometry={ground} receiveShadow>
        <meshStandardMaterial {...soil} vertexColors roughness={1} />
      </mesh>
      <River season={season} />
      <mesh geometry={village.walls} castShadow receiveShadow>
        <meshStandardMaterial {...plaster} color="#c99363" />
      </mesh>
      <mesh geometry={village.wood} castShadow>
        <meshStandardMaterial {...timber} color="#785937" />
      </mesh>
      <mesh geometry={village.roofs} castShadow>
        <meshStandardMaterial {...timber} color="#c5ac77" />
      </mesh>
      <mesh geometry={village.pottery}>
        <meshStandardMaterial color="#b36d4d" side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={trees.trunks} castShadow>
        <meshStandardMaterial {...timber} color="#a1815b" />
      </mesh>
      <mesh geometry={trees.foliage} castShadow>
        <meshStandardMaterial vertexColors side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={fields.ridges} receiveShadow>
        <meshStandardMaterial color="#68503c" />
      </mesh>
      <mesh geometry={fields.sheaves} visible={season === "shemu"} castShadow>
        <meshStandardMaterial color="#d9b46b" />
      </mesh>
      <mesh geometry={plants.peret} visible={season === "peret"}>
        <meshStandardMaterial vertexColors side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={plants.shemu} visible={season === "shemu"}>
        <meshStandardMaterial vertexColors side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={village.harvest} visible={season === "shemu"} castShadow>
        <meshStandardMaterial color="#b49962" />
      </mesh>
    </>
  );
}
