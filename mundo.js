// El mundo 3D: altiplano al atardecer, La Raya con nieve y la Plaza de Armas de noche.
// Las texturas se calculan al cargar; no hay imágenes externas. 1 unidad = 1 metro.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Reflector } from "three/addons/objects/Reflector.js";

export const L = 900;
const V3 = THREE.Vector3, PI = Math.PI;
export const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mez = (a, b, t) => a + (b - a) * t;
const azar = (() => { let s = 2027; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const entre = (a, b) => a + azar() * (b - a);
const C = h => new THREE.Color(h);

/* ---------------- relieve ---------------- */

const hash = (x, y) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function ruido2(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return mez(mez(hash(i, j), hash(i + 1, j), a), mez(hash(i, j + 1), hash(i + 1, j + 1), a), b);
}
function fbm(x, y, o = 5) { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * ruido2(x, y); [x, y] = [x * 1.62 + y * 1.18 + 3.1, y * 1.62 - x * 1.18 + 7.7]; a *= .5; } return s; }
function crestas(x, y) {
  let s = 0, a = .55, w = 1;
  for (let i = 0; i < 6; i++) { let n = 1 - Math.abs(ruido2(x, y) * 2 - 1); n *= n * w; w = Math.min(1, n * 1.7); s += n * a; [x, y] = [x * 1.66 + y * 1.12 + 5.3, y * 1.66 - x * 1.12 + 1.9]; a *= .5; }
  return s;
}

export const viaX = s => (Math.sin(s * .0125) * 20 + Math.sin(s * .031) * 7) * suave(0, 60, s) * (1 - suave(L - 190, L - 70, s));
export const viaY = s => 30 * suave(110, 470, s) - 34 * suave(480, L - 90, s) + Math.sin(s * .04) * .9 * (1 - suave(L - 150, L - 90, s));

// Rompemuelles a la entrada y a la salida de cada ciudad, y baches en carretera [progresiva, lado de la rueda].
export const ROMPEMUELLES = [14, 26, 66, 79, 591, 604, 674, 687], BACHES = [[214, 1], [218, -1], [537, 1]], EJES = [3.6, -2.9];
const LOMO = .95, lomo = q => { for (const r of ROMPEMUELLES) { const d = (q - r) / LOMO; if (d > -1 && d < 1) return .15 * (1 - d * d) ** 1.3; } return 0; };
const pista = (q, l) => { let h = lomo(q); for (const [b, k] of BACHES) if (k === l) { const d = (q - b) / .8; if (d > -1 && d < 1) h -= .17 * (1 - d * d); } return h; };

const urbe = s => Math.max(1 - suave(82, 100, s), suave(580, 596, s) * (1 - suave(684, 702, s)));
export function altura(x, s) {
  const d = Math.abs(x - viaX(s)), plaza = suave(L - 90, L - 30, s), orilla = 7 + plaza * 54;
  const y = viaY(s) - .14;
  if (d < orilla) return y;
  const campo = 1 - plaza;
  const paso = suave(300, 470, s) * (1 - suave(560, 700, s));
  const suelo = (fbm(x * .07, s * .07, 3) - .42) * 2.4 * suave(orilla, orilla + 12, d) - .35 * suave(orilla, orilla + 2, d) * (1 - suave(orilla + 2, orilla + 6, d));
  const u = urbe(s), llano = 1 - u * (1 - suave(44, 75, d)), lejos = 1 - u * (1 - suave(48, 150, d));
  const loma = fbm(x * .011 + 4, s * .011, 4) * mez(20, 34, paso) * suave(orilla + 6, orilla + 90, d);
  const wx = x + fbm(x * .008, s * .008, 3) * 60;
  const cerro = Math.pow(crestas(wx * .0042 + 9, s * .0042 + 2), 1.55) * mez(95, 175, paso) * suave(orilla + 28, orilla + 250, d);
  const ciudad = plaza * (fbm(x * .013, s * .013, 4) * 34 + 26) * suave(orilla, orilla + 130, d);
  return y + suelo * llano + (loma + cerro) * campo * lejos + ciudad;
}
const terreno = (x, s) => {
  const h = altura(x, s), f = suave(L + 84, L + 260, s);
  return f ? Math.max(h, viaY(s)) + f * (34 + fbm(x * .012, s * .012, 4) * 62) * suave(L + 84, L + 170, s) : h;
};

/* ---------------- texturas calculadas ---------------- */

const N = 512, MASK = N - 1;
const periodico = (x, y, per) => {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), m = q => ((q % per) + per) % per;
  return mez(mez(hash(m(i) + per, m(j)), hash(m(i + 1) + per, m(j)), a), mez(hash(m(i) + per, m(j + 1)), hash(m(i + 1) + per, m(j + 1)), a), b);
};
const RA = new Float32Array(N * N), RB = new Float32Array(N * N);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  let a = 0, b = 0, w = .5;
  for (let o = 0, p = 4; o < 6; o++, p *= 2) { a += w * periodico(i / N * p, j / N * p, p); w *= .55; }
  w = .5; for (let o = 0, p = 48; o < 3; o++, p *= 2) { b += w * periodico(i / N * p, j / N * p, p); w *= .55; }
  RA[j * N + i] = Math.min(1, Math.max(0, (a - .28) * 1.85)); RB[j * N + i] = Math.min(1, b * 1.15);
}
const ra = (i, j) => RA[(j & MASK) * N + (i & MASK)], rb = (i, j) => RB[(j & MASK) * N + (i & MASK)];
const RUIDO = (() => {
  const d = new Uint8Array(N * N * 4), h = (i, j) => ra(i, j) + rb(i, j) * .35;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = (j * N + i) * 4;
    d[k] = ra(i, j) * 255; d[k + 1] = rb(i, j) * 255; d[k + 2] = 128 + Math.max(-127, Math.min(127, (h(i + 1, j) - h(i - 1, j)) * 420)); d[k + 3] = 128 + Math.max(-127, Math.min(127, (h(i, j + 1) - h(i, j - 1)) * 420));
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
})();

// fn(i, j, sal) escribe color lineal 0-1, altura y rugosidad en sal.
function superficie(fn, metros, fuerza = 2, extra = {}) {
  const col = new Uint8Array(N * N * 4), nor = new Uint8Array(N * N * 4), rug = new Uint8Array(N * N * 4), h = new Float32Array(N * N), s = { r: 0, g: 0, b: 0, h: 0, k: .9 };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    s.k = .9; fn(i, j, s); const k = j * N + i;
    h[k] = s.h; col[k * 4] = Math.pow(Math.max(0, s.r), 1 / 2.2) * 255; col[k * 4 + 1] = Math.pow(Math.max(0, s.g), 1 / 2.2) * 255; col[k * 4 + 2] = Math.pow(Math.max(0, s.b), 1 / 2.2) * 255; col[k * 4 + 3] = 255;
    rug[k * 4 + 1] = s.k * 255; rug[k * 4 + 3] = 255;
  }
  const H = (i, j) => h[(j & MASK) * N + (i & MASK)], v = new V3();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    v.set((H(i - 1, j) - H(i + 1, j)) * fuerza, (H(i, j - 1) - H(i, j + 1)) * fuerza, 1).normalize(); const k = (j * N + i) * 4;
    nor[k] = v.x * 127 + 128; nor[k + 1] = v.y * 127 + 128; nor[k + 2] = v.z * 127 + 128; nor[k + 3] = 255;
  }
  const t = (d, srgb) => { const x = new THREE.DataTexture(d, N, N); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.minFilter = THREE.LinearMipmapLinearFilter; x.magFilter = THREE.LinearFilter; x.generateMipmaps = true; x.anisotropy = 8; if (srgb) x.colorSpace = THREE.SRGBColorSpace; x.repeat.set(1 / metros, 1 / (extra.alto ?? metros)); x.needsUpdate = true; return x; };
  const { alto, ...resto } = extra;
  return new THREE.MeshStandardMaterial({ map: t(col, true), normalMap: t(nor), roughnessMap: t(rug), roughness: 1, metalness: 0, ...resto });
}
function lienzo(w, h, pinta, srgb = true) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; pinta(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const halo = lienzo(128, 128, c => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "#fff"); g.addColorStop(.18, "rgba(255,255,255,.55)"); g.addColorStop(.5, "rgba(255,255,255,.12)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
const sombraBlanda = lienzo(64, 64, c => { const g = c.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, "rgba(0,0,0,.8)"); g.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });

// el tamaño de letra más grande que entra en ese ancho
const calza = (c, texto, ancho, tope) => { c.font = "900 100px Overpass, Arial"; c.font = `900 ${Math.min(tope, Math.floor(ancho * 50 / c.measureText(texto).width) * 2)}px Overpass, Arial`; };
const M = {};
async function materiales(respira) {
  // asfalto con áridos, huellas, grietas y pintura gastada: 8.4 m x 12 m
  await respira();
  M.asfalto = superficie((i, j, s) => {
    const x = i / N * 8.4 - 4.2, y = j / N * 12, g = rb(i * 3, j * 4), m = ra(i, j), f = ra(i * 2 + 90, j * 2);
    const huella = Math.exp(-Math.pow((Math.abs(Math.abs(x) - 1.8) - .85) / .38, 2));
    let b = .042 + g * .034 + m * .022 + huella * .012;
    const grieta = Math.abs(ra(i + 200, j + 77) - .5) < .0045 && m > .55 ? 1 : 0;
    b *= 1 - grieta * .7; s.r = b * 1.03; s.g = b; s.b = b * .97; s.h = g * .55 - grieta * .8; s.k = .93 - huella * .16;
    const borde = Math.abs(Math.abs(x) - 3.62) < .07, eje = Math.abs(x) < .07 && y < 4.5;
    if ((borde || eje) && f + g * .5 > .42) { const p = .5 + g * .22; if (eje) { s.r = p * 1.02; s.g = p * .56; s.b = p * .06; } else { s.r = p; s.g = p * .98; s.b = p * .9; } s.h += .25; s.k = .7; }
  }, 8.4, .75, { alto: 12 });
  M.asfalto.map.repeat.set(1, 1); M.asfalto.normalMap.repeat.set(1, 1); M.asfalto.roughnessMap.repeat.set(1, 1);
  await respira();
  M.grava = superficie((i, j, s) => { const g = rb(i, j), m = ra(i, j), b = .1 + g * .16 + m * .05; s.r = b * 1.12; s.g = b * .95; s.b = b * .74; s.h = g * 1.5; }, 2.4, 3);
  await respira();
  M.adobe = superficie((i, j, s) => {
    const fila = Math.floor(j / 32), x = i + (fila % 2) * 32, u = x % 64, v = j % 32, junta = u < 3 || v < 3, t = hash((x >> 6) % 8, fila), n = ra(i, j), g = rb(i, j), caida = ra(i * 2, j * 2 + 60) > .72;
    let b = .2 + t * .07 + n * .1 + g * .05; if (caida) b *= 1.07; if (junta && !caida) b *= .7; b *= mez(.86, 1.08, ra(i + 40, j * 3));
    s.r = b * 1.25; s.g = b * .86; s.b = b * .57; s.h = g * .4 + n * .7 + (junta && !caida ? 0 : .7) + t * .2;
  }, 3.2, 2.2, { vertexColors: true });
  await respira();
  M.calamina = superficie((i, j, s) => { const o = Math.sin(i / N * PI * 2 * 16), ox = suave(.42, 1.05, ra(i, j >> 1) + rb(i, j) * .22) * .8, b = .25 + ra(i + 50, j) * .07; s.r = mez(b, .22, ox); s.g = mez(b * 1.03, .085, ox); s.b = mez(b * 1.06, .035, ox); s.h = o * 2.2; s.k = mez(.42, .9, ox); }, 1.8, 1.4, { side: THREE.DoubleSide, metalness: .35 });
  await respira();
  M.piedra = superficie((i, j, s) => {
    const f = Math.floor(j / 64), anchos = [128, 102.4, 170.66, 128, 102.4, 128, 170.66, 128][f], x = (i + hash(f, 9) * 300) % N, u = x % anchos, v = j % 64, t = hash(Math.floor(x / anchos), f + 40), n = ra(i, j), g = rb(i, j);
    const e = Math.min(u, anchos - u, v, 64 - v), junta = 1 - suave(1, 4.5, e), b = .23 + t * .11 + n * .09 + g * .05 - junta * .13 - suave(.62, .9, ra(i * 2 + 31, j)) * .06;
    s.r = b * 1.16; s.g = b * .78; s.b = b * .56; s.h = n * 1.1 + g * .5 + t * .5 - junta * 1.8; s.k = .86;
  }, 6.4, 2);
  await respira();
  M.adoquin = superficie((() => {
    const K = 14, pts = []; for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) pts.push([(b + .5 + (a % 2) * .5 + (hash(a, b) - .5) * .35), (a + .5 + (hash(b, a + 50) - .5) * .35), hash(a + 7, b + 3)]);
    return (i, j, s) => {
      const x = i / N * K, y = j / N * K; let d1 = 9, d2 = 9, t = 0;
      const ca = Math.floor(y), cb = Math.floor(x);
      for (let a = ca - 1; a <= ca + 1; a++) for (let b = cb - 2; b <= cb + 1; b++) {
        const p = pts[((a + K) % K) * K + ((b + K) % K)], dx = p[0] + (b - ((b + K) % K)) - x, dy = p[1] + (a - ((a + K) % K)) - y, d = Math.max(Math.abs(dx), Math.abs(dy)) * .6 + Math.hypot(dx, dy) * .4;
        if (d < d1) { d2 = d1; d1 = d; t = p[2]; } else if (d < d2) d2 = d;
      }
      const e = suave(.02, .2, d2 - d1), n = ra(i, j), g = rb(i, j), b = (.075 + t * .075 + n * .04 + g * .02) * mez(.35, 1, e); s.r = b * 1.06; s.g = b; s.b = b * .93; s.h = e * 2.6 + g * .4 + t * .5; s.k = mez(.95, .5, e);
    };
  })(), 4.2, 1.8);
  await respira();
  M.teja = superficie((i, j, s) => { const u = (i % 32) / 32, v = (j % 51.2) / 51.2, t = hash(i >> 5, Math.floor(j / 51.2)), n = ra(i, j), b = .15 + t * .12 + n * .09; s.r = b * 1.5; s.g = b * .66; s.b = b * .42; s.h = Math.sin(u * PI) * 5 + v * 3; const q = v < .08 ? .45 : 1; s.r *= q; s.g *= q; s.b *= q; }, 4, 1.2, { side: THREE.DoubleSide });
  await respira();
  M.cal = superficie((i, j, s) => { const n = ra(i, j), g = rb(i, j), m = suave(.62, .88, ra(i + 130, j * 2)), b = .56 + n * .12 - m * .16; s.r = b; s.g = b * .93; s.b = b * .8; s.h = g * .7 + n; }, 5, 1.2);
  await respira();
  M.roca = superficie((i, j, s) => { const n = ra(i, j), g = rb(i, j), b = .11 + n * .12 + g * .05; s.r = b * 1.05; s.g = b; s.b = b * .93; s.h = n * 4 + g; }, 2, 2);
  M.madera = new THREE.MeshStandardMaterial({ color: "#12323a", roughness: .62 });
  M.puerta = new THREE.MeshStandardMaterial({ color: "#2a1710", roughness: .7 });
  M.hierro = new THREE.MeshStandardMaterial({ color: "#0d1012", roughness: .45, metalness: .8 });
  M.zinc = new THREE.MeshStandardMaterial({ color: "#90979b", roughness: .42, metalness: .85 });
  M.poste = new THREE.MeshStandardMaterial({ color: "#5a4a3c", roughness: .95 });
  await respira();
  M.ladrillo = superficie((i, j, s) => { const f = Math.floor(j / 25.6), x = (i + (f % 2) * 32) % N, u = x % 64, v = j % 25.6, junta = u < 4 || v < 4.5, t = hash((x >> 6), f), n = ra(i, j), g = rb(i, j), b = .2 + t * .1 + n * .08 + g * .04; if (junta) { const k = .27 + g * .1 + n * .06; s.r = k; s.g = k * .95; s.b = k * .87; s.h = 0; } else { s.r = b * 1.5; s.g = b * .62; s.b = b * .36; s.h = 1.3 + g * .4; } const m = suave(.6, .9, ra(i * 2 + 70, j)) * .3; s.r *= 1 - m; s.g *= 1 - m; s.b *= 1 - m; }, 2, 1.6);
  await respira();
  M.concreto = superficie((i, j, s) => { const n = ra(i, j), g = rb(i, j), b = .22 + n * .13 + g * .05 - suave(.6, .85, ra(i * 2 + 9, j * 3)) * .07; s.r = b * 1.03; s.g = b; s.b = b * .94; s.h = g + n * .6; }, 3, 1.1);
  M.vidrio = new THREE.MeshStandardMaterial({ color: "#0d161b", roughness: .09, metalness: .6 });
  M.pinta = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .1 });
  M.oxido = new THREE.MeshStandardMaterial({ color: "#5c2f1c", roughness: .9 });
  M.tanque = new THREE.MeshStandardMaterial({ color: "#121416", roughness: .45 });
  M.farola = new THREE.MeshBasicMaterial({ color: "#fff" });
  // interior de tienda: estantes con mercadería, mostrador, fluorescente y tendera
  const tt = lienzo(1024, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#e9c98d"); g.addColorStop(.6, "#a9793f"); g.addColorStop(1, "#3a2412"); c.fillStyle = g; c.fillRect(0, 0, w, h);
    const tono = ["#8c2b20", "#c79a2c", "#2f5f86", "#d9cfb8", "#3f7048", "#a85a22", "#6b3a66", "#e0ded6", "#1f2a33"];
    for (let y = 84; y < 370; y += 72) { c.fillStyle = "#2b1a0d"; c.fillRect(0, y + 54, w, 9); for (let x = 4; x < w; ) { const a = 9 + azar() * 24, b = 22 + azar() * 30; c.fillStyle = tono[Math.floor(azar() * 9)]; c.globalAlpha = .82; c.beginPath(); c.roundRect(x, y + 54 - b, a, b, azar() > .5 ? 5 : 1); c.fill(); c.fillStyle = "#fff6"; c.fillRect(x + a * .2, y + 54 - b * .6, a * .6, b * .22); c.globalAlpha = 1; x += a + (azar() > .9 ? 26 : 2); } }
    c.fillStyle = "#fffbe8"; for (const x of [90, 610]) c.fillRect(x, 26, 300, 12); c.fillStyle = "#4a2c16"; c.fillRect(0, 392, w, 120); c.fillStyle = "#7a4d28"; c.fillRect(0, 384, w, 16);
    for (const x of [330, 860]) { c.fillStyle = "#20304a"; c.beginPath(); c.roundRect(x - 40, 262, 80, 126, 26); c.fill(); c.fillStyle = "#8a5a3c"; c.beginPath(); c.arc(x, 236, 25, 0, 7); c.fill(); c.fillStyle = "#120b08"; c.beginPath(); c.arc(x, 229, 27, PI, 0); c.fill(); }
    for (let i = 0; i < 12; i++) { c.fillStyle = tono[i % 9]; c.fillRect(30 + i * 82, 410 + (i % 3) * 6, 58, 92); }
  }); tt.wrapS = THREE.RepeatWrapping; tt.repeat.set(1 / 4.8, 1 / 2.35);
  M.tienda = new THREE.MeshStandardMaterial({ map: tt, emissive: "#fff", emissiveMap: tt, emissiveIntensity: .8, roughness: .9 });
  M.barro = new THREE.MeshStandardMaterial({ color: "#7d4a30", roughness: .7 });
  M.negro = new THREE.MeshStandardMaterial({ color: "#040404", roughness: 1 });
  M.oro = new THREE.MeshStandardMaterial({ color: "#c98f2a", roughness: .28, metalness: 1 });
  M.ventana = new THREE.MeshStandardMaterial({ color: "#1a0f06", emissive: "#ff9a3d", emissiveIntensity: 2.4, roughness: .2 });
  M.foco = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 5.6, 2.6) });
}

// Baña la piedra con luz de reflectores puestos al pie del muro.
function iluminarDesdeAbajo(material, base, dir, fuerza, paso, uni) {
  const m = material.clone();
  m.onBeforeCompile = sh => {
    sh.uniforms.uLuz = uni;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vMundo;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvMundo=(modelMatrix*vec4(transformed,1.)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vMundo;uniform float uLuz;")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      { float h=max(vMundo.y-(${base.toFixed(2)}),0.); float eje=${Math.abs(dir.x) > .5 ? "vMundo.z" : "vMundo.x"};
        float charco=.5+.5*cos(eje*${(2 * PI / paso).toFixed(4)}); float haz=exp(-h*.052)*mix(1.,.45+.8*charco,exp(-h*.09))*smoothstep(0.,1.4,h+.5);
        vec3 l=normalize((viewMatrix*vec4(${(dir.x * .84).toFixed(3)},-.54,${(dir.z * .84).toFixed(3)},0.)).xyz);
        totalEmissiveRadiance+=diffuseColor.rgb*mix(vec3(1.,.56,.24),vec3(1.,.42,.13),min(h*.03,1.))*haz*pow(max(dot(normal,l),0.),1.15)*uLuz*${fuerza.toFixed(2)}; }`);
  };
  m.customProgramCacheKey = () => ["pared", base, dir.x, dir.z, fuerza, paso].join();
  return m;
}

/* ---------------- geometrías a escala, agrupadas por material ---------------- */

const bx = (w, h, d) => { const g = new THREE.BoxGeometry(w, h, d), u = g.attributes.uv, t = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; for (let i = 0; i < 24; i++) { const [a, b] = t[i >> 2]; u.setXY(i, u.getX(i) * a, u.getY(i) * b); } return g; };
const cl = (r1, r2, h, n = 14) => { const g = new THREE.CylinderGeometry(r1, r2, h, n), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * r2 * 6.28, u.getY(i) * h); return g; };
const esf = (r, n = 14, arriba = false) => { const g = new THREE.SphereGeometry(r, n, Math.ceil(n * .6), 0, PI * 2, 0, arriba ? PI / 2 : PI), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * r * 6.28, u.getY(i) * r * 3.1); return g; };
const cap = (r, l, n = 8) => new THREE.CapsuleGeometry(r, l, 3, n);
const torno = (p, n = 16) => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), n);
function muroConArcos(w, h, e, arcos) {
  const s = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]].map(p => new THREE.Vector2(...p)));
  for (const [x, a, alto, y0 = 0] of arcos) { const p = new THREE.Path(); p.moveTo(x - a / 2, y0 + .001); p.lineTo(x + a / 2, y0 + .001); p.lineTo(x + a / 2, y0 + alto - a / 2); p.absarc(x, y0 + alto - a / 2, a / 2, 0, PI, false); p.lineTo(x - a / 2, y0 + .001); s.holes.push(p); }
  const g = new THREE.ExtrudeGeometry(s, { depth: e, bevelEnabled: false, curveSegments: 10 }); g.translate(0, 0, -e); return g;
}
class Fardo {
  constructor(padre) { this.padre = padre; this.l = new Map(); }
  add(mat, g, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, color = null) {
    g = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")), new V3(1, 1, 1)));
    if (mat.vertexColors) { const n = g.attributes.position.count, a = new Float32Array(n * 3), c = color ?? new THREE.Color(1, 1, 1); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute("color", new THREE.BufferAttribute(a, 3)); }
    g.clearGroups(); if (!this.l.has(mat)) this.l.set(mat, []); this.l.get(mat).push(g); return this;
  }
  fin(sombra = true) { for (const [m, gs] of this.l) { const o = new THREE.Mesh(mergeGeometries(gs), m); o.castShadow = sombra; o.receiveShadow = true; this.padre.add(o); } return this.padre; }
}

/* ---------------- escultura: superficies orgánicas de una sola pieza ---------------- */

// Distancia a un hueso con grosor variable, y unión blanda entre volúmenes.
const hue = (x, y, z, ax, ay, az, bx, by, bz, ra, rb) => { const ux = bx - ax, uy = by - ay, uz = bz - az, vx = x - ax, vy = y - ay, vz = z - az, h = Math.min(1, Math.max(0, (vx * ux + vy * uy + vz * uz) / (ux * ux + uy * uy + uz * uz))); return Math.hypot(vx - ux * h, vy - uy * h, vz - uz * h) - (ra + (rb - ra) * h); };
const une = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
// Convierte una función de distancia en malla (surface nets).
function esculpir(f, [x0, y0, z0], [x1, y1, z1], c, pinta) {
  const nx = Math.ceil((x1 - x0) / c) + 1, ny = Math.ceil((y1 - y0) / c) + 1, nz = Math.ceil((z1 - z0) / c) + 1, V = new Float32Array(nx * ny * nz), I = new Int32Array(nx * ny * nz).fill(-1), en = (i, j, k) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) V[en(i, j, k)] = f(x0 + i * c, y0 + j * c, z0 + k * c);
  const pos = [], nor = [], uv = [], col = [], ix = [], ar = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], v = new Float32Array(8), g = c * .35;
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let d = 0; for (let q = 0; q < 8; q++) { v[q] = V[en(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (v[q] < 0) d++; } if (!d || d === 8) continue;
    let X = 0, Y = 0, Z = 0, m = 0; for (const [a, b] of ar) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); X += mez(a & 1, b & 1, t); Y += mez(a >> 1 & 1, b >> 1 & 1, t); Z += mez(a >> 2, b >> 2, t); m++; }
    X = x0 + (i + X / m) * c; Y = y0 + (j + Y / m) * c; Z = z0 + (k + Z / m) * c; I[en(i, j, k)] = pos.length / 3; pos.push(X, Y, Z); uv.push(X + Z, Y);
    const a = f(X + g, Y, Z) - f(X - g, Y, Z), b = f(X, Y + g, Z) - f(X, Y - g, Z), e = f(X, Y, Z + g) - f(X, Y, Z - g), l = Math.hypot(a, b, e) || 1; nor.push(a / l, b / l, e / l); if (pinta) col.push(...pinta(X, Y, Z));
  }
  const cara = (a, b, d, e, fuera) => fuera ? ix.push(a, b, d, a, d, e) : ix.push(a, d, b, a, e, d);
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const o = V[en(i, j, k)] < 0;
    if (o !== V[en(i + 1, j, k)] < 0) cara(I[en(i, j - 1, k - 1)], I[en(i, j, k - 1)], I[en(i, j, k)], I[en(i, j - 1, k)], o);
    if (o !== V[en(i, j + 1, k)] < 0) cara(I[en(i - 1, j, k - 1)], I[en(i - 1, j, k)], I[en(i, j, k)], I[en(i, j, k - 1)], o);
    if (o !== V[en(i, j, k + 1)] < 0) cara(I[en(i - 1, j - 1, k)], I[en(i, j - 1, k)], I[en(i, j, k)], I[en(i - 1, j, k)], o); }
  const s = new THREE.BufferGeometry(), at = (n, a, t) => s.setAttribute(n, new THREE.Float32BufferAttribute(a, t)); at("position", pos, 3); at("normal", nor, 3); at("uv", uv, 2); if (pinta) at("color", col, 3); s.setIndex(ix); return s;
}

/* ================================================================== */

// Se arma por partes: respira() devuelve el control entre una y otra para que el cuaderno siga vivo.
export async function crearMundo(caja, PARADAS, quieto, respira = async () => {}) {
  const movil = Math.min(innerWidth, innerHeight) < 700;
  const uT = { value: 0 }, uLuz = { value: 0 }, uViento = { value: 1 }, uEsc = { value: 1 }, uFarol = { value: 0 }, chimeneas = [];
  const SOL0 = new V3(-.84, .235, -.49).normalize();

  // Bruma con perspectiva aérea: más cálida en dirección al sol. fogFar = alcance, fogNear = brillo solar.
  THREE.ShaderChunk.fog_pars_vertex = "#ifdef USE_FOG\nvarying vec3 vBruma;\n#endif";
  THREE.ShaderChunk.fog_vertex = "#ifdef USE_FOG\nvBruma=mvPosition.xyz;\n#endif";
  THREE.ShaderChunk.fog_pars_fragment = "#ifdef USE_FOG\nuniform vec3 fogColor;uniform float fogNear;uniform float fogFar;varying vec3 vBruma;\n#endif";
  THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  { vec3 fd=normalize((vec4(vBruma,0.)*viewMatrix).xyz); float ff=1.-exp(-pow(length(vBruma)/fogFar,1.4)); float fg=pow(max(dot(fd,vec3(${SOL0.x},.12,${SOL0.z})),0.),4.);
    gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor+fogNear*fg*vec3(1.,.42,.13),ff*.96); }\n#endif`;

  await materiales(respira);
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
  renderer.debug.checkShaderErrors = false; // esa revisión obliga a esperar cada material durante la carga
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setPixelRatio(Math.min(devicePixelRatio, movil ? 1.6 : 1.5));
  caja.append(renderer.domElement);

  const escena = new THREE.Scene(); escena.fog = new THREE.Fog("#fff", .5, 400);
  const camara = new THREE.PerspectiveCamera(58, 1, .3, 2600); camara.layers.enable(1); // la capa 1 no se repite en el reflejo

  /* ---------- cielo ---------- */
  const uc = { cenit: { value: C("#fff") }, horiz: { value: C("#fff") }, brillo: { value: C("#fff") }, noche: { value: 0 }, sol: { value: SOL0.clone() }, ruido: { value: RUIDO }, t: uT, ciudad: { value: 0 } };
  const matCielo = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: uc,
    vertexShader: "varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `varying vec3 d;uniform vec3 cenit,horiz,brillo,sol;uniform float noche,t,ciudad;uniform sampler2D ruido;
    void main(){ vec3 v=normalize(d); float h=max(v.y,0.); float g=max(dot(v,sol),0.);
      vec3 c=mix(horiz,cenit,1.-exp(-h*3.4)); c+=brillo*(pow(g,5.)*.42*exp(-h*2.2)+pow(g,40.)*.8); c+=brillo*smoothstep(.99965,.9998,g)*40.*step(0.,sol.y);
      c+=horiz*.35*exp(-h*14.);
      if(v.y>.015){ vec2 p=v.xz/(v.y+.16); vec2 q=p*.052+vec2(t*.0009,0.);
        float n=texture2D(ruido,q,0.).r*.62+texture2D(ruido,q*2.7+.3,0.).r*.28+texture2D(ruido,q*9.,0.).g*.1;
        vec2 hs=normalize(sol.xz+1e-4)*.011; float m=texture2D(ruido,q+hs,0.).r*.62+texture2D(ruido,(q+hs)*2.7+.3,0.).r*.28+.05;
        float cob=smoothstep(.5,.74,n)*smoothstep(.015,.13,v.y); float luz=clamp(.42+(n-m)*3.4+pow(g,3.)*.6,0.,1.4);
        vec3 nube=mix(mix(horiz,cenit,.55)*.62,horiz*.55+brillo*.75,luz); nube+=brillo*pow(g,9.)*(1.-smoothstep(.5,.66,n))*1.2; c=mix(c,nube,cob*mix(.9,.55,noche));
        float banda=exp(-pow(dot(v,normalize(vec3(.55,-.42,.5)))*3.6,2.)); float via=texture2D(ruido,v.xy*.55+v.z*.3,0.).r; float vb=texture2D(ruido,v.zy*2.1,0.).r;
        c+=noche*(1.-cob)*banda*vec3(.034,.036,.05)*(.25+via*via*2.2)*(.35+vb); }
      c+=ciudad*vec3(.20,.085,.028)*exp(-h*5.5);
      gl_FragColor=vec4(v.y<0.?mix(c,horiz*.5,min(-v.y*6.,1.)):c,1.); }`
  });
  const domo = new THREE.Mesh(new THREE.SphereGeometry(1800, 40, 24), matCielo); domo.renderOrder = -10; domo.frustumCulled = false; escena.add(domo);
  const escCielo = new THREE.Scene(); escCielo.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), matCielo));
  const pmrem = new THREE.PMREMGenerator(renderer); let ambiente = null, pAmb = -1;

  const est = [], ec = []; for (let i = 0; i < 2600; i++) { const v = new V3().set(entre(-1, 1), entre(.02, 1), entre(-1, 1)).normalize().multiplyScalar(1500), b = Math.pow(azar(), 5) * 3 + .22, k = azar(); est.push(v.x, v.y, v.z); ec.push(b * (k > .8 ? 1.15 : .95), b, b * (k < .3 ? 1.35 : 1)); }
  const gEst = new THREE.BufferGeometry(); gEst.setAttribute("position", new THREE.Float32BufferAttribute(est, 3)); gEst.setAttribute("color", new THREE.Float32BufferAttribute(ec, 3));
  const estrellas = new THREE.Points(gEst, new THREE.PointsMaterial({ size: 2.4, sizeAttenuation: false, vertexColors: true, map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); estrellas.frustumCulled = false; estrellas.renderOrder = -9; escena.add(estrellas);

  const sol = new THREE.DirectionalLight("#fff", 4); sol.castShadow = true; sol.shadow.mapSize.set(movil ? 1024 : 2048, movil ? 1024 : 2048);
  Object.assign(sol.shadow.camera, { left: -58, right: 58, top: 58, bottom: -58, near: 1, far: 330 }); sol.shadow.bias = -.0006; sol.shadow.normalBias = .06; sol.shadow.radius = 3; escena.add(sol, sol.target);

  await respira();
  /* ---------- tramos: solo se trabaja con lo que está cerca del bus ---------- */
  // Cada pieza se ordena por progresiva y en cada cuadro se dibuja únicamente la ventana visible.
  // La sombra usa una ventana más corta, porque el mapa de sombras no llega más lejos.
  const tramos = [], publico = []; let entero = true;
  const primero = (n, f) => { let a = 0, b = n; while (a < b) { const m = (a + b) >> 1; f(m) ? b = m : a = m + 1; } return a; };
  function porTramos(o) {
    const g = o.geometry, u = o.isPoints ? 1 : 3, P = g.attributes.position, I = g.index, n = Math.floor((I ? I.count : P.count) / u); if (n < 200) return;
    const a = new Float32Array(n), b = new Float32Array(n), ord = new Uint32Array(n);
    for (let i = 0; i < n; i++) { let m = Infinity, x = -Infinity; for (let j = 0; j < u; j++) { const q = -P.getZ(I ? I.getX(i * u + j) : i * u + j); if (q < m) m = q; if (q > x) x = q; } a[i] = m; b[i] = x; ord[i] = i; }
    ord.sort((x, y) => a[x] - a[y]);
    if (I) { const v = new I.array.constructor(I.count); ord.forEach((k, i) => { for (let j = 0; j < u; j++) v[i * u + j] = I.array[k * u + j]; }); I.array.set(v); }
    else for (const k in g.attributes) { const t = g.attributes[k], w = t.itemSize * u, v = new t.array.constructor(n * w); ord.forEach((d, i) => { for (let j = 0; j < w; j++) v[i * w + j] = t.array[d * w + j]; }); t.array.set(v); }
    const A = Float32Array.from(ord, k => a[k]), B = Float32Array.from(ord, k => b[k]); for (let i = 1; i < n; i++) B[i] = Math.max(B[i], B[i - 1]);
    let v0 = 0, v1 = n, s0 = 0, s1 = n; o.frustumCulled = false;
    o.onBeforeRender = () => g.setDrawRange(v0 * u, (v1 - v0) * u); o.onBeforeShadow = () => g.setDrawRange(s0 * u, (s1 - s0) * u);
    tramos.push((q0, q) => { if (entero) { v0 = s0 = 0; v1 = s1 = n; o.visible = true; return; } v0 = primero(n, i => B[i] >= q0); v1 = Math.max(v0, movil ? primero(n, i => A[i] > q + 520) : n); s0 = primero(n, i => B[i] >= q - 75); s1 = Math.max(s0, primero(n, i => A[i] > q + 150)); o.visible = v1 > v0 || (o.castShadow && s1 > s0); });
  }
  function porPiezas(o, lejos) {
    const M0 = o.instanceMatrix.array, K0 = o.instanceColor?.array, ids = []; for (let i = 0; i < o.count; i++) if (Math.hypot(M0[i * 16], M0[i * 16 + 1], M0[i * 16 + 2]) > .001) ids.push(i); ids.sort((x, y) => M0[y * 16 + 14] - M0[x * 16 + 14]);
    const n = ids.length, m = new Float32Array(n * 16), k = K0 && new Float32Array(n * 3), Q = new Float32Array(n); ids.forEach((d, i) => { m.set(M0.subarray(d * 16, d * 16 + 16), i * 16); k?.set(K0.subarray(d * 3, d * 3 + 3), i * 3); Q[i] = -m[i * 16 + 14]; });
    const pasa = (i0, i1) => { o.instanceMatrix.array.set(m.subarray(i0 * 16, i1 * 16)); o.instanceMatrix.needsUpdate = true; if (k) { o.instanceColor.array.set(k.subarray(i0 * 3, i1 * 3)); o.instanceColor.needsUpdate = true; } };
    let ult = null, nv = n, ns = n; o.onBeforeShadow = () => { o.count = ns; }; o.onAfterShadow = () => { o.count = nv; };
    tramos.push((q0, q) => { if (entero) { pasa(0, n); nv = ns = o.count = n; ult = null; o.visible = true; return; } if (ult !== null && Math.abs(q0 - ult) < 5) return; ult = q0; const i0 = primero(n, i => Q[i] >= q0 - 8), i1 = Math.max(i0, primero(n, i => Q[i] > q + lejos)); nv = o.count = i1 - i0; ns = Math.min(nv, Math.max(0, primero(n, i => Q[i] > q + 150) - i0)); o.visible = nv > 0; if (nv) pasa(i0, i1); });
  }
  // el público se recorta por lo que abarca la cámara
  function porVista(o) {
    const n = o.count, m = o.instanceMatrix.array.slice(), k = o.instanceColor?.array.slice(); let ux = 1e9, uz = 0, ua = 0; const f = new V3(), par = Uint8Array.from({ length: n }, (_, i) => hash(m[i * 16 + 12] * 97 | 0, m[i * 16 + 14] * 89 | 0) > .45 ? 1 : 0); // de lejos basta la mitad
    publico.push(ver => { if (entero) { o.visible = true; return; } o.visible = ver; if (!ver) return; camara.getWorldDirection(f); const l = Math.hypot(f.x, f.z), fx = f.x / l, fz = f.z / l, an = Math.atan2(fx, fz), cx = camara.position.x, cz = camara.position.z; if (Math.hypot(cx - ux, cz - uz) < 1.5 && Math.abs(an - ua) < .035) return; ux = cx; uz = cz; ua = an; const tg = Math.tan(camara.fov * PI / 360) * camara.aspect * 1.06; let c = 0; const M = o.instanceMatrix.array, K = o.instanceColor?.array;
      for (let i = 0; i < n; i++) { const dx = m[i * 16 + 12] - cx, dz = m[i * 16 + 14] - cz, d = dx * fx + dz * fz; if (d < -3 || Math.abs(dx * fz - dz * fx) > Math.max(0, d) * (tg + .04) + 4 || (movil && d > 80 && par[i])) continue; for (let j = 0; j < 16; j++) M[c * 16 + j] = m[i * 16 + j]; if (K) for (let j = 0; j < 3; j++) K[c * 3 + j] = k[i * 3 + j]; c++; }
      o.count = c; o.instanceMatrix.needsUpdate = true; if (K) o.instanceColor.needsUpdate = true; });
  }

  await respira();
  /* ---------- terreno ---------- */
  (function () {
    const nx = movil ? 112 : 168, ns = movil ? 520 : 820, pos = [], idx = [], u0 = -150, largo = L + 720;
    for (let j = 0; j <= ns; j++) { const q = u0 + j / ns * largo, cx = viaX(q); for (let i = 0; i <= nx; i++) { const u = i / nx * 2 - 1, x = cx + Math.sign(u) * (Math.abs(u) * 26 + Math.pow(Math.abs(u), 2.6) * 470); pos.push(x, terreno(x, q), -q); if (i < nx && j < ns) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ roughness: .96 });
    m.onBeforeCompile = sh => {
      sh.uniforms.ruido = { value: RUIDO };
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW,vN;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvW=position;vN=normal;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vW,vN;uniform sampler2D ruido;vec3 nD;float nieve;")
        .replace("#include <color_fragment>", `
        vec3 N0=normalize(vN); vec2 uR=abs(N0.x)>abs(N0.z)?vW.zy:vW.xy; float pend=1.-N0.y;
        vec4 a=texture2D(ruido,vW.xz*.016),b=texture2D(ruido,vW.xz*.12),c=texture2D(ruido,vW.xz*.9),r1=texture2D(ruido,uR*vec2(.03,.045)),r2=texture2D(ruido,uR*.19);
        vec3 pasto=mix(vec3(.115,.083,.026),vec3(.235,.17,.062),b.r*.6+c.g*.45); pasto=mix(pasto,vec3(.062,.082,.022),smoothstep(.42,.75,a.r)*.7);
        vec3 tierra=mix(vec3(.13,.075,.042),vec3(.24,.15,.09),c.g); pasto=mix(pasto,tierra,smoothstep(.66,.82,b.r+c.g*.12));
        vec3 roca=mix(vec3(.055,.05,.048),vec3(.21,.175,.15),r1.r*.7+r2.g*.35); roca=mix(roca,vec3(.2,.105,.06),smoothstep(.5,.8,a.r)*.55);
        float kR=smoothstep(.2,.42,pend+(r2.r-.5)*.22); diffuseColor.rgb=mix(pasto,roca,kR);
        nieve=smoothstep(56.,84.,vW.y+(r1.r-.5)*46.+(r2.r-.5)*16.)*smoothstep(.62,.36,pend+(r2.g-.5)*.25)*step(vW.z,-120.)*step(-${L - 90}.,vW.z);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.78,.84),nieve);
        float cerca=exp(-length(vViewPosition)*.02);
        nD=vec3(a.b-.5,0.,a.a-.5)*.5+mix(vec3(b.b-.5,0.,b.a-.5)*.9+vec3(c.b-.5,0.,c.a-.5)*1.5*cerca,abs(N0.x)>abs(N0.z)?vec3(0.,r1.a-.5,r1.b-.5)*2.2+vec3(0.,r2.a-.5,r2.b-.5)*1.5:vec3(r1.b-.5,r1.a-.5,0.)*2.2+vec3(r2.b-.5,r2.a-.5,0.)*1.5,kR);`)
        .replace("#include <normal_fragment_maps>", "normal=normalize((viewMatrix*vec4(normalize(N0-nD*mix(1.,.35,nieve)),0.)).xyz);")
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor=mix(roughness,.55,nieve);");
    };
    const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.frustumCulled = false; escena.add(o); o.aparte = true;
    const fila = q => Math.max(0, Math.min(ns, Math.floor((q - u0) / largo * ns))); let ol = null;
    if (movil) { const il = []; for (let j = 0; j < ns; j += 2) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 2 * (nx + 1); il.push(a, a + 1, b, a + 1, b + 1, b); } const gl = new THREE.BufferGeometry(); for (const k in g.attributes) gl.setAttribute(k, g.attributes[k]); gl.setIndex(il); ol = new THREE.Mesh(gl, m); ol.receiveShadow = true; ol.frustumCulled = false; ol.aparte = true; escena.add(ol); }
    tramos.push((q0, q) => { const a = fila(q0), b = ol ? Math.min(ns, fila(q + 230) & ~1) : ns, k = nx * 6; g.setDrawRange(a * k, Math.max(0, b - a) * k); if (ol) { const d = Math.max(0, b / 2 - 1); ol.geometry.setDrawRange(d * k, (ns / 2 - d) * k); } });
  })();

  await respira();
  /* ---------- vía ---------- */
  function cinta(ancho, alto, mat, a0, a1, desvio = 0, vm = 12, um = 1, vertical = false) {
    const p = [], uv = [], ix = []; let n = 0;
    for (let q = a0; q <= a1; q += 1.5) { const t = new V3(viaX(q + .5) - viaX(q - .5), 0, -1).normalize(); for (const l of [-1, 1]) { const o = desvio + (vertical ? 0 : l * ancho / 2); p.push(viaX(q) - t.z * o, viaY(q) + alto + (vertical ? l * ancho / 2 : 0), -q + t.x * o); uv.push((l + 1) / 2 * um, q / vm); } if (n) ix.push(n - 2, n - 1, n, n - 1, n + 1, n); n += 2; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
    const o = new THREE.Mesh(g, mat); o.receiveShadow = true; o.castShadow = vertical; escena.add(o); return o;
  }
  cinta(12.6, -.05, M.grava, -140, L - 22, 0, 1, 12.6); cinta(8.4, .03, M.asfalto, -140, L - 22);
  const baranda = M.zinc.clone(); baranda.side = THREE.DoubleSide;
  for (const [a, b, l] of [[395, 560, 5.2], [692, 742, -5.2]]) { for (const [h, w] of [[.62, .09], [.72, .1], [.82, .09]]) cinta(w, h, baranda, a, b, l + (h === .72 ? -.05 : 0) * Math.sign(l), 1, 1, true); const f = new Fardo(escena); for (let q = a; q < b; q += 4) f.add(M.zinc, bx(.1, .95, .12), viaX(q) + l * 1.02, viaY(q) + .4, -q); f.fin(); }

  await respira();
  /* ---------- rompemuelles y baches ---------- */
  (function () {
    const pega = (g, q0, d0) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = q0 + p.getZ(i), d = d0 + p.getX(i), m = (viaX(q0 + 1) - viaX(q0 - 1)) / 2, n = Math.hypot(1, m), dq = q - q0; p.setXYZ(i, viaX(q0) + (d + dq * m) / n, 0, -(q0 + (dq - d * m) / n)); const Q = -p.getZ(i); p.setY(i, viaY(Q) + g.alza + (g.lomo ? lomo(q) : 0)); } g.computeVertexNormals(); return g; };
    const cara = (w, l, nx, nz, alza, lomo) => { const g = new THREE.PlaneGeometry(w, l, nx, nz); g.rotateX(PI / 2); g.alza = alza; g.lomo = lomo; return g; };
    const pintura = lienzo(1024, 256, (k, w, h) => {
      k.fillStyle = "#c9960f"; k.fillRect(0, 0, w, h); k.fillStyle = "#17171a"; for (let x = -h; x < w + h; x += 128) { k.beginPath(); k.moveTo(x, h); k.lineTo(x + 64, h); k.lineTo(x + 64 + h * .55, 0); k.lineTo(x + h * .55, 0); k.fill(); }
      for (let i = 0; i < 5200; i++) { const x = hash(i, 5) * w, y = hash(i, 6) * h, r = hash(i, 7); k.fillStyle = r > .5 ? `rgba(38,37,37,${.15 + r * .4})` : `rgba(150,140,120,${r * .3})`; k.fillRect(x, y, 1 + r * 4, 1 + hash(i, 8) * 3); }
      for (const m of [-1.85, 1.85]) for (const r of [-1.1, 1.1]) { const x = (m + r + 4.05) / 8.1 * w, g = k.createLinearGradient(x - 46, 0, x + 46, 0); g.addColorStop(0, "rgba(24,23,23,0)"); g.addColorStop(.5, "rgba(24,23,23,.62)"); g.addColorStop(1, "rgba(24,23,23,0)"); k.fillStyle = g; k.fillRect(x - 46, 0, 92, h); }
    });
    const lomos = new THREE.Mesh(mergeGeometries(ROMPEMUELLES.map(q => pega(cara(8.1, LOMO * 2, 6, 12, .036, true), q, 0))), new THREE.MeshStandardMaterial({ map: pintura, roughness: .82 })); lomos.receiveShadow = true; escena.add(lomos);

    // bache: borde roto, fondo de afirmado y un poco de agua de lluvia
    const n = 256, alt = new Float32Array(n * n), col = new Uint8Array(n * n * 4), nor = new Uint8Array(n * n * 4), rug = new Uint8Array(n * n * 4), px = (i, j) => alt[Math.max(0, Math.min(n - 1, j)) * n + Math.max(0, Math.min(n - 1, i))];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = i / n * 2 - 1, y = j / n * 2 - 1, an = Math.atan2(y, x), r0 = Math.hypot(x, y), r = r0 + (ruido2(Math.cos(an) * 1.3 + 9, Math.sin(an) * 1.3 + 9) - .5) * .42 * suave(0, .5, r0) + (ruido2(x * 11 + 40, y * 11 + 40) - .5) * .09, dentro = 1 - suave(.5, .6, r), hondo = 1 - suave(.1, .58, r), gr = ruido2(x * 38 + 90, y * 38 + 90), ch = suave(.62, .8, hondo + (ruido2(x * 4 + 70, y * 4 + 70) - .5) * .5), k = (j * n + i) * 4;
      const grieta = Math.abs(ruido2(x * 5 + 20, y * 5 + 60) - .5) < .02 && r < .93 ? 1 - suave(.7, .93, r) : 0, borde = Math.exp(-(((r - .57) / .045) ** 2)); alt[j * n + i] = -hondo * 7 + gr * 1.6 * dentro * (1 - ch) + borde * 1.4 - grieta;
      const b = mez(34 + gr * 26, 78 + gr * 66, dentro) * (1 - borde * .45) * mez(1, .34, ch); col.set([b * 1.12, b * .97, b * .8, 255 * Math.max(dentro, borde * .85, grieta * .9, (1 - suave(.6, .82, r)) * .45)], k); const v = 255 * mez(.95, .07, ch); rug.set([v, v, v, 255], k);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = px(i - 1, j) - px(i + 1, j), b = px(i, j - 1) - px(i, j + 1), l = Math.hypot(a, b, 1.4); nor.set([(a / l * .5 + .5) * 255, (b / l * .5 + .5) * 255, (1.4 / l * .5 + .5) * 255, 255], (j * n + i) * 4); }
    const tx = (d, s) => { const t = new THREE.DataTexture(d, n, n); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; if (s) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
    const hoyos = new THREE.Mesh(mergeGeometries([...BACHES.map(([q, l]) => [q, 1.85 + l * 1.17, 1.7, 2]), [212.4, 3.1, 1.1, 1.2], [539.6, 1.9, 1.2, 1.3], [221, -1.6, 1.3, 1.6]].map(([q, d, w, l]) => pega(cara(w, l, 3, 4, .042, false), q, d))), new THREE.MeshStandardMaterial({ map: tx(col, true), normalMap: tx(nor), roughnessMap: tx(rug), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); hoyos.receiveShadow = true; hoyos.renderOrder = 1; escena.add(hoyos);
  })();

  await respira();
  /* ---------- luces navideñas: marcos de ventana, aleros y balcones ---------- */
  // Sorteo aparte (suerte) para no mover de sitio nada de lo demás.
  const focos = { p: [], c: [], d: [] }; let sn = 0; const suerte = () => hash(++sn * 7 % 9973, 31 + sn * 3 % 7919);
  const ESTILOS = [[["#ff2a22", "#1fd655", "#2b74ff", "#ffb014", "#ff38b8"], 1], [["#ffae52"], 0], [["#ff2a22", "#1fd655"], 2], [["#5fb2ff", "#dfeeff"], 3], [["#ffae52", "#ff2a22"], 2], [["#ff2a22", "#1fd655", "#2b74ff", "#ffb014", "#ff38b8"], 2]].map(([l, m]) => [l.map(C), m]);
  const foquito = (v, col, modo, i, t = .26) => { focos.p.push(...v); focos.c.push(col.r, col.g, col.b); focos.d.push(modo, i, t); };
  const tiraNav = (P, pts, e, paso) => { let n = 0; const [cols, modo] = ESTILOS[e]; for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k], m = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / paso)); for (let i = 0; i < m; i++, n++) foquito(P(mez(a[0], b[0], i / m), mez(a[1], b[1], i / m) - (a[1] === b[1] ? Math.abs(Math.sin(n * .8)) * .05 : 0)), cols[n % cols.length], modo, n); } };
  const PASOL = movil ? .3 : .21, estilo = () => Math.floor(suerte() * ESTILOS.length);
  const ventanaNav = (P, a, y, w, h, e, encendida) => { // P(a, y) da el punto del mundo delante de la fachada
    const l = w / 2, k = h / 2; tiraNav(P, [[a - l, y - k], [a - l, y + k], [a + l, y + k], [a + l, y - k], [a - l, y - k]], e, PASOL); if (!encendida) return; const s = suerte();
    if (s < .3) { for (let f = 0; f < 5; f++) for (let j = 0; j <= f; j++) foquito(P(a + (j - f / 2) * .13, y + .26 - f * .13), [C("#18c552"), C("#ff2a22"), C("#18c552"), C("#ffb014")][(f + j * 2) % 4], (f + j) % 2 ? 1 : 0, f * 3 + j, .15); foquito(P(a, y + .4), C("#fff0b0"), 0, 0, .34); } // arbolito
    else if (s < .5) for (let j = 0; j < 10; j++) { const r = j % 2 ? .13 : .31, g = PI / 2 + j * PI / 5; foquito(P(a + Math.cos(g) * r, y + Math.sin(g) * r), C("#ffc24a"), 0, j, .17); } // estrella
  };

  await respira();
  /* ---------- registro de terreno ocupado: nada se coloca donde ya hay algo ---------- */
  const ocupados = [], casillas = new Map(), LADO = 12, casilla = (x, z) => (Math.floor(x / LADO) + 500) * 4000 + Math.floor(z / LADO) + 2000, NADA = [];
  const vecinos = (x, z) => casillas.get(casilla(x, z)) ?? NADA;
  const caja3 = (n, x, z, w, f, ry = 0, alto = false) => ({ n, x, z, w: w / 2, f: f / 2, c: Math.cos(ry), s: Math.sin(ry), alto });
  const ocupa = (...a) => { const o = caja3(...a), r = Math.hypot(o.w, o.f); ocupados.push(o); for (let i = Math.floor((o.x - r) / LADO); i <= Math.floor((o.x + r) / LADO); i++) for (let j = Math.floor((o.z - r) / LADO); j <= Math.floor((o.z + r) / LADO); j++) { const k = casilla((i + .5) * LADO, (j + .5) * LADO); casillas.has(k) ? casillas.get(k).push(o) : casillas.set(k, [o]); } return o; };
  // cuánto se mete una caja girada dentro de otra (0 = no se tocan)
  const cruce = (a, b) => { const dx = b.x - a.x, dz = b.z - a.z; let m = 1e9; for (const [ux, uz] of [[a.c, -a.s], [a.s, a.c], [b.c, -b.s], [b.s, b.c]]) { const r = o => o.w * Math.abs(o.c * ux - o.s * uz) + o.f * Math.abs(o.s * ux + o.c * uz), p = r(a) + r(b) - Math.abs(dx * ux + dz * uz); if (p <= 0) return 0; m = Math.min(m, p); } return m; };
  const libre = (x, z, w, f, ry = 0, tol = 0, aereo = true) => { const o = caja3("", x, z, w, f, ry), r = Math.hypot(o.w, o.f), vistos = new Set(); for (let i = Math.floor((x - r) / LADO); i <= Math.floor((x + r) / LADO); i++) for (let j = Math.floor((z - r) / LADO); j <= Math.floor((z + r) / LADO); j++) for (const b of casillas.get(casilla((i + .5) * LADO, (j + .5) * LADO)) ?? NADA) if (!vistos.has(b)) { vistos.add(b); if ((aereo || !b.alto) && cruce(o, b) > tol) return false; } return true; };
  // primero lo que no se mueve de su sitio: postes, cables, letreros, pircas, pastoras y la catedral de Sicuani
  const PASO = 42, dPoste = q => urbe(q) > .05 ? 8.2 : 13.5, POSTES = []; for (let q = -80, i = 0; q < L - 100; q += PASO / 2, i++) if (i % 2 === 0 || [q - PASO / 2, q, q + PASO / 2].some(k => urbe(k) > .05)) POSTES.push(q); // en la ciudad van más juntos
  POSTES.forEach((q, i) => { const x = viaX(q) - dPoste(q); ocupa("poste", x, -q, .4, .4); if (i) { const p = POSTES[i - 1], X = viaX(p) - dPoste(p); ocupa("cable", (x + X) / 2, -(q + p) / 2, 2.4, Math.hypot(q - p, x - X), Math.atan2(X - x, q - p), true); } });
  const LETREROS = PARADAS.slice(1).map(([q, nombre, msnm]) => [q + 14, nombre, msnm]).filter(l => l[1] !== "Sicuani"), DL = 9.2; // Sicuani y Cusco llevan pórtico sobre la pista
  for (const [q] of LETREROS) { const x = viaX(q) + DL; ocupa("letrero", x, -q, 6.7, .5, -.14); for (let k = 5; k < 60; k += 10) ocupa("vista", viaX(q - k) + 8.6, -(q - k), 8.6, 10.5, 0, true); }
  const PIRCAS = [[96, 134, 26.5], [205, 268, -27], [352, 385, -24], [556, 582, 15]]; for (const [a, b, d] of PIRCAS) for (let q = a; q < b; q += 3) ocupa("pirca", viaX(q + 1.5) + d, -q - 1.5, .9, 3.2, Math.atan2(viaX(q) - viaX(q + 3), 3));
  const PASTORAS = [[17, -1, 10.85, "#b81f5c", "#0f7d78"], [38, 1, 10.85, "#0f5f8a", "#c23a1a"], [612, -1, 10.85, "#7a1f8c", "#19a08f"], [466, -1, 9, "#b81f5c", "#d8a01f"], [112, -1, 9, "#7a1f8c", "#d8a01f"], [401, -1, 9.5, "#c23a1a", "#1f5fa8"], [530, -1, 10, "#0f7d78", "#c4207a"]]; for (const [q, l, d] of PASTORAS) ocupa("pastora", viaX(q) + l * d, -q, 1.1, 1.1);
  ocupa("catedral", viaX(664) - 43, -664, 21, 17);

  await respira();
  /* ---------- pueblos, postes, llamas y señales ---------- */
  for (const [ini, fin, n] of [[140, 195, 12], [280, 348, 20], [762, 806, 12]]) {
    const f = new Fardo(new THREE.Group()); escena.add(f.padre);
    for (let i = 0; i < n; i++) {
      const lado = i % 2 ? 1 : -1, w = entre(5, 9), h = entre(2.4, 3) * (azar() > .72 ? 1.95 : 1), d = entre(4.5, 6.5); let q, x, ry, k = 0, desnivel;
      do { q = mez(ini, fin, (i + azar() * .9) / n) + entre(-k, k) * .25; ry = -lado * PI / 2 - Math.atan((viaX(q + 1) - viaX(q - 1)) / 2) + entre(-.1, .1); x = viaX(q) + lado * entre(12.6, 34 + k * .1); const c0 = Math.cos(ry), s0 = Math.sin(ry), es = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => terreno(x + c0 * a * w / 2 + s0 * b * d / 2, q + s0 * a * w / 2 - c0 * b * d / 2)); desnivel = Math.max(...es) - Math.min(...es); } while ((desnivel > 1.2 || !libre(x, -q, w + 1.7, d + 2.2, ry)) && k++ < 90);
      if (k > 90) continue; ocupa("casa", x, -q, w + .7, d + 1.1, ry); const y = terreno(x + Math.sin(ry) * d / 2, q - Math.cos(ry) * d / 2) - .5, z = -q, rot = (a, b) => [x + Math.cos(ry) * a + Math.sin(ry) * b, z - Math.sin(ry) * a + Math.cos(ry) * b];
      const alero = entre(.9, 1.5), s = new THREE.Shape([[-d / 2, 0], [d / 2, 0], [d / 2, h + .5], [0, h + .5 + alero], [-d / 2, h + .5]].map(p => new THREE.Vector2(...p))), cuerpo = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); cuerpo.translate(0, 0, -w / 2); { const { position: P, normal: K, uv: U } = cuerpo.attributes; for (let v = 0; v < P.count; v++) U.setXY(v, Math.abs(K.getZ(v)) > .5 ? P.getX(v) : P.getZ(v), P.getY(v)); }
      const t = entre(.75, 1.2), color = azar() > .7 ? new THREE.Color(1.9, 2, 2.1).multiplyScalar(t * .8) : new THREE.Color(t, t * entre(.92, 1.05), t * entre(.85, 1.1));
      f.add(M.adobe, cuerpo, x, y, z, ry + PI / 2, 0, 0, color);
      const inc = Math.atan2(alero, d / 2), lt = Math.hypot(alero, d / 2) + .55, mat = azar() > .35 ? M.calamina : M.teja;
      for (const k of [-1, 1]) { const [rx, rz] = rot(0, k * (d / 4 + .16)); const g = bx(w + .7, .05, lt); f.add(mat, g, rx, y + h + .54 + alero / 2 - .07, rz, ry, k * inc); }
      const poner = (m, g, a, yy, b) => { const [px, pz] = rot(a, b); f.add(m, g, px, y + yy, pz, ry); };
      const navidad = suerte(), eN = estilo(), PN = b => (a, yy) => { const [X, Zz] = rot(a, b); return [X, y + yy, Zz]; };
      if (navidad < .55) { const bA = d / 4 + .16 + Math.cos(inc) * lt / 2 + .03, yA = h + .54 + alero / 2 - .07 - Math.sin(inc) * lt / 2, pts = []; for (let i = 0; i <= 24; i++) pts.push([(i / 24 - .5) * (w + .6), yA - .05 - Math.abs(Math.sin(i / 24 * PI * 5)) * .13]); tiraNav(PN(bA), pts, estilo(), PASOL * 1.1); }
      if (navidad < .7) { const co = new THREE.TorusGeometry(.2, .055, 7, 18); const [X, Zz] = rot(w * .26, d / 2 + .13); f.add(M.pinta, co, X, y + 2.05, Zz, ry, 0, 0, C("#14612c")); for (let j = 0; j < 8; j++) foquito(PN(d / 2 + .2)(w * .26 + Math.cos(j * PI / 4) * .2, 2.05 + Math.sin(j * PI / 4) * .2), C(j % 2 ? "#ff2a22" : "#ffc24a"), 1, j, .13); }
      for (let piso = 0; piso < (h > 3.5 ? 2 : 1); piso++) for (const a of [-w * .28, w * .28]) { if (piso === 0 && a > 0) continue; poner(M.puerta, bx(1.24, 1.14, .1), a, 1.95 + piso * 2.6, d / 2 + .02); const lz = azar() > .38; poner(lz ? M.ventana : M.negro, bx(1, .9, .1), a, 1.95 + piso * 2.6, d / 2 + .05); if (navidad < .82) ventanaNav(PN(d / 2 + .12), a, 1.95 + piso * 2.6, 1.3, 1.2, eN, lz); poner(M.puerta, bx(.05, .9, .12), a, 1.95 + piso * 2.6, d / 2 + .06); }
      poner(M.puerta, bx(1.05, 2.1, .1), w * .26, 1.5, d / 2 + .04);
      poner(M.roca, bx(w + .1, 2.35, d + .1), 0, -.35, 0); for (let v = 0; v < 5; v++) poner(M.poste, bx(.11, .11, d + .8), mez(-w / 2 + .3, w / 2 - .3, v / 4), h + .36, 0);
      const cumbre = h + .56 + alero; if (azar() > .55) { const a = w * .3; poner(M.adobe, bx(.42, 1, .42), a, cumbre - .05, -d * .16); const [hx, hz] = rot(a, -d * .16); chimeneas.push([hx, y + cumbre + .5, hz]); }
      if (azar() > (ini === 140 ? .25 : .72)) { for (const l of [-1, 1]) { const toro = [cap(.1, .24, 8), esf(.085, 8), new THREE.ConeGeometry(.025, .14, 5), new THREE.ConeGeometry(.025, .14, 5)]; toro[0].rotateZ(PI / 2); toro[0].translate(0, .22, 0); toro[1].translate(.23, .32, 0); toro[2].translate(.24, .42, .07); toro[3].translate(.24, .42, -.07); for (const x of [-.12, .12]) for (const z of [-.06, .06]) { const p = cl(.03, .03, .2, 5); p.translate(x, .1, z); toro.push(p); } for (const g of toro) poner(M.barro, g, l * .3, cumbre, 0); } poner(M.poste, bx(.035, .6, .035), 0, cumbre + .3, 0); poner(M.poste, bx(.3, .035, .035), 0, cumbre + .44, 0); }
    }
    f.fin();
  }
  await respira();
  /* ---------- Juliaca y Sicuani: ciudades, no caseríos ---------- */
  const bajaj = (f, ox, oy, oz, ry, c1, c2, cab = 0) => { // mototaxi mirando a +z
    const pin = M.pinta, p = (m, g, x, y, z, rx = 0, c = null) => { g.rotateX(rx); g.translate(x, y, z); g.rotateX(cab); g.rotateY(ry); f.add(m, g, ox, oy, oz, 0, 0, 0, c); }, a = C(c1), b = C(c2);
    p(pin, new RoundedBoxGeometry(1.32, .5, 1.45, 3, .12), 0, .62, -.6, 0, a); p(pin, new RoundedBoxGeometry(1.4, .13, 2.25, 3, .06), 0, 1.84, -.28, 0, b); p(pin, new RoundedBoxGeometry(1.34, 1.05, .1, 2, .04), 0, 1.3, -1.3, 0, b); p(M.vidrio, bx(.8, .42, .04), 0, 1.45, -1.37);
    for (const l of [-1, 1]) { p(M.hierro, bx(.045, 1.25, .045), l * .64, 1.2, .72); p(M.hierro, bx(.045, 1, .045), l * .64, 1.3, -.2); const r = cl(.27, .27, .12, 14); r.rotateZ(PI / 2); p(M.negro, r, l * .6, .28, -.95); }
    p(M.vidrio, bx(1.2, .62, .03), 0, 1.42, .78, -.12); p(pin, new RoundedBoxGeometry(.42, .42, .75, 3, .12), 0, .78, .62, 0, a); const r = cl(.29, .29, .12, 14); r.rotateZ(PI / 2); p(M.negro, r, 0, .29, 1.18); p(M.hierro, bx(.08, .85, .08), 0, .68, 1.05, -.3); p(M.farola, esf(.1, 8), 0, .98, 1.06);
    p(M.pinta, cap(.17, .42, 8), 0, 1.12, .2, 0, C("#27405f")); p(M.pinta, esf(.115, 10), 0, 1.6, .22, 0, C("#1c1310"));
  };
  const combi = (f, ox, oy, oz, ry, col, cab = 0) => { const p = (m, g, x, y, z, c = null) => { g.translate(x, y, z); g.rotateX(cab); g.rotateY(ry); f.add(m, g, ox, oy, oz, 0, 0, 0, c); }; p(M.pinta, new RoundedBoxGeometry(1.76, 1.62, 4.7, 4, .26), 0, 1.16, 0, C(col)); p(M.vidrio, new RoundedBoxGeometry(1.79, .56, 3.7, 3, .1), 0, 1.5, -.2); p(M.vidrio, bx(1.4, .6, .05), 0, 1.5, 2.33); p(M.pinta, bx(1.78, .12, 4.4), 0, .95, 0, C("#b3271e")); for (const l of [-1, 1]) { for (const z of [-1.5, 1.5]) { const r = cl(.33, .33, .22, 14); r.rotateZ(PI / 2); p(M.negro, r, l * .8, .33, z); } p(M.farola, bx(.26, .14, .04), l * .62, .82, 2.35); } };
  const ciudadanos = await (async function () {
    const rotulos = ["FERRETERÍA|El Constructor|#c8341f|#fff", "BOTICA|24 horas|#0d7a4d|#fff", "POLLERÍA|a la brasa|#e2a412|#7a1408", "HOSTAL|agua caliente|#15325e|#ffd75e", "CHIFA|al paso|#a3121b|#ffe08a", "INTERNET|cabinas y copias|#1766b0|#fff", "TEJIDOS|alpaca y ovino|#7a1f66|#fff", "RESTAURANT|menú del día|#f0ece0|#b3221a",
      "REPUESTOS|motos y mototaxis|#202326|#ffb21f", "LIBRERÍA|útiles escolares|#f2c21a|#17325f", "PANADERÍA|pan de Año Nuevo|#8a4a1c|#fff1d0", "CELULARES|venta y servicio|#0aa0a8|#fff", "TURISMO|Puno · Cusco|#e4e7ea|#0b5a8a", "VETERINARIA|mascotas y ganado|#2d7f3a|#fff", "ZAPATERÍA|calzado nacional|#3a2a66|#fff", "MERCADO|central|#d9571c|#fff"];
    const at = lienzo(1024, 1024, (c, w) => { rotulos.forEach((r, i) => { const [a, b, f, t] = r.split("|"), x = i % 2 * 512, y = (i >> 1) * 128; c.fillStyle = f; c.fillRect(x, y, 512, 128); c.fillStyle = t; c.textAlign = "center"; c.textBaseline = "middle"; calza(c, a, 470, 76); c.fillText(a, x + 256, y + 52); c.font = "700 30px Overpass, Arial"; c.fillText(b, x + 256, y + 102); c.strokeStyle = t; c.lineWidth = 5; c.globalAlpha = .5; c.strokeRect(x + 7, y + 7, 498, 114); c.globalAlpha = 1; }); for (let i = 0; i < 1500; i++) { c.fillStyle = `rgba(60,45,30,${azar() * .13})`; c.fillRect(azar() * w, azar() * w, 1 + azar() * 4, 2 + azar() * 22); } });
    M.letreros = new THREE.MeshStandardMaterial({ map: at, emissive: "#fff", emissiveMap: at, emissiveIntensity: .1, roughness: .5 });
    const cort = lienzo(64, 256, (c, w, h) => { for (let y = 0; y < h; y++) { const k = 120 + Math.sin(y / 256 * PI * 2 * 9) * 50; c.fillStyle = `rgb(${k},${k},${k})`; c.fillRect(0, y, w, 1); } }); cort.wrapS = cort.wrapT = THREE.RepeatWrapping;
    // La luz de la calle entibia las fachadas de noche, más fuerte cerca de la vereda.
    const farolear = m => { m.onBeforeCompile = sh => { sh.uniforms.uF = uFarol; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vC;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvC=(modelMatrix*vec4(transformed,1.)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vC;uniform float uF;").replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n{ float q=-vC.z; float b=mix(${viaY(596).toFixed(2)},${viaY(684).toFixed(2)},clamp((q-596.)/88.,0.,1.)); float h=max(vC.y-b,0.); totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.6,.3)*uF*.42*exp(-h*.24)*(.55+.45*cos((q-598.)*.2856)); }`); }; m.customProgramCacheKey = () => "farol"; return m; };
    const ladr = farolear(M.ladrillo), conc = farolear(M.concreto), muro = M.cal.clone(); muro.vertexColors = true; farolear(muro); const cortina = farolear(new THREE.MeshStandardMaterial({ map: cort, vertexColors: true, roughness: .5, metalness: .4 })), espejo = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .1, metalness: .85 });
    const calzada = M.concreto.clone(); calzada.color.set("#8f8c88");
    const PINT = ["#e8bf45", "#58b0a6", "#dd6a40", "#7aa3d6", "#efe9da", "#b5c95a", "#cf5f86", "#f3f0e6", "#8fc1b0", "#e6d3a8"], VID = ["#1c6f96", "#1f8a72", "#3a4f9c", "#8a6a2a"];
    const charcos = [], luces = [];
    let mazo = []; const rotulo = () => { if (!mazo.length) { mazo = rotulos.map((_, i) => i); for (let i = 15; i; i--) { const j = Math.floor(azar() * (i + 1)); [mazo[i], mazo[j]] = [mazo[j], mazo[i]]; } } return mazo.pop(); };
    const levantar = (ini, fin, pm, pM, noche) => {
      const f = new Fardo(escena), g = new Fardo(escena);
      for (const [fila, lado] of [[0, -1], [0, 1], [1, -1], [1, 1]]) { let q = ini + azar() * 3; while (q < fin) {
        const w = entre(6.2, 10.5), prof = entre(8, 12), pisos = Math.round(mez(pm, pM, Math.pow(azar(), 1.25)) + (fila ? .7 : 0)), d = (fila ? 27 + azar() * 6 : 11.5) + prof / 2, H = 2.75, alto = 3.15 + (pisos - 1) * H, vol = fila ? 0 : .75, fr = prof / 2 + vol; let qc, ry, x, z; const mide = () => { qc = q + w / 2; ry = -lado * PI / 2 - Math.atan((viaX(qc + 1) - viaX(qc - 1)) / 2); x = viaX(qc) + lado * d; z = -qc; return q + w > fin || libre(x, z, w, prof, ry, .22); };
        while (!mide()) q += .2; if (q + w > fin) break; ocupa("edificio", x, z, w, prof, ry); const y = viaY(qc) + .04;
        const pon = (m, geo, a, yy, b, c = null) => f.add(m, geo, x + Math.cos(ry) * a + Math.sin(ry) * b, y + yy, z - Math.sin(ry) * a + Math.cos(ry) * b, ry, 0, 0, c); q += w + (azar() > .86 ? entre(1.5, 4) : .06);
        pon(ladr, bx(w, 4.6, prof), 0, .85, 0); if (pisos > 1) pon(ladr, bx(w, alto - 3.15, prof + vol), 0, 3.15 + (alto - 3.15) / 2, vol / 2);
        for (let i = 1; i <= pisos; i++) pon(conc, bx(w + .08, .24, prof + vol + .1), 0, 3.15 + (i - 1) * H, vol / 2);
        const eN = estilo(), adorna = suerte() < (fila ? .55 : .85), PN = b => (a, yy) => [x + Math.cos(ry) * a + Math.sin(ry) * b, y + yy, z - Math.sin(ry) * a + Math.cos(ry) * b]; const est = azar(), vidr = est > .8 && pisos > 2, pint = !vidr && est > (fila ? .5 : .27), col = C(PINT[Math.floor(azar() * PINT.length)]).multiplyScalar(1.55), n = Math.max(2, Math.round(w / 2.4));
        if (vidr) { const cv = C(VID[Math.floor(azar() * VID.length)]), hh = alto - 3.5; if (adorna) tiraNav(PN(fr + .16), [[-w / 2 + .3, 3.45], [-w / 2 + .3, 3.2 + hh], [w / 2 - .3, 3.2 + hh], [w / 2 - .3, 3.45]], eN, PASOL * 1.5); pon(espejo, bx(w - .5, hh, .1), 0, 3.32 + hh / 2, fr + .03, cv); for (let i = 0; i <= n * 2; i++) pon(M.zinc, bx(.06, hh, .08), (i / (n * 2) - .5) * (w - .5), 3.32 + hh / 2, fr + .08); for (let i = 1; i < (pisos - 1) * 2; i++) pon(M.zinc, bx(w - .5, .05, .08), 0, 3.32 + i * H / 2, fr + .08); for (let i = 0; i < pisos; i++) pon(M.ventana, bx((w - .5) / (n * 2) - .08, H / 2 - .08, .03), (Math.floor(azar() * n * 2) + .5) / (n * 2) * (w - .5) - (w - .5) / 2, 3.32 + (Math.floor(azar() * (pisos - 1) * 2) + .5) * H / 2, fr + .09); }
        else { if (pint && pisos > 1) pon(muro, bx(w - .02, alto - 3.35, .09), 0, 3.25 + (alto - 3.15) / 2, fr + .02, col); else for (const a of [-w / 2 + .16, 0, w / 2 - .16]) pon(conc, bx(.32, alto - 3.15, .1), a, 3.15 + (alto - 3.15) / 2, fr + .01);
          for (let p = 1; p < pisos; p++) { const balcon = p > 1 && azar() > .68; for (let k = 0; k < n; k++) { const a = ((k + .5) / n - .5) * w * .96, ww = w / n * .6, yy = 3.15 + (p - .5) * H + .12; if (p === pisos - 1 && est < .16) { pon(M.negro, bx(ww, 1.4, .1), a, yy, fr + .04); continue; } pon(pint ? M.cal : M.zinc, bx(ww + .16, 1.52, .08), a, yy, fr + .05); const lz = azar() > (noche ? .42 : .72); pon(lz ? M.ventana : M.vidrio, bx(ww, 1.36, .1), a, yy, fr + .07); if (adorna && suerte() < .62) ventanaNav(PN(fr + .15), a, yy, ww + .22, 1.6, suerte() < .7 ? eN : estilo(), lz); pon(M.zinc, bx(.045, 1.36, .12), a, yy, fr + .08); }
            if (balcon && !fila) { pon(conc, bx(w * .8, .12, .7), 0, 3.15 + (p - 1) * H + .2, fr + .35); for (let i = 0; i <= 14; i++) pon(M.hierro, bx(.03, .85, .03), (i / 14 - .5) * w * .8, 3.15 + (p - 1) * H + .68, fr + .67); pon(M.hierro, bx(w * .8, .05, .05), 0, 3.15 + (p - 1) * H + 1.1, fr + .67); const pts = []; for (let i = 0; i <= 24; i++) pts.push([(i / 24 - .5) * w * .8, 3.15 + (p - 1) * H + 1.08 - Math.abs(Math.sin(i / 24 * PI * 4)) * .3]); tiraNav(PN(fr + .73), pts, estilo(), PASOL); } } }
        // techo: columnas con fierros esperando otro piso, tanque y antena
        if (est < .62) for (const a of [-w / 2 + .2, 0, w / 2 - .2]) for (const b of [fr - .2, -prof / 2 + .3]) { pon(conc, bx(.28, .5, .28), a, alto + .3, b); for (const [u, v] of [[-.09, -.09], [.09, -.09], [-.09, .09], [.09, .09]]) pon(M.oxido, bx(.022, entre(.8, 1.3), .022), a + u, alto + .95, b + v); } else pon(pint ? muro : ladr, bx(w, .9, .14), 0, alto + .5, fr - .08, col);
        if (azar() > .45) { const a = entre(-w * .3, w * .3); pon(ladr, bx(1.7, 1.3, 1.7), a, alto + .7, -prof * .2); pon(M.tanque, cl(.62, .66, 1.25, 16), a, alto + 1.95, -prof * .2); pon(M.tanque, cl(.2, .6, .24, 16), a, alto + 2.68, -prof * .2); } if (azar() > .6) { pon(M.zinc, bx(.04, 3, .04), w * .35, alto + 1.5, prof * .3); for (let i = 0; i < 4; i++) pon(M.zinc, bx(.8 - i * .12, .025, .025), w * .35, alto + 2.2 + i * .22, prof * .3); }
        if (fila) continue;
        // primer piso: tiendas, cortinas metálicas, letreros
        const pt = Math.max(2, Math.round(w / 3.4)); for (let k = 0; k < pt; k++) { const a = ((k + .5) / pt - .5) * w, ww = w / pt - .55; if (azar() > (noche ? .4 : .5)) { pon(M.tienda, bx(ww, 2.35, .06), a, 1.32, prof / 2 + .02); } else pon(cortina, bx(ww, 2.4, .07), a, 1.34, prof / 2 + .03, C(["#8fa3ad", "#4b7fa8", "#b8b4aa", "#4c8c6c"][Math.floor(azar() * 4)])); }
        for (let k = 0; k <= pt; k++) pon(pint ? muro : conc, bx(.4, 3.05, .14), (k / pt - .5) * (w - .4), 1.55, prof / 2 + .04, col);
        const nl = w > 8 ? 2 : 1; for (let k = 0; k < nl; k++) if (azar() > .12) { const sw = Math.min(3.9, w / nl * .86), pl = new THREE.PlaneGeometry(sw, sw / 4), i = rotulo(), u = pl.attributes.uv; for (let v = 0; v < 4; v++) u.setXY(v, (i % 2 + u.getX(v)) / 2, 1 - ((i >> 1) + 1 - u.getY(v)) / 8); const a = nl === 1 ? 0 : (k - .5) * w * .5; pon(M.hierro, bx(sw + .08, sw / 4 + .08, .1), a, 3.22, fr + .13); pon(M.letreros, pl, a, 3.22, fr + .19); }
      } }
      // calzada ancha, veredas, postes y guirnaldas
      cinta(14.6, .005, calzada, ini, fin, 0, 6, 2.4); for (const l of [-1, 1]) { cinta(4.5, .15, conc, ini, fin, l * 9.4, 2.4, 1.8); cinta(.22, .04, conc, ini, fin, l * 7.15, 2.4, .2, true); }
      const FA = []; for (let q = POSTES[0] + PASO / 4; q < fin; q += PASO / 2) if (q > ini + 2) FA.push(q); for (const q of FA) for (const l of [-1, 1]) { ocupa("farol", viaX(q) + l * 7.75, -q, .3, .3); const X = viaX(q) + l * 7.75, Y = viaY(q); g.add(M.zinc, cl(.07, .11, 7.6, 8), X, Y + 3.8, -q).add(M.zinc, bx(1.7, .08, .08), X - l * .8, Y + 7.55, -q, 0, 0, l * -.1).add(M.farola, bx(.6, .07, .2), X - l * 1.6, Y + 7.58, -q); luces.push([X - l * 1.6, Y + 7.5, -q, 2.6]); const s = new THREE.PlaneGeometry(13, 15); s.rotateX(-PI / 2); s.rotateX(Math.atan2(viaY(q + 2) - viaY(q - 2), 4)); s.translate(X - l * 1.6, Y + .1, -q); charcos.push(s); }
      if (noche) { const hilo = [], tira = (q1, l1, q2, l2) => { const n = Math.round(Math.hypot(q2 - q1, 15.5) / .8), P = t => { const q = mez(q1, q2, t); return [mez(viaX(q1) + l1 * 7.75, viaX(q2) + l2 * 7.75, t), mez(viaY(q1), viaY(q2), t) + 7.5 - 4 * t * (1 - t) * .95, -q]; }; for (let k = 0; k < n; k++) hilo.push(...P(k / n), ...P((k + 1) / n)); for (let k = 1; k < n; k++) { const v = P(k / n); luces.push([v[0], v[1] - .08, v[2], .2]); } }; FA.forEach((q, i) => { tira(q, -1, q, 1); if (FA[i + 1]) { const l = i % 2 ? 1 : -1; tira(q, l, FA[i + 1], -l); } }); const hg = new THREE.BufferGeometry(); hg.setAttribute("position", new THREE.Float32BufferAttribute(hilo, 3)); const o = new THREE.LineSegments(hg, new THREE.LineBasicMaterial({ color: "#0b0a09" })); o.frustumCulled = false; escena.add(o); }
      // autos y mototaxis cuadrados junto a la vereda
      const cm = [["#c5281c", "#1d4fa3"], ["#1f56b0", "#e4b21c"], ["#16794a", "#c5281c"], ["#e3b017", "#22252a"]]; for (let q = ini + 26; q < fin - 6; q += entre(6.5, 13)) { const l = azar() > .45 ? 1 : -1, X = viaX(q) + l * 6, Y = viaY(q) + .02, r = (l > 0 ? PI : 0) - Math.atan((viaX(q + 1) - viaX(q - 1)) / 2), cab = Math.atan((viaY(q + 1) - viaY(q - 1)) / 2) * (l > 0 ? -1 : 1); if (azar() > .38) bajaj(g, X, Y, -q, r, ...cm[Math.floor(azar() * 4)], cab); else combi(g, X - l * .1, Y, -q, r, ["#e6e4de", "#cfd3d6", "#e9d9a0"][Math.floor(azar() * 3)], cab); }
      f.fin(); g.fin();
    };
    await respira(); levantar(-46, 80, 2, movil ? 5 : 5.6, false); await respira(); levantar(597, 682, 2, 4, true); await respira();
    (function () { // catedral de Sicuani asomando sobre los techos
      const q = 664, X = viaX(q) - 35, Y = viaY(q) - 1, f = new Fardo(escena), m = farolear(M.cal.clone()), p = (g, a, y, b) => f.add(m, g, X + b, Y + y, -q - a, PI / 2); p(bx(13, 13, 20), 0, 6.5, -10); for (const l of [-1, 1]) { p(bx(4, 19, 4), l * 6, 9.5, 0); p(bx(4.5, .5, 4.5), l * 6, 16, 0); p(esf(2, 16, true), l * 6, 19, 0); f.add(M.ventana, bx(1.1, 2.2, 4.1), X, Y + 17.4, -q - l * 6, PI / 2); f.add(M.hierro, bx(.1, 1.6, .1), X, Y + 21.6, -q - l * 6).add(M.hierro, bx(.1, .1, .8), X, Y + 21.9, -q - l * 6); } f.fin();
    })();
    const portico = (q, titulo, detalle, flecha) => {
      const X = viaX(q), Y = viaY(q), f = new Fardo(escena); for (const l of [-1, 1]) { f.add(M.zinc, bx(.26, 7.6, .26), X + l * 7.45, Y + 3.8, -q); ocupa("pórtico", X + l * 7.45, -q, .3, .3); } for (const y of [6.3, 7.5]) f.add(M.zinc, bx(14.9, .16, .16), X, Y + y, -q); for (let i = 0; i < 12; i++) f.add(M.zinc, bx(.07, 1.65, .07), X - 6.9 + i * 1.25, Y + 6.9, -q, 0, 0, i % 2 ? .8 : -.8); f.add(M.zinc, bx(7.3, 2.2, .06), X + 1.6, Y + 6.9, -q + .14); f.fin();
      const t = lienzo(1024, 300, (c, w, h) => { c.fillStyle = "#04573a"; c.fillRect(0, 0, w, h); c.strokeStyle = "#e9ede6"; c.lineWidth = 12; c.beginPath(); c.roundRect(18, 18, w - 36, h - 36, 22); c.stroke(); c.fillStyle = "#eef1ea"; c.textBaseline = "middle"; c.textAlign = flecha ? "left" : "center"; c.font = `900 ${flecha ? 104 : 126}px Overpass, Arial`; c.fillText(titulo, flecha ? 230 : w / 2, 112); c.font = "700 64px Overpass, Arial"; c.fillText(detalle, flecha ? 72 : w / 2, 224, 880); if (flecha) { c.lineWidth = 20; c.lineCap = "round"; c.beginPath(); c.moveTo(140, 148); c.lineTo(140, 64); c.moveTo(108, 96); c.lineTo(140, 62); c.lineTo(172, 96); c.stroke(); } });
      const o = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 2.1), new THREE.MeshStandardMaterial({ map: t, roughness: .4, emissive: "#fff", emissiveMap: t, emissiveIntensity: .2 })); o.position.set(X + 1.6, Y + 6.9, -q + .2); o.name = "letrero " + titulo; escena.add(o);
    };
    portico(73, "Cusco", "Pucará · Ayaviri · Sicuani", true); portico(598, "Sicuani", "Canchis · Cusco", false); portico(822, "Cusco", "Bienvenidos · 3399 m s. n. m.", false);
    const ch = new THREE.Mesh(mergeGeometries(charcos), new THREE.MeshBasicMaterial({ map: halo, color: "#ff9a45", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0 })); ch.renderOrder = 2; escena.add(ch); M.charco = ch.material;
    const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(luces.flatMap(l => l.slice(0, 3)), 3)); lg.setAttribute("e", new THREE.Float32BufferAttribute(luces.map(l => l[3]), 1));
    const pl = new THREE.Points(lg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { esc: uEsc, f: uFarol, m: { value: halo } }, vertexShader: "attribute float e;uniform float esc;varying float k;void main(){vec4 q=viewMatrix*vec4(position,1.);k=e<1.?1.5:.5;gl_PointSize=clamp(esc*e*.5/-q.z,1.5,120.);gl_Position=projectionMatrix*q;}", fragmentShader: "uniform sampler2D m;uniform float f;varying float k;void main(){gl_FragColor=vec4(vec3(1.,.66,.32)*texture2D(m,gl_PointCoord).a*f*k*1.6,1.);}" })); pl.frustumCulled = false; escena.add(pl);

    // gente caminando por las veredas
    const pl2 = (x, y, z) => (ruido2(x * 15 + 30, y * 19 + z * 9 + 30) - .5) * .02;
    const saco = esculpir((x, y, z) => { const X = Math.abs(x); let d = hue(x, y, z * 1.3, 0, .97, 0, 0, 1.3, 0, .172, .17); d = une(d, hue(X, y, z, 0, 1.4, -.01, .16, 1.37, -.01, .095, .08), .08); d = une(d, hue(x, y, z, 0, 1.48, -.02, 0, 1.5, -.02, .08, .07), .04); d = Math.max(d, .84 - y); return une(d, une(hue(X, y, z, .22, 1.36, 0, .27, 1.1, -.02, .068, .058), hue(X, y, z, .27, 1.1, -.02, .27, .88, .04, .055, .045), .03), .03) - pl2(x, y, z); }, [-.4, .7, -.26], [.4, 1.66, .26], movil ? .06 : .046);
    const resto = esculpir((x, y, z) => { const X = Math.abs(x); let d = hue(X, y, z, .075, .93, 0, .1, .5, .02, .11, .074); d = une(d, hue(X, y, z, .1, .5, .02, .11, .1, -.015, .07, .055), .03); d = une(d, hue(X, y, z, .11, .05, -.03, .12, .045, .1, .055, .047), .03); d = Math.min(d, une(hue(X, y, z, 0, 1.62, .022, 0, 1.71, 0, .084, .1), hue(x, y, z, 0, 1.45, 0, 0, 1.6, 0, .054, .05), .03)); d = Math.min(d, hue(x, y, z, 0, 1.71, -.024, 0, 1.73, -.012, .112, .108)); return Math.min(d, hue(X, y, z, .27, .86, .05, .27, .78, .065, .046, .036)); }, [-.36, -.06, -.2], [.36, 1.9, .24], movil ? .052 : .04, (x, y, z) => y < .1 ? [.03, .025, .02] : Math.abs(x) > .21 ? [.3, .17, .1] : y < 1.2 ? [.05, .06, .09] : z > .055 && y < 1.755 ? [.32, .18, .11] : y > 1.6 ? [.02, .014, .012] : [.28, .16, .1]);
    const anda = m => { m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float iF;").replace("#include <begin_vertex>", `#include <begin_vertex>\n{ float X=abs(position.x), br=step(.205,X)*step(.74,position.y), s=position.x>0.?0.:3.1416, a=br>.5?-sin(iF+s)*.55*smoothstep(1.38,1.1,position.y):sin(iF+s)*.52*smoothstep(.95,.68,position.y), py=br>.5?1.36:.92; float c=cos(a),n=sin(a),y=transformed.y-py; transformed.y=py+y*c-transformed.z*n; transformed.z=transformed.z*c+y*n; transformed.y+=abs(cos(iF))*.03; }`); }; m.customProgramCacheKey = () => "peaton" + m.vertexColors; return m; };
    const N = movil ? 34 : 60, l = [], iF = new THREE.InstancedBufferAttribute(new Float32Array(N), 1), o = new THREE.Object3D(), mS = anda(new THREE.MeshStandardMaterial({ roughness: .88 })), mR = anda(new THREE.MeshStandardMaterial({ roughness: .8, vertexColors: true })); iF.setUsage(THREE.DynamicDrawUsage); saco.setAttribute("iF", iF); resto.setAttribute("iF", iF);
    const a1 = new THREE.InstancedMesh(saco, mS, N), a2 = new THREE.InstancedMesh(resto, mR, N), tonos = ["#8c2424", "#2f4a78", "#18706f", "#c9a227", "#5a5f66", "#d8d2c4", "#6b3f7a", "#20242b", "#b0562c"].map(C); for (const m of [a1, a2]) { m.castShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); escena.add(m); }
    const carriles = []; for (const [A, B, n] of [[-44, 78, .6], [599, 680, .4]]) for (const s of [-1, 1]) for (const d of [8.55, 9.2, 9.85]) carriles.push({ A, B, d: s * d, v: (d === 9.2 ? -s : s) * entre(1, 1.4), n: Math.round(N * n / 6) });
    let ip = 0; for (const c of carriles) for (let i = 0; i < c.n && ip < N; i++, ip++) { l.push({ ...c, q: c.A + (i + entre(.1, .9)) / c.n * (c.B - c.A), f: azar() * 6.28, e: entre(.88, 1.03) }); a1.setColorAt(ip, tonos[Math.floor(azar() * tonos.length)]); } a1.count = a2.count = ip;
    return (dt, s) => { const ve = s < 110 || (s > 440 && s < 730); a1.visible = a2.visible = ve; if (!ve) return; l.forEach((p, i) => { p.q += p.v * dt; if (p.q > p.B) p.q = p.A; if (p.q < p.A) p.q = p.B; p.f += Math.abs(p.v) * dt * 4.4; const x = viaX(p.q) + p.d; o.position.set(x, viaY(p.q) + .16, -p.q); o.rotation.y = (p.v > 0 ? PI : 0) - Math.atan((viaX(p.q + 1) - viaX(p.q - 1)) / 2); o.scale.setScalar(p.e); o.updateMatrix(); a1.setMatrixAt(i, o.matrix); a2.setMatrixAt(i, o.matrix); iF.setX(i, p.f); }); a1.instanceMatrix.needsUpdate = a2.instanceMatrix.needsUpdate = iF.needsUpdate = true; };
  })();

  (function () {
    const f = new Fardo(escena), pts = [[], [], []];
    for (const q of POSTES) { const x = viaX(q) - dPoste(q), y = mez(terreno(x, q), viaY(q) + .1, urbe(q)) + urbe(q); f.add(M.poste, cl(.11, .17, 9.6, 8), x, y + 3.5, -q, 0, 0, entre(-.02, .02)); f.add(M.poste, bx(1.9, .12, .12), x, y + 7.7, -q); [-.85, 0, .85].forEach((o, i) => { f.add(M.negro, cl(.04, .05, .2, 6), x + o, y + 7.86, -q); pts[i].push(new V3(x + o, y + 7.95, -q)); }); }
    f.fin();
    const seg = []; for (const p of pts) for (let i = 1; i < p.length; i++) for (let k = 0; k < 10; k++) for (const t of [k / 10, (k + 1) / 10]) { const v = p[i - 1].clone().lerp(p[i], t); v.y -= 4 * t * (1 - t) * .95 * ((p[i].z - p[i - 1].z) / PASO) ** 2; seg.push(v.x, v.y, v.z); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(seg, 3)); const o = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: "#0b0a09" })); o.frustumCulled = false; escena.add(o);
  })();
  LETREROS.forEach(([p, nombre, msnm]) => {
    const tex = lienzo(1024, 448, (c, w, h) => {
      c.fillStyle = "#04573a"; c.fillRect(0, 0, w, h); c.strokeStyle = "#e9ede6"; c.lineWidth = 14; c.beginPath(); c.roundRect(24, 24, w - 48, h - 48, 26); c.stroke(); c.fillStyle = "#eef1ea"; c.textAlign = "center"; c.textBaseline = "middle";
      calza(c, nombre, 850, 168); c.fillText(nombre, w / 2, msnm ? 186 : 236); if (msnm) { c.font = "700 80px Overpass, Arial"; c.fillText(msnm.replace(" m", " m s. n. m."), w / 2, 322); }
      for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(70,50,30,${azar() * .1})`; c.fillRect(azar() * w, h - Math.pow(azar(), 2) * h, azar() * 4, azar() * 26); }
    });
    const g = new THREE.Group(), x = viaX(p) + DL; g.position.set(x, terreno(x, p), -p); g.rotation.y = -.14; const f = new Fardo(g); for (const l of [-2.1, 2.1]) f.add(M.zinc, bx(.12, 5.8, .12), l, 2.7, 0); f.add(M.zinc, bx(6.5, 2.86, .05), 0, 4.4, .08); f.fin();
    const cara = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2.8), new THREE.MeshStandardMaterial({ map: tex, roughness: .38, emissive: "#fff", emissiveMap: tex, emissiveIntensity: .16 })); cara.position.set(0, 4.4, .12); cara.receiveShadow = true; cara.name = "letrero " + nombre; g.add(cara); escena.add(g);
  });

  await respira();
  /* ---------- ichu ---------- */
  // rebaños de ovejas: progresiva, lado, ovejas, distancia máxima, radio y corderos. Ahí el pasto está comido.
  const OVEJAS = [[462, -1, 7, 14, 7, 5], [124, -1, 9, 17, 9, 6], [246, 1, 8, 17, 9, 5], [410, -1, 10, 18, 10, 7], [510, -1, 8, 16, 9, 5]];
  const matas = [];
  (function () {
    const p = [], n = [], c = [], ix = []; let k = 0;
    for (let i = 0; i < (movil ? 15 : 22); i++) {
      const a = azar() * 6.28, r = azar() * .16, h = entre(.45, 1), inc = entre(.12, .62), x = Math.cos(a) * r, z = Math.sin(a) * r, w = .017, px = -Math.sin(a + .8) * w, pz = Math.cos(a + .8) * w, dx = Math.cos(a) * inc, dz = Math.sin(a) * inc;
      for (const [t, an, y] of [[0, 1, 0], [.32, .8, h * .62], [1, 0, h * .97]]) for (const l of an ? [-1, 1] : [0]) { p.push(x + dx * t + px * l * an, y, z + dz * t + pz * l * an); n.push(Math.cos(a) * .5, 1, Math.sin(a) * .5); const b = .28 + t * .85; c.push(b, b, b); }
      ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4); k += 5;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix);
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .8 });
    m.onBeforeCompile = sh => { sh.uniforms.uT = uT; sh.uniforms.uV = uViento;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT,uV;").replace("#include <begin_vertex>", "#include <begin_vertex>\nfloat fase=instanceMatrix[3].x*.21+instanceMatrix[3].z*.13; float v=(sin(uT*1.5+fase)*.6+sin(uT*3.7+fase*2.3)*.25+.5)*uV; transformed.xz+=vec2(.16,.07)*v*position.y*position.y;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal=normalize(vNormal);"); };
    const T = 50, por = movil ? 640 : 1700, altas = movil ? 380 : 900, o = new THREE.Object3D(), tono = new THREE.Color();
    for (let q0 = -60; q0 < L - 84; q0 += T) {
      const im = new THREE.InstancedMesh(g, m, por);
      for (let i = 0; i < por; i++) { const q = q0 + azar() * T, l = azar() > .5 ? 1 : -1, corta = i >= altas, d = 6.6 + (corta ? Math.pow(azar(), 1.5) * 24 : Math.pow(azar(), 1.7) * 40), x = viaX(q) + l * d, baja = corta || OVEJAS.some(([a, b, , m, r]) => b === l && Math.abs(q - a) < r + 5 && d < m + 3), e = (urbe(q) > .3 && d < 60) || vecinos(x, -q).some(b => !b.alto && b.n !== "pirca" && Math.abs((x - b.x) * b.c - (-q - b.z) * b.s) < b.w + .15 && Math.abs((x - b.x) * b.s + (-q - b.z) * b.c) < b.f + .15) ? .0001 : baja ? entre(.26, .5) : entre(.55, 1.35) * (azar() > .9 ? 1.4 : 1); o.position.set(x, terreno(x, q) - .06, -q); o.rotation.y = azar() * 6.28; o.scale.set(e * (baja ? 1.5 : 1), e * entre(.8, 1.15), e * (baja ? 1.5 : 1)); o.updateMatrix(); im.setMatrixAt(i, o.matrix); const v = fbm(x * .03, q * .03, 2); tono.setRGB(mez(.5, .3, v) * entre(.8, 1.2), mez(.35, .3, v), mez(.115, .09, v)); im.setColorAt(i, tono); }
      im.receiveShadow = true; im.frustumCulled = false; im.q = q0 + T / 2; im.layers.set(1); escena.add(im); matas.push(im);
      { const A = im.instanceMatrix.array, K = im.instanceColor.array; let n = 0; im.ralas = 0; for (let i = 0; i < por; i++) { if (Math.hypot(A[i * 16], A[i * 16 + 2]) < .001) continue; if (n < i) { A.copyWithin(n * 16, i * 16, i * 16 + 16); K.copyWithin(n * 3, i * 3, i * 3 + 3); } n++; if (i < altas) im.ralas = n; } im.todas = im.count = n; }
    }
    const rg = new THREE.IcosahedronGeometry(.5, 2), pr = rg.attributes.position; for (let i = 0; i < pr.count; i++) { const f = .7 + ruido2(pr.getX(i) * 3 + 9, pr.getY(i) * 3 + pr.getZ(i) * 4) * .6; pr.setXYZ(i, pr.getX(i) * f, pr.getY(i) * f * .7, pr.getZ(i) * f); } rg.computeVertexNormals();
    const rocas = new THREE.InstancedMesh(rg, M.roca, 260); for (let i = 0; i < 260; i++) { const e0 = Math.pow(azar(), 3) * 2.6 + .3; let q, x, k = 0; do { q = entre(-30, L - 95); x = viaX(q) + (azar() > .5 ? 1 : -1) * entre(7 + e0 * .7, 52); } while ((urbe(q) > .05 || !libre(x, -q, e0 * 1.2 + .5, e0 * 1.2 + .5, 0, 0, false)) && k++ < 40); const e = k > 40 ? .0001 : e0; if (k <= 40) ocupa("piedra", x, -q, e, e); o.position.set(x, terreno(x, q) + e * .05, -q); o.rotation.set(azar(), azar() * 6, azar()); o.scale.setScalar(e); o.updateMatrix(); rocas.setMatrixAt(i, o.matrix); } rocas.castShadow = rocas.receiveShadow = true; rocas.frustumCulled = false; escena.add(rocas); porPiezas(rocas, movil ? 230 : 420);
  })();

  await respira();
  /* ---------- alpacas, ovejas y corderos: pastan, miran el bus, caminan y se apartan ---------- */
  const rebanos = (function () {
    const nudo = (x, y, z, f, k) => (ruido2(x * 13 * f + z * 11 * f + 40, y * 13 * f - z * 7 * f + 40) * .6 + ruido2(x * 27 * f + 9, y * 25 * f + z * 25 * f + 90) * .4 - .45) * k;
    const lana = (x, y, z) => { const X = Math.abs(x);
      let d = hue(x, y, z, 0, .97, -.36, 0, 1, .32, .285, .265); d = une(d, hue(x, y, z, 0, 1.02, .36, 0, 1.56, .6, .2, .122), .17);
      d = une(d, hue(X, y, z, .14, .84, .3, .135, .42, .32, .135, .075), .1); d = une(d, hue(X, y, z, .15, .88, -.38, .14, .44, -.45, .165, .075), .1); d = une(d, hue(x, y, z, 0, 1.12, -.6, 0, .9, -.75, .085, .055), .08);
      d = une(d, hue(x, y, z, 0, 1.66, .6, 0, 1.73, .645, .122, .105), .08);
      const r = Math.min(1, Math.max(0, (y - .36) * 5)); d -= (ruido2(x * 13 + z * 11 + 40, y * 13 - z * 7 + 40) * .6 + ruido2(x * 27 + 9, y * 25 + z * 25 + 90) * .4 - .45) * .058 * r;
      d = une(d, hue(x, y, z, 0, 1.63, .68, 0, 1.575, .87, .078, .05), .04);
      d = une(d, hue(X, y, z, .135, .44, .32, .135, .06, .33, .056, .042), .05); return une(d, hue(X, y, z, .14, .44, -.45, .14, .06, -.4, .058, .042), .05); };
    const pinta = (x, y, z) => { const k = y < .09 ? .1 : y < .4 ? .72 : z > .76 && y > 1.4 ? mez(.8, .5, suave(.78, .92, z)) : .86 + ruido2(x * 22 + z * 18, y * 22 + 50) * .24; return [k, k, k]; };
    const pon = (partes, g, x, y, z, rx, rz, c) => { g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z); const n = g.attributes.position.count, a = []; for (let i = 0; i < n; i++) a.push(...c); g.setAttribute("color", new THREE.Float32BufferAttribute(a, 3)); partes.push(g); };
    const junto = p => mergeGeometries(p.map(g => g.index ? g.toNonIndexed() : g)), bola = (r, x, y, z) => { const g = new THREE.SphereGeometry(r, 8, 7); g.scale(x, y, z); return g; };
    const alpaca = [esculpir(lana, [-.48, -.03, -.98], [.48, 2.02, 1.02], movil ? .06 : .036, pinta)], alpacaL = movil && [esculpir(lana, [-.48, -.03, -.98], [.48, 2.02, 1.02], .09, pinta)];
    for (const l of [-1, 1]) { pon(alpaca, bola(.045, .62, 2.6, .42), l * .082, 1.88, .6, -.12, -l * .22, [.8, .72, .68]); pon(alpaca, bola(.021, 1, 1, 1), l * .092, 1.675, .715, 0, 0, [.02, .015, .01]); pon(alpaca, bola(.034, 1, 1, 1), l * .118, 1.79, .585, 0, 0, l > 0 ? [3.4, .15, .5] : [3.2, .9, .1]); }
    // oveja: vellón redondo, cara limpia y patas finas
    const vellon = (x, y, z) => { const X = Math.abs(x); let d = hue(x, y, z, 0, .57, -.26, 0, .59, .22, .25, .235); d = une(d, hue(x, y, z, 0, .66, .24, 0, .82, .4, .165, .105), .1); d = une(d, hue(X, y, z, .11, .46, .2, .105, .27, .21, .1, .05), .07); d = une(d, hue(X, y, z, .12, .46, -.24, .11, .27, -.27, .115, .05), .07); d = une(d, hue(x, y, z, 0, .62, -.47, 0, .45, -.53, .05, .035), .05); d -= nudo(x, y, z, 1.5, .062) * Math.min(1, Math.max(0, (y - .24) * 8));
      d = une(d, hue(x, y, z, 0, .87, .45, 0, .79, .63, .082, .05), .025); d = une(d, hue(X, y, z, .105, .3, .21, .105, .04, .215, .036, .03), .02); return une(d, hue(X, y, z, .11, .3, -.27, .11, .04, -.25, .037, .03), .02); };
    const pintaO = (x, y, z) => { if (y < .055) return [.12, .1, .09]; if (z > .46 && y > .68) { const k = suave(.58, .68, z); return [mez(.74, .42, k), mez(.64, .32, k), mez(.55, .28, k)]; } if (y < .25) return [.7, .6, .5]; const k = .84 + ruido2(x * 30 + z * 24, y * 30 + 50) * .26; return [k, k, k]; };
    const oveja = [esculpir(vellon, [-.38, -.03, -.66], [.38, 1.06, .78], movil ? .04 : .027, pintaO)], ovejaL = movil && [esculpir(vellon, [-.38, -.03, -.66], [.38, 1.06, .78], .062, pintaO)];
    for (const l of [-1, 1]) { pon(oveja, bola(.04, 2.1, .5, .95), l * .13, .875, .43, 0, -l * .35, [.72, .56, .48]); pon(oveja, bola(.015, 1, 1, 1), l * .066, .875, .525, 0, 0, [.02, .015, .01]); }
    // cordero: cabeza y orejas grandes, patas largas y rabo colgando
    const borrego = (x, y, z) => { const X = Math.abs(x); let d = hue(x, y, z, 0, .375, -.15, 0, .385, .13, .112, .104); d = une(d, hue(x, y, z, 0, .42, .15, 0, .54, .225, .074, .064), .06); d = une(d, hue(x, y, z, 0, .4, -.25, 0, .23, -.29, .03, .026), .03); d -= nudo(x, y, z, 2.4, .026) * Math.min(1, Math.max(0, (y - .2) * 10));
      d = une(d, hue(x, y, z, 0, .575, .24, 0, .53, .355, .07, .043), .02); d = une(d, hue(X, y, z, .062, .32, .125, .068, .03, .135, .042, .024), .04); return une(d, hue(X, y, z, .066, .32, -.15, .07, .03, -.15, .046, .024), .04); };
    const cordero = [esculpir(borrego, [-.2, -.03, -.4], [.2, .7, .46], movil ? .022 : .017, (x, y, z) => { if (y < .035) return [.14, .11, .1]; if (z > .3 && y > .45) { const k = suave(.34, .39, z); return [mez(1, .8, k), mez(.92, .5, k), mez(.86, .46, k)]; } const k = .92 + ruido2(x * 50 + z * 40, y * 50 + 50) * .16; return [k, k * .98, k * .95]; })];
    for (const l of [-1, 1]) { pon(cordero, bola(.03, 2.3, .5, 1.1), l * .1, .585, .215, 0, -l * .5, [1, .72, .66]); pon(cordero, bola(.013, 1, 1, 1), l * .053, .59, .292, 0, 0, [.02, .015, .01]); }
    const mover = m => `attribute vec4 iA;uniform float uT;
      vec2 gira(vec2 v,float a){float c=cos(a),s=sin(a);return vec2(v.x*c-v.y*s,v.y*c+v.x*s);}
      void mover(inout vec3 p,inout vec3 n){ float t=dot(p.yz-vec2(${m.base}),vec2(${m.eje}))/${m.largo}, w=smoothstep(.18,.82,t), h=smoothstep(.85,1.08,t), A=${m.baja}*iA.x;
        float masca=h*iA.x*sin(uT*9.+iA.z)*.05; float b=-.32*A*h+masca; p.yz=gira(p.yz-vec2(${m.nuca}),b)+vec2(${m.nuca}); n.yz=gira(n.yz,b);
        float y=iA.y*w; p.xz=gira(p.xz-vec2(0.,${m.cruz[1]}),-y)+vec2(0.,${m.cruz[1]}); n.xz=gira(n.xz,-y);
        p.yz=gira((p.yz-vec2(${m.cruz}))*(1.+${m.estira}*iA.x*w),A*w)+vec2(${m.cruz}); n.yz=gira(n.yz,A*w);
        if(t<.2){ float l=smoothstep(${m.pata[0]},${m.pata[1]},p.y), z0=p.z>0.?${m.pata[2]}:${m.pata[3]}, f=iA.z+((p.x>0.)==(p.z>0.)?0.:3.1416), a=sin(f)*.5*iA.w*l; p.yz=gira(p.yz-vec2(${m.pata[4]},z0),a)+vec2(${m.pata[4]},z0); n.yz=gira(n.yz,a); p.y+=max(cos(f),0.)*${m.alza}*iA.w*l;
          p.x+=smoothstep(${m.rabo},p.z)*sin(uT*${m.coleo}+iA.z)*.05; }
        p.y+=abs(sin(iA.z))*.035*iA.w; }`;
    const grey = []; const especie = (m, partes, grupos, madres, simple) => { const base = junto(partes), baseL = simple && junto(simple);
    const vert = (sh, normal) => { sh.uniforms.uT = uT; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\n" + mover(m) + (normal ? "varying vec3 vL;" : "")); if (normal) sh.vertexShader = sh.vertexShader.replace("#include <beginnormal_vertex>", "vec3 objectNormal=normal; vec3 pM=position; vL=position; mover(pM,objectNormal);").replace("#include <begin_vertex>", "vec3 transformed=pM;"); else sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", "vec3 transformed=position; vec3 nM=vec3(0.,1.,0.); mover(transformed,nM);"); };
    const mat = new THREE.MeshStandardMaterial({ roughness: 1, vertexColors: true }); mat.onBeforeCompile = sh => { vert(sh, true); sh.uniforms.ruido = { value: RUIDO };
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vL;uniform sampler2D ruido;")
        .replace("#include <color_fragment>", "#include <color_fragment>\nvec4 rz=texture2D(ruido,vec2(vL.z*1.1+vL.x*1.25,vL.y*1.1+vL.z*.35)*1.9); diffuseColor.rgb*=.34+rz.r*.34+rz.g*.42;")
        .replace("#include <normal_fragment_maps>", `normal=normalize(normal+vec3(rz.b-.5,rz.a-.5,0.)*1.1*smoothstep(${m.lana},vL.y));`)
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*pow(1.-abs(dot(normal,normalize(vViewPosition))),3.)*fogColor*.22;"); };
    mat.customProgramCacheKey = () => m.id;
    const prof = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); prof.onBeforeCompile = sh => vert(sh, false); prof.customProgramCacheKey = () => m.id + "-sombra";
    const tonos = m.tonos.map(C), o = new THREE.Object3D();
    return grupos.map(([qc, lado, cuantas, dm, dM0, rq], gi) => {
      const dM = movil ? mez(dm, dM0, .5) : dM0;
      const n = Math.round(cuantas * (movil ? .75 : 1)), g = new THREE.BufferGeometry(); for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
      const iA = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); iA.setUsage(THREE.DynamicDrawUsage); g.setAttribute("iA", iA); const gL = baseL && new THREE.BufferGeometry(); if (gL) { for (const k in baseL.attributes) gL.setAttribute(k, baseL.attributes[k]); gL.setAttribute("iA", iA); }
      const im = new THREE.InstancedMesh(g, mat, n); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.customDepthMaterial = prof; im.castShadow = im.receiveShadow = true; im.frustumCulled = false; escena.add(im); const l = [];
      for (let i = 0; i < n; i++) { let q, d, x, k = 0; do { q = qc + entre(-rq, rq); d = mez(dm, dM, Math.pow(azar(), 1.3)); x = viaX(q) + lado * d; } while (k++ < 60 && (l.some(a => Math.hypot(a.x - x, a.q - q) < m.junta) || !libre(x, -q, 1.6, 1.6, 0, 0, false) || grey.some(h => Math.abs(h.qc - qc) < 60 && h.l.some(a => Math.hypot(a.x - x, a.q - q) < (m.junta + h.junta) * .5))));
        const cria = i % 5 === 4; l.push({ x, q, ang: azar() * 6.28, hacia: 0, est: azar() > .4 ? 0 : 2, tt: entre(.5, 5), cu: 0, yaw: 0, fase: azar() * 6.28, v: 0, e: cria && m.crias ? .62 : entre(.94, 1.12) * m.talla, nerv: azar() * m.nervio }); l[i].hacia = l[i].ang; im.setColorAt(i, tonos[Math.floor(azar() * tonos.length)]); }
      const fig = (dt, s, vel) => {
        im.visible = entero || qc > s - 50 && qc < s + (movil ? 190 : 260) && l.some(a => a.q > s - 21); if (!im.visible) return; if (gL) im.geometry = qc > s + 48 ? gL : g;
        const bx = viaX(s) + 1.85;
        l.forEach((a, i) => {
          const dq = a.q - s, d = lado * (a.x - viaX(a.q)), alBus = Math.atan2(bx - a.x, -s + a.q); a.tt -= dt;
          if (vel > 6 && dq > -8 && dq < 48 && d < 15 && a.nerv > .35 && a.est < 3) { a.est = 3; a.tt = 1.6 + a.nerv * 1.6; a.hacia = PI - lado * (.12 + a.nerv * .4); /* corre junto a la vía, a la vista */ }
          else if (vel > 6 && Math.abs(dq) < 75 && a.est === 0 && a.nerv > .2) { a.est = 1; a.tt = 2 + a.nerv * 2; }
          else if (a.tt < 0) { a.est = a.est === 0 ? (Math.random() > .45 ? 2 : 1) : a.est === 2 ? 0 : Math.random() > .4 ? 2 : 0; a.tt = [3 + Math.random() * 4, 1.5 + Math.random() * 2.5, 2.5 + Math.random() * 4][a.est]; if (a.est === 2) { const tq = qc + (Math.random() * 2 - 1) * rq, tx = viaX(tq) + lado * mez(dm + 1, dM, Math.random()); a.hacia = Math.atan2(tx - a.x, a.q - tq); if (madres) { const g = madres[gi].l, w = g[(i + (Math.random() > .75 ? 1 : 0)) % g.length]; a.hacia = Math.hypot(w.x - a.x, w.q - a.q) > 1.6 ? Math.atan2(w.x - a.x, a.q - w.q) : Math.random() * 6.28; a.tt *= .6; } } }
          if (d < dm && a.est > 1) a.hacia = lado * PI / 2; if (d > dM + 9 && a.est > 1) a.hacia = -lado * PI / 2;
          const quiere = a.est === 3 ? 3.4 + a.nerv : a.est === 2 ? m.paso : 0; a.v += (quiere - a.v) * Math.min(1, dt * 3);
          let g = a.hacia - a.ang; g -= Math.round(g / (2 * PI)) * 2 * PI; if (a.est > 1) a.ang += Math.max(-1, Math.min(1, g)) * dt * (a.est === 3 ? 4.5 : 1.8);
          for (const h of grey) if (Math.abs(h.qc - qc) < 60) for (const b of h.l) if (b !== a) { const ex = a.x - b.x, eq = a.q - b.q, r = Math.hypot(ex, eq); if (r < (m.junta + h.junta) * .36 && r > .01 && a.v > .1) { a.x += ex / r * dt; a.q += eq / r * dt; } }
          a.x += Math.sin(a.ang) * a.v * dt; a.q -= Math.cos(a.ang) * a.v * dt; a.fase += a.v * dt * m.zancada / a.e;
          for (const b of vecinos(a.x, -a.q)) if (!b.alto) { const ex = a.x - b.x, ez = -a.q - b.z, u = ex * b.c - ez * b.s, w = ex * b.s + ez * b.c, pu = b.w + .6 * a.e - Math.abs(u), pw = b.f + .6 * a.e - Math.abs(w); if (pu > 0 && pw > 0) { const su = pu < pw ? Math.sign(u) * pu : 0, sw = pu < pw ? 0 : Math.sign(w) * pw; a.x += su * b.c + sw * b.s; a.q -= -su * b.s + sw * b.c; if (a.est > 1) a.hacia = Math.atan2(su * b.c + sw * b.s, -su * b.s + sw * b.c) + .9; } }
          a.cu += ((a.est === 0 ? 1 : a.est === 2 ? .1 : 0) - a.cu) * Math.min(1, dt * 2.6); let y = a.est === 1 || a.est === 3 ? alBus - a.ang : 0; y -= Math.round(y / (2 * PI)) * 2 * PI; a.yaw += (Math.max(-1.25, Math.min(1.25, y)) - a.yaw) * Math.min(1, dt * 4);
          o.position.set(a.x, terreno(a.x, a.q) - .03 + (m.brinca ? Math.pow(Math.abs(Math.sin(a.fase * .5)), 1.5) * .3 * Math.min(1, a.v) : 0), -a.q); o.rotation.y = a.ang; o.scale.setScalar(a.e); o.updateMatrix(); im.setMatrixAt(i, o.matrix); iA.setXYZW(i, a.cu, a.yaw, a.fase, Math.min(1.25, a.v / m.paso));
        }); im.instanceMatrix.needsUpdate = iA.needsUpdate = true;
      };
      fig.l = l; grey.push({ l, qc, junta: m.junta }); return fig;
    }); };
    const mA = { id: "alpaca", base: "1.02,.36", eje: ".914,.406", largo: ".59", baja: "2.2", nuca: "1.6,.6", cruz: ["1.06", ".42"], estira: ".15", pata: [".72", ".4", ".31", "-.4", ".84"], alza: ".1", rabo: "-.6,-.78", coleo: "3.1", lana: ".35,.5", tonos: ["#d6c6a8", "#ece4d4", "#5e4433", "#94735a", "#e2d5bc", "#352b26", "#bda384"], junta: 1.9, talla: 1, crias: true, nervio: 1, paso: .95, zancada: 4.2 };
    const mO = { id: "oveja", base: ".64,.26", eje: ".747,.664", largo: ".24", baja: "1.5", nuca: ".87,.44", cruz: [".62", ".28"], estira: ".35", pata: [".36", ".2", ".21", "-.26", ".5"], alza: ".05", rabo: "-.46,-.54", coleo: "5.", lana: ".24,.32", tonos: ["#e9e1d0", "#ddd2bd", "#f0eadd", "#e4dac6", "#4a3a30", "#e9e1d0"], junta: 1.25, talla: 1.12, nervio: .9, paso: .8, zancada: 6.6 };
    const mC = { id: "cordero", base: ".42,.15", eje: ".848,.53", largo: ".14", baja: "1.75", nuca: ".57,.24", cruz: [".4", ".15"], estira: ".3", pata: [".29", ".16", ".13", "-.15", ".36"], alza: ".05", rabo: "-.25,-.29", coleo: "16.", lana: ".2,.26", tonos: ["#fbf6ea", "#f4ecdc", "#fbf6ea", "#4d3d33", "#f8f1e4"], junta: .75, talla: 1.12, nervio: 1, paso: 1.25, zancada: 8, brinca: true };
    const alpacas = especie(mA, alpaca, [[476, -1, 6, 8, 18, 9], [106, -1, 13, 8, 24, 16], [228, 1, 11, 8.5, 24, 16], [262, -1, 8, 8, 20, 12], [392, -1, 14, 8, 26, 18], [440, 1, 14, 8.5, 25, 18], [528, -1, 10, 8, 24, 16]], null, alpacaL);
    const ovejas = especie(mO, oveja, OVEJAS.map(([q, l, n, dM, r]) => [q, l, n, 7.8, dM, r]), null, ovejaL), corderos = especie(mC, cordero, OVEJAS.map(([q, l, n, dM, r, k]) => [q, l, k, 7.5, dM - 2, r]), ovejas);
    return [...alpacas, ...ovejas, ...corderos];
  })();

  await respira();
  /* ---------- pastoras con pollera, manta y sombrero hongo ---------- */
  const pastoras = (function () {
    const tela = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 }), chompa = esculpir((x, y, z) => { const X = Math.abs(x); let d = hue(x, y, z * 1.25, 0, .92, 0, 0, 1.18, 0, .17, .165); d = une(d, hue(X, y, z, 0, 1.24, 0, .15, 1.22, 0, .09, .075), .07); d = une(d, hue(X, y, z, .2, 1.2, 0, .27, .98, .02, .065, .055), .05); return une(d, hue(X, y, z, .27, .98, .02, .12, .9, .22, .052, .042), .03) - (ruido2(x * 17 + 30, y * 17 + z * 9) - .5) * .014; }, [-.42, .65, -.32], [.42, 1.42, .36], .035);
    return PASTORAS.map(([q, lado, d, falda, saco]) => {
      const g = new THREE.Group(), f = new Fardo(g), p = (geo, c, ...r) => f.add(tela, geo, ...[0, 1, 2, 3, 4, 5].map(i => r[i] ?? 0), C(c)), x = viaX(q) + lado * d;
      for (const [y, r, c] of [[0, 0, falda], [-.05, -.05, "#e9dcc4"]]) { const t = torno([[.47 + r, .3 + y], [.455 + r, .36], [.36, .66], [.2, .9], [.17, .95]], 26), a = t.attributes.position; for (let i = 0; i < a.count; i++) { const an = Math.atan2(a.getX(i), a.getZ(i)), k = 1 + Math.sin(an * 13) * .055 * Math.min(1, (.95 - a.getY(i)) * 2); a.setX(i, a.getX(i) * k); a.setZ(i, a.getZ(i) * k); } t.computeVertexNormals(); p(t, c); }
      for (const l of [-1, 1]) { p(cl(.05, .042, .34, 10), "#6d4630", l * .1, .17, 0); p(cap(.05, .1, 8), "#1a120d", l * .1, .045, .04, 0, PI / 2); p(cap(.022, .44, 6), "#0b0706", l * .07, 1.14, -.17, 0, .12); p(esf(.045, 8), "#8a5a3c", l * .11, .9, .23); }
      p(chompa.clone(), saco); p(cl(.055, .06, .14, 10), "#8a5a3c", 0, 1.32, 0); const cab = esf(.105, 18); cab.scale(.92, 1.14, 1); p(cab, "#8a5a3c", 0, 1.46, .01); p(esf(.112, 16), "#0b0706", 0, 1.49, -.022);
      p(torno([[.19, 0], [.195, .014], [.115, .02], [.108, .1], [.07, .15], [0, .16]], 22), "#241811", 0, 1.555, 0, 0, -.06);
      const m = esf(.2, 18); m.scale(1.05, .95, .72); p(m, "#c9264e", 0, 1.1, -.2); ["#f0b429", "#1a8f86", "#f3ead8", "#5a2c9c"].forEach((c, i) => { const b = new THREE.TorusGeometry(.2, .013, 6, 26); b.scale(1.05, .95, 1); p(b, c, 0, 1.1, -.2 + (i - 1.5) * .045, 0, 0, 0); });
      f.fin(); g.position.set(x, urbe(q) > .5 ? viaY(q) + .15 : terreno(x, q) - .02, -q); g.rotation.y = -lado * .9; escena.add(g);
      return (dt, s, t) => { g.visible = q > s - 50 && q < s + 220; let a = Math.atan2(viaX(s) + 1.85 - x, q - s) - g.rotation.y; a -= Math.round(a / (2 * PI)) * 2 * PI; if (Math.abs(q - s) < 90) g.rotation.y += a * Math.min(1, dt * 1.6); g.rotation.z = Math.sin(t * 1.3 + q) * .018; };
    });
  })();

  await respira();
  /* ---------- eucaliptos, pircas, humo y gaviotas andinas ---------- */
  (function () {
    const tr = new Fardo(new THREE.Group()), corteza = new THREE.MeshStandardMaterial({ color: "#8d7a66", roughness: .95 }), P = [], NN = [], CC = [], ix = []; let k = 0; const gs = [];
    const palo = (a, b, r1, r2) => { const A = new V3(...a), B = new V3(...b), v = B.clone().sub(A), g = cl(r2, r1, v.length(), 7); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), v.normalize())); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); gs.push(g.toNonIndexed()); };
    palo([0, -.4, 0], [.12, 4.2, .05], .21, .13); palo([.12, 4.1, .05], [-.05, 8.6, -.05], .13, .04);
    const copas = [[0, 8.8, 0, 1.05], [.3, 7.4, .35, 1.25]]; for (let i = 0; i < 7; i++) { const a = i * 2.4, y = 3.6 + i * .62, r = 1.75 - i * .13; copas.push([Math.cos(a) * r, y + 1.15, Math.sin(a) * r, 1.12 - i * .04]); palo([.08, y, 0], [Math.cos(a) * r, y + 1, Math.sin(a) * r], .06, .02); }
    const v = new V3(), u = new V3(), w = new V3(), por = movil ? 80 : 170;
    for (const [cx, cy, cz, r] of copas) for (let i = 0; i < por; i++) { v.randomDirection(); const n = v.clone(); v.multiplyScalar(r * Math.pow(Math.random(), .4)); v.y *= .82; u.set(Math.random() - .5, -1.1 - Math.random(), Math.random() - .5).normalize().multiplyScalar((.2 + Math.random() * .17) * (movil ? 1.4 : 1)); w.randomDirection().cross(u).normalize().multiplyScalar(movil ? .05 : .034); const s = .5 + .5 * (v.y / r + 1) * .75;
      for (const [a, b] of [[0, 0], [.45, -1], [.45, 1], [1, 0]]) { P.push(cx + v.x + u.x * a + w.x * b, cy + v.y + u.y * a + w.y * b, cz + v.z + u.z * a + w.z * b); NN.push(n.x, n.y * .8 + .35, n.z); CC.push(s, s, s); } ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); k += 4; }
    const hoja = new THREE.BufferGeometry(); hoja.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); hoja.setAttribute("normal", new THREE.Float32BufferAttribute(NN, 3)); hoja.setAttribute("color", new THREE.Float32BufferAttribute(CC, 3)); hoja.setIndex(ix);
    const mh = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .62 }); mh.onBeforeCompile = sh => { sh.uniforms.uT = uT; sh.uniforms.uV = uViento; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT,uV;").replace("#include <begin_vertex>", "#include <begin_vertex>\nfloat fa=instanceMatrix[3].x+instanceMatrix[3].z*.3; transformed.xz+=vec2(.05,.03)*uV*sin(uT*1.1+fa+position.y*.3)*position.y*.35+vec2(.04,.03)*uV*sin(uT*4.3+position.x*3.+position.z*2.+fa);"); sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal=normalize(vNormal);"); }; mh.customProgramCacheKey = () => "eucalipto";
    const sitios = []; for (const [a, b, n] of [[90, 100, 3], [142, 196, 7], [285, 345, 6], [560, 588, 9], [694, 812, 32]]) for (let i = 0; i < Math.round(n * (movil ? .7 : 1)); i++) { const e = entre(.62, 1.25); let q, x, k = 0; do { q = entre(a, b); const l = azar() > .5 ? 1 : -1; x = viaX(q) + l * entre(9 + e * 2.6, 40); } while (!libre(x, -q, e * 4.6, e * 4.6) && k++ < 60); if (k <= 60) { sitios.push([x, q, e]); ocupa("árbol", x, -q, .6, .6); } }
    const o = new THREE.Object3D(), it = new THREE.InstancedMesh(mergeGeometries(gs), corteza, sitios.length), ih = new THREE.InstancedMesh(hoja, mh, sitios.length), c = new THREE.Color();
    sitios.forEach(([x, q, e], i) => { o.position.set(x, terreno(x, q), -q); o.rotation.set(0, azar() * 6.28, entre(-.05, .05)); o.scale.set(e, e * entre(.9, 1.15), e); o.updateMatrix(); it.setMatrixAt(i, o.matrix); ih.setMatrixAt(i, o.matrix); ih.setColorAt(i, c.setRGB(entre(.1, .15), entre(.15, .2), entre(.075, .105))); }); for (const m of [it, ih]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; escena.add(m); porPiezas(m, movil ? 380 : 700); }
    // pircas: muros de piedra apilada
    const pg = new THREE.IcosahedronGeometry(.5, 1), pa = pg.attributes.position; for (let i = 0; i < pa.count; i++) { const f = .78 + ruido2(pa.getX(i) * 4 + 9, pa.getY(i) * 4 + pa.getZ(i) * 5 + 20) * .45; pa.setXYZ(i, pa.getX(i) * f, pa.getY(i) * f * .72, pa.getZ(i) * f); } pg.computeVertexNormals();
    const pd = []; for (const [a, b, d] of PIRCAS) for (let q = a; q < b; q += .52) { if (ruido2(q * .13, a) > .8) continue; for (let y = 0; y < 3; y++) pd.push([viaX(q) + d + entre(-.12, .12), q + (y % 2) * .26, y * .29, entre(.55, .82)]); }
    const ip = new THREE.InstancedMesh(pg, M.roca, pd.length); pd.forEach(([x, q, y, e], i) => { o.position.set(x, terreno(x, q) + .1 + y, -q); o.rotation.set(azar() * .5, azar() * 6.28, azar() * .4); o.scale.setScalar(e); o.updateMatrix(); ip.setMatrixAt(i, o.matrix); }); ip.castShadow = ip.receiveShadow = true; ip.frustumCulled = false; escena.add(ip); porPiezas(ip, movil ? 230 : 420);
    // humo de cocina
    const hp = [], hs = []; for (const [x, y, z] of chimeneas) for (let i = 0; i < 16; i++) { hp.push(x, y, z); hs.push(i / 16, Math.random()); }
    const hg = new THREE.BufferGeometry(); hg.setAttribute("position", new THREE.Float32BufferAttribute(hp, 3)); hg.setAttribute("e", new THREE.Float32BufferAttribute(hs, 2));
    const humo = new THREE.Points(hg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: uT, esc: uEsc, c: { value: escena.fog.color }, m: { value: halo } }, vertexShader: "attribute vec2 e;uniform float t,esc;varying float a;void main(){float f=fract(e.x+t*.07);vec3 p=position+vec3(f*f*5.+sin(f*9.+e.y*6.)*.3*f,f*7.,f*1.5);vec4 q=viewMatrix*vec4(p,1.);a=smoothstep(0.,.08,f)*(1.-f)*(1.-f);gl_PointSize=min(esc*(.35+f*2.1)/-q.z,220.);gl_Position=projectionMatrix*q;}", fragmentShader: "uniform vec3 c;uniform sampler2D m;varying float a;void main(){gl_FragColor=vec4(c*.95+.03,texture2D(m,gl_PointCoord).a*a*.42);}" })); humo.frustumCulled = false; escena.add(humo);
  })();
  const aves = (function () {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, .32, 0, 0, -.3, .62, 0, .06, .62, 0, .06, 0, 0, -.3, .6, 0, -.14, .62, 0, .06, .6, 0, -.14, 1.35, 0, -.2, 0, 0, .32, -.62, 0, .06, 0, 0, -.3, -.62, 0, .06, -.6, 0, -.14, 0, 0, -.3, -.62, 0, .06, -1.35, 0, -.2, -.6, 0, -.14, 0, .02, .5, .07, 0, -.45, -.07, 0, -.45], 3)); g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: "#d8d2c8", side: THREE.DoubleSide, roughness: .9 }); m.onBeforeCompile = sh => { sh.uniforms.uT = uT; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT;").replace("#include <begin_vertex>", "#include <begin_vertex>\nfloat fa=instanceMatrix[3].x*1.7+instanceMatrix[3].z; float al=sin(uT*7.+fa)*(.55+.45*sin(uT*.8+fa)); transformed.y+=abs(position.x)*al*.75+max(abs(position.x)-.62,0.)*sin(uT*7.+fa-.9)*.5;"); }; m.customProgramCacheKey = () => "ave";
    const n = 11, im = new THREE.InstancedMesh(g, m, n), o = new THREE.Object3D(); for (let i = 0; i < n; i++) { const l = i % 2 ? 1 : -1, k = Math.ceil(i / 2); o.position.set(l * k * 2 + entre(-.6, .6), entre(-.7, .7), -k * 1.9 + entre(-.5, .5)); o.updateMatrix(); im.setMatrixAt(i, o.matrix); } im.frustumCulled = false; escena.add(im);
    return (s, t, p) => { im.visible = p < .72; const c = (t * 6.5) % 210 - 105; im.position.set(viaX(s) + c, viaY(s) + 23 + Math.sin(t * .4) * 2, -(s + 74 + Math.sin(t * .15) * 14)); im.rotation.set(0, PI / 2 - .25, Math.sin(t * .5) * .1); };
  })();

  await respira();
  /* ---------- bus ---------- */
  const bus = new THREE.Group(); escena.add(bus);
  const LED = "JULIACA - CUSCO";
  (function () {
    const W = 2.6, H = 3.05, D = 11.4;
    const mugre = (c, w, h, k = 1) => { for (let i = 0; i < 2600; i++) { const y = h - Math.pow(azar(), 2.4) * h * .6; c.fillStyle = `rgba(${92 + azar() * 40 | 0},${70 + azar() * 26 | 0},${48 + azar() * 20 | 0},${azar() * .11 * k})`; c.fillRect(azar() * w, y, 1 + azar() * 5, 1 + azar() * 12); } const g = c.createLinearGradient(0, h * .55, 0, h); g.addColorStop(0, "rgba(96,74,50,0)"); g.addColorStop(1, `rgba(96,74,50,${.5 * k})`); c.fillStyle = g; c.fillRect(0, 0, w, h); };
    const trasera = (modo) => lienzo(1024, 1200, (c, w, h) => {
      const rr = (x, y, a, b, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, a, b, r); c.fill(); };
      if (modo === "luz") { c.fillStyle = "#000"; c.fillRect(0, 0, w, h); } else if (modo === "rug") { c.fillStyle = "rgb(0,92,0)"; c.fillRect(0, 0, w, h); }
      else { c.fillStyle = "#e7e5dd"; c.fillRect(0, 0, w, h); c.fillStyle = "#007d78"; c.beginPath(); c.moveTo(0, 760); c.bezierCurveTo(330, 640, 660, 900, w, 640); c.lineTo(w, h); c.lineTo(0, h); c.fill(); c.fillStyle = "#e0a51f"; c.beginPath(); c.moveTo(0, 728); c.bezierCurveTo(330, 610, 660, 872, w, 606); c.lineTo(w, 634); c.bezierCurveTo(660, 896, 330, 636, 0, 754); c.fill(); }
      // luna trasera
      if (modo === "luz") { const g = c.createLinearGradient(0, 110, 0, 470); g.addColorStop(0, "#ffb25e"); g.addColorStop(1, "#6b3509"); rr(112, 112, 800, 352, 40, g); c.fillStyle = "#1a0d03"; for (let i = 0; i < 4; i++) { const x = 212 + i * 200; c.beginPath(); c.roundRect(x - 62, 318, 124, 170, 34); c.fill(); } c.fillStyle = "#0a0502"; for (const x of [212, 612]) { c.beginPath(); c.arc(x, 306, 36, 0, 7); c.fill(); c.fillRect(x - 46, 334, 92, 130); } }
      else rr(100, 100, 824, 376, 46, modo === "rug" ? "rgb(0,18,0)" : "#0b0d0f");
      if (!modo) { c.strokeStyle = "#00000055"; c.lineWidth = 5; c.strokeRect(150, 640, 724, 420); c.fillStyle = "#10100f"; for (let i = 0; i < 11; i++) { c.fillRect(300, 676 + i * 19, 424, 11); } }
      // panel LED
      rr(232, 508, 560, 82, 10, modo === "rug" ? "rgb(0,30,0)" : "#070707"); if (modo !== "rug") { c.font = "700 58px 'Overpass Mono', monospace"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = modo ? "#ffa51f" : "#a35a00"; c.fillText(LED, w / 2, 552, 530); c.fillStyle = "#000"; for (let y = 508; y < 590; y += 6) c.fillRect(232, y, 560, 2); for (let x = 232; x < 792; x += 6) c.fillRect(x, 508, 2, 82); }
      // faros
      for (const x of [46, w - 146]) { rr(x, 690, 100, 260, 26, modo === "rug" ? "rgb(0,24,0)" : modo ? "#1c0000" : "#2a0505"); for (const [y, col, enc] of [[738, "#c51b10", "#ff1c0a"], [822, "#b3640f", "#000"], [902, "#c51b10", "#ff1c0a"]]) if (modo !== "rug") { const g = c.createRadialGradient(x + 50, y, 2, x + 50, y, 36); g.addColorStop(0, modo ? enc : "#ff8a78"); g.addColorStop(1, modo ? (enc === "#000" ? "#000" : "#6e0500") : col); c.fillStyle = g; c.beginPath(); c.arc(x + 50, y, 35, 0, 7); c.fill(); } }
      if (modo !== "rug") { rr(412, 936, 200, 74, 8, modo ? "#554e30" : "#e7e3cf"); if (!modo) { c.fillStyle = "#15151a"; c.font = "900 50px Overpass, Arial"; c.textAlign = "center"; c.fillText("Z31-227", w / 2, 976); } }
      rr(30, 1066, w - 60, 88, 26, modo === "rug" ? "rgb(0,150,0)" : modo ? "#000" : "#17191a"); if (!modo) { c.fillStyle = "#b5120c"; c.fillRect(80, 1092, 150, 24); c.fillRect(w - 230, 1092, 150, 24); mugre(c, w, h); }
    }, modo !== "rug");
    const lado = (modo) => lienzo(2048, 548, (c, w, h) => {
      if (modo === "luz") { c.fillStyle = "#000"; c.fillRect(0, 0, w, h); const g = c.createLinearGradient(0, 60, 0, 250); g.addColorStop(0, "#c67a32"); g.addColorStop(1, "#2a1403"); c.fillStyle = g; c.fillRect(60, 62, w - 120, 180); c.fillStyle = "#080401"; for (let i = 0; i < 13; i++) { const x = 110 + i * 146; c.fillRect(x, 150, 62, 100); if (i % 3) { c.beginPath(); c.arc(x + 30, 136, 21, 0, 7); c.fill(); } } c.fillStyle = "#000"; for (let i = 0; i <= 7; i++) c.fillRect(60 + i * 275 - 6, 55, 12, 200); return; }
      if (modo === "rug") { c.fillStyle = "rgb(0,92,0)"; c.fillRect(0, 0, w, h); c.fillStyle = "rgb(0,16,0)"; c.fillRect(44, 50, w - 88, 206); return; }
      c.fillStyle = "#e7e5dd"; c.fillRect(0, 0, w, h); c.fillStyle = "#007d78"; c.beginPath(); c.moveTo(0, 330); c.bezierCurveTo(600, 300, 1200, 520, w, 280); c.lineTo(w, h); c.lineTo(0, h); c.fill(); c.strokeStyle = "#e0a51f"; c.lineWidth = 15; c.beginPath(); c.moveTo(0, 318); c.bezierCurveTo(600, 288, 1200, 508, w, 268); c.stroke();
      c.fillStyle = "#0a0c0e"; c.beginPath(); c.roundRect(44, 50, w - 88, 206, 30); c.fill(); c.strokeStyle = "#00000050"; c.lineWidth = 4; for (let i = 0; i < 6; i++) c.strokeRect(430 + i * 190, 370, 190, 120); mugre(c, w, h);
    }, modo !== "rug");
    const pint = (f) => new THREE.MeshPhysicalMaterial({ map: f(), emissive: "#fff", emissiveMap: f("luz"), emissiveIntensity: 1.5, roughnessMap: f("rug"), roughness: 1, clearcoat: .7, clearcoatRoughness: .16 });
    const mL = pint(lado), mT = pint(trasera), techo = new THREE.MeshPhysicalMaterial({ color: "#c9c7bf", roughness: .45, clearcoat: .4, clearcoatRoughness: .3 });
    bus.pinturas = [mL, mT];
    const cuerpo = new THREE.Mesh(new RoundedBoxGeometry(W, H, D, 5, .24), [mL, mL, techo, M.negro, mT, mL]); cuerpo.position.y = .5 + H / 2; cuerpo.castShadow = true; bus.add(cuerpo);
    const f = new Fardo(bus), osc = new THREE.MeshStandardMaterial({ color: "#1a1c1d", roughness: .6 });
    const rb2 = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 3, r);
    f.add(techo, rb2(1.7, .26, 3, .1), 0, 3.62, 1.7); f.add(osc, bx(1.3, .03, 2.4), 0, 3.765, 1.7); f.add(techo, rb2(1.3, .12, .8, .05), 0, 3.6, -2.3); f.add(osc, rb2(W + .02, .3, .4, .1), 0, .62, D / 2 - .1);
    for (const l of [-1, 1]) { f.add(osc, rb2(.12, .52, .28, .05), l * 1.62, 2.6, -D / 2 - .1); f.add(osc, bx(.35, .05, .05), l * 1.43, 2.85, -D / 2 - .05); for (const z of [-3.6, 2.9]) { const s = new THREE.Shape(); s.absarc(0, 0, .7, 0, PI, false); const g = new THREE.ExtrudeGeometry(s, { depth: .03, bevelEnabled: false, curveSegments: 20 }); g.rotateY(PI / 2); g.translate(-.015, 0, 0); f.add(M.negro, g, l * 1.297, .5, z); const b = new THREE.TorusGeometry(.7, .03, 6, 22, PI); b.rotateY(PI / 2); f.add(osc, b, l * 1.305, .5, z); } }
    f.fin();
    bus.ruedas = []; for (const l of [-1, 1]) for (const z of [-3.6, 2.9]) { const r = new THREE.Group(), fr = new Fardo(r); const g = cl(.52, .52, .34, 26); g.rotateZ(PI / 2); fr.add(osc, g); const a = cl(.3, .3, .36, 18); a.rotateZ(PI / 2); fr.add(M.zinc, a); for (let k = 0; k < 8; k++) { fr.add(M.negro, bx(.38, .07, .07), 0, Math.cos(k * PI / 4) * .2, Math.sin(k * PI / 4) * .2); } fr.fin(); r.position.set(l * 1.17, .52, z); bus.add(r); bus.ruedas.push(r); }
    const s = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 13.6), new THREE.MeshBasicMaterial({ map: sombraBlanda, transparent: true, depthWrite: false, fog: false })); s.rotation.x = -PI / 2; s.position.y = .05; s.renderOrder = 1; bus.add(s);
  })();
  const faros = new THREE.SpotLight("#ffe2b4", 0, 95, .46, .75, 1.35); faros.position.set(0, 1.4, -6); faros.target.position.set(0, -.9, -30); bus.add(faros, faros.target);
  const stop = new THREE.PointLight("#ff1a08", 0, 9, 1.6); stop.position.set(0, 1.3, 7.3); bus.add(stop);
  const destello = (color, e, x, y, z, padre) => { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); o.scale.setScalar(e); o.position.set(x, y, z); padre.add(o); return o; };
  const rojos = [-1, 1].map(l => destello("#ff2410", 1.5, l * 1.06, 1.6, 5.85, bus));

  // autos y mototaxis que vienen de frente
  const autos = [[1, "moto", 150], [14, "moto", 185], [552, "moto", 716], [574, "moto", 748], [120, "#8c1f1b"], [330, "#d9d9d6"], [505, "#23364d"], [655, "#5e6468", 812], [700, "#d9d9d6", 815]].map(([q, color, q0]) => {
    if (color === "moto") { const g = new THREE.Group(), f = new Fardo(g), c = [["#c5281c", "#1d4fa3"], ["#1f56b0", "#e4b21c"], ["#16794a", "#c5281c"], ["#e3b017", "#22252a"]][q % 4]; bajaj(f, 0, 0, 0, 0, ...c); f.fin(); g.luces = [destello("#ffe9c4", 1.4, 0, .98, 1.25, g)]; g.q0 = q0; g.dispara = q; g.q = 1e6; g.v = 8.5; g.visible = false; escena.add(g); return g; }
    const g = new THREE.Group(), f = new Fardo(g), p = new THREE.MeshPhysicalMaterial({ color, roughness: .4, metalness: .3, clearcoat: .8 }), v = new THREE.MeshStandardMaterial({ color: "#07090a", roughness: .08 }); f.add(p, new RoundedBoxGeometry(1.8, .75, 4.4, 4, .26), 0, .72, 0).add(v, new RoundedBoxGeometry(1.55, .62, 2.3, 4, .24), 0, 1.3, -.15); for (const l of [-1, 1]) for (const z of [-1.35, 1.35]) { const c = cl(.34, .34, .24, 16); c.rotateZ(PI / 2); f.add(M.negro, c, l * .8, .34, z); }
    f.add(M.negro, bx(1.02, .2, .06), 0, .74, 2.19).add(M.negro, bx(1.5, .14, .08), 0, .44, 2.17).add(M.cal, bx(.44, .14, .03), 0, .5, 2.23); for (const l of [-1, 1]) f.add(p, bx(.2, .14, .12), l * .94, 1.1, .72); f.fin(); g.pintura = p; p.emissive.set(color);
    g.luces = [-1, 1].map(l => { const m = new THREE.Mesh(new THREE.SphereGeometry(.13, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 8, 6) })); m.position.set(l * .62, .78, 2.17); g.add(m); return destello("#ffe9c4", 2.6, l * .62, .78, 2.4, g); });
    g.q0 = q0 ?? q + 260; g.dispara = q; g.q = 1e6; g.visible = false; escena.add(g); return g;
  });

  await respira();
  /* ---------- plaza ---------- */
  const Y0 = viaY(L), Z = q => -(L + q), plaza = new THREE.Group(); escena.add(plaza);
  const piedraCat = iluminarDesdeAbajo(M.piedra, Y0, new V3(0, 0, 1), 1.75, 6.2, uLuz);
  let reflejo;
  (function () {
    const k = new THREE.Group(); k.position.set(0, Y0, Z(74)); plaza.add(k); const f = new Fardo(k), p = piedraCat, P = PI;
    for (let i = 0; i < 6; i++) f.add(p, bx(66 - i * 1.1, .26, 15 - i * .9), 0, .13 + i * .26, 6 - i * .1); const b = 1.56;
    f.add(p, bx(27, 15.5, 30), 0, b + 7.75, -15.5);
    for (const x of [-10.2, -7.4, 7.4, 10.2]) { f.add(p, bx(1, 14.4, .7), x, b + 7.2, -.3); f.add(p, bx(1.4, .5, 1.1), x, b + 14.5, -.3); }
    f.add(p, bx(28, .7, 1.8), 0, b + 15.3, -.5).add(p, bx(27.6, .35, 1.3), 0, b + 15.85, -.4);
    for (let x = -13; x <= 13; x += 1.05) if (Math.abs(x) > 6.4) f.add(p, cl(.1, .17, .85, 7), x, b + 16.45, -.4); for (const l of [-1, 1]) f.add(p, bx(7.4, .2, .5), l * 10, b + 16.95, -.4); for (const x of [-13, -9.8, -6.6, 6.6, 9.8, 13]) f.add(p, bx(.6, 1.2, .6), x, b + 16.6, -.4).add(p, new THREE.ConeGeometry(.3, 1.5, 8), x, b + 17.9, -.4);
    for (const x of [-8.8, 8.8]) { f.add(M.negro, bx(1.6, 2.6, .1), x, b + 9.6, .06); f.add(p, bx(2.4, .35, .5), x, b + 11.2, .2).add(p, bx(2.4, .35, .5), x, b + 8, .2); f.add(p, bx(.3, 2.8, .3), x - 1, b + 9.6, .15).add(p, bx(.3, 2.8, .3), x + 1, b + 9.6, .15); }
    // torres
    for (const l of [-1, 1]) {
      const x = l * 18.2, w = 9.6; f.add(p, bx(w, 19, w), x, b + 9.5, -3.6);
      for (const [y, a, h] of [[1, .7, 2], [9.6, .7, .55], [18.9, 1.2, .8], [19.6, .8, .5]]) f.add(p, bx(w + a, h, w + a), x, b + y, -3.6);
      for (const e of [-1, 1]) f.add(p, bx(1.1, 17, .5), x + e * 4.15, b + 9.6, 1.35);
      f.add(M.negro, bx(1.5, 2.5, .1), x, b + 13.4, 1.24).add(p, bx(2.4, .3, .5), x, b + 14.9, 1.4).add(p, bx(2.4, .3, .5), x, b + 12, 1.4).add(M.negro, bx(.8, 1.4, .1), x, b + 6.4, 1.24);
      for (let c = 0; c < 4; c++) { const r = c * P / 2; f.add(p, muroConArcos(8.2, 6.6, 1.1, [[-1.95, 1.75, 4.9, .5], [1.95, 1.75, 4.9, .5]]), x + Math.sin(r) * 4.1, b + 19.8, -3.6 + Math.cos(r) * 4.1, r); for (const e of [-3.7, 0, 3.7]) f.add(p, cl(.3, .34, 6.2, 9), x + Math.sin(r) * 4.3 + Math.cos(r) * e, b + 23, -3.6 + Math.cos(r) * 4.3 - Math.sin(r) * e); }
      f.add(p, bx(9.6, .55, 9.6), x, b + 26.6, -3.6).add(p, bx(9, .4, 9), x, b + 27.05, -3.6);
      for (const a of [-1.95, 1.95]) f.add(M.oro, torno([[.02, 1.3], [.3, 1.2], [.42, .8], [.52, .3], [.75, 0]], 14), x + a, b + 22.7, .1 - 1.1);
      f.add(p, cl(3.3, 3.6, 1.3, 18), x, b + 27.8, -3.6).add(p, esf(3.35, 20, true), x, b + 28.4, -3.6).add(p, cl(.75, .85, 1.5, 10), x, b + 32.3, -3.6).add(p, esf(.8, 12, true), x, b + 33, -3.6);
      for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) f.add(p, cl(.62, .7, 1.2, 9), x + a * 3.8, b + 27.8, -3.6 + c * 3.8).add(p, esf(.72, 10, true), x + a * 3.8, b + 28.4, -3.6 + c * 3.8).add(p, new THREE.ConeGeometry(.14, .9, 6), x + a * 3.8, b + 29.4, -3.6 + c * 3.8);
      f.add(M.hierro, bx(.12, 2, .12), x, b + 34.7, -3.6).add(M.hierro, bx(1, .12, .12), x, b + 35, -3.6);
    }
    // portada
    f.add(p, muroConArcos(12.4, 9.4, 1.6, [[0, 4, 7]]), 0, b, 1.5).add(M.puerta, bx(4, 7, .2), 0, b + 3.5, .35);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 9; j++) f.add(M.oro, esf(.07, 6), -1.6 + i * .64, b + .6 + j * .68, .48);
    for (const l of [-1, 1]) for (const x of [2.75, 4.2, 5.6]) { f.add(p, bx(1, 1.3, 1), l * x, b + .65, 2.1).add(p, torno([[.42, 0], [.36, .3], [.4, 1.8], [.36, 2.1], [.33, 5.6], [.46, 5.9], [.5, 6.3]], 12), l * x, b + 1.3, 2.1); }
    f.add(p, bx(13.4, .55, 2.6), 0, b + 8, 1.5).add(p, bx(13, .7, 2.1), 0, b + 8.6, 1.4).add(p, bx(13.8, .4, 2.8), 0, b + 9.15, 1.5);
    f.add(p, muroConArcos(10.4, 6.8, 1.4, [[0, 2.4, 4.6, .9]]), 0, b + 9.3, 1.2).add(M.ventana, bx(2.4, 4.6, .1), 0, b + 12.5, .3);
    for (const l of [-1, 1]) for (const x of [2.1, 3.4, 4.7]) f.add(p, torno([[.34, 0], [.28, .3], [.3, 1.6], [.25, 4.6], [.4, 5.1]], 11), l * x, b + 9.6, 1.6);
    for (const l of [-1, 1]) f.add(p, bx(1.7, .3, .8), l * 2.75, b + 10.6, 1.4);
    f.add(p, bx(11.4, .5, 2.2), 0, b + 15.2, 1.1).add(p, bx(11.8, .35, 2.5), 0, b + 15.65, 1.1);
    f.add(p, muroConArcos(6.4, 3.4, 1.2, [[0, 1.3, 2.2, .5]]), 0, b + 15.8, .9).add(M.negro, bx(1.4, 2.2, .1), 0, b + 17.3, .1); const media = r => { const s = new THREE.Shape(); s.absarc(0, 0, r, 0, P, false); s.closePath(); return s; };
    f.add(p, new THREE.ExtrudeGeometry(media(3.5), { depth: 1.3, bevelEnabled: false, curveSegments: 28 }), 0, b + 19.2, -.35);
    { const s = media(4); const h = new THREE.Path(); h.absarc(0, 0, 3.35, 0, P, false); h.closePath(); s.holes.push(h); f.add(p, new THREE.ExtrudeGeometry(s, { depth: 1.9, bevelEnabled: false, curveSegments: 28 }), 0, b + 19.2, -.35); }
    f.add(p, bx(8.4, .35, 2.1), 0, b + 19.1, .5).add(p, cl(.75, .75, .3, 18), 0, b + 20.9, 1, 0, P / 2);
    for (const x of [-5.4, 5.4, -3.6, 3.6]) f.add(p, cl(.2, .3, .8, 8), x, b + 16.2, 1.2).add(p, new THREE.ConeGeometry(.24, 1.5, 8), x, b + 17.2, 1.2);
    f.add(M.hierro, bx(.14, 2.2, .14), 0, b + 23.6, .7).add(M.hierro, bx(1.2, .14, .14), 0, b + 23.9, .7);
    // iglesias laterales
    for (const l of [-1, 1]) { const x = l * 32.5; f.add(p, muroConArcos(15, 11, 1.5, [[0, 2.8, 5.2]]), x, b - .6, -1.2).add(p, bx(15, 11, 16), x, b + 4.9, -10.8).add(M.puerta, bx(2.8, 5.2, .1), x, b + 2, -2.3).add(p, bx(16, .6, 2.4), x, b + 10.4, -1.6); for (const e of [-1, 1]) { f.add(p, bx(2.6, 3.4, 2.6), x + e * 5.8, b + 12.3, -2.6).add(p, esf(1.35, 12, true), x + e * 5.8, b + 14, -2.6); for (const c of [2.2, 3.4]) f.add(p, cl(.26, .32, 6, 9), x + e * c, b + 3, -.8); } f.add(p, bx(7.6, .4, 1.4), x, b + 6.2, -1).add(M.negro, bx(1.5, 1.9, .1), x, b + 8.2, -1.16); }
    f.fin(false);

    // piso de piedra con reflejo de lluvia
    const g = new THREE.PlaneGeometry(130, 150); { const u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, u.getX(i) * 130, u.getY(i) * 150); }
    const piso = new THREE.Mesh(g, M.adoquin); piso.rotation.x = -P / 2; piso.position.set(0, Y0 + .02, Z(44)); piso.receiveShadow = true; plaza.add(piso);
    const res = movil ? 512 : 1024;
    reflejo = new Reflector(new THREE.PlaneGeometry(130, 150), { textureWidth: res, textureHeight: res, clipBias: .001, multisample: 0, shader: {
      name: "Mojado", uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, ruido: { value: null }, k: { value: 1 }, borde: { value: 0 } },
      vertexShader: "uniform mat4 textureMatrix;varying vec4 u;varying vec3 w;void main(){u=textureMatrix*vec4(position,1.);w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}",
      fragmentShader: `uniform sampler2D tDiffuse,ruido;uniform float k,borde;varying vec4 u;varying vec3 w;
      void main(){ vec3 v=normalize(cameraPosition-w); float ch=smoothstep(.46,.66,texture2D(ruido,w.xz*.021).r); vec4 n=texture2D(ruido,w.xz*.42); vec4 n2=texture2D(ruido,w.xz*.09);
        vec2 q=u.xy/u.w+((n.ba-.5)*mix(.05,.006,ch)+(n2.ba-.5)*.012); float bl=mix(.034,.004,ch); vec3 c=vec3(0.); for(int i=-3;i<=3;i++){ c+=texture2D(tDiffuse,q+vec2(0.,float(i)*bl)).rgb*(1.-abs(float(i))*.2);} c/=4.6;
        float f=.03+.97*pow(1.-max(v.y,0.),5.); gl_FragColor=vec4(min(c,vec3(6.))*clamp(f*1.3+.03,0.,.75)*mix(.42,1.,ch)*k*smoothstep(0.,22.,borde-w.z),1.); }` } });
    reflejo.material.uniforms.ruido = { value: RUIDO }; reflejo.material.uniforms.borde.value = Z(44) + 75; Object.assign(reflejo.material, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }); reflejo.rotation.x = -P / 2; reflejo.position.set(0, Y0 + .035, Z(44)); reflejo.visible = false; plaza.add(reflejo);
    if (movil) { const refleja = reflejo.onBeforeRender; let k = 0; reflejo.onBeforeRender = (...a) => { if (k++ % 3 === 0) refleja.apply(reflejo, a); }; } // repetir la plaza entera en cada cuadro es lo más caro del celular

    // portales
    for (const l of [-1, 1]) {
      const po = new THREE.Group(); po.position.set(l * 47, Y0, Z(28)); po.rotation.y = -l * P / 2; plaza.add(po); const q = new Fardo(po), dir = new V3(-l, 0, 0), pi = iluminarDesdeAbajo(M.piedra, Y0, dir, 1.15, 6, uLuz), ca = iluminarDesdeAbajo(M.cal, Y0 - 1, dir, .42, 6, uLuz), n = 15, a = 6, w = n * a;
      q.add(pi, muroConArcos(w, 5.6, 1, Array.from({ length: n }, (_, i) => [(i - (n - 1) / 2) * a, 4.3, 4.8])), 0, 0, 0).add(ca, bx(w, 4.6, .8), 0, 7.9, -.5).add(pi, bx(w, .35, 1.4), 0, 5.7, -.2).add(M.puerta, bx(w, .25, 1.6), 0, 10.3, 0);
      for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * a; q.add(M.puerta, bx(2.5, 2.9, .12), x, 7.7, -.08).add(hash(i, l + 5) > .42 ? M.ventana : M.negro, bx(1.05, 2.3, .1), x - .6, 7.7, 0).add(hash(i, l + 5) > .42 ? M.ventana : M.negro, bx(1.05, 2.3, .1), x + .6, 7.7, 0); q.add(M.madera, bx(3.8, .22, 1.3), x, 6.1, .55).add(M.madera, bx(3.8, .12, .12), x, 7.2, 1.12).add(M.madera, bx(4.1, .16, 1.5), x, 9.5, .6); for (let j = 0; j < 13; j++) q.add(M.madera, bx(.07, 1, .07), x - 1.8 + j * .3, 6.7, 1.12); for (const e of [-1.85, 1.85]) q.add(M.madera, bx(.13, 3.3, .13), x + e, 7.85, 1.12); const PN = b => (a, yy) => [l * 47 - l * b, Y0 + yy, Z(28) + l * a], pts = []; for (let j = 0; j <= 20; j++) pts.push([x + (j / 20 - .5) * 3.7, 7.2 - Math.abs(Math.sin(j / 20 * PI * 3)) * .34]); tiraNav(PN(1.24), pts, i % 5, PASOL); tiraNav(PN(1.3), [[x - 1.9, 9.36], [x + 1.9, 9.36]], (i + 2) % 5, PASOL * 1.2); }
      const t = bx(w + 1.5, .2, 8.5); q.add(M.teja, t, 0, 11.9, -3.1, 0, .42); q.fin(false);
      const tienda = lienzo(1024, 128, (c, W, H) => { c.fillStyle = "#2a1407"; c.fillRect(0, 0, W, H); for (let i = 0; i < 26; i++) { const x = i * 40; const h = 20 + azar() * 40, g2 = c.createLinearGradient(0, 30, 0, H); const luz = azar() > .3; g2.addColorStop(0, luz ? "#ffcf86" : "#3a1f0c"); g2.addColorStop(1, luz ? "#a5521a" : "#1a0c04"); c.fillStyle = g2; c.fillRect(x + 4, 28, 32, H - 28); c.fillStyle = "#0008"; c.fillRect(x + 8, H - h, 10 + azar() * 14, h); } });
      const fo = new THREE.Mesh(new THREE.PlaneGeometry(w, 5.4), new THREE.MeshBasicMaterial({ map: tienda, color: new THREE.Color(1.15, .95, .8) })); fo.position.set(0, 2.7, -4.4); po.add(fo);
    }

    // pileta y el inca
    const pg = new THREE.Group(); pg.position.set(0, Y0, Z(34)); plaza.add(pg); const fu = new Fardo(pg), bronce = new THREE.MeshStandardMaterial({ color: "#2f4038", roughness: .45, metalness: .75 }), agua = new THREE.MeshPhysicalMaterial({ color: "#04171a", roughness: .06, normalMap: RUIDOn(), normalScale: new THREE.Vector2(.25, .25) });
    fu.add(M.piedra, torno([[0, 0], [5.6, 0], [5.6, .3], [5.2, .4], [5.2, .95], [5.5, 1.05], [5.5, 1.2], [4.9, 1.2], [4.9, .6], [0, .6]], 40)).add(agua, new THREE.CircleGeometry(4.9, 40), 0, 1, 0, 0, -P / 2).add(bronce, torno([[0, .9], [1, .9], [.6, 1.4], [.42, 2.3], [.7, 2.7], [2.5, 3.15], [2.62, 3.3], [2.4, 3.3], [.5, 3], [.32, 3.6], [.3, 4.3], [1.25, 4.6], [1.32, 4.72], [1.1, 4.72], [.25, 4.55], [.22, 5.1], [.5, 5.2], [.5, 5.35], [0, 5.35]], 28));
    fu.add(M.oro, torno([[0, 0], [.44, 0], [.4, .25], [.33, .9], [.36, 1.25], [.31, 1.5], [.13, 1.62], [0, 1.64]], 14), 0, 5.35, 0).add(M.oro, esf(.17, 12), 0, 7.14, 0).add(M.oro, cl(.21, .18, .1, 12), 0, 7.24, 0).add(M.oro, new THREE.ConeGeometry(.07, .42, 6), 0, 7.45, .1).add(M.oro, cap(.075, .55, 7), .46, 6.72, .12, 0, 0, -.75).add(M.oro, cap(.075, .5, 7), -.4, 6.35, .05, 0, 0, .35).add(M.oro, cl(.03, .03, 2.7, 6), .72, 6.9, .14).fin(false);

    // faroles con su charco de luz
    const fa = new Fardo(plaza), cg = [], fg = []; const sitiosF = []; for (const x of [-25, 25]) for (const q of [-4, 16, 36, 56]) sitiosF.push([x, q]); sitiosF.push([-18, 58]); for (const [x, q] of sitiosF) { fa.add(M.hierro, torno([[.26, 0], [.24, .4], [.12, .6], [.085, 1], [.075, 4.2], [.12, 4.3], [.05, 4.5]], 10), x, Y0, Z(q)).add(M.hierro, bx(1.3, .07, .07), x, Y0 + 4.1, Z(q)); for (const e of [-.62, 0, .62]) { fa.add(M.foco, esf(.19, 10), x + e, Y0 + (e ? 4.42 : 4.8), Z(q)); } const h = destello("#ffb163", 3.4, x, Y0 + 4.6, Z(q), plaza); h.material.opacity = .5; const c = new THREE.PlaneGeometry(17, 17); c.rotateX(-P / 2); c.translate(x, Y0 + .05, Z(q)); cg.push(c); } fa.fin(false);
    const charcos = new THREE.Mesh(mergeGeometries(cg), new THREE.MeshBasicMaterial({ map: halo, color: new THREE.Color(.3, .16, .065), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); charcos.renderOrder = 2; plaza.add(charcos); plaza.charcos = charcos;
  })();
  function RUIDOn() { const t = superficie((i, j, s) => { s.r = s.g = s.b = 1; s.h = ra(i, j) * 6; }, 1, 1.4).normalMap; t.repeat.set(1, 1); return t; }
  const lp = [new THREE.PointLight("#ffa856", 0, 95, 1.4)]; lp[0].position.set(4, Y0 + 13, Z(17)); plaza.add(...lp);
  const fogonazo = new THREE.PointLight("#fff", 0, 260, 1.1); fogonazo.position.set(0, Y0 + 46, Z(50)); if (!movil) plaza.add(fogonazo); // en celular la hace la luz de freno, ya apagada en la plaza: una luz menos por píxel

  // Público del concierto. El movimiento va en el sombreador: ni un cálculo por persona en cada cuadro.
  const EX = 3, EQ = 54.4; // centro del estrado
  const baila = m => { m.onBeforeCompile = sh => { sh.uniforms.uT = uT; sh.uniforms.uV = uViento; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT,uV;").replace("#include <begin_vertex>", `#include <begin_vertex>
    { float f=fract(sin(dot(floor(instanceMatrix[3].xz*20.+.5),vec2(12.9898,78.233)))*43758.5453); float s=step(.38,fract(f*7.31));
      transformed.y+=uV*s*abs(sin(uT*6.7+f*.9))*.13*(.4+f); transformed.x+=uV*sin(uT*3.35+f*6.28)*.045*position.y; transformed.z+=uV*sin(uT*1.9+f*17.)*.02*position.y; }`); }; m.customProgramCacheKey = () => "baila"; return m; };
  const junta = l => mergeGeometries(l.map(g => { g = g.index ? g.toNonIndexed() : g; return g; }));
  await respira(); const gente = await (async function () {
    const n = movil ? 950 : 1500, mv = (g, x, y, z, rx = 0, rz = 0) => { g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z); return g; };
    const lejos = alto => {
      const s = alto ? 10 : 6, c = alto ? 6 : 4, k = alto ? 3 : 1, cp = (r, l, m = c) => new THREE.CapsuleGeometry(r, l, k, m), e = (r, q = s, a = false) => esf(r, q, a);
      const torso = () => { const g = torno(alto ? [[.02, 0], [.21, .02], [.215, .25], [.2, .42], [.235, .62], [.19, .74], [.075, .8], [.07, .86]] : [[.02, 0], [.215, .03], [.2, .42], [.235, .63], [.08, .82]], s); g.scale(1, 1, .68); g.translate(0, .74, 0); return g; };
      return { ropa: [junta([torso(), mv(cp(.062, .5), -.25, 1.18, 0, 0, -.13), mv(cp(.062, .5), .25, 1.18, 0, 0, .13)]), junta([torso(), mv(cp(.062, .5), -.27, 1.72, .02, 0, .22), mv(cp(.062, .5), .28, 1.7, .02, 0, -.3)])],
        piel: [junta([mv(e(.105), 0, 1.7, 0), mv(e(.048, 5), -.3, .88, 0), mv(e(.048, 5), .3, .88, 0)]), junta([mv(e(.105), 0, 1.7, 0), mv(e(.05, 5), -.34, 2.05, 0), mv(e(.05, 5), .38, 2.03, 0)])],
        pier: junta([mv(cp(.082, .62), -.095, .4, 0), mv(cp(.082, .62), .095, .4, 0)]),
        pelo: [junta([mv(e(.12), 0, 1.725, .018), mv(cp(.085, .2), 0, 1.58, .06)]), junta([mv(e(.122, s, true), 0, 1.71, 0), mv(new THREE.ConeGeometry(.09, .16, s), 0, 1.86, 0), mv(cl(.125, .125, .05, s), 0, 1.72, 0)])] };
    };
    // los de adelante van esculpidos: casaca con hombros y pliegues, rodillas, zapatos y pelo
    const cuerpo = alto => {
      const b = lejos(alto); if (!alto) return b; const c1 = movil ? .066 : .044, c2 = movil ? .047 : .034, pl = (x, y, z) => (ruido2(x * 15 + 30, y * 19 + z * 9 + 30) - .5) * .02;
      const saco = brazo => (x, y, z) => { const X = Math.abs(x); let d = hue(x, y, z * 1.3, 0, .97, 0, 0, 1.3, 0, .182, .178); d = une(d, hue(X, y, z, 0, 1.4, -.01, .16, 1.37, -.01, .095, .08), .08); d = une(d, hue(x, y, z, 0, 1.48, -.035, 0, 1.51, -.04, .085, .078), .05); d = Math.max(d, .86 - y); return une(d, brazo(x, X, y, z), .045) - pl(x, y, z); };
      const abajo = saco((x, X, y, z) => une(hue(X, y, z, .215, 1.36, 0, .275, 1.1, -.03, .07, .06), hue(X, y, z, .275, 1.1, -.03, .265, .9, .07, .058, .046), .03)), arriba = saco((x, X, y, z) => { const k = x < 0 ? 0 : .07; return une(hue(X, y, z, .2, 1.38, 0, .35 + k, 1.6, .05, .072, .058), hue(X, y, z, .35 + k, 1.6, .05, .3 + k, 1.9 - k, .1, .056, .045), .03); });
      const piel = (mx, my, mz) => (x, y, z) => { const X = Math.abs(x); let d = une(hue(X, y, z, 0, 1.62, .022, 0, 1.71, 0, .082, .098), hue(x, y, z, 0, 1.45, 0, 0, 1.6, 0, .052, .05), .03); d = une(d, hue(X, y, z, .098, 1.67, -.01, .102, 1.69, -.015, .02, .02), .015); const k = my > 1 && x > 0 ? .07 : 0; return Math.min(d, hue(X, y, z, mx + k, my - k, mz, mx + k, my - k + (my > 1 ? .08 : -.08), mz + .015, .046, .036)); };
      const piernas = (x, y, z) => { const X = Math.abs(x); let d = hue(X, y, z, .075, .93, 0, .1, .5, .025, .115, .076); d = une(d, hue(X, y, z, .1, .5, .025, .115, .1, -.015, .074, .058), .03); return une(d, hue(X, y, z, .115, .05, -.03, .13, .045, .1, .055, .047), .03) - pl(x, y, z) * .7; };
      const melena = (x, y, z) => une(hue(x, y, z, 0, 1.71, -.022, 0, 1.73, -.012, .112, .108), hue(x, y, z, 0, 1.66, -.06, 0, 1.4, -.1, .1, .075), .05) - (ruido2(x * 40 + 20, y * 5 + 9) - .5) * .02;
      return { ropa: [esculpir(abajo, [-.42, .72, -.26], [.42, 1.68, .26], c1), esculpir(arriba, [-.52, .72, -.26], [.58, 2.02, .28], c1)], piel: [esculpir(piel(.262, .87, .085), [-.36, .7, -.16], [.36, 1.88, .2], c2), esculpir(piel(.3, 1.95, .105), [-.46, 1.36, -.16], [.5, 2.14, .22], c2)], pier: esculpir(piernas, [-.27, -.05, -.18], [.27, 1.1, .22], c1), pelo: [esculpir(melena, [-.2, 1.24, -.26], [.2, 1.9, .16], c2), b.pelo[1]] };
    };
    const am = ["#ffc400", "#ffd82e", "#f2ab00", "#ffe04a", "#ffc400", "#ffcf1a", "#343c4e", "#8c2424", "#18706f", "#a89c8a", "#46526e", "#ddd6c8"].map(C), pielC = ["#8a5a3c", "#9c6a48", "#74482e"].map(C), pant = ["#10131a", "#1a1712", "#1c2433", "#0c0c0e"].map(C), pc = ["#070504", "#120b07"].map(C), gorro = ["#a02a1e", "#0f6b66", "#d9a21a", "#ddd6c8"].map(C);
    const mat = baila(new THREE.MeshStandardMaterial({ roughness: .88 })), mp = baila(new THREE.MeshStandardMaterial({ roughness: .6 })), datos = [], celdas = new Map(), o = new THREE.Object3D(); let intento = 0;
    while (datos.length < n && intento++ < 160000) {
      const cerca = azar() < .74, x = cerca ? EX + (azar() + azar() - 1) * 33 : entre(-43, 43), q = cerca ? 47 - Math.pow(azar(), 1.35) * 38 : entre(-9, 62), r = Math.hypot(x, q - 34);
      if (r < 6.4 || (Math.abs(x - EX) < 16.5 && q > 47) || (Math.abs(x - 2) < 3.5 && q < 3) || Math.hypot(x - 17, q + 13) < 11 || Math.hypot(x - 14, q) < 7 || q > 59.6 || [-4, 16, 36, 56].some(f => Math.hypot(Math.abs(x) - 25, q - f) < .85) || Math.hypot(x + 18, q - 58) < .85) continue;
      const ci = Math.round(x / .62), cj = Math.round(q / .62); let choca = false; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const v = celdas.get((ci + i) + ":" + (cj + j)); if (v && (!i && !j || Math.hypot(v[0] - x, v[1] - q) < .6)) choca = true; } if (choca) continue; celdas.set(ci + ":" + cj, [x, q]);
      const dir = Math.atan2(EX - x, EQ - q); datos.push({ x, q, r: -dir + entre(-.35, .35), e: entre(.87, 1.07), pose: azar() < (cerca ? .36 : .14) ? 1 : 0, pelo: azar() > .76 ? 1 : 0, alto: Math.hypot(x - 17, q + 13) < (movil ? 27 : 33) });
    }
    for (const alto of [true, false]) { const g = cuerpo(alto), dd = datos.filter(d => d.alto === alto);
      for (const [geo, m, l, col] of [[g.ropa[0], mat, dd.filter(d => !d.pose), am], [g.ropa[1], mat, dd.filter(d => d.pose), am], [g.piel[0], mp, dd.filter(d => !d.pose), pielC], [g.piel[1], mp, dd.filter(d => d.pose), pielC], [g.pier, mat, dd, pant], [g.pelo[0], mp, dd.filter(d => !d.pelo), pc], [g.pelo[1], mat, dd.filter(d => d.pelo), gorro]]) { if (!l.length) continue; const im = new THREE.InstancedMesh(geo, m, l.length);
        l.forEach((d, i) => { o.position.set(d.x, Y0 + .03, Z(d.q)); o.rotation.set(0, d.r, 0); o.scale.setScalar(d.e); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, col[Math.floor(hash(d.x * 997 | 0, d.q * 991 | 0) * col.length)]); }); im.frustumCulled = false; if (!alto) im.layers.set(1); plaza.add(im); porVista(im); } }
    const sg = new THREE.PlaneGeometry(1.15, 1); sg.rotateX(-PI / 2); const so = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ map: sombraBlanda, transparent: true, depthWrite: false, fog: false }), datos.length); so.renderOrder = 3; o.rotation.set(0, 0, 0); o.scale.setScalar(1); datos.forEach((d, i) => { o.position.set(d.x, Y0 + .06, Z(d.q)); o.updateMatrix(); so.setMatrixAt(i, o.matrix); }); so.frustumCulled = false; so.layers.set(1); plaza.add(so); porVista(so);
    const manos = datos.filter(d => d.pose), ch = manos.filter((_, i) => i % 9 === 0).slice(0, 20).map(d => destello("#ffd9a0", .5, d.x + .36, Y0 + 2.12 * d.e, Z(d.q), plaza));
    const fg = new THREE.BufferGeometry(); fg.setAttribute("position", new THREE.Float32BufferAttribute(manos.filter((_, i) => i % 3 === 1).flatMap(d => [d.x - .32, Y0 + 2.14 * d.e, Z(d.q)]), 3)); const cel = new THREE.Points(fg, new THREE.PointsMaterial({ color: new THREE.Color(1.5, 1.9, 2.4), size: .2, map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); cel.frustumCulled = false; plaza.add(cel);
    return () => { ch.forEach(s => s.scale.setScalar(.3 + Math.random() * .45)); };
  })();

  await respira();
  /* ---------- el estrado y los artistas ---------- */
  let anunciar = () => {};
  const concierto = await (async function () {
    const es = new THREE.Group(); es.position.set(EX, Y0, Z(EQ)); es.scale.setScalar(1.32); plaza.add(es); const f = new Fardo(es), H = 1.75, W = 20, D = 8.4;
    const tarima = new THREE.MeshStandardMaterial({ color: "#0b0c0e", roughness: .35 }), tela = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78 }), osc = new THREE.MeshStandardMaterial({ color: "#0a0b0c", roughness: .7 }), cromo = new THREE.MeshStandardMaterial({ color: "#b9bfc4", roughness: .2, metalness: 1 }), platillo = new THREE.MeshStandardMaterial({ color: "#c79a3a", roughness: .25, metalness: 1 });
    const celosia = l => { const g = []; for (const a of [-.2, .2]) for (const b of [-.2, .2]) { const c = bx(.06, l, .06); c.translate(a, l / 2, b); g.push(c); } for (let y = .1; y < l - .45; y += .5) [[.2, 0], [-.2, 0], [0, .2], [0, -.2]].forEach(([a, b], i) => { const c = bx(.03, .64, .03), s = (Math.round(y * 2) % 2 ? 1 : -1) * .68; a ? c.rotateX(s) : c.rotateZ(s); c.translate(a, y + .25, b); g.push(c); }); return junta(g); };
    f.add(tarima, bx(W, .16, D), 0, H - .08, 0).add(osc, bx(W - .1, H - .16, D - .1), 0, (H - .16) / 2, 0);
    for (const [x, z] of [[-9.6, 3.7], [9.6, 3.7], [-9.6, -3.7], [9.6, -3.7]]) f.add(M.zinc, celosia(10.4), x, 0, z);
    for (const z of [3.7, -3.7]) f.add(M.zinc, celosia(19.2), 9.6, 10.2, z, 0, 0, PI / 2); for (const x of [-9.6, 9.6]) f.add(M.zinc, celosia(7.4), x, 10.2, -3.7, 0, PI / 2);
    for (const l of [-1, 1]) { for (let i = 0; i < 7; i++) f.add(osc, bx(1.25, .42, .7), l * 11.1, 9 - i * .44, 3.6 - i * i * .018, 0, i * .055); f.add(M.zinc, celosia(10.2), l * 11.1, 0, 2.9); for (let i = 0; i < 3; i++) f.add(osc, bx(1.3, .95, 1), l * (8.2 - i * 1.4), .48, D / 2 + .7); for (const x of [2, 5]) f.add(osc, bx(.75, .4, .5), l * x, H + .2, 3.55, 0, -.45); }
    // batería sobre su tarima, teclado y micrófonos
    const ry = H + .45; f.add(tarima, bx(3.6, .45, 2.8), .6, H + .22, -1.9); const tam = (r, h, x, y, z, rx = 0) => { f.add(tela, cl(r, r, h, 20), x, y, z, 0, rx, 0, C("#a3231c")); for (const e of [-1, 1]) { const g = cl(r + .015, r + .015, .035, 20); g.translate(0, e * h / 2, 0); f.add(cromo, g, x, y, z, 0, rx); } };
    for (const x of [.22, 1]) { tam(.36, .5, x, ry + .38, -1.05, PI / 2); f.add(new THREE.MeshStandardMaterial({ color: "#7d766a", roughness: .7 }), cl(.33, .33, .012, 24), x, ry + .38, -.775, 0, PI / 2); } tam(.2, .24, .32, ry + .92, -1.2, .35); tam(.2, .24, .88, ry + .92, -1.2, .35); tam(.26, .4, 1.62, ry + .42, -1.6); tam(.19, .16, -.22, ry + .6, -1.6);
    for (const [x, y, z, r] of [[-.5, 1.2, -1.25, .26], [1.75, 1.35, -1.3, .3], [-.35, .85, -1.75, .2]]) f.add(platillo, cl(r, r, .012, 22), x, ry + y, z, 0, .22).add(cromo, cl(.014, .014, y, 6), x, ry + y / 2, z);
    f.add(osc, bx(1.35, .1, .4), -3.1, H + 1, -1.05).add(new THREE.MeshStandardMaterial({ color: "#e9e6df", roughness: .4 }), bx(1.2, .03, .17), -3.1, H + 1.06, -.95).add(cromo, bx(.04, 1, .04), -3.5, H + .5, -1.05).add(cromo, bx(.04, 1, .04), -2.7, H + .5, -1.05);
    for (const [x, z] of [[0, 2.72], [-5.4, 2.2], [5.62, 2.44], [6.9, 2.14]]) f.add(cromo, cl(.014, .014, 1.5, 6), x, H + .75, z).add(osc, cl(.16, .18, .03, 14), x, H + .015, z).add(osc, cap(.035, .08, 8), x, H + 1.52, z - .05, 0, 1.2);
    f.fin(false);
    const tira = new THREE.Mesh(bx(W, .09, .05), new THREE.MeshBasicMaterial({ color: new THREE.Color(.2, 3.2, 2.9) })); tira.position.set(0, H - .12, D / 2 + .02); es.add(tira);

    // personas: huesos entre dos puntos
    const hueso = (a, b, r) => { const v = new V3(...b).sub(new V3(...a)), l = v.length(), g = new THREE.CapsuleGeometry(r, l, 4, 9); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), v.normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return g; };
    const cuero = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .34, side: THREE.DoubleSide }), laca = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .14, metalness: .15 });
    const unico = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }), brillo = new Map([[tela, [.78, 0]], [cuero, [.34, 0]], [laca, [.14, .15]], [cromo, [.2, 1]]]);
    unico.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vB;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvB=uv;"); sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vB;").replace("#include <roughnessmap_fragment>", "float roughnessFactor=vB.x;").replace("#include <metalnessmap_fragment>", "float metalnessFactor=vB.y;"); }; unico.customProgramCacheKey = () => "banda";
    const artistas = [], piezas = (padre, oy) => { const q = new Fardo(padre), p = (geo, c, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, m = tela) => { const [r, me] = brillo.get(m), u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, r, me); return q.add(unico, geo, x, y - oy, z, ry, rx, rz, C(c)); }; p.fin = () => q.fin(false); return p; };
    // cada músico tiene piernas fijas, torso que gira en la cadera y cabeza que marca el ritmo
    function artista(x, z, op, y = H) {
      const g = new THREE.Group(), tr = new THREE.Group(), ca = new THREE.Group(), b = op.sienta ? -.38 : 0; g.position.set(x, y, z); g.rotation.y = op.giro ?? 0; es.add(g); tr.position.y = .86 + b; ca.position.y = .64; g.add(tr); tr.add(ca);
      const pi = piezas(g, 0), p = piezas(tr, .86), k = piezas(ca, 1.5), piel = op.piel ?? "#9a6644", pelo = op.pelo ?? "#0b0705", ab = op.abre ?? .12;
      if (op.sienta) for (const l of [-1, 1]) { pi(hueso([l * .1, .42, 0], [l * .2, .46, .42], .085), op.pant); pi(hueso([l * .2, .46, .42], [l * .2, .08, .42], .065), op.pant); }
      else for (const l of [-1, 1]) { const f = l * (.12 + ab), r = l > 0 ? .08 : -.04; pi(hueso([l * .095, .86, 0], [l * (.12 + ab * .6), .46, .05 + r * .5], .088), op.pant); pi(hueso([l * (.12 + ab * .6), .46, .05 + r * .5], [f, .1, r], .064), op.pant); pi(cl(.075, .085, .24, 12), "#0d0b0a", f, .14, r, 0, 0, 0, cuero); pi(cap(.062, .15, 8), "#0d0b0a", f, .06, r + .08, 0, PI / 2, 0, cuero); if (op.roto) pi(esf(.05, 8), piel, l * (.12 + ab * .6), .47, .1 + r * .5); }
      const t = torno([[.02, .72], [.165, .74], [.17, .9], [.165, 1.02], [.2, 1.24], [.205, 1.36], [.13, 1.44], [.055, 1.48], [.05, 1.56]], 18); t.scale(1, 1, .7); p(t, op.ropa); p(torno([[.172, .84], [.18, .86], [.18, .9], [.172, .92]], 18), "#15110e"); p(bx(.07, .06, .03), "#d6b25a", 0, .88, .17, 0, 0, 0, laca);
      if (op.sello) p(new THREE.CircleGeometry(.075, 6), op.sello, 0, 1.24, .148);
      if (op.casaca) { const c = new THREE.LatheGeometry([[.21, .76], [.205, .9], [.2, 1.02], [.235, 1.24], [.24, 1.36], [.17, 1.45], [.11, 1.5]].map(v => new THREE.Vector2(...v)), 20, .5, 2 * PI - 1); c.scale(1, 1, .78); p(c, op.casaca, 0, 0, 0, 0, 0, 0, cuero); for (const l of [-1, 1]) p(bx(.055, .2, .02), op.casaca, l * .1, 1.36, .165, 0, -.2, l * .35, cuero); }
      const mg = op.manga ?? op.casaca ?? piel, mat = op.casaca && !op.manga ? cuero : tela;
      for (const [l, m] of [[-1, op.izq], [1, op.der]]) { const h = [l * .215, 1.38, 0], c = [(h[0] + m[0]) / 2 + l * .13, (h[1] + m[1]) / 2 - .1, (h[2] + m[2]) / 2 - .02]; p(hueso(h, c.map((v, i) => mez(h[i], v, .5)), .066), op.casaca ?? op.ropa, 0, 0, 0, 0, 0, 0, op.casaca ? cuero : tela); p(hueso(h, c, .053), mg, 0, 0, 0, 0, 0, 0, mat); p(hueso(c, m, .043), mg, 0, 0, 0, 0, 0, 0, mat); p(esf(.052, 8), piel, ...m); const w = c.map((v, i) => mez(m[i], v, .2)); p(esf(.052, 8), "#0c0a09", ...w); }
      // cabeza
      const cr = esf(.108, 20); cr.scale(.92, 1.16, 1); k(cr, piel, 0, 1.68, .012); k(esf(.028, 8), piel, 0, 1.665, .118);
      if (op.cresta) { for (let i = 0; i < 9; i++) { const a = -.75 + i * .33; k(new THREE.ConeGeometry(.036, .2, 6), op.cresta, 0, 1.7 + Math.cos(a) * .17, .0 - Math.sin(a) * .17, 0, -a); } }
      else { const f = esf(.122, 18); f.scale(1, 1.08, 1.02); k(f, pelo, 0, 1.715, -.026); }
      if (op.melena) { k(cap(.1, .3, 12), pelo, 0, 1.52, -.075); for (const l of [-1, 1]) { k(cap(.046, .3, 9), pelo, l * .1, 1.53, .0, 0, -.06, l * .1); k(cap(.036, .24, 8), pelo, l * .125, 1.48, -.05, 0, .1, l * .2); } }
      if (op.barba) { const f = esf(.075, 12); f.scale(1, 1.15, .8); k(f, pelo, 0, 1.592, .062); }
      if (op.lentes) { k(bx(.19, .045, .02), "#050505", 0, 1.7, .115, 0, 0, 0, laca); }
      if (op.vincha) { const f = new THREE.TorusGeometry(.12, .017, 7, 26); f.rotateX(PI / 2 - .1); k(f, op.vincha, 0, 1.755, -.012); }
      if (op.gorra) k(torno([[.2, 0], [.205, .014], [.125, .025], [.118, .13], [.07, .16], [0, .16]], 22), op.gorra, 0, 1.775, -.015, 0, -.1);
      op.extra?.(p, k); pi.fin(); p.fin(); k.fin(); Object.assign(g.userData, { y, giro: op.giro ?? 0, f: artistas.length * 1.7, sienta: op.sienta, golpe: op.golpe ?? .3, tr, ca, canta: op.canta }); artistas.push(g); return g;
    }
    // guitarras eléctricas: cuerpo macizo con cuernos, o en V; trastes, pastillas, clavijas y correa
    const CUERPO = new THREE.Shape(new THREE.SplineCurve([[-.23, 0], [-.21, .13], [-.09, .165], [.02, .115], [.1, .14], [.215, .2], [.175, .1], [.12, .045], [.12, -.045], [.16, -.1], [.19, -.165], [.08, -.13], [.01, -.115], [-.09, -.165], [-.21, -.135], [-.23, 0]].map(v => new THREE.Vector2(...v))).getPoints(70)), UVE = new THREE.Shape([[.15, .05], [-.27, .27], [-.33, .19], [-.09, 0], [-.33, -.19], [-.27, -.27], [.15, -.05]].map(v => new THREE.Vector2(...v)));
    const electrica = (col, { v = false, bajo = false } = {}) => p => {
      const L1 = bajo ? .74 : .56, e = bajo ? 1.12 : 1.06, k = (g, c, x, y, z, m = laca) => { g.translate(x, y, z); g.scale(e, e, 1); g.rotateZ(.42); p(g, c, -.08, 1.04, .2, 0, 0, 0, m); };
      k(new THREE.ExtrudeGeometry(v ? UVE : CUERPO, { depth: .04, bevelEnabled: true, bevelSize: .008, bevelThickness: .008, bevelSegments: 2 }), col, 0, 0, 0);
      if (!v) { const g = bx(.2, .11, .006); k(g, "#f1ece0", .02, -.055, .052); } k(bx(L1, .05, .028), "#3a1c0c", .12 + L1 / 2, 0, .046); for (let i = 1; i < 9; i++) k(bx(.004, .05, .004), "#d9d4c4", .12 + L1 * (1 - .92 ** i) * 1.7 + .03, 0, .062);
      k(bx(.15, .085, .024), bajo ? "#e8c98a" : col, .12 + L1 + .07, .012, .04); for (let i = 0; i < 4; i++) k(bx(.016, .03, .016), "#d9dde0", .15 + L1 + i * .03, .066, .04, cromo); for (const x of [-.07, .05]) k(bx(.03, .085, .014), "#0a0a0a", x, 0, .056); k(bx(.03, .1, .02), "#d9dde0", -.14, 0, .056, cromo); for (let i = -1.5; i < 2; i++) k(bx(L1 + .27, .0025, .0025), "#e9e9e9", (L1 + .27) / 2 - .14, i * .011, .068, cromo);
      p(hueso([-.29, .93, .19], [.13, 1.47, .1], .019), "#16120f", 0, 0, 0, 0, 0, 0, cuero); p(hueso([.13, 1.47, .1], [.1, 1.42, -.14], .019), "#16120f", 0, 0, 0, 0, 0, 0, cuero);
    }, toca = { izq: [-.13, 1.03, .3], der: [.4, 1.27, .29] };
    artista(0, 2.36, { ropa: "#8e887c", casaca: "#15110f", pant: "#0f1013", melena: true, vincha: "#c4181f", abre: .2, izq: [-.4, 2.02, .08], der: [.05, 1.52, .27], golpe: .16, canta: true });
    artista(-2.7, 2, { ropa: "#111216", sello: "#e8b322", pant: "#33507e", roto: true, melena: true, pelo: "#2b1409", abre: .26, ...toca, extra: electrica("#c01218"), giro: .18, golpe: .62 });
    artista(2.9, 1.8, { ropa: "#8f1620", casaca: "#1a1411", manga: "#8f1620", pant: "#0f1013", cresta: "#e0231c", lentes: true, abre: .28, ...toca, extra: electrica("#a9a69c", { v: true }), giro: -.18, golpe: .5 });
    artista(-5.5, 1.75, { ropa: "#17191f", casaca: "#2b3f63", pant: "#15161b", melena: true, barba: true, gorra: "#0d0b0a", abre: .22, izq: [-.13, 1.03, .3], der: [.5, 1.34, .29], extra: electrica("#a85a16", { bajo: true }), giro: .28, golpe: .34 });
    artista(-3.1, -1.55, { ropa: "#0e6f74", casaca: "#141216", pant: "#101216", melena: true, pelo: "#3a0d16", izq: [-.22, 1.1, .5], der: [.22, 1.1, .5], golpe: .4 });
    artista(.6, -2.25, { ropa: "#1b1d22", pant: "#26334d", sienta: true, melena: true, vincha: "#f2f0ea", izq: [-.42, 1.36, .5], der: [.42, 1.56, .46], golpe: .55, extra: p => { p(hueso([-.42, 1.36, .5], [-.3, 1.28, .84], .012), "#e2c48c"); p(hueso([.42, 1.56, .46], [.34, 1.62, .84], .012), "#e2c48c"); } }, ry);
    { const q = new Fardo(es); q.add(osc, cl(.17, .17, .42, 14), .6, ry + .21, -2.25); q.fin(false); }
    artista(5.7, 2.1, { ropa: "#6b1230", casaca: "#141012", pant: "#0d0e11", melena: true, izq: [-.32, 1.24, .2], der: [.06, 1.52, .27], giro: -.25, golpe: .14, canta: true });
    artista(7, 1.8, { ropa: "#8a8478", casaca: "#5a1018", pant: "#0d0e11", melena: true, pelo: "#7a4a1e", izq: [-.05, 1.52, .27], der: [.36, 1.9, .1], giro: -.3, golpe: .14, canta: true });

    // torres de amplificadores con parlantes y panel dorado
    { const q = new Fardo(es), reja = new THREE.MeshStandardMaterial({ color: "#24262a", roughness: .9 }), pilotos = []; for (const x of [-7.6, -6.1, -4.75, 3.4, 4.75, 6.1, 7.6]) { const z = -2.95; for (const y of [.62, 1.86]) { q.add(osc, new RoundedBoxGeometry(1.24, 1.2, .62, 2, .04), x, H + y, z).add(reja, bx(1.12, 1.08, .02), x, H + y, z + .315); for (const a of [-.27, .27]) for (const b of [-.27, .27]) q.add(osc, cl(.225, .225, .012, 20), x + a, H + y + b, z + .33, 0, PI / 2).add(cromo, new THREE.TorusGeometry(.225, .009, 5, 22), x + a, H + y + b, z + .335).add(reja, esf(.075, 10), x + a, H + y + b, z + .32); } q.add(osc, new RoundedBoxGeometry(1.2, .42, .5, 2, .04), x, H + 2.7, z).add(M.oro, bx(1.06, .13, .02), x, H + 2.64, z + .26); pilotos.push([x + .46, H + 2.78, z + .29]); } q.fin(false); for (const v of pilotos) destello("#ff2a1a", .34, ...v, es); }

    // llamaradas a los costados, cada cuatro compases
    const llama = (function () { const n = movil ? 46 : 80, p = [], d = []; for (const x of [-8.75, 8.75]) for (const z of [3.2, .2]) for (let i = 0; i < n; i++) { p.push(x, H + .1, z); d.push(Math.random(), Math.random(), Math.random()); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("d", new THREE.Float32BufferAttribute(d, 3));
      const o = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: uT, f: { value: 0 }, esc: uEsc, m: { value: halo } }, vertexShader: "attribute vec3 d;uniform float t,f,esc;varying float a;varying float e;void main(){e=fract(t*1.7+d.x);float s=e*(.35+d.y*.5);vec3 p=position+vec3(sin(d.z*40.+t*5.)*s*.55,e*(2.6+d.y*2.2)*f,cos(d.y*40.+t*4.)*s*.5);vec4 q=modelViewMatrix*vec4(p,1.);a=f*(1.-e)*smoothstep(0.,.08,e);gl_PointSize=clamp(esc*(.55+e*.9)*.75/-q.z,1.,90.);gl_Position=projectionMatrix*q;}", fragmentShader: "uniform sampler2D m;varying float a,e;void main(){vec3 c=mix(vec3(1.,.72,.28),vec3(1.,.16,.02),smoothstep(.1,.75,e));gl_FragColor=vec4(c*texture2D(m,gl_PointCoord).a*a*.9,1.);}" })); o.frustumCulled = false; es.add(o); return o; })();

    // pantalla
    const letrero = (grande, chico, a, b) => lienzo(1024, 440, (c, w, h) => { const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, w, h); c.strokeStyle = "rgba(255,255,255,.14)"; c.lineWidth = 7; for (let i = 0; i < 9; i++) for (let k = 0; k < 3; k++) { const x = i * 128, y = k * 200 + 20, r = 15; c.beginPath(); [[-1, -3], [1, -3], [1, -2], [2, -2], [2, -1], [3, -1], [3, 1], [2, 1], [2, 2], [1, 2], [1, 3], [-1, 3], [-1, 2], [-2, 2], [-2, 1], [-3, 1], [-3, -1], [-2, -1], [-2, -2], [-1, -2]].forEach(([u, v], j) => c[j ? "lineTo" : "moveTo"](x + u * r, y + v * r)); c.closePath(); c.stroke(); } c.fillStyle = "#fff"; c.textAlign = "center"; c.textBaseline = "middle"; calza(c, grande, 930, 206); c.fillText(grande, w / 2, 195); c.font = "700 66px Overpass, Arial"; c.fillText(chico, w / 2, 340); });
    const mp = new THREE.ShaderMaterial({ uniforms: { a: { value: letrero("¡Hola, Jeamy!", "qué bueno que viniste", "#0aa79b", "#a3126a") }, b: { value: letrero("CUSCO 2027", "Rock y Feliz Año Nuevo", "#d8361f", "#f0a51c") }, t: uT, on: { value: 1 } }, vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: "uniform sampler2D a,b;uniform float t,on;varying vec2 u;void main(){float v=sin(t*.62+1.2+u.x*.28);vec3 c=mix(texture2D(b,u).rgb,texture2D(a,u).rgb,step(0.,v))*smoothstep(.0,.07,abs(v));float e=step(u.y,.05+.13*abs(sin(floor(u.x*42.)*1.7+t*5.)*sin(floor(u.x*42.)*.6-t*3.1)));c=mix(c,vec3(1.,.9,.6),e*.7);gl_FragColor=vec4(c*1.25*on,1.);}" });
    anunciar = (a, a2, b, b2) => { for (const k of ["a", "b"]) mp.uniforms[k].value.dispose(); mp.uniforms.a.value = letrero(a, a2, "#c2185b", "#f0a51c"); mp.uniforms.b.value = letrero(b, b2, "#d8361f", "#f0a51c"); };
    const pant = new THREE.Mesh(new THREE.PlaneGeometry(11.4, 4.9), mp); pant.position.set(.4, H + 5.05, -3.55); es.add(pant); const marco = new THREE.Mesh(bx(11.7, 5.2, .2), osc); marco.position.set(.4, H + 5.05, -3.68); es.add(marco);

    // haces de luz móviles
    const cono = new THREE.CylinderGeometry(.1, 1.7, 22, 22, 1, true); cono.translate(0, -11, 0); const haces = [], tonos = ["#17e0d2", "#ff3f8e", "#ffb347", "#8f7bff"].map(C);
    for (let i = 0; i < 10; i++) { const cielo = i > 4, k = i % 5, m = new THREE.Mesh(cono, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: tonos[i % 4].clone() }, k: { value: cielo ? .34 : .26 } }, vertexShader: "varying float y;varying vec3 n,v;void main(){y=uv.y;vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}", fragmentShader: "uniform vec3 c;uniform float k;varying float y;varying vec3 n,v;void main(){float b=pow(clamp(abs(dot(normalize(n+1e-5),normalize(v))),0.,1.),2.4);gl_FragColor=vec4(c*b*pow(clamp(y,0.,1.),1.7)*k,1.);}" })); m.frustumCulled = false; m.position.set((k - 2) * 4.2, 9.95, cielo ? -3.7 : 3.7); m.cielo = cielo; es.add(m); haces.push(m); destello(tonos[i % 4], 1.15, m.position.x, 9.95, m.position.z + (cielo ? 0 : .2), es); }
    const neblina = destello("#2aa9a0", 34, .5, 5, -2.6, es); neblina.material.opacity = .13;
    const luz = new THREE.PointLight("#ffd9b0", 0, 46, 1.35); luz.position.set(EX, Y0 + 9, Z(EQ - 8.6)); plaza.add(luz); const mezcla = new THREE.Color(), fuego = C("#ff7a22");
    return (t, dt, noche) => {
      luz.intensity = 170 * noche; mezcla.lerpColors(tonos[Math.floor(t * .5) % 4], tonos[(Math.floor(t * .5) + 1) % 4], suave(.7, 1, t * .5 % 1)); luz.color.set("#ffe2c4").lerp(mezcla, .38); neblina.material.color.copy(mezcla); mp.uniforms.on.value = noche;
      haces.forEach((h, i) => { const a = t * .7 + i * 1.3; h.rotation.set(h.cielo ? PI + .32 + Math.sin(a * .8) * .3 : -.75 + Math.sin(a) * .28, 0, Math.sin(a * .9 + (i % 5 - 2) * .4) * .5); });
      const cf = t % 7.5, fu = suave(0, .12, cf) * (1 - suave(.7, 1.25, cf)) * noche; llama.material.uniforms.f.value = fu; llama.visible = fu > .01; luz.intensity *= 1 + .22 * Math.pow(Math.abs(Math.sin(t * 6.7)), 6) + fu * .7; if (fu > .05) luz.color.lerp(fuego, fu * .6);
      for (const g of artistas) { const u = g.userData, b = Math.pow(Math.abs(Math.sin(t * 6.7 + u.f * .1)), 2); g.position.y = u.y + (u.sienta ? 0 : b * .03); g.rotation.y = u.giro + Math.sin(t * .8 + u.f) * .22; u.tr.rotation.set(.06 + (u.sienta ? .1 : .1 * Math.sin(t * .55 + u.f)) + b * u.golpe * .22, Math.sin(t * 3.35 + u.f) * (u.sienta ? .22 : .1), Math.sin(t * 1.675 + u.f) * .06); u.ca.rotation.set((u.canta ? -.12 : .1) + b * u.golpe, Math.sin(t * .9 + u.f) * .25, Math.sin(t * 3.35 + u.f) * .08); }
    };
  })();


  // Cusco en los cerros
  (function () {
    const p = [], c = [], t = new THREE.Color(); let guard = 0;
    while (p.length < (movil ? 3600 : 6000) * 3 && guard++ < 90000) { const x = entre(-330, 330), q = entre(-40, 350); if (q < 104 && Math.abs(x) < 72) continue; const calle = Math.min(Math.abs(((x * .93 + q * .3) % 17 + 17) % 17 - 8), Math.abs(((q * .9 - x * .25) % 21 + 21) % 21 - 10)), den = fbm(x * .014 + 3, q * .014, 3); if (calle > 2.6 && azar() > .22) continue; if (den < .34 + suave(120, 340, Math.hypot(x, q - 60)) * .22) continue; const y = terreno(x, L + q) + entre(1.5, 5); p.push(x, y, Z(q)); const k = azar(); t.setRGB(1, k > .86 ? .85 : .5 + k * .14, k > .86 ? .66 : .18).multiplyScalar(entre(.35, 1.5)); c.push(t.r, t.g, t.b); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
    const o = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.9, map: halo, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); o.frustumCulled = false; plaza.add(o); plaza.luces = o;
  })();

  { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(focos.p, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(focos.c, 3)); g.setAttribute("d", new THREE.Float32BufferAttribute(focos.d, 3));
    const o = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: uT, f: uFarol, esc: uEsc }, vertexShader: `attribute vec3 color,d;uniform float t,f,esc;varying vec3 k;
      void main(){ vec4 q=viewMatrix*vec4(position,1.); float s=esc*d.z*.5/-q.z, b=1.; if(d.x>2.5) b=.35+.65*pow(.5+.5*sin(t*1.7-d.y*.35),2.); else if(d.x>1.5) b=mix(.16,1.,smoothstep(-.25,.25,sin(t*2.6+3.1416*mod(d.y,2.)))); else if(d.x>.5) b=.25+.75*smoothstep(-.3,.6,sin(t*3.2+d.y*2.09)); else b=.85+.15*sin(t*2.+d.y);
        k=color*b*mix(1.3,2.6,f)*clamp(s/1.7,0.,1.)*(1.-smoothstep(150.,280.,-q.z)); gl_PointSize=clamp(s,1.7,26.); gl_Position=projectionMatrix*q; }`, fragmentShader: "varying vec3 k;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;float n=smoothstep(.5,.15,r);gl_FragColor=vec4(k*(pow(1.-r,2.)*.7+n)+vec3(.12)*n*dot(k,vec3(.33)),1.);}" })); o.frustumCulled = false; escena.add(o); }

  { const t = lienzo(256, 256, (k, w) => { k.fillStyle = "#f2b705"; k.fillRect(0, 0, w, w); k.strokeStyle = "#111"; k.lineWidth = 9; k.strokeRect(13, 13, w - 26, w - 26); k.translate(w / 2, w / 2); k.rotate(PI / 4); k.fillStyle = "#111"; k.beginPath(); k.moveTo(-88, 34); k.lineTo(-52, 34); k.bezierCurveTo(-30, 34, -26, -26, 0, -26); k.bezierCurveTo(26, -26, 30, 34, 52, 34); k.lineTo(88, 34); k.lineTo(88, 52); k.lineTo(-88, 52); k.fill(); }), f = new Fardo(escena), mt = new THREE.MeshStandardMaterial({ map: t, roughness: .4, emissive: "#fff", emissiveMap: t, emissiveIntensity: .14 });
    for (const c of [ROMPEMUELLES[0], ROMPEMUELLES[2], ROMPEMUELLES[4], ROMPEMUELLES[6]]) { let q, x, ok = false; for (let k = 0; k < 90 && !ok; k++) { q = c - 5 - (k % 30) * .7; x = viaX(q) + [7.5, 7.1, 8.1][Math.floor(k / 30)]; ok = libre(x, -q, 1.1, .5, 0, 0, false); } if (!ok) continue; ocupa("señal", x, -q, .9, .2); const y = viaY(q); f.add(M.zinc, cl(.035, .035, 2.9, 8), x, y + 1.4, -q); const g = new THREE.PlaneGeometry(.82, .82); g.rotateZ(PI / 4); f.add(mt, g, x, y + 2.6, -q + .05, -.1); const d = new THREE.PlaneGeometry(.84, .84); d.rotateZ(PI / 4); d.rotateY(PI); f.add(M.zinc, d, x, y + 2.6, -q + .04, -.1); }
    f.fin(); }

  await respira();
  /* ---------- fuegos artificiales ---------- */
  const fuegos = [];
  for (let k = 0; k < 6; k++) {
    const n = 190, E = 9, v = [], i2 = [], tmp = new V3(); for (let i = 0; i < n; i++) { tmp.randomDirection().multiplyScalar(k % 3 === 2 ? 1 : .72 + Math.random() * .28); const r = Math.random(); for (let e = 0; e < E; e++) { v.push(tmp.x, tmp.y, tmp.z); i2.push(e / E, r); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setAttribute("e", new THREE.Float32BufferAttribute(i2, 2));
    { const h = []; for (let i = 0; i < n; i++) { const a = i / n * PI * 2, k = i % 4 ? .97 + Math.random() * .06 : .3 + Math.random() * .6; for (let e = 0; e < E; e++) h.push(16 * Math.sin(a) ** 3 / 15 * k, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a) + 2) / 15 * k, 0); } g.setAttribute("h", new THREE.Float32BufferAttribute(h, 3)); }
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { cor: { value: 0 }, T: { value: 99 }, c: { value: new V3() }, col: { value: C("#fff") }, col2: { value: C("#fff") }, R: { value: 26 }, esc: uEsc, sauce: { value: k % 3 === 1 ? 1 : 0 } },
      vertexShader: `attribute vec2 e;attribute vec3 h;uniform float T,R,esc,sauce,cor;uniform vec3 c;varying float a;varying float q;varying float s;
      void main(){ float tt=T-e.x*mix(.32,.8,sauce); vec3 p; if(T<0.){ p=c+vec3(sin(e.y*6.)*.12,(T-e.x*.1)*44.,0.); a=(1.-e.x)*step(e.y,.05)*.9; s=.8; q=0.; }
        else { float t=max(tt,0.); float r=(1.-exp(-2.1*t))*R; p=c+mix(position,h,cor)*r-vec3(0.,(1.5+sauce*2.)*t*t*(1.-.6*cor),0.); float vida=2.3+sauce*1.2+e.y*.7; float f=clamp(1.-T/vida,0.,1.); a=(1.-e.x)*(1.-e.x)*f*step(0.,tt)*(T>1.1?.55+.45*sin(T*42.+e.y*60.):1.); s=mix(1.,.45,e.x); q=clamp(T/1.6,0.,1.); }
        vec4 m=viewMatrix*vec4(p,1.); gl_PointSize=clamp(esc*.34*s/-m.z,1.,9.); gl_Position=projectionMatrix*m; }`,
      fragmentShader: "uniform vec3 col,col2;varying float a,q,s;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;float b=pow(1.-d*2.,1.6);gl_FragColor=vec4(mix(col,col2,q)*b*a*8.+vec3(4.)*b*a*(1.-q)*step(.9,s),1.);}" });
    const o = new THREE.Points(g, m); o.frustumCulled = false; o.visible = false; o.aparte = true; /* se mueve en el sombreador: no se recorta por tramos */ escena.add(o); fuegos.push(o);
  }
  const TONOS = [["#19d8cf", "#0b6f92"], ["#ffbe52", "#c4470f"], ["#ffffff", "#19d8cf"], ["#ff3f6e", "#7a1140"], ["#ffc861", "#ff7a1c"], ["#19d8cf", "#ffffff"]];
  function lanzar(sonar, x = null, corazon = false) {
    const f = fuegos.find(o => o.material.uniforms.T.value > 4); if (!f) return; const u = f.material.uniforms, t = corazon ? [["#ff3f6e", "#ff8fb0"], ["#ffc861", "#ff3f6e"], ["#ff5a7d", "#ffd0dc"]][Math.floor(Math.random() * 3)] : TONOS[Math.floor(Math.random() * TONOS.length)]; u.cor.value = corazon ? 1 : 0; if (corazon) x = (Math.random() - .5) * (camara.aspect < 1 ? 26 : 56);
    u.c.value.set(x ?? (Math.random() - .5) * 62, Y0 + (camara.aspect < 1 ? 40 : 52) + Math.random() * 25, Z(88 + Math.random() * 26)); u.T.value = -.95; u.col.value.set(t[0]); u.col2.value.set(t[1]); u.R.value = 17 + Math.random() * (corazon ? 5 : 13); f.visible = true; f.sonar = sonar; f.estallo = false;
  }

  await respira();
  /* ---------- postproceso ---------- */
  const comp = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: movil ? 2 : 4 }));
  comp.addPass(new RenderPass(escena, camara)); const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .34, .72, 1.05); comp.addPass(bloom);
  if (movil) { const medidas = bloom.setSize.bind(bloom); bloom.setSize = (w, h) => medidas(w >> 1, h >> 1); } // el resplandor es borroso: a media resolución se ve igual
  const acab = new ShaderPass(new THREE.ShaderMaterial({ toneMapped: false, uniforms: { tDiffuse: { value: null }, toneMappingExposure: { value: 1 }, px: { value: new THREE.Vector2() } }, vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}", fragmentShader: `#include <tonemapping_pars_fragment>
    uniform sampler2D tDiffuse;uniform vec2 px;varying vec2 u;
    vec3 tono(vec2 p){return sRGBTransferOETF(vec4(ACESFilmicToneMapping(texture2D(tDiffuse,p).rgb),1.)).rgb;} float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
    vec3 bordes(){ vec3 m=tono(u); if(px.x==0.) return m; float a=lum(tono(u+vec2(-.5,-.5)*px)),b=lum(tono(u+vec2(.5,-.5)*px)),c=lum(tono(u+vec2(-.5,.5)*px)),d=lum(tono(u+vec2(.5,.5)*px)),e=lum(m),mn=min(e,min(min(a,b),min(c,d))),mx=max(e,max(max(a,b),max(c,d)));
      if(mx-mn<max(.035,mx*.09)) return m; vec2 q=vec2(-((a+b)-(c+d)),(a+c)-(b+d)); q=clamp(q/(min(abs(q.x),abs(q.y))+max((a+b+c+d)*.03,.008)),-6.,6.)*px;
      vec3 r=.5*(tono(u-q/6.)+tono(u+q/6.)),s=r*.5+.25*(tono(u-q*.5)+tono(u+q*.5)); float l=lum(s); return l<mn||l>mx?r:s; }
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){vec3 c=bordes();float l=dot(c,vec3(.299,.587,.114));c=mix(c,c*c*(3.-2.*c),.28);c=mix(c,pow(max(c,0.),vec3(.8)),(1.-smoothstep(0.,.32,l))*.55);c+=mix(vec3(-.006,.004,.014),vec3(.014,.004,-.01),l);vec2 q=u-.5;c*=1.-dot(q,q)*.42;c+=(h(gl_FragCoord.xy)-.5)*.026;gl_FragColor=vec4(c,1.);}` })); comp.addPass(acab);

  function medir() { const w = innerWidth, h = innerHeight; camara.aspect = w / h; camara.fov = w < h ? 64 : 46; camara.updateProjectionMatrix(); renderer.setSize(w, h); comp.setPixelRatio(renderer.getPixelRatio()); comp.setSize(w, h); if (comp.renderTarget1.samples) acab.uniforms.px.value.set(0, 0); else acab.uniforms.px.value.set(1 / comp.renderTarget1.width, 1 / comp.renderTarget1.height); uEsc.value = h * renderer.getPixelRatio() / Math.tan(camara.fov * PI / 360); }
  medir();

  /* ---------- hora del día ---------- */
  //      p   cénit      horizonte  brillo solar  sol      int  nieb brillo exp  amb
  const HORA = [
    [0, "#3f6d9c", "#d9b48a", "#ff9b45", "#ffc58a", 6.2, 620, .5, .92, 1.15],
    [.3, "#3c5c8c", "#d49a72", "#ff8433", "#ffa562", 5.6, 580, .55, .98, 1.15],
    [.5, "#2e4470", "#b0766a", "#ff6a2a", "#ff8648", 3.6, 520, .42, 1.2, 1.25],
    [.66, "#16213f", "#4d4a66", "#8a3f2a", "#d0583c", .4, 450, .13, 1.65, 1.25],
    [.8, "#070b1c", "#151c38", "#100a10", "#8fa6dc", .5, 430, 0, 1.55, 1],
    [1, "#04060f", "#0c1226", "#000000", "#8fa6dc", .42, 460, 0, 1.4, 1]
  ].map(f => f.map((v, i) => i && i < 5 ? C(v) : v));
  const dirSol = new V3(), lunaDir = new V3(.42, .72, .5).normalize(), c1 = new THREE.Color();
  function hora(p, foco) {
    let i = 1; while (i < HORA.length - 1 && p > HORA[i][0]) i++; const a = HORA[i - 1], b = HORA[i], t = Math.min(1, (p - a[0]) / (b[0] - a[0])), n = k => mez(a[k], b[k], t);
    uc.cenit.value.lerpColors(a[1], b[1], t); uc.horiz.value.lerpColors(a[2], b[2], t); uc.brillo.value.lerpColors(a[3], b[3], t); sol.color.lerpColors(a[4], b[4], t); sol.intensity = n(5);
    const noche = suave(.6, .82, p); uc.noche.value = noche; uc.ciudad.value = suave(.62, .95, p) * .55; dirSol.set(SOL0.x, mez(.25, -.1, suave(0, .68, p)), SOL0.z).normalize(); uc.sol.value.copy(dirSol);
    escena.fog.color.copy(uc.horiz.value).lerp(uc.cenit.value, .18).multiplyScalar(.92); if (uc.ciudad.value) escena.fog.color.add(c1.setRGB(.1, .045, .018).multiplyScalar(uc.ciudad.value)); escena.fog.near = n(7); escena.fog.far = n(6);
    renderer.toneMappingExposure = acab.uniforms.toneMappingExposure.value = n(8); escena.environmentIntensity = n(9); const d = p < .7 ? dirSol : lunaDir; sol.target.position.copy(foco); sol.position.copy(foco).addScaledVector(d, 170); if (p < .7) sol.position.y = Math.max(sol.position.y, foco.y + 14);
    const l = suave(.42, .7, p); faros.intensity = 900 * l * (1 - .86 * suave(L - 95, L - 35, p * (L - 6))); stop.intensity = 3.5 * l; rojos.forEach(r => { r.material.opacity = .18 + .42 * l; }); bus.pinturas.forEach(m => { m.emissiveIntensity = .5 + 1.5 * l; }); M.ventana.emissiveIntensity = .55 + .75 * l; uFarol.value = l; M.farola.color.setRGB(.5 + 4.5 * l, .48 + 2.9 * l, .45 + 1.2 * l); M.letreros.emissiveIntensity = .08 + .42 * l; M.tienda.emissiveIntensity = .7 + .15 * l; M.charco.opacity = .34 * l;
    uLuz.value = suave(.6, .85, p); lp.forEach(o => { o.intensity = 125 * suave(.72, .94, p); }); plaza.charcos.material.opacity = plaza.luces.material.opacity = suave(.62, .84, p); estrellas.material.opacity = suave(.62, .86, p);
    if (Math.abs(p - pAmb) > .06 || !ambiente) { pAmb = p; const viejo = ambiente; ambiente = pmrem.fromScene(escCielo, 0, .1, 100, { size: movil ? 128 : 256 }); escena.environment = ambiente.texture; viejo?.dispose(); }
  }

  /* ---------- cuadro a cuadro ---------- */
  const ojo = new V3(), mira = new V3(), o2 = new V3(), m2 = new V3(), color = new THREE.Color(); let flash = 0, tilt = 0, sinReflejo = false, n = 0, sAnt = 0; const sus = { y: 0, vy: 0, c: 0, vc: 0, r: 0, vr: 0 };
  await respira(); escena.updateMatrixWorld(true); { const fijos = [], I = new THREE.Matrix4(); const mueve = new Set([bus, ...autos]); /* lo que se mueve nunca se recorta por tramos */ escena.traverse(o => { if (!mueve.has(o.parent) && (o.isMesh || o.isPoints) && !o.isInstancedMesh && !o.aparte && o !== domo && o !== estrellas && !o.geometry.groups.length && o.matrixWorld.equals(I) && (o.parent === escena || o.parent.parent === escena) && o.parent !== plaza) fijos.push(o); }); for (const o of fijos) { await respira(); porTramos(o); } }
  // Cada eje sigue la pista; la carrocería va sobre resortes y se queda meciendo un momento.
  function suspension(dt, s) {
    const ds = s - sAnt, pasos = Math.abs(ds) > 12 ? 1 : Math.max(1, Math.ceil(dt / .004)), h = Math.min(.004, dt / pasos); if (Math.abs(ds) > 12) sAnt = s; let a, b, c, d;
    for (let i = 1; i <= pasos; i++) { const q = sAnt + (s - sAnt) * i / pasos; a = pista(q + EJES[0], -1); b = pista(q + EJES[0], 1); c = pista(q + EJES[1], -1); d = pista(q + EJES[1], 1); const my = (a + b + c + d) / 4, mc = (a + b - c - d) / 13, mr = (b + d - a - c) / 4.68; sus.vy += ((my - sus.y) * 210 - sus.vy * 6) * h; sus.y += sus.vy * h; sus.vc += ((mc - sus.c) * 170 - sus.vc * 5) * h; sus.c += sus.vc * h; sus.vr += ((mr - sus.r) * 150 - sus.vr * 4.5) * h; sus.r += sus.vr * h; }
    sAnt = s; bus.ruedas.forEach((r, i) => { const l = i < 2 ? -1 : 1, del = i % 2 === 0, alt = l < 0 ? (del ? a : c) : (del ? b : d); r.position.y = .52 + Math.max(-.17, Math.min(.17, alt - (sus.y + sus.c * (del ? 3.6 : -2.9) + sus.r * l * 1.17))); });
  }
  function cuadro(dt, { s, vel, llegada, tPlaza, giro, frena = 0 }) {
    uT.value += dt; const t = uT.value, p = s / (L - 6), dx = (viaX(s + 1) - viaX(s - 1)) / 2, dy = viaY(s + 1) - viaY(s - 1), curva = viaX(s + 4) - 2 * viaX(s) + viaX(s - 4);
    tilt += (curva * vel * .004 - tilt) * Math.min(1, dt * 4); const vib = quieto ? 0 : (ruido2(t * 9, 3) - .5) * .018 * vel / 50;
    suspension(dt, s); bus.position.set(viaX(s) + 1.85, viaY(s) + .035 + vib + sus.y, -s); bus.rotation.set(Math.atan2(dy, 2) + sus.c, -Math.atan(dx), tilt + sus.r, "YXZ"); bus.ruedas.forEach(r => { r.rotation.x -= vel * dt / .52; });
    hora(p, bus.position); if (frena) { stop.intensity += 5 * frena; rojos.forEach(r => { r.material.opacity = Math.min(1, r.material.opacity + .5 * frena); }); } if (llegada) { const f = 1 - suave(0, 2.5, tPlaza); faros.intensity *= f; stop.intensity *= f; }
    const at = camara.aspect < 1 ? 17.5 : 15.5, lx = camara.aspect < 1 ? -.4 : -2.2; ojo.set(viaX(s - at) + lx, viaY(s - at) + 5.2, -(s - at)); ojo.y = Math.max(ojo.y, terreno(ojo.x, s - at) + 2.2);
    if (!quieto) { ojo.x += (ruido2(t * .7, 8) - .5) * .28; ojo.y += (ruido2(t * .9, 21) - .5) * .2 + vib + sus.y * .55 + sus.vy * .035; }
    mira.set(viaX(s + 20) + .4, viaY(s + 18) + (camara.aspect < 1 ? .2 : 2), -(s + 20));
    if (camara.aspect < 1) { // en vertical el bus no se sale del encuadre en las curvas
      const am = Math.atan2(mira.x - ojo.x, ojo.z - mira.z), g = Math.atan2(viaX(s - 4) + 1.85 - ojo.x, ojo.z + s - 4) - am, tope = .075; if (Math.abs(g) > tope) mira.x = ojo.x + Math.tan(am + g - Math.sign(g) * tope) * (ojo.z - mira.z);
    }
    if (llegada) { const k = suave(0, 6, tPlaza), a = giro + .25 + Math.sin(tPlaza * .1) * .1, v = camara.aspect < 1, cerca = .5 - .5 * Math.cos(Math.max(0, tPlaza - 6) * .13), r = (v ? 66 : 52) - cerca * (v ? 19 : 11); o2.set(Math.max(-35, Math.min(35, Math.sin(a) * r)), Y0 + (v ? 8 : 6), Z(50) + Math.cos(a) * r); m2.set(1 + cerca * 2, Y0 + (v ? 17.5 : 15.5) - cerca * (v ? 3 : 1.5), Z(68)); ojo.lerp(o2, k); mira.lerp(m2, k); gente(); }
    camara.position.copy(ojo); camara.lookAt(mira); if (!llegada && !quieto) camara.rotateZ(sus.r * .5); { const q = -ojo.z, w = Math.min(q - (llegada ? 45 : 14), s - 14); tramos.forEach(f => f(w, Math.max(q, s - 16))); } domo.position.copy(ojo); estrellas.position.copy(ojo);
    for (const m of matas) { m.visible = m.todas > 0 && m.q > s - 46 && m.q < s + (movil ? 150 : 210); if (movil) m.count = m.q > s + 80 ? m.ralas : m.todas; }
    if (!llegada) { ciudadanos(dt, s); rebanos.forEach(f => f(dt, s, vel)); pastoras.forEach(f => f(dt, s, t)); aves(s, t, p); }
    plaza.visible = s > 520; publico.forEach(f => f(s > (movil ? 650 : 520))); if (plaza.visible) concierto(t, dt, suave(.66, .86, p)); reflejo.visible = s > L - (movil ? 80 : 150) && !sinReflejo; reflejo.material.uniforms.k.value = llegada ? 1 : suave(L - (movil ? 80 : 150), L - (movil ? 40 : 90), s);
    for (const a of autos) { if (a.q > 1e5 && s > a.dispara && !llegada) { a.q = a.q0; a.visible = true; } if (llegada) a.visible = false; if (a.visible) { a.q -= dt * ((a.v ?? 17) + vel * .15); const q = a.q; a.position.set(viaX(q) - 1.9, viaY(q) + .03 + (lomo(q + 1.3) + lomo(q - 1.3)) / 2, -q); a.rotation.set(Math.atan((viaY(q + 1) - viaY(q - 1)) / 2), -Math.atan((viaX(q + 1) - viaX(q - 1)) / 2), 0, "YXZ"); if (q < s - 45 || q < -100) { a.visible = false; a.q = -1; } { const l = suave(.3, .7, p), cerca = 1 - .45 * suave(30, 6, q - s + 17); a.luces.forEach(o => o.scale.setScalar((.7 + .5 * l) * cerca * (a.v ? .6 : 1))); if (a.pintura) a.pintura.emissiveIntensity = .16 * l; } } }
    flash *= Math.exp(-dt * 2.6);
    for (const f of fuegos) if (f.visible) { const u = f.material.uniforms; u.T.value += dt; if (u.T.value >= 0 && !f.estallo) { f.estallo = true; flash = 1; color.copy(u.col.value); fogonazo.position.x = u.c.value.x; f.sonar?.(); } if (u.T.value > 4) f.visible = false; }
    fogonazo.color.copy(color); fogonazo.intensity = flash * 420; if (movil) { const f = llegada && tPlaza > 1 && flash > .01; if (f) { stop.position.copy(fogonazo.position); bus.worldToLocal(stop.position); stop.color.copy(color); stop.distance = 260; stop.decay = 1.1; stop.intensity = fogonazo.intensity; } else if (stop.distance > 9) { stop.position.set(0, 1.3, 7.3); stop.color.set("#ff1a08"); stop.distance = 9; stop.decay = 1.6; } } if (++n % 2 === 0) renderer.shadowMap.needsUpdate = true;
    comp.render(dt);
  }
  // Si el equipo no alcanza se cede de a pocos: el suavizado de bordes, el reflejo del piso y recién después la nitidez.
  let nivel = 0; const ESCALA = [.85, 1, 1.15, 1.35, 1.6], pr = () => renderer.getPixelRatio(), fija = v => { renderer.setPixelRatio(v); medir(); return true; };
  function nitidez(paso) { const v = paso > 0 ? ESCALA.find(e => e > pr() + .01) : ESCALA.findLast(e => e < pr() - .01); return v && v <= Math.min(devicePixelRatio, 1.6) ? fija(v) : false; }
  function aliviar(piso = .85) {
    nivel++; if (comp.renderTarget1.samples) { for (const r of [comp.renderTarget1, comp.renderTarget2]) { r.samples = 0; r.dispose(); } medir(); return true; } // el suavizado pasa a hacerse en la imagen final
    if (pr() > 1.35) return fija(1.35); if (!sinReflejo) return sinReflejo = true; if (renderer.shadowMap.autoUpdate) { renderer.shadowMap.autoUpdate = false; return true; }
    return pr() > piso + .01 ? nitidez(-1) : false;
  }
  // Mide de verdad cuánto tarda este equipo en dibujar (readPixels obliga a terminar el trabajo).
  let medida = "", fijo = false; const px = new Uint8Array(4), tarda = q => { const g = renderer.getContext(), l = []; for (let i = 0; i < 4; i++) { const t = performance.now(); cuadro(.001, q); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); l.push(performance.now() - t); if (i && l[i] > 110) return l[i]; } return l.sort((a, b) => a - b)[1]; };
  renderer.domElement.addEventListener("webglcontextrestored", () => { ambiente = null; pAmb = -1; });
  // se compila con el cielo y el destino definitivos; si no, cada material se prepara dos veces
  function compila(s, llegada) {
    fuegos.forEach(f => { f.visible = llegada; }); plaza.visible = s > 520; reflejo.visible = llegada;
    hora(s / (L - 6), new V3(viaX(s), viaY(s), -s)); renderer.setRenderTarget(comp.renderTarget1); const lista = renderer.compileAsync(escena, camara); renderer.setRenderTarget(null);
    return Promise.race([lista, new Promise(r => setTimeout(r, 9000))]);
  }
  const foto = () => { comp.render(0); return renderer.domElement.toDataURL("image/jpeg", .82); };
  return { cuadro, foto, medir, lanzar, anunciar: (...a) => anunciar(...a), aliviar, nitidez, // Se dibuja una vez cada extremo del viaje durante la carga. Así los materiales y las luces
    // de la plaza ya están listos cuando asoma en el camino, y el bus no se detiene.
    // Mientras ella lee el cuaderno se van preparando los materiales de cada tramo.
    precalentar: async () => { for (const [s, llegada] of [[L - 6, true], [560, false], [0, false]]) { await respira(); await compila(s, llegada); } },
    preparar: async avance => {
      const quietos = { vel: 0, giro: 0 }, avisa = () => new Promise(r => setTimeout(r, 40));
      for (const [s, llegada, texto] of [[L - 6, true, "Prendiendo las luces de Cusco"], [560, false, "Despejando La Raya"], [0, false, "Calentando el bus"]]) {
        avance(texto); await avisa();
        await compila(s, llegada);
        entero = true; cuadro(0, { ...quietos, s, llegada, tPlaza: llegada ? 10 : 0 }); entero = false; await avisa();
        if (s !== 560) { const q = { ...quietos, s, llegada, tPlaza: llegada ? 10 : 0 }; const fin = performance.now() + 1500, meta = llegada ? 34 : 26; let ms = (cuadro(.001, q), cuadro(.001, q), tarda(q));
          while (!document.hidden && ms > meta && performance.now() < fin) { const antes = pr(); medida += Math.round(ms) + " "; if (!aliviar(fijo ? antes : 1.15)) break; await avisa(); const m = tarda(q); if (pr() < antes && m > ms * .88) { fija(antes); fijo = true; } ms = m; } // si perder nitidez no acelera, el freno es otro: se devuelve
        }
      }
      fuegos.forEach(f => { f.visible = false; });
    },
    reiniciar: () => { autos.forEach(a => { a.q = 1e6; a.visible = false; }); fuegos.forEach(f => { f.visible = false; f.material.uniforms.T.value = 99; }); sus.y = sus.vy = sus.c = sus.vc = sus.r = sus.vr = 0; }, info: () => ({ ...renderer.info.render, dpr: renderer.getPixelRatio(), nivel, medida: medida || "sin ajustes", gpu: (g => { const e = g.getExtension("WEBGL_debug_renderer_info"); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL).slice(0, 60) : ""; })(renderer.getContext()) }) };
}
