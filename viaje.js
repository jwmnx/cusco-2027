import { abrirCarta, cerrarCarta, abrirSobre, estaAbierta, musica } from "./carta.js?v=14";
import { cuaderno } from "./cuaderno.js?v=14";

const WHATSAPP = "51904161523";
const $ = id => document.getElementById(id);
// Varios celulares activan "reducir animaciones" con el ahorro de batería: el viaje se ve igual, solo se calma el temblor de la cámara.
const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------------- 2. la carretera ---------------- */

const KM_REALES = 345;     // Juliaca - Cusco por la PE-3S, aproximado
const PARADAS = [
  [0, "Juliaca", "3825 m", "Sales de aquí. El trabajo se queda."],
  [150, "Pucará", "", "Nadie te pide muestras, vacunas ni informes."],
  [300, "Ayaviri", "", "Garantizo cero abejas en todo el viaje."],
  [470, "Abra La Raya", "4338 m", "Lo más alto. De aquí todo es bajada."],
  [620, "Sicuani", "", "Por aquí trabajé. Ya falta poco."],
  [775, "Urcos", "", "Mira al fondo: ya se ven las luces."]
];

let proximo = 0, corazones = 0, L = 900, EJES = [0, 0], GOLPES = [], mundo, cuerdas = null, pantalla = null;
let s = 0, vel = 0, presionado = false, llegada = false, activo = false, giro = 0, giroX = null, tPlaza = 0, lento = .02, cuadros = 0, subida = false, techo = false, previa = null, minimo = .85;

/* ---------------- sonido: motor y cohetes ---------------- */

let audio, motor, conSonido = true;
function encenderSonido() {
  if (audio) return;
  try {
    audio = new AudioContext();
    const b = audio.createBuffer(1, audio.sampleRate * 3, audio.sampleRate), d = b.getChannelData(0);
    let u = 0; for (let i = 0; i < d.length; i++) { u = (u + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = u * 3; }
    const r = audio.createBufferSource(); r.buffer = b; r.loop = true;
    const f = audio.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 190;
    motor = audio.createGain(); motor.gain.value = 0;
    r.connect(f).connect(motor).connect(audio.destination); r.start();
    motor.filtro = f; audio.ruido = b;
  } catch { audio = null; }
}
function trueno() {
  if (!audio || !conSonido) return;
  const r = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain(), t = audio.currentTime + .15;
  r.buffer = audio.ruido; f.type = "lowpass"; f.frequency.setValueAtTime(1500, t); f.frequency.exponentialRampToValueAtTime(90, t + .7);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.5, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + 1.1);
  r.connect(f).connect(g).connect(audio.destination); r.start(t, Math.random()); r.stop(t + 1.2);
}

/* ---------------- rompemuelles y baches ---------------- */

// El chofer baja la velocidad: bastante en el rompemuelles, algo en el bache que ve tarde.
const tope = s => { let v = 50; for (const [q, bache] of GOLPES) { if (s + EJES[1] > q + .9) continue; const d = Math.max(0, q - s - EJES[0] - 1.5), b = bache ? 24 : 11; v = Math.min(v, Math.sqrt(b * b + 2 * 34 * d)); } return v; };
// Vibra en Android. Safari de iPhone no ofrece vibración a las páginas; el interruptor oculto da un toque leve en los que lo admiten.
let toque = null;
function vibrar(patron) {
  if (navigator.vibrate) { navigator.vibrate(patron); return; }
  if (!matchMedia("(pointer: coarse)").matches) return;
  if (!toque) { toque = document.createElement("label"); toque.ariaHidden = "true"; toque.style.display = "none"; const i = document.createElement("input"); i.type = "checkbox"; i.setAttribute("switch", ""); toque.append(i); document.head.append(toque); }
  toque.click();
}
function golpe(bache, trasero) {
  vibrar(bache ? [110, 35, 70] : trasero ? 60 : 85);
  if (!audio || !conSonido) return;
  const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain(), r = audio.createBufferSource(), f = audio.createBiquadFilter(), h = audio.createGain(), v = bache ? .55 : .36;
  o.frequency.setValueAtTime(bache ? 105 : 82, t); o.frequency.exponentialRampToValueAtTime(34, t + .16); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + .24); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .26);
  r.buffer = audio.ruido; f.type = "bandpass"; f.frequency.value = bache ? 900 : 520; h.gain.setValueAtTime(v * .8, t + .01); h.gain.exponentialRampToValueAtTime(.001, t + (bache ? .3 : .17)); r.connect(f).connect(h).connect(audio.destination); r.start(t, Math.random()); r.stop(t + .32);
}

let parada = -1, antes = 0;
function mostrarParada(i) {
  parada = i;
  const [, nombre, msnm, frase] = PARADAS[i];
  $("letrero").innerHTML = `<strong>${nombre}${msnm ? `<em style="font-style:normal">${msnm}</em>` : ""}</strong><span>${frase}</span>`;
}

function cuadro(ahora) {
  if (!activo) return;
  requestAnimationFrame(cuadro);
  const pausa = (ahora - antes) / 1000 || 0, dt = Math.max(0, Math.min(.1, pausa)); antes = ahora;
  if (pausa < 1) lento += (dt - lento) * .06; // volver de otra pestaña no cuenta como equipo lento
  // La calidad se ajusta sola: baja si se arrastra y sube si sobra equipo. Si una subida no se sostiene, se deshace y no se insiste.
  if (++cuadros > 45 && lento > (subida ? .027 : .036)) { cuadros = 0; if (subida) { mundo.nitidez(-1); subida = false; techo = true; } else if (previa) { if (lento > previa[0] * .9) { while (mundo.info().dpr < previa[1] && mundo.nitidez(1)); minimo = previa[1]; } previa = null; } else { const r = mundo.info().dpr; mundo.aliviar(minimo); if (mundo.info().dpr < r) previa = [lento, r]; } }
  else if (cuadros > 110 && lento < .0187 && !techo) { cuadros = 0; subida = mundo.nitidez(1); techo = !subida; }
  else if (cuadros > 200) { subida = false; previa = null; }

  const meta = L - 6, quiere = presionado && !llegada ? 50 : 0;
  vel += (Math.min(quiere, Math.max(5, (meta - s) * 1.2)) - vel) * Math.min(1, dt * (quiere ? 1.5 : 2.4));
  const alto = tope(s), frena = !llegada && vel > alto + .3 ? 1 : 0; if (vel > alto) vel = Math.max(alto, vel - 62 * dt);
  const previo = s; s = Math.min(meta, s + vel * dt);
  if (!llegada) for (const [q, bache] of GOLPES) for (const e of EJES) if (previo + e < q && s + e >= q) golpe(bache, e < 0);
  if (previo < 60 && s >= 60) adelanta();
  if (!llegada && s > meta - 1.5) llegar();
  if (llegada) { tPlaza += dt; if (tPlaza > proximo) { proximo = tPlaza + .45 + Math.random() * .95; mundo.lanzar(trueno, null, corazones > 0); corazones--; } }
  mundo.cuadro(dt, { s, vel, llegada, tPlaza, giro, frena });

  if (motor) { motor.gain.setTargetAtTime(conSonido && !llegada ? .16 + vel * .006 : 0, audio.currentTime, .15); motor.filtro.frequency.setTargetAtTime(130 + vel * 5, audio.currentTime, .2); }
  if (!llegada) {
    let i = 0; while (i + 1 < PARADAS.length && s >= PARADAS[i + 1][0] - 12) i++;
    if (i !== parada) mostrarParada(i);
    $("km").textContent = `${Math.round((1 - s / meta) * KM_REALES)} km a Cusco`;
  }
}

function llegar() {
  if (llegada) return;
  llegada = true; presionado = false; s = L - 6; proximo = 2.4;
  $("viaje").classList.remove("andando");
  for (const id of ["letrero", "instruccion", "saltar", "tramo"]) $(id).hidden = true;
  $("llegada").hidden = false; adelanta();
  if (audio) { cuerdas ??= musica(audio); cuerdas(conSonido, true); }
  for (const [ms, x] of [[0, -14], [350, 16], [900, 0]]) setTimeout(() => mundo.lanzar(trueno, x), ms);
}

const MEDIANOCHE = new Date("2027-01-01T00:00:00-05:00");
function contar() {
  const f = Math.floor((MEDIANOCHE - Date.now()) / 1000);
  const dos = n => String(n).padStart(2, "0");
  if (f <= 0) { $("cuenta").innerHTML = "Ya es <b>2027</b>"; return; }
  const dias = Math.floor(f / 86400);
  $("cuenta").innerHTML = `Llegaste al Cusco. Para el 2027 faltan <b>${dias ? dias + (dias === 1 ? " día " : " días ") : ""}${dos(Math.floor(f / 3600) % 24)}:${dos(Math.floor(f / 60) % 60)}:${dos(f % 60)}</b>`;
}
contar(); setInterval(contar, 1000);

/* ---------------- 3. final y botones ---------------- */

// Su sonrisa abre el sobre. Al final de la carta, ese "algo" resulta ser la misma llave y el cielo de Cusco lo celebra.
let vision = null, hallada = false;
const trae = async () => vision ??= await import("./vision.js?v=14"), ahorra = navigator.connection?.saveData;
const adelanta = () => { if (!ahorra && !estaAbierta()) trae().then(v => v.bajar()).catch(() => {}); }; // baja durante el viaje para que la carta no la haga esperar
$("cerrarVision").addEventListener("click", () => vision?.cerrar());
for (const id of ["sobre", "abrirSonrisa"]) $(id).addEventListener("click", async () => {
  if (estaAbierta()) return; mantenerPantalla(); let abre = true;
  try { abre = await (await trae()).sonreir(); } catch (e) { console.warn("Sin visión:", e); }
  $("avisoCamara").hidden = !vision?.yaPermitida(); if (abre && !$("carta").hidden) abrirSobre();
});
$("abrirSin").addEventListener("click", () => abrirSobre());
$("buscarAlgo").addEventListener("click", async () => {
  mantenerPantalla(); try { if (!await (await trae()).responder()) return; } catch (e) { console.warn("Sin visión:", e); }
  $("celdaAlgo").innerHTML = "Encontrado: <em>tu sonrisa</em>"; hallada = true;
  if (mundo) { corazones = 9; proximo = tPlaza + .3; mundo.anunciar("Era tu sonrisa", "búsqueda terminada", "CUSCO 2027", "ven a estrenarlo"); history.back(); }
});

function abrirFinal() {
  const foto = activo ? mundo.foto() : null;
  activo = false;
  if (motor) motor.gain.value = 0;
  if (audio) { cuerdas ??= musica(audio); cuerdas(conSonido); }
  $("viaje").hidden = true; $("musica").textContent = $("sonido").textContent;
  abrirCarta(foto); if (!ahorra && !estaAbierta()) setTimeout(() => trae().then(v => v.preparar()).catch(() => {}), 1500);
  if (hallada) $("busqueda").scrollIntoView({ block: "start" });
  $("cerrarCarta").hidden = !mundo;
  if (mundo) history.pushState({ carta: true }, "");
}

// De la carta se vuelve a la plaza con la X, con Esc o con el botón Atrás del celular.
function volverAPlaza() {
  vision?.cerrar(); if ($("carta").hidden || !mundo) return;
  cerrarCarta();
  $("viaje").hidden = false; $("verCarta").textContent = hallada ? "Responder la invitación" : "Volver a la carta"; $("verCarta").focus({ preventScroll: true });
  cuerdas?.(conSonido, true);
  if (!activo) { activo = true; antes = performance.now(); requestAnimationFrame(cuadro); }
}
addEventListener("popstate", volverAPlaza);
$("cerrarCarta").addEventListener("click", () => history.back());
addEventListener("keydown", e => { if (e.key === "Escape" && !$("carta").hidden && mundo) history.back(); });

$("otraVez").addEventListener("click", () => {
  s = vel = tPlaza = giro = 0; llegada = false; presionado = false; parada = -1; mundo.reiniciar(); cuerdas?.(false);
  for (const id of ["letrero", "instruccion", "saltar", "tramo"]) $(id).hidden = false;
  $("llegada").hidden = true;
});

for (const a of document.querySelectorAll("[data-msg]")) {
  a.href = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(a.dataset.msg)}`;
  a.target = "_blank"; a.rel = "noopener";
}

async function ejecutar(avance) {
  if (activo || !$("carta").hidden) return;
  encenderSonido();
  mantenerPantalla(); apurado = true; avance("Armando el altiplano"); await new Promise(r => setTimeout(r, 60)); // deja pintar el botón antes de calcular el mundo
  try {
    $("viaje").hidden = false;
    mundo = await armado.catch(() => { $("lienzo").replaceChildren(); return armar(); }); // si se cortó la señal, un intento más
    mundo.medir(); addEventListener("resize", mundo.medir);
    await mundo.preparar(avance);
  } catch (e) { console.warn("Sin 3D:", e); $("editor").hidden = true; abrirFinal(); return; }
  activo = true; antes = performance.now(); mostrarParada(0);
  $("editor").classList.add("fuera"); setTimeout(() => { $("editor").hidden = true; }, 750);
  requestAnimationFrame(cuadro);
}

const enCalma = cuaderno({ alTocar: encenderSonido, viajar: ejecutar });

// El 3D se descarga y se arma de fondo, solo en los ratos en que el cuaderno espera un toque.
let apurado = false, turno = 0;
async function respira() {
  if (performance.now() - turno < 30 && (apurado || enCalma())) return;
  do await new Promise(r => setTimeout(r, apurado ? 0 : 20)); while (!apurado && !enCalma());
  turno = performance.now();
}
async function armar() {
  const [m] = await Promise.all([import("./mundo.js?v=14"), Promise.race([Promise.all(["900 40px Overpass", "700 40px 'Overpass Mono'"].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 2500))]).catch(() => {})]);
  ({ L, EJES } = m); GOLPES = [...m.ROMPEMUELLES.map(q => [q, false]), ...m.BACHES.map(([q]) => [q, true])];
  await respira(); const w = await m.crearMundo($("lienzo"), PARADAS, quieto, respira); await w.precalentar(); return w;
}
const armado = armar(); armado.catch(e => console.warn("Aún sin 3D:", e));

// Que el celular no apague la pantalla a mitad del viaje o de la carta; a los cinco minutos sin tocar, se suelta.
let plazoPantalla = 0;
async function mantenerPantalla() {
  clearTimeout(plazoPantalla); plazoPantalla = setTimeout(() => { pantalla?.release(); pantalla = null; }, 3e5);
  if (pantalla && !pantalla.released || document.hidden) return;
  try { pantalla = await navigator.wakeLock?.request("screen") ?? null; } catch { pantalla = null; }
}
addEventListener("pointerdown", () => { if (activo || !$("carta").hidden) mantenerPantalla(); });
$("saltar").addEventListener("click", llegar);
$("verCarta").addEventListener("click", abrirFinal);
for (const id of ["sonido", "musica"]) $(id).addEventListener("click", () => {
  conSonido = !conSonido; cuerdas?.(conSonido, $("carta").hidden);
  for (const b of [$("sonido"), $("musica")]) { b.textContent = `Sonido: ${conSonido ? "sí" : "no"}`; b.setAttribute("aria-pressed", conSonido); }
});

const pisar = v => { if (llegada) return; presionado = v; $("viaje").classList.toggle("andando", v); };
$("lienzo").addEventListener("pointerdown", e => { giroX = e.clientX; try { e.currentTarget.setPointerCapture(e.pointerId); } catch {} pisar(true); });
$("lienzo").addEventListener("pointermove", e => { if (llegada && giroX !== null) { giro = Math.max(-.55, Math.min(.55, giro - (e.clientX - giroX) * .003)); giroX = e.clientX; } });
for (const ev of ["pointerup", "pointercancel"]) $("lienzo").addEventListener(ev, () => { giroX = null; pisar(false); });
$("viaje").addEventListener("contextmenu", e => e.preventDefault());
addEventListener("blur", () => pisar(false));
addEventListener("keydown", e => {
  if ((e.key === " " || e.key === "ArrowUp") && activo && e.target.tagName !== "BUTTON") { e.preventDefault(); pisar(true); }
});
addEventListener("keyup", e => { if (e.key === " " || e.key === "ArrowUp") pisar(false); });
document.addEventListener("visibilitychange", () => { if (audio) document.hidden ? audio.suspend() : audio.resume(); if (!document.hidden && (activo || !$("carta").hidden)) mantenerPantalla(); });

// Con ?info en la dirección se ve cómo corre en cada equipo.
if (new URLSearchParams(location.search).has("info")) {
  const p = document.createElement("p"), t0 = performance.now(); let carga = 0; p.id = "info"; p.style.cssText = "position:fixed;left:6px;bottom:6px;z-index:99;margin:0;padding:5px 8px;font:11px/1.45 monospace;color:#fff;background:#000a;white-space:pre;pointer-events:none"; document.body.append(p);
  setInterval(() => { if (!mundo) { p.textContent = "esperando el viaje"; return; } if (activo && !carga) carga = performance.now() - t0; const i = mundo.info(); p.textContent = `${Math.round(1 / lento)} cuadros/s  nitidez ${i.dpr}  nivel ${i.nivel}\ncarga medida ${i.medida}  total ${(carga / 1000).toFixed(1)} s\n${innerWidth}x${innerHeight} x${devicePixelRatio}  reducir: ${quieto ? "sí" : "no"}\n${i.gpu}`; }, 500);
}
