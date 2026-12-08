// Aba "Comparar": os terrenos marcados com ☆ lado a lado (retrato dos números na hora da marcação).
(function () {
  "use strict";

  window.RaioX.registrarAba("comparar", "Comparar", (ctx) => {
    const $ = ctx.$;
    const el = window.RaioX.el;
    const fmt = window.RaioX.fmt;
    const corpo = $("cp-corpo");

    const LINHAS = [
      ["Área do terreno (m²)", (r) => r.area_m2, (v) => fmt.inteiro.format(v), 1],
      ["Área computável (m²)", (r) => r.area_computavel_m2, (v) => fmt.inteiro.format(v), 1],
      ["VGV potencial", (r) => r.vgv, (v) => fmt.moeda.format(v), 1],
      ["CA", (r) => r.ca, (v) => fmt.ca.format(v), 1],
      ["Estação mais próxima (m)", (r) => r.dist_estacao_m, (v) => fmt.inteiro.format(v), -1]
    ];

    function desenhar() {
      const lista = window.RaioX.comparar.lista();
      corpo.replaceChildren();
      if (lista.length < 1) {
        corpo.appendChild(el("div", "vazio-grande", "Marque ☆ <b>Comparar</b> no detalhe de um candidato (aba Mapa ou Candidatos) para ele aparecer aqui."));
        corpo.firstChild.innerHTML = "<b>Nada para comparar ainda.</b><br>Marque <b>☆</b> numa linha dos Candidatos (ou no detalhe de um terreno) para ele aparecer aqui.";
        const ir = el("button", "bt-pilula pri", "Ir aos Candidatos");
        ir.type = "button";
        ir.addEventListener("click", () => window.RaioX.ativarAba("prospectar", "candidatos"));
        corpo.firstChild.appendChild(el("div", "vazio-acoes")).appendChild(ir);
        return;
      }
      for (const r of lista) {
        const card = el("div", "cp-card");
        card.appendChild(el("h3", null, r.endereco));
        card.appendChild(el("div", "nota", "SQL " + r.sql + (r.zona ? " · " + r.zona : "") + (lista.length > 1 && r.tipo !== "lote" ? " · " + r.tipo : "")));
        for (const [rotulo, pega, formata, sentido] of LINHAS) {
          const vals = lista.map(pega).filter((v) => v != null);
          const melhor = vals.length > 1 ? (sentido > 0 ? Math.max(...vals) : Math.min(...vals)) : null;
          const v = pega(r);
          const linha = el("div", "cp-linha");
          linha.appendChild(el("span", "nota", rotulo));
          linha.appendChild(el("span", v != null && v === melhor ? "melhor" : null, v == null ? "—" : formata(v)));
          card.appendChild(linha);
        }
        const acoes = el("div");
        acoes.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;margin-top:6px";
        const ficha = el("button", "bt-pilula pri", "Escolher este terreno");
        ficha.type = "button";
        ficha.addEventListener("click", ctx.proteger(async () => { await window.RaioX.foco.definir(r.ids, "comparar"); window.RaioX.ativarAba("lote"); }));
        const tirar = el("button", "bt-pilula", "Tirar");
        tirar.type = "button";
        tirar.addEventListener("click", ctx.proteger(() => window.RaioX.comparar.remover(r.chave)));
        acoes.append(ficha, tirar);
        card.appendChild(acoes);
        corpo.appendChild(card);
      }
    }

    desenhar();
    return { aoAtivar: desenhar, aoMudarLista: desenhar };
  });
})();
