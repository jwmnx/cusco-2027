// Visión artificial en el propio celular: busca una sonrisa. Ningún cuadro de la cámara se guarda ni sale del equipo.
const LIB = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21";
const MODELO = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const $ = id => document.getElementById(id), espera = ms => new Promise(r => setTimeout(r, ms));
const suave = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

/* ---------- modelo ---------- */
let listo = null, bajado = 0;
export function preparar() {
  return listo ??= (async () => {
    const [m, r] = await Promise.all([import(`${LIB}/vision_bundle.mjs`), fetch(MODELO)]); if (!r.ok) throw new Error("modelo " + r.status);
    const total = +r.headers.get("content-length") || 3758596, partes = []; let n = 0;
    for (const lector = r.body.getReader(); ;) { const { done, value } = await lector.read(); if (done) break; partes.push(value); n += value.length; bajado = Math.min(.99, n / total); }
    const datos = new Uint8Array(n); let k = 0; for (const p of partes) { datos.set(p, k); k += p.length; }
    const red = await m.FaceLandmarker.createFromOptions(await m.FilesetResolver.forVisionTasks(`${LIB}/wasm`), { baseOptions: { modelAssetBuffer: datos, delegate: "CPU" }, runningMode: "VIDEO", numFaces: 1, outputFaceBlendshapes: true });
    bajado = 1; return { red, F: m.FaceLandmarker };
  })().catch(e => { listo = null; bajado = 0; throw e; });
}

/* ---------- consola ---------- */
const barra = p => { const n = Math.round(Math.min(1, p) * 12); return `|${"█".repeat(n)}${"░".repeat(12 - n)}| ${String(Math.round(Math.min(1, p) * 100)).padStart(3)}%`; };
function linea(html = "") { const p = document.createElement("p"); p.innerHTML = html; $("consola").append(p); while ($("consola").children.length > 6) $("consola").firstChild.remove(); return p; }
async function teclea(texto, clase = "") { const p = linea(); p.className = clase; for (const l of texto.match(/.{1,2}/gu)) { if (!vivo) return p; p.textContent += l; await espera(26); } return p; }

/* ---------- búsqueda ---------- */
let vivo = null, camara = null;
function apagar() { camara?.getTracks().forEach(t => t.stop()); camara = null; $("ojo").srcObject = null; }
export function cerrar() { vivo = null; apagar(); $("vision").hidden = true; }

// Resuelve true cuando lo encontró y false si se cerró antes.
export async function buscar() {
  apagar(); const yo = vivo = {}, sigo = () => vivo === yo, video = $("ojo"), tela = $("malla"), g = tela.getContext("2d");
  $("consola").replaceChildren(); $("hallado").hidden = true; $("vision").className = ""; $("vision").hidden = false; g.clearRect(0, 0, tela.width, tela.height);
  let W = 0, H = 0; const medir = () => { const d = Math.min(devicePixelRatio, 2); W = innerWidth; H = innerHeight; tela.width = W * d; tela.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); }; medir(); addEventListener("resize", medir);
  try {
    linea('<b>&gt;&gt;&gt;</b> jeamy.buscar(<i>"ese algo"</i>, con=camara)');
    let red, F, puntos = null;
    try {
      const pide = navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } } });
      pide.then(c => { if (sigo()) camara = c; else c.getTracks().forEach(t => t.stop()); }, () => {});
      const carga = preparar(); carga.catch(() => {}); await pide; if (!sigo()) return false;
      video.srcObject = camara; await video.play(); $("vision").classList.add("ve");
      if (bajado < 1) { const p = linea(), r = setInterval(() => { p.textContent = `modelo de visión ${barra(bajado)}`; }, 120); try { await Promise.race([carga, espera(60000).then(() => { throw new Error("tardó demasiado"); })]); p.textContent = `modelo de visión ${barra(1)}`; } finally { clearInterval(r); } }
      ({ red, F } = await carga);
    } catch (e) { // sin cámara o sin señal: la respuesta se sabe igual
      if (!sigo()) return false; console.warn("Sin cámara:", e); apagar(); $("vision").classList.remove("ve");
      await teclea(e.name === "NotAllowedError" ? "PermissionError: la cámara quedó cerrada." : "No pude usar la cámara.", "falla"); await espera(900); await teclea("No importa. Esta me la sé de memoria."); await espera(1300);
      return sigo() && await celebrar(null);
    }
    if (!sigo()) return false;

    const ZONAS = { ojos: [...F.FACE_LANDMARKS_LEFT_EYE, ...F.FACE_LANDMARKS_RIGHT_EYE, ...F.FACE_LANDMARKS_LEFT_EYEBROW, ...F.FACE_LANDMARKS_RIGHT_EYEBROW], mirada: [...F.FACE_LANDMARKS_LEFT_IRIS, ...F.FACE_LANDMARKS_RIGHT_IRIS], boca: F.FACE_LANDMARKS_LIPS }, MALLA = F.FACE_LANDMARKS_TESSELATION;
    let zona = null, sonrisa = 0, desde = 0, visto = 0, ultimo = -1, cuadro = 0, marca = null;
    const trazos = (l, p, corte = Infinity) => { g.beginPath(); for (const { start: a, end: b } of l) if (p[a][1] < corte && p[b][1] < corte) { g.moveTo(p[a][0], p[a][1]); g.lineTo(p[b][0], p[b][1]); } g.stroke(); };
    function mira() {
      if (!sigo() || !camara) return; cuadro = requestAnimationFrame(mira);
      const ahora = performance.now();
      if (video.readyState >= 2 && video.currentTime !== ultimo) {
        ultimo = video.currentTime; const r = red.detectForVideo(video, ahora), l = r.faceLandmarks[0];
        if (l) {
          const vw = video.videoWidth, vh = video.videoHeight, A = video.clientHeight, e = Math.max(W / vw, A / vh), nuevo = l.map(q => [W / 2 - (q.x - .5) * vw * e, A / 2 + (q.y - .5) * vh * e]);
          puntos = puntos && visto > ahora - 300 ? nuevo.map((q, i) => [q[0] * .65 + puntos[i][0] * .35, q[1] * .65 + puntos[i][1] * .35]) : nuevo; if (visto < ahora - 1500) desde = ahora; visto = ahora;
          let s = 0; for (const c of r.faceBlendshapes[0]?.categories ?? []) if (c.categoryName === "mouthSmileLeft" || c.categoryName === "mouthSmileRight") s += c.score / 2; sonrisa += (s - sonrisa) * .4;
        }
      }
      g.clearRect(0, 0, W, H); if (!puntos || visto < ahora - 500) return;
      const p = puntos; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      // la malla se destapa con una línea que baja
      const f = suave((ahora - desde) / 1500), corte = y0 + (y1 - y0) * f + 1; g.lineWidth = .8; g.strokeStyle = "rgba(255,217,120,.36)"; trazos(MALLA, p, corte);
      g.fillStyle = "rgba(255,240,200,.85)"; for (let i = 0; i < p.length; i += 3) if (p[i][1] < corte) g.fillRect(p[i][0] - .9, p[i][1] - .9, 1.8, 1.8);
      if (f < 1) { const h = g.createLinearGradient(0, corte - 34, 0, corte); h.addColorStop(0, "rgba(25,216,207,0)"); h.addColorStop(1, "rgba(25,216,207,.55)"); g.fillStyle = h; g.fillRect(x0 - 14, corte - 34, x1 - x0 + 28, 34); }
      if (zona) { g.save(); g.lineWidth = 2.4; g.strokeStyle = "#ffd76e"; g.shadowColor = "#ffb83a"; g.shadowBlur = 12; g.globalAlpha = .7 + .3 * Math.sin(ahora / 160); trazos(ZONAS[zona], p); g.restore(); }
      const m = 16; marca = marca ? marca.map((v, i) => v + ([x0 - m, y0 - m * 1.6, x1 + m, y1 + m][i] - v) * .3) : [x0 - m, y0 - m * 1.6, x1 + m, y1 + m]; const [a, b, c, d] = marca;
      g.lineWidth = 2; g.strokeStyle = "#19d8cf"; g.strokeRect(a, b, c - a, d - b); g.font = "600 14px 'Overpass Mono', monospace"; const tx = "jeamy", an = g.measureText(tx).width + 14; const ax = Math.max(4, a - 1), by = Math.max(24, b); g.fillStyle = "#19d8cf"; g.fillRect(ax, by - 22, an, 22); g.fillStyle = "#04211f"; g.fillText(tx, ax + 7, by - 6);
    }
    mira();
    const veCara = () => visto > performance.now() - 700, cara = async () => { let t = performance.now(), aviso = null; while (sigo() && !veCara()) { if (!aviso && performance.now() - t > 3500) aviso = linea("No te encuentro. Acércate un poco y busca luz."); await espera(120); } aviso?.remove(); return sigo(); };
    if (!await cara()) return false; await espera(1500);
    for (const [z, texto] of [["ojos", "ojos      lindos, pero no es solo eso"], ["mirada", "mirada    cerca, muy cerca"]]) { if (!await cara()) return false; zona = z; await teclea(texto); await espera(1100); }
    if (!await cara()) return false;
    zona = "boca"; await teclea("sonrisa   sin datos. ¿Me regalas una?"); const medidor = linea(); let t0 = performance.now(), firme = 0;
    // El mínimo baja con el tiempo: a los treinta segundos se da por sabida.
    while (sigo()) {
      const t = (performance.now() - t0) / 1000, minimo = t < 9 ? .5 : t < 18 ? .32 : .18; medidor.textContent = `sonrisa   ${barra(veCara() ? sonrisa / minimo : 0)}`;
      firme = veCara() && sonrisa >= minimo ? firme + 1 : 0; if (firme >= 5) break; if (t > 30) { await teclea("No importa. Ya la vi otras veces."); await espera(900); break; } await espera(90);
    }
    if (!sigo()) return false; medidor.textContent = `sonrisa   ${barra(1)}`; navigator.vibrate?.([40, 60, 40, 60, 160]); await espera(420); cancelAnimationFrame(cuadro);
    return await celebrar(puntos);
  } finally { removeEventListener("resize", medir); if (sigo()) cerrar(); }

  // Los puntos del rostro se sueltan y arman un corazón.
  async function celebrar(p) {
    apagar(); $("vision").classList.add("fin"); $("vision").classList.remove("ve"); const n = 478, cx = W / 2, cy = H * .36, R = Math.min(W * .4, H * .24), t0 = performance.now();
    const Q = Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2 * 5, k = i % 5 < 3 ? 1 : .35 + Math.random() * .6, o = p?.[i] ?? [Math.random() * W, H + 20 + Math.random() * 120]; return { o, x: cx + 16 * Math.sin(a) ** 3 / 17 * R * k, y: cy - (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17 * R * k, d: Math.random() * .55, r: 1.1 + Math.random() * 1.7, f: Math.random() * 6 }; });
    $("hallado").hidden = false; let sale = 0;
    await new Promise(fin => (function anima() {
      if (!sigo()) return fin(); const t = (performance.now() - t0) / 1000; if (t > 5.4) sale = suave((t - 5.4) / .7); if (t > 6.1) return fin(); requestAnimationFrame(anima);
      g.clearRect(0, 0, W, H); g.globalCompositeOperation = "lighter"; const late = 1 + .045 * Math.max(0, Math.sin(t * 5.2)) * suave((t - 1.8) / .6);
      for (const q of Q) { const u = suave((t - q.d) / 1.5), v = Math.sin(u * Math.PI) * 38, x = q.o[0] + (cx + (q.x - cx) * late - q.o[0]) * u + Math.sin(q.f + t * 3) * v, y = q.o[1] + (cy + (q.y - cy) * late - q.o[1]) * u + Math.cos(q.f + t * 2.4) * v, z = 1 + sale * 5, X = cx + (x - cx) * z, Y = cy + (y - cy) * z, b = (.65 + .35 * Math.sin(t * 6 + q.f * 5)) * (1 - sale);
        g.fillStyle = `rgba(255,190,80,${b * .22})`; g.beginPath(); g.arc(X, Y, q.r * 3.4, 0, 7); g.fill(); g.fillStyle = `rgba(255,236,190,${b})`; g.beginPath(); g.arc(X, Y, q.r, 0, 7); g.fill(); }
      g.globalCompositeOperation = "source-over";
    })());
    return sigo();
  }
}
