// Low-poly toy models for everything in town, built from simple shapes with vertex colours
// so each kind is one geometry (drawn as one instanced mesh). Sizes match the core's kinds;
// vehicles face +z.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

type G = THREE.BufferGeometry;

function colorize(g: G, color: string | THREE.Color): G {
  const geo = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(color);
  const n = geo.getAttribute("position").count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) (arr[i * 3] = c.r), (arr[i * 3 + 1] = c.g), (arr[i * 3 + 2] = c.b);
  geo.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  geo.deleteAttribute("uv");
  return geo;
}

interface PartOpts {
  at?: [number, number, number];
  rot?: [number, number, number];
}

function P(g: G, color: string, o: PartOpts = {}): G {
  if (o.rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...o.rot)));
  if (o.at) g.translate(...o.at);
  return colorize(g, color);
}

const box = (w: number, h: number, d: number, color: string, x = 0, y = h / 2, z = 0) => P(new THREE.BoxGeometry(w, h, d), color, { at: [x, y, z] });
const cyl = (rt: number, rb: number, h: number, color: string, x = 0, y = h / 2, z = 0, seg = 10) => P(new THREE.CylinderGeometry(rt, rb, h, seg), color, { at: [x, y, z] });
const ball = (r: number, color: string, x = 0, y = r, z = 0, detail = 0) => P(new THREE.IcosahedronGeometry(r, detail), color, { at: [x, y, z] });
const wheel = (r: number, w: number, x: number, y: number, z: number) => P(new THREE.CylinderGeometry(r, r, w, 10), "#2b2b30", { at: [x, y, z], rot: [0, 0, Math.PI / 2] });

function merge(parts: G[]): G {
  const g = mergeGeometries(parts, false)!;
  g.computeVertexNormals();
  return g;
}

const TINTS = {
  car: ["#E4572E", "#2E86AB", "#F3F3F3", "#3D3D45", "#29BF12", "#A23B72", "#FF8C42", "#5B8DEF"],
  people: ["#E4572E", "#2E86AB", "#F3A712", "#29BF12", "#A23B72", "#FF8C42", "#3DCCC7", "#8F5CD8"],
  house: ["#F6D6AD", "#F3B6A6", "#B5D8CC", "#F7E3A1", "#C9C3F0", "#EFC7DA", "#D5E8B5", "#F0D0B0"],
};
export const tintsFor = (kind: string): string[] =>
  ["car", "van", "truck", "scooter", "bus"].includes(kind) ? TINTS.car : ["person", "kiosk", "stall", "cart"].includes(kind) ? TINTS.people : ["house", "shop", "apartment"].includes(kind) ? TINTS.house : [];

// Each builder makes the model in white where it should take the object's tint; the
// instance colour multiplies it.
const W = "#ffffff";
const glass = "#3c5a78";
const dark = "#2b2b30";

export const models: Record<string, () => G> = {
  cone: () => merge([cyl(0.03, 0.2, 0.5, "#FF7A1A"), cyl(0.11, 0.14, 0.08, "#ffffff", 0, 0.25), box(0.42, 0.04, 0.42, "#FF7A1A", 0, 0.02)]),
  person: () => merge([cyl(0.16, 0.2, 0.5, W, 0, 0.45), cyl(0.07, 0.07, 0.22, "#3a3a50", -0.07, 0.11), cyl(0.07, 0.07, 0.22, "#3a3a50", 0.07, 0.11), ball(0.13, "#E8B48C", 0, 0.8)]),
  bin: () => merge([cyl(0.22, 0.2, 0.55, "#3E8E5A"), cyl(0.24, 0.24, 0.06, "#2D6B43", 0, 0.58)]),
  hydrant: () => merge([cyl(0.12, 0.14, 0.45, "#D7263D"), ball(0.12, "#D7263D", 0, 0.47), cyl(0.05, 0.05, 0.3, "#B01E31", 0, 0.28, 0, 6)]),
  lamp: () => merge([cyl(0.05, 0.07, 2.3, "#4a4f5a"), box(0.5, 0.08, 0.16, "#4a4f5a", 0.2, 2.3), box(0.3, 0.1, 0.14, "#FFE9A8", 0.35, 2.22), cyl(0.16, 0.2, 0.1, "#4a4f5a", 0, 0.05)]),
  bench: () => merge([box(0.9, 0.08, 0.32, "#B07A44", 0, 0.42), box(0.9, 0.3, 0.06, "#B07A44", 0, 0.65, -0.15), box(0.06, 0.4, 0.3, "#3d3d45", -0.38, 0.2), box(0.06, 0.4, 0.3, "#3d3d45", 0.38, 0.2)]),
  crate: () => merge([box(0.55, 0.5, 0.55, "#C9925A"), box(0.57, 0.06, 0.57, "#A8743F", 0, 0.25)]),
  plant: () => merge([cyl(0.2, 0.15, 0.3, "#C8663E"), ball(0.26, "#4FA94D", 0, 0.48)]),
  scooter: () => merge([box(0.3, 0.3, 0.8, W, 0, 0.4), box(0.26, 0.12, 0.4, dark, 0, 0.62, -0.1), box(0.06, 0.45, 0.06, "#4a4f5a", 0, 0.75, 0.38), box(0.4, 0.05, 0.05, "#4a4f5a", 0, 0.98, 0.38), wheel(0.18, 0.08, 0, 0.18, 0.38), wheel(0.18, 0.08, 0, 0.18, -0.38)]),
  cart: () => merge([box(0.9, 0.35, 0.7, "#C9925A", 0, 0.55), wheel(0.25, 0.08, -0.48, 0.25, 0), wheel(0.25, 0.08, 0.48, 0.25, 0), box(0.95, 0.06, 0.8, W, 0, 1.25), cyl(0.03, 0.03, 0.6, "#4a4f5a", 0, 0.95, 0, 5), ball(0.12, "#F3A712", -0.2, 0.82), ball(0.12, "#E4572E", 0.15, 0.82), ball(0.12, "#29BF12", 0, 0.82, 0.15)]),
  tree: () => merge([cyl(0.12, 0.17, 1.2, "#7B5232"), ball(0.75, "#4FA94D", 0, 1.6, 0, 0), ball(0.55, "#62BD58", 0.25, 2.15, 0.1, 0), ball(0.45, "#3F9343", -0.3, 1.95, -0.2, 0)]),
  kiosk: () => merge([box(1.2, 1.2, 1.0, W, 0, 0.6), box(1.1, 0.5, 0.05, "#2b3a55", 0, 0.85, 0.5), box(1.45, 0.12, 1.3, "#E4572E", 0, 1.28), box(1.2, 0.35, 0.06, "#FFD23F", 0, 1.5, 0.5)]),
  auto: () => merge([box(0.95, 0.55, 1.6, "#2F2F2F", 0, 0.55), box(0.95, 0.45, 1.25, "#F3C613", 0, 0.55, 0.1), box(1.0, 0.08, 1.4, "#1E7A3A", 0, 1.33), box(0.08, 0.55, 0.08, "#2F2F2F", -0.45, 1.05, 0.6), box(0.08, 0.55, 0.08, "#2F2F2F", 0.45, 1.05, 0.6), box(0.85, 0.4, 0.05, glass, 0, 1.05, 0.72), wheel(0.2, 0.12, 0, 0.2, 0.7), wheel(0.2, 0.12, -0.42, 0.2, -0.5), wheel(0.2, 0.12, 0.42, 0.2, -0.5)]),
  car: () => merge([box(1.1, 0.5, 2.1, W, 0, 0.5), box(0.95, 0.42, 1.1, W, 0, 0.96, -0.1), box(0.98, 0.34, 1.0, glass, 0, 0.96, -0.1), wheel(0.24, 0.16, -0.55, 0.24, 0.65), wheel(0.24, 0.16, 0.55, 0.24, 0.65), wheel(0.24, 0.16, -0.55, 0.24, -0.65), wheel(0.24, 0.16, 0.55, 0.24, -0.65), box(0.9, 0.1, 0.05, "#FFE9A8", 0, 0.55, 1.06)]),
  taxi: () => merge([box(1.1, 0.5, 2.1, "#F6C90E", 0, 0.5), box(0.95, 0.42, 1.1, "#F6C90E", 0, 0.96, -0.1), box(0.98, 0.34, 1.0, glass, 0, 0.96, -0.1), box(0.4, 0.15, 0.25, "#2b2b30", 0, 1.25, -0.1), wheel(0.24, 0.16, -0.55, 0.24, 0.65), wheel(0.24, 0.16, 0.55, 0.24, 0.65), wheel(0.24, 0.16, -0.55, 0.24, -0.65), wheel(0.24, 0.16, 0.55, 0.24, -0.65)]),
  van: () => merge([box(1.2, 1.3, 2.4, W, 0, 0.9), box(1.22, 0.4, 0.6, glass, 0, 1.15, 0.9), wheel(0.26, 0.16, -0.6, 0.26, 0.75), wheel(0.26, 0.16, 0.6, 0.26, 0.75), wheel(0.26, 0.16, -0.6, 0.26, -0.75), wheel(0.26, 0.16, 0.6, 0.26, -0.75)]),
  fountain: () => merge([cyl(1.3, 1.35, 0.45, "#C9C2B6", 0, 0.22, 0, 16), cyl(1.1, 1.1, 0.05, "#58B4E8", 0, 0.42, 0, 16), cyl(0.2, 0.25, 0.9, "#C9C2B6", 0, 0.6), cyl(0.45, 0.2, 0.15, "#C9C2B6", 0, 1.05), ball(0.18, "#9ED8F5", 0, 1.2)]),
  stall: () => merge([box(1.6, 0.8, 1.0, "#B07A44", 0, 0.4), box(0.06, 1.0, 0.06, "#4a4f5a", -0.75, 1.3, 0.45), box(0.06, 1.0, 0.06, "#4a4f5a", 0.75, 1.3, 0.45), box(0.06, 1.0, 0.06, "#4a4f5a", -0.75, 1.3, -0.45), box(0.06, 1.0, 0.06, "#4a4f5a", 0.75, 1.3, -0.45), box(1.8, 0.1, 1.2, W, 0, 1.82), box(1.6, 0.06, 0.8, "#ffffff", 0, 1.89), ball(0.15, "#F3A712", -0.4, 0.92), ball(0.15, "#E4572E", 0, 0.92), ball(0.15, "#29BF12", 0.4, 0.92)]),
  bus: () => merge([box(1.6, 1.7, 4.0, W, 0, 1.15), box(1.62, 0.55, 3.7, glass, 0, 1.45, -0.05), box(1.5, 0.5, 0.05, glass, 0, 1.45, 2.0), box(1.62, 0.12, 4.02, "#ffffff", 0, 0.62), wheel(0.34, 0.2, -0.8, 0.34, 1.3), wheel(0.34, 0.2, 0.8, 0.34, 1.3), wheel(0.34, 0.2, -0.8, 0.34, -1.3), wheel(0.34, 0.2, 0.8, 0.34, -1.3)]),
  truck: () => merge([box(1.5, 1.4, 1.2, W, 0, 1.0, 1.35), box(1.4, 0.5, 0.05, glass, 0, 1.35, 1.96), box(1.6, 1.8, 2.5, "#E8E8EC", 0, 1.3, -0.5), wheel(0.34, 0.22, -0.78, 0.34, 1.35), wheel(0.34, 0.22, 0.78, 0.34, 1.35), wheel(0.34, 0.22, -0.78, 0.34, -1.2), wheel(0.34, 0.22, 0.78, 0.34, -1.2)]),
  house: () => {
    const roof = P(new THREE.ConeGeometry(2.0, 1.1, 4), "#B5483A", { at: [0, 2.15, 0], rot: [0, Math.PI / 4, 0] });
    return merge([box(2.6, 1.6, 2.4, W, 0, 0.8), roof, box(0.5, 0.9, 0.05, "#7B5232", 0, 0.45, 1.21), box(0.5, 0.45, 0.05, glass, -0.8, 1.0, 1.21), box(0.5, 0.45, 0.05, glass, 0.8, 1.0, 1.21), box(0.35, 0.7, 0.35, "#8a8a92", 0.7, 2.3, -0.4)]);
  },
  shop: () => merge([box(3.0, 2.4, 2.6, W, 0, 1.2), box(2.6, 1.0, 0.05, glass, 0, 0.75, 1.31), box(3.1, 0.15, 0.9, "#E4572E", 0, 1.5, 1.6), box(3.1, 0.12, 0.9, "#ffffff", 0, 1.38, 1.6), box(2.2, 0.45, 0.08, "#2b3a55", 0, 2.05, 1.32), box(3.1, 0.15, 2.7, "#9a8f86", 0, 2.45)]),
  apartment: () => {
    const parts = [box(3.6, 6.0, 3.4, W, 0, 3.0), box(3.7, 0.2, 3.5, "#9a8f86", 0, 6.05)];
    for (let f = 0; f < 5; f++) {
      parts.push(box(3.62, 0.5, 3.42, glass, 0, 0.9 + f * 1.1));
      parts.push(box(3.0, 0.08, 0.4, "#ffffff", 0, 0.62 + f * 1.1, 1.85));
    }
    return merge(parts);
  },
  office: () => {
    const parts = [box(3.8, 8.0, 3.8, "#7FA7C9", 0, 4.0), box(3.9, 0.3, 3.9, "#5d6f82", 0, 8.1)];
    for (let f = 0; f < 10; f++) parts.push(box(3.82, 0.12, 3.82, "#d9e6f0", 0, 0.6 + f * 0.75));
    parts.push(box(1.0, 0.8, 1.0, "#5d6f82", 0, 8.6));
    return merge(parts);
  },
  tower: () => {
    const parts = [box(4.4, 11.0, 4.4, "#5E7FA8", 0, 5.5), box(3.4, 2.0, 3.4, "#4b6688", 0, 12.0), box(0.2, 2.5, 0.2, "#c9c9d0", 0, 14.2)];
    for (let f = 0; f < 14; f++) parts.push(box(4.42, 0.1, 4.42, "#cfe0ef", 0, 0.6 + f * 0.75));
    return merge(parts);
  },
  clocktower: () => {
    const parts = [box(4.6, 1.0, 4.6, "#C9B79C", 0, 0.5), box(3.2, 9.0, 3.2, "#D9B48A", 0, 5.4), box(3.6, 2.6, 3.6, "#E3C9A1", 0, 10.9)];
    parts.push(P(new THREE.ConeGeometry(2.6, 3.0, 4), "#3D6B8E", { at: [0, 13.7, 0], rot: [0, Math.PI / 4, 0] }));
    for (const [x, z, ry] of [[0, 1.81, 0], [0, -1.81, Math.PI], [1.81, 0, Math.PI / 2], [-1.81, 0, -Math.PI / 2]] as const) {
      parts.push(P(new THREE.CylinderGeometry(1.0, 1.0, 0.06, 20), "#ffffff", { at: [x, 10.9, z], rot: [Math.PI / 2, 0, ry] }));
      parts.push(P(new THREE.BoxGeometry(0.08, 0.7, 0.04), "#2b2b30", { at: [x * 1.02, 11.1, z * 1.02], rot: [0, ry, 0] }));
    }
    for (let i = 0; i < 4; i++) parts.push(box(0.6, 1.6, 0.06, glass, 0, 3.5 + i * 1.6, 1.61));
    return merge(parts);
  },
  watertank: () => {
    const parts = [cyl(3.6, 3.6, 3.6, "#8FC7E8", 0, 9.6, 0, 20), P(new THREE.ConeGeometry(3.7, 1.2, 20), "#5E9EC4", { at: [0, 12.0, 0] }), cyl(3.7, 3.7, 0.25, "#5E9EC4", 0, 7.7, 0, 20)];
    for (const [x, z] of [[2.4, 2.4], [-2.4, 2.4], [2.4, -2.4], [-2.4, -2.4]]) parts.push(cyl(0.22, 0.28, 7.8, "#9a9aa3", x, 3.9, z, 8));
    parts.push(box(5.2, 0.18, 0.18, "#9a9aa3", 0, 4.0, 2.4), box(5.2, 0.18, 0.18, "#9a9aa3", 0, 4.0, -2.4), box(0.18, 0.18, 5.2, "#9a9aa3", 2.4, 4.0, 0), box(0.18, 0.18, 5.2, "#9a9aa3", -2.4, 4.0, 0));
    return merge(parts);
  },
  ferris: () => {
    const parts: G[] = [];
    parts.push(P(new THREE.TorusGeometry(4.6, 0.18, 6, 32), "#E4572E", { at: [0, 6.6, 0] }));
    parts.push(P(new THREE.TorusGeometry(1.0, 0.25, 6, 16), "#F3A712", { at: [0, 6.6, 0] }));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      parts.push(P(new THREE.BoxGeometry(0.1, 4.6, 0.1), "#f3f3f3", { at: [Math.cos(a) * 2.3, 6.6 + Math.sin(a) * 2.3, 0], rot: [0, 0, a - Math.PI / 2] }));
      parts.push(box(0.9, 0.8, 0.9, ["#2E86AB", "#29BF12", "#A23B72", "#FFD23F", "#FF8C42"][i % 5], Math.cos(a) * 4.6, 6.6 + Math.sin(a) * 4.6 - 0.8, 0));
    }
    for (const s of [-1, 1]) {
      parts.push(P(new THREE.BoxGeometry(0.3, 7.2, 0.3), "#5d6f82", { at: [s * 1.6, 3.3, 0.8], rot: [0, 0, s * 0.25] }));
      parts.push(P(new THREE.BoxGeometry(0.3, 7.2, 0.3), "#5d6f82", { at: [s * 1.6, 3.3, -0.8], rot: [0, 0, s * 0.25] }));
    }
    parts.push(box(5.0, 0.4, 3.0, "#C9C2B6", 0, 0.2));
    return merge(parts);
  },
};

/** The size each model was built at (footprint radius), for scaling to the core's objects. */
export const baseR: Record<string, number> = {
  cone: 0.22, person: 0.25, bin: 0.25, hydrant: 0.22, lamp: 0.3, bench: 0.45, crate: 0.35, plant: 0.3,
  scooter: 0.55, cart: 0.6, tree: 0.75, kiosk: 0.8, auto: 0.85, car: 1.05, taxi: 1.05, van: 1.2,
  fountain: 1.3, stall: 1.1, bus: 1.9, truck: 1.8, house: 1.8, shop: 2.0, apartment: 2.6, office: 2.8,
  tower: 3.4, clocktower: 4.2, watertank: 4.4, ferris: 5.0,
};
export const baseH: Record<string, number> = { house: 2.4, shop: 2.8, apartment: 6.0, office: 8.0, tower: 13.0 };
