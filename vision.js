// Visión artificial en el propio celular: una sonrisa abre la carta. Ningún cuadro de la cámara se guarda ni sale del equipo.
const LIB = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21";
const MODELO = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const $ = id => document.getElementById(id), espera = ms => new Promise(r => setTimeout(r, ms));
const suave = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

/* ---------- modelo ---------- */
let bajada = null, listo = null, bajado = 0, F = null;
// Bajar es liviano y se hace durante la plaza; encender pesa y se deja para cuando el sobre ya está quieto.
export function bajar() {
  return bajada ??= (async () => {
    fetch(`${LIB}/wasm/vision_wasm_internal.wasm`).then(r => r.arrayBuffer()).catch(() => {});
    const [m, r] = await Promise.all([import(`${LIB}/vision_bundle.mjs`), fetch(MODELO)]); if (!r.ok) throw new Error("modelo " + r.status);
    const total = +r.headers.get("content-length") || 3758596, partes = []; let n = 0;
    for (const lector = r.body.getReader(); ;) { const { done, value } = await lector.read(); if (done) break; partes.push(value); n += value.length; bajado = Math.min(.95, n / total); }
    const datos = new Uint8Array(n); let k = 0; for (const p of partes) { datos.set(p, k); k += p.length; }
    return { m, datos };
  })().catch(e => { bajada = null; bajado = 0; throw e; });
}
export function preparar() {
  return listo ??= (async () => {
    const { m, datos } = await bajar(); F = m.FaceLandmarker;
    const red = await F.createFromOptions(await m.FilesetResolver.forVisionTasks(`${LIB}/wasm`), { baseOptions: { modelAssetBuffer: datos.slice(), delegate: "CPU" }, runningMode: "VIDEO", numFaces: 1, outputFaceBlendshapes: true });
    bajado = 1; return red;
  })().catch(e => { listo = null; throw e; });
}

/* ---------- consola ---------- */
const barra = p => { const n = Math.round(Math.min(1, p) * 12); return `|${"█".repeat(n)}${"░".repeat(12 - n)}| ${String(Math.round(Math.min(1, p) * 100)).padStart(3)}%`; };
function linea(html = "") { const p = document.createElement("p"); p.innerHTML = html; $("consola").append(p); while ($("consola").children.length > 6) $("consola").firstChild.remove(); return p; }
async function teclea(texto, clase = "") { const p = linea(); p.className = clase; for (const l of texto.match(/.{1,2}/gu)) { if (!vivo) return p; p.textContent += l; await espera(26); } return p; }

/* ---------- pantalla ---------- */
let permitida = false; // ella ya aceptó la cámara en esta visita
let vivo = null, camara = null, W = 0, H = 0, rasgos = null; // rasgos: solo los puntos del dibujo, para el final de la carta
const tela = $("malla"), g = tela.getContext("2d"), video = $("ojo");
function medir() { const d = Math.min(devicePixelRatio, 2); W = innerWidth; H = innerHeight; tela.width = W * d; tela.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); }
addEventListener("resize", () => { if (vivo) medir(); });
function apagar() { camara?.getTracks().forEach(t => t.stop()); camara = null; video.srcObject = null; }
export function cerrar() { vivo = null; apagar(); $("vision").hidden = true; }
function entrar(orden) {
  apagar(); const yo = vivo = {}; $("consola").replaceChildren(); $("hallado").hidden = $("pide").hidden = true; $("vision").className = ""; $("vision").hidden = false; medir(); g.clearRect(0, 0, W, H);
  linea(`<b>&gt;&gt;&gt;</b> ${orden}`); return () => vivo === yo;
}
const zonas = () => ({ ojos: [...F.FACE_LANDMARKS_LEFT_EYE, ...F.FACE_LANDMARKS_RIGHT_EYE, ...F.FACE_LANDMARKS_LEFT_EYEBROW, ...F.FACE_LANDMARKS_RIGHT_EYEBROW], mirada: [...F.FACE_LANDMARKS_LEFT_IRIS, ...F.FACE_LANDMARKS_RIGHT_IRIS, ...F.FACE_LANDMARKS_LEFT_EYE, ...F.FACE_LANDMARKS_RIGHT_EYE], sonrisa: F.FACE_LANDMARKS_LIPS });
const trazos = (l, p, corte = Infinity) => { g.beginPath(); for (const { start: a, end: b } of l) if (p[a][1] < corte && p[b][1] < corte) { g.moveTo(p[a][0], p[a][1]); g.lineTo(p[b][0], p[b][1]); } g.stroke(); };
const borde = p => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of p) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); d = Math.max(d, y); } return [a, b, c, d]; };
// La malla de luz: f la destapa de arriba abajo con una línea que baja.
function pinta(p, f, zona, ahora) {
  const [x0, y0, x1, y1] = borde(p), corte = y0 + (y1 - y0) * f + 1; g.lineWidth = .8; g.strokeStyle = "rgba(255,217,120,.36)"; trazos(F.FACE_LANDMARKS_TESSELATION, p, corte);
  g.fillStyle = "rgba(255,240,200,.85)"; for (let i = 0; i < p.length; i += 3) if (p[i][1] < corte) g.fillRect(p[i][0] - .9, p[i][1] - .9, 1.8, 1.8);
  if (f < 1) { const h = g.createLinearGradient(0, corte - 34, 0, corte); h.addColorStop(0, "rgba(25,216,207,0)"); h.addColorStop(1, "rgba(25,216,207,.55)"); g.fillStyle = h; g.fillRect(x0 - 14, corte - 34, x1 - x0 + 28, 34); }
  if (zona) { g.save(); g.lineWidth = 2.4; g.strokeStyle = "#ffd76e"; g.shadowColor = "#ffb83a"; g.shadowBlur = 12; g.globalAlpha = .7 + .3 * Math.sin(ahora / 160); trazos(zonas()[zona], p); g.restore(); }
  return [x0, y0, x1, y1];
}

/* ---------- cámara y seguimiento del rostro ---------- */
async function encender(sigo) {
  const pide = navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } } });
  pide.then(c => { if (sigo()) camara = c; else c.getTracks().forEach(t => t.stop()); }, () => {});
  await pide; if (!sigo()) return false; permitida = true;
  video.srcObject = camara; await video.play(); $("vision").classList.add("ve"); return true;
}
function rastrear(red, sigo) {
  const r = { puntos: null, sonrisa: 0, zona: null, ve: () => visto > performance.now() - 700, para: () => cancelAnimationFrame(cuadro) };
  let desde = 0, visto = 0, ultimo = -1, cuadro = 0, marca = null;
  (function mira() {
    if (!sigo() || !camara) return; cuadro = requestAnimationFrame(mira);
    const ahora = performance.now();
    if (video.readyState >= 2 && video.currentTime !== ultimo) {
      ultimo = video.currentTime; const d = red.detectForVideo(video, ahora), l = d.faceLandmarks[0];
      if (l) {
        const vw = video.videoWidth, vh = video.videoHeight, A = video.clientHeight, B = video.clientWidth, e = Math.max(B / vw, A / vh), nuevo = l.map(q => [B / 2 - (q.x - .5) * vw * e, A / 2 + (q.y - .5) * vh * e]);
        r.puntos = r.puntos && visto > ahora - 300 ? nuevo.map((q, i) => [q[0] * .65 + r.puntos[i][0] * .35, q[1] * .65 + r.puntos[i][1] * .35]) : nuevo; if (visto < ahora - 1500) desde = ahora; visto = ahora;
        let s = 0; for (const c of d.faceBlendshapes[0]?.categories ?? []) if (c.categoryName === "mouthSmileLeft" || c.categoryName === "mouthSmileRight") s += c.score / 2; r.sonrisa += (s - r.sonrisa) * .4;
      }
    }
    g.clearRect(0, 0, W, H); if (!r.puntos || visto < ahora - 500) return;
    const [x0, y0, x1, y1] = pinta(r.puntos, suave((ahora - desde) / 1300), r.zona, ahora), m = 16, nueva = [x0 - m, y0 - m * 1.6, x1 + m, y1 + m];
    marca = marca ? marca.map((v, i) => v + (nueva[i] - v) * .3) : nueva; const [a, b, c, d] = marca;
    g.lineWidth = 2; g.strokeStyle = "#19d8cf"; g.strokeRect(a, b, c - a, d - b); g.font = "600 14px 'Overpass Mono', monospace"; const tx = "jeamy", an = g.measureText(tx).width + 14, ax = Math.max(4, a - 1), by = Math.max(24, b); g.fillStyle = "#19d8cf"; g.fillRect(ax, by - 22, an, 22); g.fillStyle = "#04211f"; g.fillText(tx, ax + 7, by - 6);
  })();
  return r;
}
// Espera una sonrisa sostenida. El mínimo baja con el tiempo y al llegar al tope se da por vista: nunca la deja atascada.
async function esperaSonrisa(r, sigo, tope, pedido) {
  r.zona = "sonrisa"; $("pide").textContent = pedido; $("pide").hidden = false; const medidor = linea(), t = performance.now(); let firme = 0;
  while (sigo()) {
    const s = (performance.now() - t) / 1000 / tope, minimo = s < .3 ? .5 : s < .6 ? .32 : .18; medidor.textContent = `sonrisa   ${barra(r.ve() ? r.sonrisa / minimo : 0)}`;
    firme = r.ve() && r.sonrisa >= minimo ? firme + 1 : 0; if (firme >= 5) break; if (s > 1) { await teclea("No importa. Ya la vi otras veces."); await espera(900); break; } await espera(90);
  }
  if (!sigo()) return false; medidor.textContent = `sonrisa   ${barra(1)}`; $("pide").hidden = true; navigator.vibrate?.([40, 60, 40, 60, 160]); await espera(420); r.para(); return sigo();
}

/* ---------- la llave: resuelve true si la carta se abre y false si se cerró antes ---------- */
export async function sonreir() {
  const sigo = entrar('carta.abrir(llave=<i>"tu sonrisa"</i>)');
  try {
    let red;
    try {
      const carga = preparar(); carga.catch(() => {}); if (!await encender(sigo)) return false;
      if (bajado < 1) { const p = linea(), r = setInterval(() => { p.textContent = `cargando  ${barra(bajado)}`; }, 120); try { await Promise.race([carga, espera(30000).then(() => { throw new Error("tardó demasiado"); })]); p.textContent = `cargando  ${barra(1)}`; } finally { clearInterval(r); } }
      red = await carga;
    } catch (e) { // sin cámara o sin señal, la carta se abre igual
      if (!sigo()) return false; console.warn("Sin cámara:", e); apagar(); $("vision").classList.remove("ve");
      await teclea(e.name === "NotAllowedError" ? "PermissionError: la cámara quedó cerrada." : "No pude usar la cámara.", "falla"); await espera(800); await teclea("No importa. Tu sonrisa me la sé de memoria."); await espera(1500);
      return sigo();
    }
    if (!sigo()) return false;

    const r = rastrear(red, sigo); let aviso = null, t = performance.now();
    while (sigo() && !r.ve()) { if (!aviso && performance.now() - t > 3500) aviso = linea("No te encuentro. Acércate un poco y busca luz."); if (performance.now() - t > 25000) { await teclea("No importa. Te la abro igual."); await espera(1200); return sigo(); } await espera(120); }
    aviso?.remove(); if (!sigo()) return false; await espera(1300); await teclea("rostro    hola, Jeamy"); await espera(500);
    if (!sigo() || !await esperaSonrisa(r, sigo, 30, "Sonríe para abrir la carta")) return false;
    rasgos = r.puntos; return await corazon(sigo, r.puntos, "Llave correcta", "Nadie más la tiene.", 3.4);
  } finally { if (sigo()) cerrar(); }
}

export const yaPermitida = () => permitida;

/* ---------- la respuesta, al final de la carta ---------- */
export async function responder() {
  const sigo = entrar('jeamy.buscar(<i>"ese algo"</i>)');
  try {
    // Si ya dio permiso, la cámara vuelve a encenderse sin preguntar. Si no, no se le insiste.
    let r = null, p = null, zona = null, cuadro = 0;
    if (permitida) try {
      const red = await preparar(); if (!sigo() || !await encender(sigo)) return false;
      r = rastrear(red, sigo); const t = performance.now(); while (sigo() && !r.ve() && performance.now() - t < 6000) await espera(120);
      if (!r.ve()) { r.para(); r = null; apagar(); $("vision").classList.remove("ve"); } else await espera(1300);
    } catch (e) { console.warn("Sin cámara:", e); r = null; apagar(); $("vision").classList.remove("ve"); }
    if (!sigo()) return false;
    if (!r && rasgos && F) { // sin cámara vuelve el dibujo de luz con el que abrió la carta
      const [a, b, c, d] = borde(rasgos), e = Math.min(W * .74 / (c - a), H * .44 / (d - b)), t0 = performance.now(); p = rasgos.map(([x, y]) => [W / 2 + (x - (a + c) / 2) * e, H * .36 + (y - (b + d) / 2) * e]);
      (function dibuja() { if (!sigo()) return; cuadro = requestAnimationFrame(dibuja); const t = performance.now(); g.clearRect(0, 0, W, H); pinta(p, suave((t - t0) / 1400), zona, t); })(); await espera(1300);
    }
    for (const [z, texto] of [["ojos", "ojos      lindos, pero no es solo eso"], ["mirada", "mirada    cerca, muy cerca"], ["sonrisa", r || p ? "sonrisa   la que abrió esta carta" : "sonrisa   ..."]]) { if (!sigo()) return false; zona = z; if (r) r.zona = z; await teclea(texto); await espera(1000); }
    if (r) { if (!await esperaSonrisa(r, sigo, 14, "¿Me la regalas otra vez?")) return false; p = r.puntos; }
    if (!sigo()) return false; linea("<i>1 resultado encontrado</i>"); navigator.vibrate?.([40, 60, 160]); await espera(900); cancelAnimationFrame(cuadro);
    return sigo() && await corazon(sigo, p, "Era tu sonrisa", "Cuatro años buscándolo, y lo tenías puesto.", 5.6);
  } finally { if (sigo()) cerrar(); }
}

// Los puntos del rostro se sueltan y arman un corazón.
async function corazon(sigo, p, titulo, frase, dura) {
  apagar(); $("vision").classList.add("fin"); $("vision").classList.remove("ve"); $("hallado").firstChild.textContent = titulo; $("hallado").lastChild.textContent = frase; $("hallado").hidden = false;
  const n = 478, cx = W / 2, cy = H * .36, R = Math.min(W * .4, H * .24), t0 = performance.now();
  const Q = Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2 * 5, k = i % 5 < 3 ? 1 : .35 + Math.random() * .6, o = p?.[i] ?? [Math.random() * W, H + 20 + Math.random() * 120]; return { o, x: cx + 16 * Math.sin(a) ** 3 / 17 * R * k, y: cy - (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17 * R * k, d: Math.random() * .45, r: 1.1 + Math.random() * 1.7, f: Math.random() * 6 }; });
  await new Promise(fin => (function anima() {
    if (!sigo()) return fin(); const t = (performance.now() - t0) / 1000, sale = suave((t - dura) / .7); if (t > dura) $("vision").classList.add("sale"); if (t > dura + .75) return fin(); requestAnimationFrame(anima);
    g.clearRect(0, 0, W, H); g.globalCompositeOperation = "lighter"; const late = 1 + .045 * Math.max(0, Math.sin(t * 5.2)) * suave((t - 1.6) / .6);
    for (const q of Q) { const u = suave((t - q.d) / 1.3), v = Math.sin(u * Math.PI) * 38, x = q.o[0] + (cx + (q.x - cx) * late - q.o[0]) * u + Math.sin(q.f + t * 3) * v, y = q.o[1] + (cy + (q.y - cy) * late - q.o[1]) * u + Math.cos(q.f + t * 2.4) * v, z = 1 + sale * 5, X = cx + (x - cx) * z, Y = cy + (y - cy) * z, b = (.65 + .35 * Math.sin(t * 6 + q.f * 5)) * (1 - sale);
      g.fillStyle = `rgba(255,190,80,${b * .22})`; g.beginPath(); g.arc(X, Y, q.r * 3.4, 0, 7); g.fill(); g.fillStyle = `rgba(255,236,190,${b})`; g.beginPath(); g.arc(X, Y, q.r, 0, 7); g.fill(); }
    g.globalCompositeOperation = "source-over";
  })());
  return sigo();
}
