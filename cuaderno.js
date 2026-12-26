// El cuaderno: cada celda se escribe, se ejecuta y deja ver la siguiente.
const $ = id => document.getElementById(id);
const espera = ms => new Promise(r => setTimeout(r, ms));

const Y = v => 226 - v * 1.78, puntos = [[56, 44], [106, 52], [130, 79], [152, 61], [173, 98], [206, 91], [240, 82], [288, 86], [336, 95]];
const GRAFICO = `<svg class="grafico" viewBox="0 0 364 272" role="img" aria-label="Gráfico del cansancio de Jeamy de agosto a diciembre: sube hasta casi cien el primero de octubre, el día sin almorzar y con abejas, y cae el 31 de diciembre en Cusco.">
<text x="198" y="18" text-anchor="middle" font-size="14">Cansancio de Jeamy, 2026</text>
<g stroke="#ddd">${[0, 25, 50, 75, 100].map(v => `<path d="M46 ${Y(v)}H354"/>`).join("")}</g>
<rect x="46" y="32" width="308" height="203" fill="none" stroke="#000"/>
${[0, 25, 50, 75, 100].map(v => `<path d="M42 ${Y(v)}h4" stroke="#000"/><text x="39" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join("")}
${["ago", "sep", "oct", "nov", "dic"].map((m, i) => `<path d="M${56 + i * 58} 235v4" stroke="#000"/><text x="${56 + i * 58}" y="252" text-anchor="middle">${m}</text>`).join("")}
<path class="linea" pathLength="1" d="M${puntos.map(([x, v]) => `${x} ${Y(v)}`).join("L")}"/>
<path class="linea caida" pathLength="1" d="M336 ${Y(95)}L346 ${Y(7)}"/>
<g class="nota" style="animation-delay:1.3s"><path d="M172 126L173 60" stroke="#000" fill="none"/><text x="172" y="139" text-anchor="middle" stroke="#fff" stroke-width="5" paint-order="stroke">sin almorzar<tspan x="172" dy="15">+ abejas</tspan></text></g>
<g class="nota" style="animation-delay:1.7s"><path d="M222 104L208 72" stroke="#000" fill="none"/><text x="196" y="117" stroke="#fff" stroke-width="5" paint-order="stroke">la supervisión</text></g>
<g class="nota" style="animation-delay:3.2s"><path d="M302 193L338 210" stroke="#2ca02c" fill="none"/><text x="298" y="186" text-anchor="end" fill="#2ca02c" font-weight="700" font-size="13" stroke="#fff" stroke-width="5" paint-order="stroke">31 dic, Cusco</text></g>
</svg>`;

const CELDAS = [
  { codigo: `<span class="k">from</span> recuerdos <span class="k">import</span> jeamy

jeamy.buscar(<span class="s">"eso que siempre me hace volver"</span>)`,
    async corre(s) {
      const l = document.createElement("span"); s.append(l);
      for (let i = 0; i <= 20; i++) { const n = Math.floor(i / 2); l.textContent = `${String(i * 5).padStart(3)}%|${"█".repeat(n)}${i % 2 ? "▌" : ""}${" ".repeat(10 - n - i % 2)}| ${Math.floor(i / 5)}/4 años`; await espera(i > 14 ? 130 : 75); }
      await espera(350); s.insertAdjacentHTML("beforeend", `\n\nEncontrado: <b>1 "algo"</b>`); await espera(700); s.insertAdjacentHTML("beforeend", "\nNo se pudo clasificar. Lleva 4 años igual."); return "3 s";
    } },
  { codigo: `<span class="k">import</span> matplotlib.pyplot <span class="k">as</span> plt

plt.plot(meses, cansancio(jeamy))
plt.title(<span class="s">"Cansancio de Jeamy, 2026"</span>)
plt.show()`,
    async corre(s) { await espera(500); s.innerHTML = GRAFICO; await espera(3900); s.insertAdjacentHTML("beforeend", "Recomendación: irse unos días."); return "1 s"; } },
  { codigo: `<span class="c"># Entonces, hagámosle caso</span>
<span class="k">def</span> <span class="d">anio_nuevo</span>(quien):
    trabajo.apagar()
    <span class="k">return</span> viaje(<span class="s">"Cusco"</span>, dia=<span class="n">31</span>)

anio_nuevo(jeamy)`, viaje: true }
];

export function cuaderno({ alTocar, viajar }) {
  const caja = $("celdas"); let ocupado = false, seguido = false, escribe = false, actual = null;

  // Baja lo justo para que se vea el final de la celda, sin perder lo anterior.
  const asomar = el => { const top = el.offsetTop + el.offsetHeight - caja.offsetTop + 28 - caja.clientHeight; if (top > caja.scrollTop) caja.scrollTo({ top, behavior: "smooth" }); };

  async function mostrar(i) {
    const d = CELDAS[i], el = document.createElement("article"); el.className = "celda codigo";
    el.innerHTML = `<div class="entrada"><button class="correr" type="button" aria-label="Ejecutar celda ${i + 1}"><i></i></button><span class="numero" aria-hidden="true">[${i + 1}]</span><pre>${d.codigo}</pre></div>`;
    caja.append(el); const pre = el.querySelector("pre"), boton = el.querySelector(".correr"); boton.addEventListener("click", () => correr(i, el));
    asomar(el); escribe = true;
    {
      // Las letras se destapan en su sitio: el renglón no salta mientras se escribe.
      const letras = [], nodos = [], w = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT); while (w.nextNode()) nodos.push(w.currentNode);
      for (const n of nodos) { const p = n.data.match(/\n|[^\n]{1,3}/g).map(t => { const s = document.createElement("span"); s.textContent = t; s.style.visibility = "hidden"; return s; }); n.replaceWith(...p); letras.push(...p); }
      const cursor = document.createElement("i"); cursor.className = "cursor";
      for (const l of letras) { if (ocupado) break; l.style.visibility = ""; l.after(cursor); await espera(l.textContent === "\n" ? 70 : 38); }
      if (!ocupado) pre.innerHTML = d.codigo; else letras.forEach(l => { l.style.visibility = ""; }); cursor.remove();
    }
    escribe = false;
    if (!ocupado && !el.classList.contains("hecha")) el.classList.add("toca");
    actual = { i, el }; if (seguido && !ocupado) correr(i, el);
  }

  async function correr(i, el) {
    if (ocupado) return; ocupado = true; alTocar(); const d = CELDAS[i], repite = el.classList.contains("hecha");
    el.classList.remove("toca", "hecha"); el.classList.add("corre"); el.querySelector(".salida")?.remove(); $("estado").textContent = "Ejecutando";
    if (d.viaje) {
      $("todo").disabled = true; const s = document.createElement("div"); s.className = "salida"; s.innerHTML = '<span class="tiempo"></span><div role="status"></div>'; el.append(s);
      await viajar(t => { s.lastChild.textContent += (s.lastChild.textContent ? "\n" : "") + t + "…"; asomar(el); }); return;
    }
    const sal = document.createElement("div"); sal.className = "salida"; sal.innerHTML = '<span class="tiempo"></span><div></div>'; el.append(sal);
    const mira = new ResizeObserver(() => asomar(el)); mira.observe(sal); const t = await d.corre(sal.lastChild); mira.disconnect(); sal.firstChild.textContent = "✓ " + t;
    el.classList.remove("corre"); el.classList.add("hecha"); $("estado").textContent = "Conectado"; ocupado = false;
    if (!repite) { escribe = true; await espera(500); if (!ocupado) mostrar(i + 1); else (function reintenta() { ocupado ? setTimeout(reintenta, 300) : mostrar(i + 1); })(); }
  }

  $("todo").addEventListener("click", () => { alTocar(); seguido = true; $("todo").disabled = true; if (actual && !ocupado && !actual.el.classList.contains("hecha")) correr(actual.i, actual.el); });
  addEventListener("keydown", e => { if (e.key === "Enter" && (e.shiftKey || e.ctrlKey) && !$("editor").hidden && actual && !actual.el.classList.contains("hecha")) { e.preventDefault(); correr(actual.i, actual.el); } });
  espera(250).then(() => mostrar(0));
  return () => !ocupado && !escribe && !!actual; // en calma: espera a que ella toque
}
