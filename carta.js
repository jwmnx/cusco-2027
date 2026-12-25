// La carta: el sobre se abre y una luz la escribe renglón por renglón.
const $ = id => document.getElementById(id);
const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
const espera = ms => new Promise(r => setTimeout(r, quieto ? 0 : ms));
const carta = $("carta"), hoja = $("hoja"), sobre = $("sobre");

const CLAVES = ["qué es ese “algo”", "te cuide a ti", "el 31, te recojo", "Machu Picchu", "juntos el 2027"];
const T = { titulo: .5, tituloDura: 1.4, tras: .5, fila: .4, filaAncha: .62, entreFilas: .2, parrafo: .5, fotos: 2.7, firma: 1.7, maximo: 44 };
const CURVA = "cubic-bezier(.4, 0, .5, 1)";

/* ---------- sobre ---------- */
export function abrirCarta(foto) {
  if (foto) { $("fondoCarta").style.backgroundImage = `url(${foto})`; $("estampilla").src = foto; } else $("estampilla").src = "salineras.jpg";
  carta.hidden = false; carta.scrollTop = 0;
}
export function cerrarCarta() { if (!hoja.hidden) terminar(); carta.hidden = true; }
let abierto = false;
sobre.addEventListener("click", async () => {
  if (abierto) return; abierto = true;
  $("tocaSobre").style.visibility = "hidden";
  if (!quieto) {
    // Si el celular va cargado, el fin de la animación puede tardar o no llegar: el reloj garantiza que la carta abra.
    const mueve = (el, a, b, ms, curva = "ease", extra = {}) => Promise.race([el.animate([a, b], { duration: ms, easing: curva, fill: "forwards", ...extra }).finished, new Promise(r => setTimeout(r, ms + (extra.delay ?? 0) + 120))]);
    const q = s => sobre.querySelector(s);
    sobre.style.animation = "none";
    await mueve(sobre, { transform: "rotateY(0)" }, { transform: "rotateY(90deg) scale(1.03)" }, 380, "ease-in");
    sobre.classList.add("vuelta");
    await mueve(sobre, { transform: "rotateY(-90deg) scale(1.03)" }, { transform: "rotateY(0)" }, 460, "ease-out");
    await espera(260);
    await mueve(q(".lacre"), { transform: "translate(-50%,-50%)", opacity: 1 }, { transform: "translate(-50%,-20%) scale(1.25) rotate(16deg)", opacity: 0 }, 420, "ease-in");
    const solapa = q(".solapa");
    await mueve(solapa, { transform: "perspective(900px) rotateX(0)" }, { transform: "perspective(900px) rotateX(90deg)" }, 300, "ease-in");
    solapa.style.background = "#0d6d66"; solapa.style.zIndex = "-1";
    await mueve(solapa, { transform: "perspective(900px) rotateX(90deg)" }, { transform: "perspective(900px) rotateX(180deg)" }, 300, "ease-out");
    mueve(sobre, { transform: "none" }, { transform: "translateY(16vh)" }, 850, "ease-in-out");
    await mueve(q(".papelito"), { transform: "none" }, { transform: "translateY(-66%)" }, 850, "cubic-bezier(.3,.7,.3,1)");
    mueve($("mesa"), { opacity: 1 }, { opacity: 0 }, 420);
    await espera(200);
  }
  hoja.hidden = false;
  if (carta.hidden) { $("mesa").hidden = true; return; } // la cerraron mientras se abría el sobre
  hoja.classList.add("entra"); escribir();
  await espera(300); $("mesa").hidden = true;
  $("titulo").tabIndex = -1; $("titulo").focus({ preventScroll: true });
});

/* ---------- escritura ---------- */
function envolver(el, clase) { const s = document.createElement("span"); s.className = clase; s.append(...el.childNodes); el.append(s); return s; }
const titulo = envolver($("titulo"), "tinta");
const pFirma = hoja.querySelector(".firma"), caja = envolver(pFirma, "firma-caja");
const [nombre, oso] = caja.textContent.split(/ (?=\S+$)/);
caja.innerHTML = `<span class="tinta"></span> <span class="oso"></span><svg class="rubrica" viewBox="0 0 240 22" aria-hidden="true"><path pathLength="1" d="M4 15C46 4 86 21 128 12S204 3 236 9"/></svg>`;
caja.firstChild.textContent = nombre; caja.querySelector(".oso").textContent = oso;

const limpia = t => t.toLocaleLowerCase("es").replace(/[^\p{L}\p{N}]/gu, "");
const parrafos = [...hoja.querySelectorAll("p:not(.firma)")].map(p => {
  const palabras = p.textContent.trim().split(/\s+/).map(t => { const s = document.createElement("span"); s.className = "palabra"; s.textContent = t; return s; });
  p.replaceChildren(...palabras.flatMap((s, i) => i ? [" ", s] : [s]));
  const solo = palabras.map(s => limpia(s.textContent));
  for (const c of CLAVES) { const k = c.split(" ").map(limpia); solo.forEach((_, i) => { if (k.every((x, j) => solo[i + j] === x)) k.forEach((_, j) => palabras[i + j].classList.add("clave")); }); }
  return { p, palabras };
});

function lugar(el) { let x = 0, y = 0, w = el.offsetWidth, h = el.offsetHeight; for (let n = el; n && n !== hoja; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } return { x, y, w, h }; }
let relojes = [], pluma = null, sigue = false;

function escribir() {
  if (quieto) return;
  const pasos = [], ancho = parrafos[0].p.clientWidth; let t = T.titulo;
  const tinta = (el, dura, tam) => { const b = lugar(el); pasos.push({ el, x0: b.x - b.w * .15, x1: b.x + b.w * 1.15, y: b.y + b.h / 2, abajo: b.y + b.h, en: t, dura, tam, curva: CURVA }); t += dura; };
  tinta(titulo, T.tituloDura, 1.4); t += T.tras;
  for (const hijo of hoja.children) {
    const par = parrafos.find(q => q.p === hijo);
    if (par) {
      const filas = [];
      for (const w of par.palabras) { const b = lugar(w); let f = filas.at(-1); if (!f || Math.abs(b.y - f.y) > b.h / 2) filas.push(f = { y: b.y, h: b.h, x0: b.x, x1: 0, ws: [] }); f.x1 = b.x + b.w; f.ws.push([w, b.x + b.w / 2]); }
      for (const f of filas) { const dura = T.fila + T.filaAncha * (f.x1 - f.x0) / ancho; pasos.push({ ...f, y: f.y + f.h * .56, abajo: f.y + f.h, en: t, dura, tam: 1, curva: "linear" }); t += dura + T.entreFilas; }
      t += T.parrafo;
    } else if (hijo.matches(".recuerdos")) { const b = lugar(hijo); pasos.push({ fotos: hijo, y: b.y, abajo: b.y + b.h + 20, en: t }); t += T.fotos; }
    else if (hijo === pFirma) { t += .2; tinta(caja.firstChild, T.firma, .95); }
  }
  const ritmo = Math.min(1, T.maximo / t), s = v => `${(v * ritmo).toFixed(3)}s`, fin = t * ritmo;
  for (const p of pasos) {
    if (p.ws) for (const [w, c] of p.ws) w.style.setProperty("--en", s(Math.max(0, p.en + (c - p.x0) / Math.max(1, p.x1 - p.x0) * p.dura - .08)));
    else if (p.el) { p.el.style.setProperty("--en", s(p.en)); p.el.style.setProperty("--dura", s(p.dura)); }
    else { const [a, b] = p.fotos.children; a.style.setProperty("--en", s(p.en)); b.style.setProperty("--en", s(p.en + .7)); b.querySelectorAll("path").forEach((l, i) => { l.style.setProperty("--en", s(p.en + 1.2 + i * .32)); l.style.setProperty("--dura", "1.1s"); }); }
  }
  const rub = caja.querySelector("path"); rub.style.setProperty("--en", s(t - .3)); rub.style.setProperty("--dura", ".9s");
  caja.querySelector(".oso").style.setProperty("--en", s(t + .2)); hoja.querySelector(".respuestas").style.setProperty("--en", s(t + .7));

  const capa = document.createElement("div"); capa.className = "luz"; capa.setAttribute("aria-hidden", "true"); capa.innerHTML = '<div class="pluma"><i></i><i></i><i></i></div>'; hoja.append(capa);
  const cuadros = []; let ultimo = 0;
  const pon = (en, x, y, tam, opacity, easing = "linear") => { ultimo = Math.min(1, Math.max(ultimo, en / t)); cuadros.push({ offset: ultimo, opacity, easing, transform: `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${tam})` }); };
  const trazos = pasos.filter(p => !p.fotos); pon(0, trazos[0].x0, trazos[0].y, 1, 0);
  trazos.forEach((p, i) => { const sal = Math.min(.2, ((trazos[i + 1]?.en ?? t) - p.en - p.dura) * .5); pon(p.en - .09, p.x0 - 12, p.y, p.tam * .7, 0, "ease-out"); pon(p.en, p.x0, p.y, p.tam, 1, p.curva); pon(p.en + p.dura, p.x1, p.y, p.tam, 1, "ease-in"); pon(p.en + p.dura + sal, p.x1 + 16, p.y, p.tam * .5, 0); });
  pon(t, trazos.at(-1).x1, trazos.at(-1).y, .5, 0);
  hoja.classList.add("escribiendo");
  pluma = capa.firstChild.animate(cuadros, { duration: fin * 1000, fill: "forwards" });

  sigue = true; const luego = (seg, f) => relojes.push(setTimeout(f, seg * 1000));
  const seguir = abajo => { if (!sigue) return; const alto = carta.clientHeight, base = hoja.offsetTop + abajo; if (base > carta.scrollTop + alto * .7) carta.scrollTo({ top: base - alto * .56, behavior: "smooth" }); };
  for (const p of pasos) luego(p.en * ritmo, () => seguir(p.abajo + (p.fotos ? 60 : 0)));
  luego(fin + .7, () => seguir(hoja.offsetHeight + 60)); luego(fin + 4, terminar);
  luego(2.5, () => { if (hoja.classList.contains("escribiendo")) $("completa").hidden = false; });
}
function terminar() {
  relojes.forEach(clearTimeout); relojes = []; pluma?.cancel(); sigue = false;
  hoja.classList.remove("escribiendo", "entra"); hoja.querySelector(".luz")?.remove(); $("completa").hidden = true;
}
$("completa").addEventListener("click", terminar);
for (const ev of ["wheel", "touchmove"]) carta.addEventListener(ev, () => { sigue = false; }, { passive: true });
let anchoAntes = innerWidth; addEventListener("resize", () => { if (innerWidth !== anchoAntes) { anchoAntes = innerWidth; if (!hoja.hidden) terminar(); } });

/* ---------- cuerdas: una melodía corta y propia, sintetizada ---------- */
export function musica(ctx) {
  const sal = ctx.createGain(); sal.gain.value = 0; const eco = ctx.createDelay(1), re = ctx.createGain(), tono = ctx.createBiquadFilter();
  eco.delayTime.value = .37; re.gain.value = .32; tono.type = "lowpass"; tono.frequency.value = 3400; sal.connect(tono).connect(ctx.destination); sal.connect(eco).connect(re).connect(tono); re.connect(eco);
  const notas = new Map(); const cuerda = m => { // Karplus-Strong
    if (notas.has(m)) return notas.get(m); const f = 440 * 2 ** ((m - 69) / 12), n = Math.round(ctx.sampleRate / f), b = ctx.createBuffer(1, ctx.sampleRate * 2.4, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = i < n ? (Math.random() * 2 - 1) * .55 : (d[i - n] + d[i - n + 1]) * .4985; notas.set(m, b); return b; };
  const ACORDES = [[57, 64, 69, 72, 76], [53, 60, 69, 72, 77], [48, 60, 67, 72, 76], [55, 62, 67, 71, 74]], CANTO = [81, 0, 79, 76, 0, 77, 76, 72, 79, 0, 76, 72, 74, 0, 71, 74];
  const golpes = ctx.createGain(); golpes.gain.value = 0; golpes.connect(ctx.destination);
  const bombo = (t, v) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(105, t); o.frequency.exponentialRampToValueAtTime(46, t + .16); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + .34); o.connect(g).connect(golpes); o.start(t); o.stop(t + .36); };
  const soplo = ctx.createBuffer(1, ctx.sampleRate * .09, ctx.sampleRate), sd = soplo.getChannelData(0); for (let i = 0; i < sd.length; i++) sd[i] = (Math.random() * 2 - 1) * (1 - i / sd.length) ** 3;
  const chaj = (t, v) => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = soplo; f.type = "highpass"; f.frequency.value = 4200; g.gain.value = v; s.connect(f).connect(g).connect(golpes); s.start(t); };
  let paso = 0, prox = 0, id = null; const toca = (m, t, v) => { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = cuerda(m); g.gain.value = v; s.connect(g).connect(sal); s.start(t); };
  const reloj = () => { while (prox < ctx.currentTime + .5) { const a = ACORDES[(paso >> 3) % 4], k = paso % 8; toca(a[[0, 2, 3, 4, 1, 3, 4, 2][k]], prox, k ? .3 : .5); if (k === 0 || k === 3 || k === 4 || k === 6) bombo(prox, k % 4 ? .5 : .95); chaj(prox, k % 2 ? .16 : .07); if (k % 2 === 0 && paso >= 16) { const c = CANTO[(paso >> 1) % 16]; if (c) toca(c, prox + .01, .42); } prox += .315; paso++; } };
  return (activa, banda = false) => { sal.gain.setTargetAtTime(activa ? (banda ? .42 : .3) : 0, ctx.currentTime, .5); golpes.gain.setTargetAtTime(activa && banda ? .5 : 0, ctx.currentTime, .4); if (activa && !id) { prox = ctx.currentTime + .1; id = setInterval(reloj, 120); } };
}
