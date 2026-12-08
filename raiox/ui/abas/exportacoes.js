// Aba "Exportações": os arquivos já gerados (Excel, KMZ, CSV, resumo) na pasta de saída; abrir e abrir a pasta.
(function () {
  "use strict";

  window.RaioX.registrarAba("exportacoes", "Exportações", (ctx) => {
    const $ = ctx.$;
    const el = window.RaioX.el;
    const chamar = window.RaioX.chamar;
    const corpo = $("ex-corpo");
    const pasta = $("ex-pasta");

    async function carregar() {
      const res = await chamar("exportacoes_listar");
      corpo.replaceChildren();
      if (!res.ok) { corpo.appendChild(el("p", "msg erro", res.erro)); return; }
      pasta.textContent = "Pasta: " + res.pasta;
      const barra = el("div");
      barra.style.cssText = "display:flex;gap:8px;margin:6px 0 4px";
      const abrirPasta = el("button", "bt-pilula", "Abrir a pasta");
      abrirPasta.type = "button";
      abrirPasta.addEventListener("click", ctx.proteger(async () => { const r = await chamar("abrir_pasta_saida"); if (!r.ok) corpo.prepend(el("p", "msg erro", r.erro)); }));
      barra.appendChild(abrirPasta);
      corpo.appendChild(barra);
      if (!res.arquivos.length) {
        const v = el("div", "vazio-grande");
        v.innerHTML = "<b>Nada exportado ainda.</b><br>Os botões de Excel, KMZ, CSV e resumo (no Terreno, no Mapa e no Simulador) guardam aqui.";
        const ir = el("button", "bt-pilula pri", "Ir ao Mapa");
        ir.type = "button";
        ir.addEventListener("click", () => window.RaioX.ativarAba("prospectar", "mapa"));
        v.appendChild(el("div", "vazio-acoes")).appendChild(ir);
        v.lastChild.appendChild(abrirPasta);
        barra.remove();
        corpo.appendChild(v);
        return;
      }
      const t = el("table");
      t.innerHTML = "<thead><tr><th>Arquivo</th><th>Tipo</th><th>Quando</th><th>Tamanho</th><th></th></tr></thead>";
      const tb = el("tbody");
      for (const a of res.arquivos) {
        const tr = el("tr");
        tr.appendChild(el("td", null, a.nome));
        tr.appendChild(el("td", null, a.tipo));
        tr.appendChild(el("td", "nota", a.quando.replace("T", " ")));
        tr.appendChild(el("td", "nota", a.tamanho_kb + " KB"));
        const td = el("td");
        const b = el("button", "bt-pilula", "Abrir");
        b.type = "button";
        b.addEventListener("click", ctx.proteger(async () => { const r = await chamar("exportacoes_abrir", a.nome); if (!r.ok) corpo.prepend(el("p", "msg erro", r.erro)); }));
        td.appendChild(b);
        tr.appendChild(td);
        tb.appendChild(tr);
      }
      t.appendChild(tb);
      corpo.appendChild(t);
    }

    return { aoAtivar: carregar };
  });
})();
