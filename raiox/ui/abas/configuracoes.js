// Aba "Configurações": tela cheia com menu de seções à esquerda (Negócio, Legislação e fontes, Exibição, Dados do GeoSampa, Programa e marca).
(function () {
  "use strict";

  window.RaioX.registrarAba("configuracoes", "Configurações", (ctx) => {
    const $ = ctx.$;
    const el = window.RaioX.el;
    const chamar = window.RaioX.chamar;

    const SELOS = { conferida: "✅", leitura_ia: "🟡", aproximacao: "⚙" };
    let regrasCarregadas = false;

    // Uma navegação só: o trilho (Dados · Regras · Ajustes). Cada item abre um grupo de seções numa
    // página que rola; o antigo menu interno fica escondido. Nomes antigos (exib, iso, prog) caem no grupo certo.
    const GRUPOS = { negocio: ["negocio", "exib", "prog"], dados: ["dados", "iso"], lei: ["lei"] };
    const GRUPO_DE = { negocio: "negocio", exib: "negocio", prog: "negocio", dados: "dados", iso: "dados", lei: "lei" };
    function abrirSecao(pedida) {
      const grupo = GRUPO_DE[pedida] || "negocio";
      const nome = grupo;
      document.querySelectorAll(".secoes button").forEach((b) => {
        b.classList.toggle("on", b.dataset.s === pedida);
      });
      document.querySelectorAll(".sec").forEach((s) => {
        s.classList.toggle("on", GRUPOS[grupo].includes(s.id.slice(2)));
      });
      const alvo = document.getElementById("s-" + pedida);
      if (alvo && pedida !== grupo) alvo.scrollIntoView({ block: "start" });
      if (window.RaioX.definirSecao) window.RaioX.definirSecao(nome);
      if (nome === "lei" && !regrasCarregadas) {
        carregarRegras();
      }
    }

    window.RaioX.abrirSecaoConfiguracoesAba = abrirSecao;

    document.querySelectorAll(".secoes button").forEach((b) => {
      b.addEventListener("click", () => abrirSecao(b.dataset.s));
    });

    async function carregarRegras() {
      const container = $("cfg-regras-lista");
      try {
        const res = await chamar("regras_fontes");
        if (!res.ok) {
          container.replaceChildren(el("p", "msg erro", res.erro));
          return;
        }
        regrasCarregadas = true;
        container.replaceChildren();
        for (const r of res.regras) {
          const item = el("div", "fonte-regra");
          item.appendChild(el("strong", null, (SELOS[r.selo] || "") + " " + r.tema));
          item.appendChild(el("div", "regra-texto", r.regra));
          item.appendChild(el("div", "nota", "Fonte: " + r.fonte + (r.link ? " · " + r.link : "")));
          item.appendChild(el("div", "nota", "Como lemos: " + r.interpretacao));
          container.appendChild(item);
        }
      } catch (e) {
        container.replaceChildren(el("p", "msg erro", window.RaioX.mensagemDeErro(e)));
      }
    }

    // Botão de verificar atualização
    const btnVerificar = $("cfg-btn-verificar");
    const stPrograma = $("cfg-programa-status");
    btnVerificar.addEventListener("click", ctx.proteger(async () => {
      stPrograma.textContent = "Verificando…";
      const r = await chamar("programa_verificar");
      if (!r.ok) {
        stPrograma.textContent = "Erro ao verificar: " + (r.erro || "falha de rede");
        return;
      }
      if (r.nova) {
        stPrograma.textContent = "Versão nova disponível: " + r.nova.versao;
      } else {
        stPrograma.textContent = "O Raio-X já está na versão mais recente.";
      }
    }));

    // Isócronas: baixar/montar o mapa de ruas (consulta o andamento a cada 2 s enquanto roda)
    const stIso = $("cfg-iso-status");
    const btIso = $("cfg-iso-baixar");
    const btIsoParar = $("cfg-iso-parar");
    const barraIso = $("cfg-iso-prog-barra");
    let timerIso = null;
    function mostrarIso(r) {
      if (!r || !r.ok) { stIso.textContent = r && r.erro ? "Erro: " + r.erro : ""; return; }
      const p = r.preparo || {};
      if (p.ativo) {
        const min = Math.round((Date.now() / 1000 - p.inicio) / 60);
        stIso.textContent = p.etapa + " · " + min + " min";
        barraIso.style.width = Math.round(100 * (p.feito || 0) / (p.total || 4)) + "%";
        if (!timerIso) timerIso = setInterval(async () => mostrarIso(await chamar("isocronas_estado")), 2000);
      } else {
        if (timerIso) { clearInterval(timerIso); timerIso = null; }
        barraIso.style.width = r.pronta ? "100%" : "0%";
        const fim = p.etapa && p.etapa !== "pronto" ? p.etapa + " · " : "";
        stIso.textContent = fim + (r.pronta ? "Mapa de ruas pronto (" + r.tamanho_mb + " MB). As isócronas funcionam sem internet." : "Mapa de ruas ainda não baixado: as isócronas não funcionam.");
      }
      btIso.hidden = Boolean(p.ativo);
      btIsoParar.hidden = !p.ativo;
      btIso.textContent = r.pronta ? "Baixar de novo (atualizar)" : "Baixar o mapa de ruas";
    }
    btIso.addEventListener("click", ctx.proteger(async () => { stIso.textContent = "Começando…"; mostrarIso(await chamar("isocronas_preparar")); }));
    btIsoParar.addEventListener("click", ctx.proteger(async () => mostrarIso(await chamar("isocronas_parar"))));
    chamar("isocronas_estado").then(mostrarIso);

    // Sincronizar tema no select
    const selTema = $("cfg-sel-tema");
    if (selTema) {
      selTema.value = document.body.classList.contains("tema-escuro") ? "escuro" : "claro";
      selTema.addEventListener("change", () => {
        const escuro = selTema.value === "escuro";
        window.RaioX.aplicarTema(escuro);
      });
    }

    return {
      aoAtivar() {
        const secAtiva = document.querySelector("#s-lei.on");
        if (secAtiva && !regrasCarregadas) {
          carregarRegras();
        }
      }
    };
  });
})();
