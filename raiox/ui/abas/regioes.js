// Aba "Regiões": áreas salvas (desenhadas ou de KMZ). Abrir leva ao Mapa; excluir pede confirmação na própria carta.
(function () {
  "use strict";

  window.RaioX.registrarAba("regioes", "Regiões", (ctx) => {
    const $ = ctx.$;
    const el = window.RaioX.el;
    const chamar = window.RaioX.chamar;
    const fmt = window.RaioX.fmt;
    const corpo = $("rg-corpo");

    async function carregar() {
      const res = await chamar("prospectar_listar_regioes");
      corpo.replaceChildren();
      if (!res.ok) { corpo.appendChild(el("p", "msg erro", res.erro)); return; }
      if (!res.regioes.length) {
        const v = el("div", "vazio-grande");
        v.innerHTML = "<b>Nenhuma região salva ainda.</b><br>No Mapa, desenhe uma área e dê um nome, ou abra um KMZ de região.";
        const ir = el("button", "bt-pilula pri", "Ir ao Mapa");
        ir.type = "button";
        ir.addEventListener("click", () => window.RaioX.ativarAba("prospectar", "mapa"));
        v.appendChild(el("div", "vazio-acoes")).appendChild(ir);
        corpo.appendChild(v);
        return;
      }
      for (const r of res.regioes) {
        const card = el("div", "rg-card");
        card.appendChild(el("h3", null, r.nome));
        card.appendChild(el("div", "nota", fmt.km2.format(r.area_km2) + " km² · " + (r.origem || "—") + (r.salva_em ? " · salva em " + String(r.salva_em).slice(0, 10) : "")));
        const acoes = el("div");
        acoes.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;margin-top:6px";
        const abrir = el("button", "bt-pilula pri", "Abrir no Mapa");
        abrir.type = "button";
        abrir.addEventListener("click", ctx.proteger(() => window.RaioX.pedir("prospectar", "abrirRegiaoPorId", r.id)));
        const excluir = el("button", "bt-pilula", "Excluir");
        excluir.type = "button";
        excluir.addEventListener("click", ctx.proteger(() => {
          acoes.replaceChildren();
          acoes.appendChild(el("span", "nota", "Excluir " + r.nome + "? O KMZ original não é apagado."));
          const sim = el("button", "bt-pilula pri", "Excluir");
          sim.type = "button";
          sim.addEventListener("click", ctx.proteger(async () => {
            const x = await chamar("prospectar_excluir_regiao", r.id);
            if (!x.ok) { corpo.prepend(el("p", "msg erro", x.erro)); return; }
            await carregar();
          }));
          const nao = el("button", "bt-pilula", "Cancelar");
          nao.type = "button";
          nao.addEventListener("click", ctx.proteger(carregar));
          acoes.append(sim, nao);
        }));
        acoes.append(abrir, excluir);
        card.appendChild(acoes);
        corpo.appendChild(card);
      }
    }

    return { aoAtivar: carregar };
  });
})();
