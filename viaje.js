import { crearMundo, L } from "./mundo.js";
import { abrirCarta, cerrarCarta, musica } from "./carta.js";
import { cuaderno } from "./cuaderno.js";

const WHATSAPP = "51904161523";
const $ = id => document.getElementById(id);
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

let mundo, cuerdas = null;
let s = 0, vel = 0, presionado = false, llegada = false, activo = false, giro = 0, giroX = null, tPlaza = 0, lento = .016, cuadros = 0;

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

let parada = -1, antes = 0;
function mostrarParada(i) {
  parada = i;
  const [, nombre, msnm, frase] = PARADAS[i];
  $("letrero").innerHTML = `<strong>${nombre}${msnm ? `<em style="font-style:normal">${msnm}</em>` : ""}</strong><span>${frase}</span>`;
}

function cuadro(ahora) {
  if (!activo) return;
  requestAnimationFrame(cuadro);
  const pausa = (ahora - antes) / 1000 || 0, dt = Math.min(.1, pausa); antes = ahora;
  if (pausa < .25) lento += (dt - lento) * .06; // un tropiezo suelto no cuenta como equipo lento
  if (++cuadros > 45 && lento > .036) { cuadros = 0; mundo.aliviar(); }

  const meta = L - 6, quiere = presionado && !llegada ? 50 : 0;
  vel += (Math.min(quiere, Math.max(5, (meta - s) * 1.2)) - vel) * Math.min(1, dt * (quiere ? 1.5 : 2.4));
  s = Math.min(meta, s + vel * dt);
  if (!llegada && s > meta - 1.5) llegar();
  if (llegada) { tPlaza += dt; if (!quieto && Math.random() < dt * 1.25) mundo.lanzar(trueno); }
  mundo.cuadro(dt, { s, vel, llegada, tPlaza, giro });

  if (motor) { motor.gain.setTargetAtTime(conSonido && !llegada ? .16 + vel * .006 : 0, audio.currentTime, .15); motor.filtro.frequency.setTargetAtTime(130 + vel * 5, audio.currentTime, .2); }
  if (!llegada) {
    let i = 0; while (i + 1 < PARADAS.length && s >= PARADAS[i + 1][0] - 12) i++;
    if (i !== parada) mostrarParada(i);
    $("km").textContent = `${Math.round((1 - s / meta) * KM_REALES)} km a Cusco`;
  }
}

function llegar() {
  if (llegada) return;
  llegada = true; presionado = false; s = L - 6;
  $("viaje").classList.remove("andando");
  for (const id of ["letrero", "instruccion", "saltar", "tramo"]) $(id).hidden = true;
  $("llegada").hidden = false;
  if (audio) { cuerdas ??= musica(audio); cuerdas(conSonido, true); }
  if (!quieto) for (const [ms, x] of [[0, -14], [350, 16], [900, 0]]) setTimeout(() => mundo.lanzar(trueno, x), ms);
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

function abrirFinal() {
  const foto = activo ? mundo.foto() : null;
  activo = false;
  if (motor) motor.gain.value = 0;
  if (audio) { cuerdas ??= musica(audio); cuerdas(conSonido); }
  $("viaje").hidden = true; $("musica").textContent = $("sonido").textContent;
  abrirCarta(foto);
  $("cerrarCarta").hidden = !mundo;
  if (mundo) history.pushState({ carta: true }, "");
}

// De la carta se vuelve a la plaza con la X, con Esc o con el botón Atrás del celular.
function volverAPlaza() {
  if ($("carta").hidden || !mundo) return;
  cerrarCarta();
  $("viaje").hidden = false; $("verCarta").textContent = "Volver a la carta"; $("verCarta").focus({ preventScroll: true });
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
  await Promise.race([Promise.all(["900 40px Overpass", "700 40px 'Overpass Mono'"].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 1500))]).catch(() => {});
  avance("Armando el altiplano"); await new Promise(r => setTimeout(r, 60)); // deja pintar el botón antes de calcular el mundo
  try {
    $("viaje").hidden = false;
    mundo = crearMundo($("lienzo"), PARADAS, quieto);
    addEventListener("resize", mundo.medir);
    await mundo.preparar(avance);
  } catch (e) { console.warn("Sin 3D:", e); $("editor").hidden = true; abrirFinal(); return; }
  activo = true; antes = performance.now(); mostrarParada(0);
  $("editor").classList.add("fuera"); setTimeout(() => { $("editor").hidden = true; }, 750);
  if (quieto) llegar();
  requestAnimationFrame(cuadro);
}

cuaderno({ alTocar: encenderSonido, viajar: ejecutar });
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
document.addEventListener("visibilitychange", () => { if (audio) document.hidden ? audio.suspend() : audio.resume(); });
