// Parte comum às abas: ponte com o Python, formatação pt-BR, premissas, TERRENO EM FOCO
// (a seleção compartilhada), mapa-base, registro das abas (cada uma inicia sozinha e mostra os
// próprios erros) e autoteste. Só a seleção é compartilhada: o estado de cada aba é dela.
(function () {
  "use strict";

  const ESRI_URL = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
  const ZOOM_MIN_CAMADAS = 14;
  const CENTRO_SP = [-23.5505, -46.6333];
  const COR = { lote: "#2463c9", dupla: "#1f9d55", trinca: "#d4a017", escondido: "#9aa3a0", foco: "#d9480f", focoSuave: "#fde7dc" };

  const CATEGORIA_CAMADA = {
    agua: "💧 Água",
    inundacao: "💧 Água",
    app: "💧 Água",
    melhoramento: "🛣️ Viário",
    alta_tensao: "⚡ Energia",
    alta_tensao_sub: "⚡ Energia",
    duto: "🛢️ Duto",
    contaminada: "⚠️ Ambiental",
    risco: "⚠️ Ambiental",
    tombamento: "🏛️ Restrição",
    area_publica: "🏛️ Restrição",
    favela: "🏛️ Restrição",
    estacoes: "🚇 Transporte",
    zoneamento: "📐 Base",
    lotes: "📐 Base"
  };

  const fmt = {
    inteiro: new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }),
    ca: new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    moeda: new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 0, maximumFractionDigits: 0 }),
    decimal: new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 4 }),
    pct: new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }),
    pct1: new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    km2: new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  };

  const ESTILOS_CAMADAS = {
    lotes: { color: "#f1f5f9", weight: 1, fillOpacity: 0 },
    zoneamento: { color: "#a78bfa", weight: 1.5, fillColor: "#a78bfa", fillOpacity: 0.08 },
    alta_tensao: { color: "#f97316", weight: 3 },
    alta_tensao_sub: { color: "#fb923c", weight: 3, dashArray: "6 4" },
    duto: { color: "#d946ef", weight: 3 },
    contaminada: { color: "#84cc16", weight: 2, fillColor: "#84cc16", fillOpacity: 0.2 },
    risco: { color: "#b45309", weight: 2, fillColor: "#b45309", fillOpacity: 0.2 },
    tombamento: { color: "#8b5cf6", weight: 2, fillColor: "#8b5cf6", fillOpacity: 0.15 },
    area_publica: { color: "#22c55e", weight: 2, fillColor: "#22c55e", fillOpacity: 0.15 },
    favela: { color: "#ef4444", weight: 2, fillColor: "#ef4444", fillOpacity: 0.15 },
    agua: { color: "#0284c7", weight: 2, fillColor: "#38bdf8", fillOpacity: 0.45 },
    inundacao: { color: "#38bdf8", weight: 0.6, opacity: 0.6, fillColor: "#38bdf8", fillOpacity: 0.18 },
    app: { color: "#14b8a6", weight: 2, fillColor: "#14b8a6", fillOpacity: 0.15 },
    melhoramento: { color: "#f43f5e", weight: 2, fillColor: "#f43f5e", fillOpacity: 0.2 },
    padrao: { color: "#94a3b8", weight: 1.5, fillOpacity: 0.1 }
  };

  // Zoneamento (Lei 18.177/24): cor por grupo de zona, para dar para ler o mapa sem clicar.
  // A ordem importa: vale o primeiro grupo com um prefixo que case (ZC-ZEIS e ZCOR antes de ZC).
  const GRUPOS_ZONA = [
    { nome: "Eixos (ZEU, ZEUP)", cor: "#7c3aed", prefixos: ["ZEU"] },
    { nome: "Eixos previstos (ZEM, ZEMP)", cor: "#c084fc", prefixos: ["ZEM"] },
    { nome: "ZEIS", cor: "#dc2626", prefixos: ["ZEIS", "ZC-ZEIS"] },
    { nome: "Corredores (ZCOR)", cor: "#ec4899", prefixos: ["ZCOR"] },
    { nome: "Centralidades (ZC)", cor: "#f97316", prefixos: ["ZC"] },
    { nome: "Mistas (ZM, ZMIS)", cor: "#eab308", prefixos: ["ZM"] },
    { nome: "Residenciais (ZER, ZPR)", cor: "#65a30d", prefixos: ["ZER", "ZPR"] },
    { nome: "Industriais e econômicas (ZPI, ZDE)", cor: "#475569", prefixos: ["ZPI", "ZDE"] },
    { nome: "Ambientais (ZEPAM, ZEP, ZPDS)", cor: "#15803d", prefixos: ["ZEPAM", "ZEP", "ZPDS"] },
    { nome: "Ocupação especial (ZOE)", cor: "#a16207", prefixos: ["ZOE"] },
    { nome: "Praças, canteiros e clubes", cor: "#9ca3af", prefixos: ["Pra", "AC"] }
  ];
  const GRUPO_ZONA_OUTRAS = { nome: "Outras", cor: "#94a3b8" };

  function grupoDaZona(sigla) {
    const s = String(sigla || "").trim();
    return GRUPOS_ZONA.find((g) => g.prefixos.some((p) => s.startsWith(p))) || GRUPO_ZONA_OUTRAS;
  }

  function estiloZona(feature) {
    const g = grupoDaZona(feature && feature.properties && feature.properties.cd_zoneamento_perimetro);
    return { color: g.cor, weight: 1, opacity: 0.9, fillColor: g.cor, fillOpacity: 0.28 };
  }

  // --- Utilidades de DOM e texto ---
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function mensagemDeErro(e) {
    return e && e.message ? e.message : String(e);
  }

  function formatarSQL(setor, quadra, lote, digito, sqlReserva) {
    if (setor && quadra && lote) {
      let s = setor + "." + quadra + "." + lote;
      if (digito != null && String(digito).trim() !== "") s += "-" + String(digito).trim();
      return s;
    }
    return sqlReserva || "—";
  }

  // Lê número digitado no padrão pt-BR ("1.500", "0,75", "R$ 7.000"); vazio = null; inválido = NaN.
  function parsearNumeroDigitado(texto) {
    if (texto == null) return null;
    let s = String(texto).replace(/R\$/g, "").replace(/m²/g, "").replace(/%/g, "").trim();
    if (s === "") return null;
    if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  }

  // Mensagem de um painel: tipo "ok" | "erro" | "aviso".
  function mostrarMsg(elemento, texto, tipo) {
    elemento.textContent = texto;
    elemento.className = "msg" + (tipo === "erro" ? " erro" : tipo === "aviso" ? " aviso" : "");
  }

  function esconderMsg(elemento) {
    elemento.textContent = "";
    elemento.className = "msg hidden";
  }

  function carregandoLinha(texto) {
    const d = el("div", "carregando-linha");
    d.appendChild(el("span", "giro"));
    d.appendChild(el("span", null, texto));
    return d;
  }

  // Lista de opções (candidatos da busca): cada uma chama `aoEscolher(op)`.
  function listaOpcoes(ctx, titulo, opcoes, aoEscolher) {
    const caixa = el("div", "bloco");
    caixa.appendChild(el("p", "nota", titulo));
    const lista = el("div", "opcoes");
    for (const op of opcoes) {
      const b = el("button", "opcao");
      b.type = "button";
      b.appendChild(el("div", null, (op.logradouro || "") + (op.numero_porta ? ", " + op.numero_porta : "")));
      b.appendChild(el("div", "sub-op", "SQL " + formatarSQL(op.setor, op.quadra, op.lote, op.digito, op.sql) +
        " · " + fmt.inteiro.format(op.area_terreno_m2) + " m² · " + (op.uso || "uso não informado")));
      b.addEventListener("click", ctx.proteger(() => aoEscolher(op)));
      lista.appendChild(b);
    }
    caixa.appendChild(lista);
    return caixa;
  }

  // --- Ponte com o Python: toda chamada devolve {ok, ...} ou {ok: false, erro, aba} ---
  async function chamar(metodo, ...args) {
    if (!window.pywebview || !window.pywebview.api || typeof window.pywebview.api[metodo] !== "function") {
      return { ok: false, erro: "A ponte com o Python ainda não está pronta. Tente de novo em instantes." };
    }
    acompanharChamada(+1);
    try {
      const r = await window.pywebview.api[metodo](...args);
      if (r && typeof r === "object" && "ok" in r) return r;
      return { ok: false, erro: "Resposta inesperada do Python em " + metodo + "." };
    } catch (e) {
      return { ok: false, erro: "Erro ao chamar " + metodo + ": " + mensagemDeErro(e) };
    } finally {
      acompanharChamada(-1);
    }
  }

  // --- Download de dados do GeoSampa (programa instalado): enquanto há chamada esperando, consulta o
  // andamento e mostra uma faixa. Fora do modo instalado o Python nunca avisa e a faixa não aparece.
  let chamadasPendentes = 0;
  let timerDownload = null;

  function acompanharChamada(delta) {
    chamadasPendentes += delta;
    if (chamadasPendentes > 0 && !timerDownload) {
      timerDownload = setInterval(consultarDownload, 900);
    } else if (chamadasPendentes <= 0 && timerDownload) {
      clearInterval(timerDownload);
      timerDownload = null;
      const f = document.getElementById("faixa-download");
      if (f) f.hidden = true;
    }
  }

  async function consultarDownload() {
    const f = document.getElementById("faixa-download");
    if (!f || !window.pywebview || !window.pywebview.api || !window.pywebview.api.estado_download) return;
    try {
      const r = await window.pywebview.api.estado_download();
      if (!r || !r.ativo) { f.hidden = true; return; }
      const o = r.rotulo === "lotes" ? "lotes" : "camada " + r.rotulo;
      f.textContent = "Baixando dados do GeoSampa (só na primeira vez nesta área): " + o +
        " · parte " + r.n + " de " + r.total + (r.qtd ? " · " + fmt.inteiro.format(r.qtd) + " itens" : "") + ". Aguarde…";
      f.hidden = false;
    } catch (e) { /* a faixa é só um aviso */ }
  }

  function mostrarFaixa(texto) {
    const f = document.getElementById("faixa-download");
    if (!f) return;
    f.textContent = texto;
    f.hidden = false;
    setTimeout(() => { if (chamadasPendentes <= 0) f.hidden = true; }, 7000);
  }

  // Versão nova do programa no GitHub (só no programa empacotado; protótipo docs/mockups/atualizacao_v1.html).
  // Baixa sozinho em segundo plano; troca no botão ou, sozinho, na próxima abertura. Nunca no meio do trabalho.
  // Versão abaixo da mínima publicada (erro de conta): tela de bloqueio até atualizar.
  async function avisoVersaoNova() {
    const $ = (id) => document.getElementById(id);
    const faixa = $("faixa-versao");
    if (!faixa) return;
    const r = await chamar("programa_verificar");
    if (r.ok && r.versao_atual) { $("selo-versao-num").textContent = r.versao_atual; $("bloqueio-versao-atual").textContent = r.versao_atual; }
    if (!r.ok || !r.nova) return;
    const nova = r.nova;
    const texto = $("faixa-versao-texto");
    const mostrar = (ids, sim) => ids.forEach((id) => { $(id).hidden = !sim; });
    faixa.hidden = false;
    faixa.classList.toggle("erro", !nova.confere || !nova.pode_trocar);
    mostrar(["faixa-versao-notas", "faixa-versao-barra", "faixa-versao-sim", "faixa-versao-depois"], false);

    if (!nova.confere) {
      texto.textContent = "Apareceu uma versão nova (" + nova.versao + "), mas o carimbo de segurança não confere: não instalei. Continue usando esta versão e avise o autor.";
      $("faixa-versao-depois").textContent = "Entendi"; mostrar(["faixa-versao-depois"], true);
      $("faixa-versao-depois").onclick = () => { faixa.hidden = true; };
      return;
    }
    if (!nova.pode_trocar) {
      texto.textContent = "Há uma versão nova (" + nova.versao + "), mas este programa está numa pasta protegida e não consegue se trocar sozinho. Baixe em " + nova.pagina;
      return;
    }
    if (nova.notas) {
      $("faixa-versao-notas").hidden = false;
      $("faixa-versao-notas").onclick = (ev) => { ev.preventDefault(); alert("O que mudou na " + nova.versao + ":\n\n" + nova.notas); };
    }
    const bloqueio = $("bloqueio-versao");
    if (nova.critica) {
      faixa.hidden = true;
      $("bloqueio-versao-motivo").textContent = nova.motivo || "Detalhes com o autor.";
      bloqueio.hidden = false;
      $("bloqueio-versao-fechar").onclick = () => chamar("programa_fechar");
    }
    const trocar = async () => {
      texto.textContent = "Fechando para instalar a " + nova.versao + "… o programa abre de novo sozinho em alguns segundos.";
      $("bloqueio-versao-situacao").textContent = "Instalando… o programa abre de novo sozinho.";
      mostrar(["faixa-versao-sim", "faixa-versao-depois", "faixa-versao-notas"], false);
      $("bloqueio-versao-sim").disabled = true;
      const res = await chamar("programa_atualizar");
      if (!res.ok || !res.trocando) {
        const erro = "Não consegui atualizar: " + (res.erro || res.motivo || "tente de novo mais tarde.");
        texto.textContent = erro; $("bloqueio-versao-situacao").textContent = erro;
      }
    };
    $("faixa-versao-sim").onclick = trocar;
    $("bloqueio-versao-sim").onclick = trocar;
    $("faixa-versao-depois").textContent = "Depois";
    $("faixa-versao-depois").onclick = () => { faixa.hidden = true; };

    texto.textContent = "Versão " + nova.versao + " encontrada: baixando em segundo plano. Pode continuar trabalhando.";
    mostrar(["faixa-versao-barra"], true);
    for (;;) {
      await new Promise((ok) => setTimeout(ok, 1500));
      const e = await chamar("programa_estado");
      const b = (e.ok && e.baixa) || {};
      const pct = (b.pct || 0) + "%";
      $("faixa-versao-barra").firstElementChild.style.width = pct;
      $("bloqueio-versao-barra").firstElementChild.style.width = pct;
      if (b.fase === "pronta") break;
      if (b.fase === "erro" || !e.ok) {
        const erro = "Não consegui baixar a versão " + nova.versao + ": " + (b.erro || e.erro || "falha de rede") + " Tento de novo na próxima abertura.";
        texto.textContent = erro; faixa.classList.add("erro"); mostrar(["faixa-versao-barra"], false);
        $("bloqueio-versao-situacao").textContent = erro;
        mostrar(["faixa-versao-depois"], true);
        return;
      }
    }
    mostrar(["faixa-versao-barra"], false);
    texto.textContent = "Versão " + nova.versao + " pronta. Ela entra sozinha da próxima vez que você abrir o programa, ou agora, se preferir (leva uns 15 s).";
    mostrar(["faixa-versao-sim", "faixa-versao-depois"], true);
    $("bloqueio-versao-situacao").textContent = "A versão corrigida já está baixada. Atualizar leva uns 30 segundos.";
    $("bloqueio-versao-barra").hidden = true;
    $("bloqueio-versao-sim").disabled = false;
  }

  // Programa instalado: sem o cadastro da cidade, a busca por endereço some.
  function aplicarModoInstalado() {
    document.body.classList.add("instalado");
    window.RaioX.instalado = true;
    const troca = (id, atributo, texto) => { const e = document.getElementById(id); if (e) e[atributo] = texto; };
    const pr = document.getElementById("pr-busca");
    if (pr) { pr.placeholder = "SQL do lote (só em áreas já abertas)"; pr.setAttribute("aria-label", "SQL do lote central"); }
    const sm = document.getElementById("sm-busca");
    if (sm) { sm.placeholder = "SQL ou identificador (áreas já abertas)"; sm.setAttribute("aria-label", "Terreno a simular"); }
    troca("lt-busca-rotulo", "textContent", "SQL ou KMZ do terreno");
    const vazio = document.getElementById("lt-mapa-vazio");
    if (vazio) vazio.innerHTML = "Nenhum terreno escolhido. Escolha um lote no <b>Prospectar</b> (marque um ponto no mapa, desenhe a área ou solte um KMZ).";
  }

  // Aviso (nunca automático): dados baixados há mais de 30 dias.
  // Premissas → "Baixar a cidade inteira": inicia no Python e consulta o andamento a cada 2 s.
  function atualizarProgressoDownload(r) {
    if (!r) return;
    const pct = r.ativo ? (r.total ? Math.round(100 * r.feito / r.total) : 0) : (r.quadrados_no_municipio ? Math.round(100 * r.lotes_baixados / r.quadrados_no_municipio) : 0);
    const chipVal = document.getElementById("chip-dados-val");
    if (chipVal) chipVal.textContent = pct + "%";
    const barraProg = document.getElementById("cfg-dados-prog-barra");
    if (barraProg) barraProg.style.width = pct + "%";
  }

  function ligarDownloadCidade() {
    const bt = document.getElementById("dados-btn-cidade");
    const parar = document.getElementById("dados-btn-parar");
    const st = document.getElementById("dados-cidade-status");
    if (!bt) return;
    let timer = null;
    const mostrar = (r) => {
      atualizarProgressoDownload(r);
      if (!r || !r.ok) { st.textContent = r && r.erro ? "Erro: " + r.erro : ""; return; }
      if (r.ativo) {
        const pct = r.total ? Math.round(100 * r.feito / r.total) : 0;
        const min = Math.round((Date.now() / 1000 - r.inicio) / 60);
        st.textContent = r.etapa + " · " + r.feito + " de " + r.total + " (" + pct + "%) · " + min + " min" + (r.erros ? " · " + r.erros + " falhas (tenta de novo na próxima vez)" : "");
      } else {
        st.textContent = (r.etapa ? r.etapa + " · " : "") + "Município: " + r.lotes_baixados + " de " + r.quadrados_no_municipio + " quadrados de lotes baixados" +
          (r.zoneamento_conferido < r.quadrados_retangulo ? " (mapa da cidade ainda incompleto)" : "") + " · " + r.tamanho_mb + " MB em disco";
      }
      bt.hidden = Boolean(r.ativo); parar.hidden = !r.ativo;
      if (r.ativo && !timer) timer = setInterval(async () => mostrar(await chamar("cidade_estado")), 2000);
      if (!r.ativo && timer) { clearInterval(timer); timer = null; }
    };
    bt.onclick = async () => { st.textContent = "Começando…"; await chamar("cidade_baixar"); mostrar(await chamar("cidade_estado")); };
    parar.onclick = async () => { await chamar("cidade_parar"); mostrar(await chamar("cidade_estado")); };
    chamar("cidade_estado").then(mostrar);
  }

  async function avisoDadosAntigos() {
    const faixa = document.getElementById("faixa-atualizar");
    if (!faixa) return;
    const r = await chamar("dados_estado");
    if (!r.ok || !r.instalado || !r.antigos) return;
    document.getElementById("faixa-atualizar-texto").textContent =
      r.antigos + " de " + r.total + " blocos de dados do GeoSampa têm mais de " + r.dias_limite +
      " dias (o mais velho, " + r.mais_antigo_dias + "). Quer atualizar?";
    faixa.hidden = false;
    document.getElementById("faixa-atualizar-depois").onclick = () => { faixa.hidden = true; };
    document.getElementById("faixa-atualizar-sim").onclick = async () => {
      faixa.hidden = true;
      const res = await chamar("dados_atualizar");
      mostrarFaixa(res.ok ? "Dados atualizados (" + res.atualizados + " blocos). Refaça a consulta para usar os novos." : "Não consegui atualizar: " + res.erro);
    };
  }

  // --- Registro das abas ---
  const definicoes = [];              // { nome, rotulo, iniciar }
  const abas = new Map();             // nome -> { ctx, api, erroInicio }
  let abaAtiva = null;

  function registrarAba(nome, rotulo, iniciar) {
    definicoes.push({ nome, rotulo, iniciar });
  }

  function criarContexto(nome, rotulo) {
    const raiz = document.getElementById("aba-" + nome);
    const faixa = raiz.querySelector("[data-erro-aba]");
    const textoFaixa = faixa.querySelector(".aba-erro-texto");
    faixa.querySelector(".aba-erro-fechar").addEventListener("click", () => faixa.classList.add("hidden"));

    const ctx = {
      nome,
      raiz,
      ativa: () => abaAtiva === nome,
      falha(e) {
        textoFaixa.textContent = "Erro na aba " + rotulo + ": " + mensagemDeErro(e) +
          ". As outras abas continuam funcionando.";
        faixa.classList.remove("hidden");
        console.error("[aba " + nome + "]", e);
        // Grava no raiox.log (com a pilha) para dar para achar a linha depois; nunca pode gerar outro erro.
        try {
          const p = window.pywebview && window.pywebview.api && window.pywebview.api.registrar_erro_tela;
          if (p) p(nome, mensagemDeErro(e), (e && e.stack) || "").catch(() => {});
        } catch (_) { /* sem ponte: só fica no console */ }
      },
      // Embrulha um tratador de evento: erro (síncrono ou de promessa) vira faixa nesta aba.
      proteger(fn) {
        return function (...args) {
          try {
            const r = fn.apply(this, args);
            if (r && typeof r.then === "function") r.catch((e) => ctx.falha(e));
            return r;
          } catch (e) {
            ctx.falha(e);
            return undefined;
          }
        };
      },
      $(id) {
        const achado = document.getElementById(id);
        if (!achado) throw new Error("elemento #" + id + " não existe na tela");
        return achado;
      }
    };
    return ctx;
  }

  function chamarGancho(nome, gancho, ...args) {
    const aba = abas.get(nome);
    if (!aba || !aba.api || typeof aba.api[gancho] !== "function") return undefined;
    return aba.ctx.proteger(aba.api[gancho])(...args);
  }

  // Pede algo a outra aba (ex.: o foco pede "Ver entorno" ao Prospectar). Erro fica na aba de destino.
  function pedir(nomeDestino, metodo, ...args) {
    const aba = abas.get(nomeDestino);
    if (!aba || !aba.api) {
      throw new Error("a aba " + nomeDestino + " não iniciou" + (aba && aba.erroInicio ? " (" + aba.erroInicio + ")" : ""));
    }
    ativarAba(nomeDestino);
    return chamarGancho(nomeDestino, metodo, ...args);
  }

  // Vista dentro da aba Prospectar: "mapa" (definir a área) ou "candidatos" (a lista da área).
  let vistaAtual = "mapa";
  let secaoAtual = "negocio";   // seção aberta em Ajustes (o trilho tem Dados e Regras como atalhos para ela)
  // Regra do ✓ no caminho do topo (decidida pelo o autor em 10/11/2026): só marca a etapa feita DE FATO.
  //   Área ✓       = há uma área calculada no Mapa;
  //   Candidatos ✓ = a lista desta área foi aberta (zera quando outra área é calculada);
  //   Terreno ✓    = a ficha (aba Terreno) foi aberta com o terreno escolhido atual;
  //   Simulador ✓  = houve uma simulação com o terreno escolhido atual.
  // Trocar o terreno escolhido zera Terreno e Simulador.
  const fluxo = { area: false, n: 0, idArea: 0, listaVista: false, terrenoAberto: false, simulou: false, chaveFoco: null };
  // Terrenos marcados com ☆ para comparar (só nesta sessão): chave -> retrato dos números no momento da marcação.
  const comparacao = new Map();

  function atualizarFluxo() {
    document.querySelectorAll("#rail .aba-botao").forEach((b) => {
      const v = b.dataset.vista || "mapa";
      let sel = b.dataset.aba === abaAtiva && (abaAtiva !== "prospectar" || v === vistaAtual);
      if (b.dataset.aba === "configuracoes" && sel) {
        sel = b.dataset.secao === "negocio" ? !["dados", "lei"].includes(secaoAtual) : b.dataset.secao === secaoAtual;
      }
      b.setAttribute("aria-selected", sel ? "true" : "false");
      if (b.dataset.aba === "comparar") {
        b.disabled = comparacao.size === 0;
        const n = b.querySelector(".n");
        if (n) { n.hidden = comparacao.size === 0; n.textContent = comparacao.size; }
      }
      if (b.dataset.vista === "candidatos") {
        b.disabled = !fluxo.area;
        b.title = fluxo.area ? "Candidatos: a lista da área definida" : "Defina uma área no Mapa primeiro";
        const n = b.querySelector(".n");
        if (n) { n.hidden = !fluxo.area; n.textContent = fluxo.n; }
      }
    });
    const c = document.getElementById("caminho");
    if (!c) return;
    const passos = [
      ["Área", "prospectar", "mapa", fluxo.area, true],
      ["Candidatos", "prospectar", "candidatos", fluxo.area && fluxo.listaVista, fluxo.area],
      ["Terreno", "lote", null, Boolean(foco) && fluxo.terrenoAberto, true],
      ["Simulador", "simulador", null, Boolean(foco) && fluxo.simulou, true]
    ];
    c.replaceChildren(Object.assign(document.createElement("span"), { className: "caminho-rot", textContent: "Fluxo" }));
    passos.forEach(([rotulo, aba, vista, feito, ativo], i) => {
      if (i) { const sp = document.createElement("span"); sp.className = "sep"; sp.textContent = "›"; c.appendChild(sp); }
      const atual = aba === abaAtiva && (aba !== "prospectar" || vista === vistaAtual);
      const b = document.createElement("button");
      b.type = "button";
      b.className = "passo" + (atual ? " atual" : (feito ? " feito" : ""));
      // o caminho é o FLUXO (numerado, com ✓); o trilho à esquerda é o ÍNDICE de todas as seções
      b.textContent = (feito && !atual ? "✓ " : (i + 1) + " ") + rotulo;
      b.title = "Passo " + (i + 1) + " do fluxo: " + rotulo + (feito ? " (feito)" : "");
      b.disabled = !ativo;
      if (atual) b.setAttribute("aria-current", "step");
      b.dataset.feito = feito ? "1" : "0";
      b.addEventListener("click", () => ativarAba(aba, vista || undefined));
      c.appendChild(b);
    });
  }

  function ativarAba(nome, vista) {
    if (!abas.has(nome)) return undefined;
    const antes = abaAtiva;
    if (nome === "prospectar") vistaAtual = vista || (antes === "prospectar" ? vistaAtual : "mapa");
    if (nome === "configuracoes" && vista) secaoAtual = vista;
    abaAtiva = nome;
    if (nome === "prospectar" && vistaAtual === "candidatos" && fluxo.area) fluxo.listaVista = true;
    if (nome === "lote" && foco) fluxo.terrenoAberto = true;
    document.querySelectorAll("main#abas > .aba").forEach((s) => {
      s.classList.toggle("hidden", s.id !== "aba-" + nome);
    });
    atualizarFluxo();
    if (nome === "prospectar") chamarGancho("prospectar", "aoMudarVista", vistaAtual);
    if (nome === "configuracoes" && vista && window.RaioX.abrirSecaoConfiguracoesAba) window.RaioX.abrirSecaoConfiguracoesAba(vista);
    return chamarGancho(nome, "aoAtivar");
  }

  function iniciarAbas() {
    window.addEventListener("keydown", (e) => {
      if (e.key === "F5") {
        e.preventDefault();
        document.querySelectorAll('link[rel="stylesheet"]').forEach((l) => {
          const base = l.getAttribute("href").split("?")[0];
          l.setAttribute("href", base + "?v=" + Date.now());
        });
        window.location.reload();
      }
    });
    for (const def of definicoes) {
      const ctx = criarContexto(def.nome, def.rotulo);
      const registro = { ctx, api: null, erroInicio: null };
      abas.set(def.nome, registro);
      try {
        registro.api = def.iniciar(ctx) || {};
      } catch (e) {
        registro.erroInicio = mensagemDeErro(e);
        ctx.falha(e);
      }
    }
    // Aba cujo script nem carregou (erro de sintaxe): mostra a faixa nela e deixa o botão ativável.
    document.querySelectorAll("main#abas > .aba").forEach((secao) => {
      const nome = secao.dataset.aba;
      if (abas.has(nome)) return;
      const ctx = criarContexto(nome, nome);
      abas.set(nome, { ctx, api: null, erroInicio: "o script da aba não carregou" });
      ctx.falha(new Error("o script da aba não carregou"));
    });
    document.querySelectorAll("#rail .aba-botao").forEach((b) => {
      b.addEventListener("click", () => ativarAba(b.dataset.aba, b.dataset.vista || b.dataset.secao || undefined));
    });
    ativarAba("prospectar");
  }

  // --- Premissas (uma só para todas as abas; guardadas em disco pelo Python) ---
  const premissasForm = {};
  let premissas = null;   // null até a ponte responder ler_premissas

  function camposPremissas() {
    const ids = {
      regime: "prem-regime", multiplicador: "prem-multiplicador", cota: "prem-cota-solidariedade",
      zeup: "prem-zeup-ativada", zem: "prem-zem-ca4", via: "prem-acesso-via-estreita", vila: "prem-vila", semSaida: "prem-rua-sem-saida",
      fator: "prem-fator-privativo", fatorErro: "prem-fator-erro",
      preco: "prem-preco-m2", precoErro: "prem-preco-erro",
      ticket: "prem-ticket-unidade", ticketErro: "prem-ticket-erro",
      area: "prem-area-media", areaErro: "prem-area-erro",
      divergencia: "prem-divergencia", divergenciaErro: "prem-divergencia-erro",
      status: "premissas-status",
      rapRegime: "rap-regime", rapPreco: "rap-preco", rapMeta: "rap-meta"
    };
    for (const [chave, id] of Object.entries(ids)) {
      const e = document.getElementById(id);
      if (!e) throw new Error("campo #" + id + " das premissas não existe na tela");
      premissasForm[chave] = e;
    }
    const premMeta = document.getElementById("prem-meta");
    if (premMeta) premissasForm.premMeta = premMeta;
  }

  function sincronizarFormularioPremissas() {
    if (!premissas) return;
    const f = premissasForm;
    f.regime.value = premissas.regime;
    f.multiplicador.checked = Boolean(premissas.multiplicador_ehis_ehmp);
    f.cota.checked = Boolean(premissas.cota_solidariedade);
    f.zeup.checked = Boolean(premissas.zeup_ativada);
    f.zem.checked = Boolean(premissas.zem_ca4);
    f.via.checked = Boolean(premissas.acesso_via_estreita);
    f.vila.checked = Boolean(premissas.vila);
    f.semSaida.checked = Boolean(premissas.rua_sem_saida);
    f.fator.value = premissas.fator_privativo != null ? fmt.decimal.format(premissas.fator_privativo) : "";
    f.preco.value = premissas.preco_m2 != null ? fmt.inteiro.format(premissas.preco_m2) : "";
    f.ticket.value = premissas.ticket_unidade != null ? fmt.inteiro.format(premissas.ticket_unidade) : "";
    f.area.value = fmt.decimal.format(premissas.area_media_unidade_m2);
    f.divergencia.value = fmt.decimal.format(premissas.limite_divergencia_area_pct);
    if (f.rapRegime) f.rapRegime.value = premissas.regime;
    if (f.rapPreco) f.rapPreco.value = premissas.preco_m2 != null ? fmt.inteiro.format(premissas.preco_m2) : "";
    if (f.rapMeta) f.rapMeta.value = fmt.decimal.format(premissas.meta_vgv / 1e6);
    if (f.premMeta) f.premMeta.value = fmt.decimal.format(premissas.meta_vgv / 1e6);
    const chipMult = document.getElementById("chip-multiplicador");
    const ligado = Boolean(premissas.multiplicador_ehis_ehmp);
    if (chipMult) chipMult.setAttribute("aria-pressed", ligado ? "true" : "false");
    const multVal = document.getElementById("chip-multiplicador-val");
    if (multVal) multVal.textContent = ligado ? "ligado" : "desligado";
    const resumo = document.getElementById("premissas-resumo");
    if (resumo) {
      const reg = { R2V_LIVRE: "R2V", EHMP: "EHMP", EHIS: "EHIS" }[premissas.regime] || premissas.regime;
      const preco = premissas.preco_m2 != null ? "R$ " + fmt.inteiro.format(premissas.preco_m2) + "/m²" : (premissas.ticket_unidade != null ? "pelo ticket" : "sem preço");
      resumo.textContent = reg + " · " + preco + " · meta " + fmt.decimal.format(premissas.meta_vgv / 1e6) + " mi" + (ligado ? " · multiplicador" : "");
    }
    atualizarStatusPremissas();
  }

  // O que falta para o VGV potencial existir (mostrado na gaveta e usado pelas abas).
  function faltandoParaVgv() {
    if (!premissas) return ["as premissas ainda não foram lidas"];
    if (premissas.preco_m2 == null && premissas.ticket_unidade == null) {
      return ["preço por m² ou ticket da unidade"];
    }
    return [];
  }

  function atualizarStatusPremissas() {
    const falta = faltandoParaVgv();
    if (falta.length) {
      mostrarMsg(premissasForm.status, "Falta preencher: " + falta.join(", ") + ". Sem isso não há VGV potencial nem entorno.", "erro");
    } else {
      mostrarMsg(premissasForm.status, "VGV potencial = área × CA × preço/m². Meta de VGV: " + fmt.moeda.format(premissas.meta_vgv) + ".", "ok");
    }
  }

  function validarFormularioPremissas() {
    const f = premissasForm;
    const pares = [[f.fator, f.fatorErro], [f.preco, f.precoErro], [f.ticket, f.ticketErro], [f.area, f.areaErro], [f.divergencia, f.divergenciaErro]];
    pares.forEach(([i, e]) => { i.classList.remove("campo-com-erro"); e.textContent = ""; e.classList.add("hidden"); });

    const fator = parsearNumeroDigitado(f.fator.value);
    const preco = parsearNumeroDigitado(f.preco.value);
    const ticket = parsearNumeroDigitado(f.ticket.value);
    const area = parsearNumeroDigitado(f.area.value);
    const divergencia = parsearNumeroDigitado(f.divergencia.value);

    let valido = true;
    function marcar(input, erro, texto) {
      valido = false;
      input.classList.add("campo-com-erro");
      erro.textContent = texto;
      erro.classList.remove("hidden");
    }
    if (fator !== null && (Number.isNaN(fator) || fator <= 0)) marcar(f.fator, f.fatorErro, "Use um número maior que zero, ex.: 0,75.");
    if (preco !== null && (Number.isNaN(preco) || preco <= 0)) marcar(f.preco, f.precoErro, "Use um número maior que zero, ex.: 9.000.");
    if (ticket !== null && (Number.isNaN(ticket) || ticket <= 0)) marcar(f.ticket, f.ticketErro, "Use um número maior que zero, ex.: 350.000.");
    if (area === null || Number.isNaN(area) || area <= 0) marcar(f.area, f.areaErro, "Informe a área média em m², ex.: 40.");
    if (divergencia === null || Number.isNaN(divergencia) || divergencia <= 0 || divergencia > 100) marcar(f.divergencia, f.divergenciaErro, "Use um % entre 0 e 100, ex.: 5.");

    return valido ? {
      regime: f.regime.value,
      multiplicador_ehis_ehmp: f.multiplicador.checked,
      cota_solidariedade: f.cota.checked,
      zeup_ativada: f.zeup.checked,
      zem_ca4: f.zem.checked,
      acesso_via_estreita: f.via.checked,
      vila: f.vila.checked,
      rua_sem_saida: f.semSaida.checked,
      fator_privativo: fator,
      preco_m2: preco,
      ticket_unidade: ticket,
      area_media_unidade_m2: area,
      limite_divergencia_area_pct: divergencia
    } : null;
  }

  // Grava a mudança e, salvo se `recalcular` for false, avisa as abas para refazer o que está aberto.
  async function alterarPremissas(parcial, recalcular) {
    if (!premissas) throw new Error("as premissas ainda não foram lidas");
    const novas = Object.assign({}, premissas, parcial);
    const res = await chamar("salvar_premissas", novas);
    if (!res.ok) {
      mostrarMsg(premissasForm.status, "Não salvei as premissas: " + res.erro, "erro");
      return false;
    }
    premissas = res.premissas;
    sincronizarFormularioPremissas();
    // "alteracao": as abas refazem o que está aberto; "sincronizar": só atualizam os campos na tela.
    if (recalcular !== false) await atualizarFoco();
    for (const nome of abas.keys()) chamarGancho(nome, "aoMudarPremissas", recalcular !== false ? "alteracao" : "sincronizar");
    return true;
  }

  async function aoMudarFormulario() {
    const novas = validarFormularioPremissas();
    if (novas) await alterarPremissas(novas, true);
  }

  function aplicarTema(escuro) {
    document.body.classList.toggle("tema-escuro", Boolean(escuro));
    const selTema = document.getElementById("cfg-sel-tema");
    if (selTema) selTema.value = escuro ? "escuro" : "claro";
    try { localStorage.setItem("raiox_tema_escuro", escuro ? "1" : "0"); } catch (e) { /* sem localStorage */ }
  }

  function aplicarEscala(valor) {
    const sel = document.getElementById("sel-escala");
    if (!sel) return;
    const opcoes = Array.from(sel.options).map((o) => Number(o.value));
    const v = opcoes.includes(Number(valor)) ? Number(valor) : 1;
    document.documentElement.style.setProperty("--esc", String(v));
    sel.value = String(v);
    try { localStorage.setItem("raiox_escala_ui", String(v)); } catch (e) { /* sem localStorage */ }
    window.dispatchEvent(new Event("resize")); // o Leaflet recalcula o tamanho do mapa
  }

  function iniciarEscala() {
    let salva = 1;
    try { salva = Number(localStorage.getItem("raiox_escala_ui")) || 1; } catch (e) { salva = 1; }
    aplicarEscala(salva);
    const sel = document.getElementById("sel-escala");
    if (sel) sel.addEventListener("change", (e) => aplicarEscala(e.target.value));
  }

  async function aoMudarRapidas() {
    const f = premissasForm;
    if (!premissas) return;
    const parcial = { regime: f.rapRegime.value };
    const preco = parsearNumeroDigitado(f.rapPreco.value);
    if (preco === null || (!Number.isNaN(preco) && preco > 0)) parcial.preco_m2 = preco;
    const meta = parsearNumeroDigitado(f.rapMeta.value);
    if (meta !== null && !Number.isNaN(meta) && meta > 0) parcial.meta_vgv = meta * 1e6;
    await alterarPremissas(parcial, true);
  }

  function iniciarPremissas() {
    camposPremissas();
    const f = premissasForm;
    [f.regime, f.multiplicador, f.cota, f.zeup, f.zem, f.via, f.vila, f.semSaida].forEach((c) => c.addEventListener("change", aoMudarFormulario));
    [f.fator, f.preco, f.ticket, f.area, f.divergencia].forEach((inp) => {
      inp.addEventListener("change", aoMudarFormulario);
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); aoMudarFormulario(); }
      });
    });
    if (f.premMeta) {
      const salvarMeta = async () => {
        const meta = parsearNumeroDigitado(f.premMeta.value);
        if (meta !== null && !Number.isNaN(meta) && meta > 0) {
          await alterarPremissas({ meta_vgv: meta * 1e6 }, true);
        }
      };
      f.premMeta.addEventListener("change", salvarMeta);
      f.premMeta.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); salvarMeta(); }
      });
    }
    f.rapRegime.addEventListener("change", aoMudarRapidas);
    [f.rapPreco, f.rapMeta].forEach((inp) => {
      inp.addEventListener("change", aoMudarRapidas);
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); aoMudarRapidas(); }
      });
    });
    // Botão "Premissas ▾": abre/fecha o popover (Esc ou clique fora fecha)
    const btnPrem = document.getElementById("btn-premissas");
    const popPrem = document.getElementById("pop-premissas");
    const fecharPrem = () => { if (popPrem && !popPrem.hidden) { popPrem.hidden = true; btnPrem.setAttribute("aria-expanded", "false"); } };
    if (btnPrem && popPrem) {
      btnPrem.addEventListener("click", (e) => {
        e.stopPropagation();
        popPrem.hidden = !popPrem.hidden;
        btnPrem.setAttribute("aria-expanded", popPrem.hidden ? "false" : "true");
        if (!popPrem.hidden) f.rapRegime.focus();
      });
      document.addEventListener("click", (e) => { if (!popPrem.contains(e.target) && e.target !== btnPrem) fecharPrem(); });
      document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !popPrem.hidden) { fecharPrem(); btnPrem.focus(); } });
    }
    const chipMult = document.getElementById("chip-multiplicador");
    if (chipMult) chipMult.addEventListener("click", () => { fecharPrem(); ativarAba("configuracoes", "lei"); });
    const chipDados = document.getElementById("chip-dados");
    if (chipDados) chipDados.addEventListener("click", () => ativarAba("configuracoes", "dados"));
    let temaSalvo = true; // padrão: modo noturno; vale a escolha salva do analista
    try {
      const guardado = localStorage.getItem("raiox_tema_escuro");
      if (guardado !== null) temaSalvo = guardado === "1";
    } catch (e) { temaSalvo = true; }
    aplicarTema(temaSalvo);
    iniciarEscala();
  }

  // --- Terreno escolhido: um lote, uma dupla ou uma trinca, o mesmo em todas as abas ---
  // O Python descreve o foco (SQL, endereço, área, zona, CA, geometria); as abas reagem pelo
  // gancho aoMudarFoco(foco, origem) e carregam quando abertas.
  let foco = null;
  let contadorFoco = 0;
  const barra = {};

  function textoFoco(f) {
    const frag = document.createDocumentFragment();
    const lin1 = el("div", "nome");
    if (f.tipo !== "lote") lin1.appendChild(el("span", "foco-tipo", f.tipo + " · "));
    lin1.appendChild(el("span", "foco-end", f.endereco || "Sem endereço"));
    frag.appendChild(lin1);

    const lin2 = el("div", "info");
    lin2.appendChild(el("span", "foco-sql", f.sql));
    lin2.appendChild(document.createTextNode(" · " + fmt.inteiro.format(f.area_m2) + " m² · " + f.zona + " · CA " + fmt.ca.format(f.ca)));
    frag.appendChild(lin2);
    return frag;
  }

  function desenharBarraFoco() {
    barra.caixa.classList.toggle("vazio", !foco);
    if (barra.tirar) barra.tirar.disabled = !foco;
    if (!foco) {
      barra.conteudo.replaceChildren(el("span", "foco-meta", "nenhum · escolha um lote em qualquer aba"));
      barra.conteudo.title = "";
      return;
    }
    barra.conteudo.replaceChildren(textoFoco(foco));
    barra.conteudo.title = foco.sql + " · " + foco.endereco;
  }

  function avisarAbas(origem) {
    const chave = foco ? foco.ids.join("+") : null;
    if (chave !== fluxo.chaveFoco) {
      fluxo.chaveFoco = chave;
      fluxo.terrenoAberto = Boolean(foco) && abaAtiva === "lote";
      fluxo.simulou = false;
    }
    atualizarFluxo();
    for (const nome of abas.keys()) chamarGancho(nome, "aoMudarFoco", foco, origem);
  }

  // Põe em foco os ids (1 a 3) e avisa as abas. Devolve o foco ou lança o erro do Python.
  async function definirFoco(ids, origem) {
    if (!premissas) throw new Error("as premissas ainda não foram lidas");
    const meu = ++contadorFoco;
    const res = await chamar("foco_definir", ids, premissas);
    if (meu !== contadorFoco) return foco;
    if (!res.ok) throw new Error(res.erro);
    foco = res.foco;
    desenharBarraFoco();
    avisarAbas(origem);
    return foco;
  }

  async function limparFoco() {
    ++contadorFoco;
    const res = await chamar("foco_limpar");
    if (!res.ok) throw new Error(res.erro);
    foco = null;
    desenharBarraFoco();
    avisarAbas("barra");
  }

  // Premissa trocada: o CA do foco pode mudar (regime, multiplicador, cota).
  async function atualizarFoco() {
    if (!foco) return;
    const res = await chamar("foco_atual");
    if (!res.ok) throw new Error(res.erro);
    foco = res.foco;
    desenharBarraFoco();
  }

  function mesmosIds(a, b) {
    return Boolean(a && b) && a.length === b.length && a.every((x, i) => x === b[i]);
  }

  function iniciarBarraFoco() {
    for (const [chave, id] of Object.entries({ caixa: "foco", conteudo: "foco-conteudo", tirar: "foco-tirar" })) {
      barra[chave] = document.getElementById(id);
      if (!barra[chave]) throw new Error("elemento #" + id + " da barra do foco não existe na tela");
    }
    const erroComum = (e) => mostrarErroComum("Terreno escolhido: " + mensagemDeErro(e));
    barra.tirar.addEventListener("click", () => { limparFoco().catch(erroComum); });
    desenharBarraFoco();
  }

  function mostrarErroComum(texto) {
    const faixa = document.getElementById("comum-erro");
    faixa.textContent = texto;
    faixa.classList.remove("hidden");
  }

  // --- Catálogo de camadas (pedido uma vez, usado pelos mapas de todas as abas) ---
  let catalogoPromessa = null;
  function catalogoCamadas() {
    if (!catalogoPromessa) {
      catalogoPromessa = chamar("lista_camadas").then((res) => {
        if (!res.ok) { catalogoPromessa = null; throw new Error(res.erro); }
        return res.camadas;
      });
    }
    return catalogoPromessa;
  }

  // --- Mapa-base: satélite + camadas para ver. Cada aba cria o seu (estado separado). ---
  // `ligadasPadrao`: ids das camadas "ver" que começam marcadas.
  function criarMapa(ctx, prefixo, ligadasPadrao) {
    const elMapa = ctx.$(prefixo + "-mapa");
    const elAviso = ctx.$(prefixo + "-mapa-aviso");
    const elTiles = ctx.$(prefixo + "-tile-aviso");
    const chkSatelite = ctx.$(prefixo + "-chk-satelite");
    const listaVer = ctx.$(prefixo + "-camadas-ver");
    const erroCamadas = ctx.$(prefixo + "-camadas-erro");
    const btnCamadas = ctx.$(prefixo + "-btn-camadas");
    const painelCamadas = ctx.$(prefixo + "-camadas-painel");

    const map = L.map(elMapa, { preferCanvas: true, zoomControl: false, attributionControl: false }).setView(CENTRO_SP, 12);
    const zoom = L.control.zoom({ position: "topright", zoomInTitle: "Aproximar", zoomOutTitle: "Afastar" }).addTo(map);
    const creditos = L.control.attribution({ position: "bottomright", prefix: false }).addTo(map);
    const escala = L.control.scale({ position: "bottomleft", imperial: false, maxWidth: 110 }).addTo(map);
    // Onde a aba tem a grade do HUD (Prospectar), cada controle vai para o seu lugar nela: zoom ao lado de
    // Camadas; escala e créditos embaixo da legenda. Assim nenhum canto do Leaflet disputa espaço com os painéis.
    const pilhaBL = document.getElementById(prefixo + "-legenda");
    if (pilhaBL) pilhaBL.querySelector(".leg-escala").append(escala.getContainer(), creditos.getContainer());
    const lugarZoom = document.getElementById(prefixo + "-zoom");
    if (lugarZoom) lugarZoom.appendChild(zoom.getContainer());
    const satelite = L.tileLayer(ESRI_URL, { attribution: "Esri", maxZoom: 19 });
    let tilesCarregados = false;
    satelite.on("tileload", () => { tilesCarregados = true; elTiles.classList.add("hidden"); });
    satelite.on("tileerror", () => { if (!tilesCarregados) elTiles.classList.remove("hidden"); });
    satelite.addTo(map);

    map.createPane("camadas").style.zIndex = 410;
    map.createPane("destaque").style.zIndex = 450;
    map.createPane("foco").style.zIndex = 460;
    const rendCamadas = L.canvas({ pane: "camadas" });
    const rendDestaque = L.canvas({ pane: "destaque" });
    const rendFoco = L.canvas({ pane: "foco" });

    const vetoriais = new Map();
    const catalogo = new Map();
    let contador = 0;
    let timer = null;
    const aoRedimensionar = [];

    // O mapa acompanha o tamanho do painel (janela maximizada, escala do Windows, grade).
    new ResizeObserver(() => {
      if (!elMapa.offsetWidth || !elMapa.offsetHeight) return;
      map.invalidateSize();
      for (const fn of aoRedimensionar) ctx.proteger(fn)();
    }).observe(elMapa);

    btnCamadas.addEventListener("click", () => {
      const abrir = painelCamadas.classList.contains("hidden");
      painelCamadas.classList.toggle("hidden", !abrir);
      btnCamadas.setAttribute("aria-expanded", abrir ? "true" : "false");
    });

    chkSatelite.addEventListener("change", () => {
      if (chkSatelite.checked) { if (!map.hasLayer(satelite)) satelite.addTo(map); }
      else if (map.hasLayer(satelite)) map.removeLayer(satelite);
    });

    function idsLigados() {
      return Array.from(listaVer.querySelectorAll("input[data-layer-id]")).filter((c) => c.checked).map((c) => c.dataset.layerId);
    }

    function remover(id) {
      const c = vetoriais.get(id);
      if (c && map.hasLayer(c)) map.removeLayer(c);
      vetoriais.delete(id);
    }

    function popup(feature, id) {
      const caixa = el("div", "popup-camada");
      const info = catalogo.get(id);
      caixa.appendChild(el("strong", null, info ? info.rotulo : id));
      const props = feature && feature.properties;
      if (props && typeof props === "object") {
        for (const [k, v] of Object.entries(props)) {
          if (v == null || String(v).trim() === "") continue;
          caixa.appendChild(el("div", null, k + ": " + String(v)));
        }
      }
      return caixa;
    }

    function aviso(texto) {
      elAviso.textContent = texto || "";
      elAviso.classList.toggle("hidden", !texto);
    }

    async function carregarVisiveis() {
      const zoom = map.getZoom();
      const ligados = idsLigados();
      if (zoom < ZOOM_MIN_CAMADAS) {
        for (const id of Array.from(vetoriais.keys())) remover(id);
        aviso(ligados.length ? "Aproxime o mapa para ver as camadas." : "");
        atualizarLegenda();
        return;
      }
      aviso("");
      for (const id of Array.from(vetoriais.keys())) if (!ligados.includes(id)) remover(id);
      if (ligados.length === 0) return;

      const b = map.getBounds();
      const meu = ++contador;
      aviso("Carregando camadas…");
      const res = await chamar("camadas_mapa", [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], ligados, zoom);
      if (meu !== contador) return;
      aviso("");
      if (!res.ok) { aviso("Não consegui carregar as camadas: " + res.erro); return; }
      for (const id of ligados) {
        remover(id);
        const gj = (res.camadas || {})[id];
        if (!gj || !gj.type) continue;
        const estilo = ESTILOS_CAMADAS[id] || ESTILOS_CAMADAS.padrao;
        const grupo = L.geoJSON(gj, {
          pane: "camadas",
          renderer: rendCamadas,
          interactive: id !== "lotes",
          style: id === "zoneamento" ? estiloZona : () => estilo,
          pointToLayer: (f, latlng) => id === "estacoes"
            ? L.circleMarker(latlng, { pane: "camadas", renderer: rendCamadas, radius: 6, color: "#ffffff", weight: 2, fillColor: "#0ea5e9", fillOpacity: 1 })
            : L.circleMarker(latlng, { pane: "camadas", renderer: rendCamadas, radius: 4, ...estilo }),
          onEachFeature: (f, layer) => {
            if (id === "lotes") return;
            if (id === "zoneamento") {
              const sigla = (f.properties && f.properties.cd_zoneamento_perimetro) || "sem sigla";
              layer.bindTooltip(sigla + " · " + grupoDaZona(sigla).nome, { sticky: true, direction: "top" });
            }
            layer.bindPopup(popup(f, id));
          }
        }).addTo(map);
        vetoriais.set(id, grupo);
      }
      atualizarLegenda();
    }

    // Grupos de zona presentes no trecho do mapa carregado, na ordem da lista de grupos.
    function gruposZonaNoMapa() {
      const camada = vetoriais.get("zoneamento");
      if (!camada) return [];
      const vistos = new Set();
      camada.eachLayer((l) => vistos.add(grupoDaZona(l.feature && l.feature.properties && l.feature.properties.cd_zoneamento_perimetro)));
      return [...GRUPOS_ZONA, GRUPO_ZONA_OUTRAS].filter((g) => vistos.has(g));
    }

    map.on("moveend", ctx.proteger(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(ctx.proteger(carregarVisiveis), 400);
    }));

    // Legenda: só as camadas ligadas, com a mesma cor do menu. Cresce com o número de camadas e rola
    // quando não cabe; o título recolhe a lista.
    let legendaRecolhida = false;
    function atualizarLegenda() {
      if (!pilhaBL) return;
      const caixa = pilhaBL.querySelector(".leg-caixa");
      const itens = Array.from(listaVer.querySelectorAll("label.camada-item")).filter((l) => l.querySelector("input").checked);
      caixa.replaceChildren();
      caixa.classList.toggle("hidden", itens.length === 0);
      if (!itens.length) return;
      const topo = el("button", "leg-topo", "Legenda (" + itens.length + ") " + (legendaRecolhida ? "▸" : "▾"));
      topo.type = "button";
      topo.title = legendaRecolhida ? "Mostrar a legenda" : "Recolher a legenda";
      topo.addEventListener("click", () => { legendaRecolhida = !legendaRecolhida; atualizarLegenda(); });
      caixa.appendChild(topo);
      if (legendaRecolhida) return;
      const lista = el("div", "leg-lista");
      for (const l of itens) {
        const linha = el("div", "leg-item");
        const cor = el("i", "cor-camada");
        cor.style.background = l.querySelector(".cor-camada").style.background;
        linha.appendChild(cor);
        linha.appendChild(el("span", null, l.querySelector(".camada-rot").textContent));
        lista.appendChild(linha);
        if (l.querySelector("input").dataset.layerId === "zoneamento") {
          for (const g of gruposZonaNoMapa()) {
            const sub = el("div", "leg-item leg-sub");
            const corSub = el("i", "cor-camada");
            corSub.style.background = g.cor;
            sub.appendChild(corSub);
            sub.appendChild(el("span", null, g.nome));
            lista.appendChild(sub);
          }
        }
      }
      caixa.appendChild(lista);
    }

    function atualizarRotuloBtnCamadas() {
      const n = idsLigados().length;
      btnCamadas.textContent = n > 0 ? "Camadas (" + n + ") ▾" : "Camadas ▾";
      atualizarLegenda();
    }

    // Monta a lista "ver no mapa" quando a ponte estiver pronta.
    async function montarListaVer() {
      let lista;
      try {
        lista = await catalogoCamadas();
      } catch (e) {
        erroCamadas.textContent = "Erro ao carregar a lista de camadas: " + mensagemDeErro(e);
        erroCamadas.classList.remove("hidden");
        return [];
      }
      erroCamadas.classList.add("hidden");
      listaVer.replaceChildren();
      catalogo.clear();
      for (const c of lista) {
        catalogo.set(c.id, c);
        if (!(c.usos || []).includes("ver")) continue;
        const label = el("label", "camada-item");
        const chk = el("input");
        chk.type = "checkbox";
        chk.dataset.layerId = c.id;
        chk.checked = ligadasPadrao.includes(c.id);
        chk.addEventListener("change", ctx.proteger(() => {
          atualizarRotuloBtnCamadas();
          if (chk.checked) return carregarVisiveis();
          remover(c.id);
          return undefined;
        }));
        const cor = el("i", "cor-camada");
        const est = ESTILOS_CAMADAS[c.id] || ESTILOS_CAMADAS.padrao;
        cor.style.background = c.id === "estacoes" ? "#0ea5e9" : (est.fillColor || est.color || "#94a3b8");
        const rot = el("span", "camada-rot", c.rotulo || c.id);
        rot.title = c.rotulo || c.id;
        const tag = el("span", "camada-tag", CATEGORIA_CAMADA[c.id] || "📐 Base");
        label.appendChild(chk);
        label.appendChild(cor);
        label.appendChild(rot);
        label.appendChild(tag);
        listaVer.appendChild(label);
      }
      atualizarRotuloBtnCamadas();
      carregarVisiveis();
      return lista;
    }

    // Marca exatamente estas camadas "ver" (o Raio-X liga as restrições presentes no lote).
    function ligarSomente(ids) {
      listaVer.querySelectorAll("input[data-layer-id]").forEach((c) => { c.checked = ids.includes(c.dataset.layerId); });
      atualizarRotuloBtnCamadas();
      return carregarVisiveis();
    }

    return {
      map,
      rendDestaque,
      rendFoco,
      montarListaVer,
      ligarSomente,
      idDaCamadaPeloRotulo(rotulo) {
        for (const c of catalogo.values()) if (c.rotulo === rotulo) return c.id;
        return null;
      },
      aoRedimensionar(fn) { aoRedimensionar.push(fn); },
      invalidar() { map.invalidateSize(); },
      tilesOk() { return tilesCarregados; }
    };
  }

  // Lê arquivo .kmz/.kml como base64 (sem o prefixo data:).
  function lerArquivoBase64(arquivo) {
    return new Promise((resolve, reject) => {
      const leitor = new FileReader();
      leitor.onload = () => {
        const url = leitor.result;
        const b64 = typeof url === "string" ? url.split(",")[1] : "";
        if (b64) resolve(b64); else reject(new Error("não foi possível ler o arquivo " + arquivo.name));
      };
      leitor.onerror = () => reject(new Error("não foi possível ler o arquivo " + arquivo.name));
      leitor.readAsDataURL(arquivo);
    });
  }

  // Arrastar e soltar: o arquivo vai para a aba ativa (gancho soltarArquivo).
  function iniciarSoltar() {
    window.addEventListener("dragenter", (e) => { e.preventDefault(); document.body.classList.add("arrastando"); });
    window.addEventListener("dragover", (e) => { e.preventDefault(); document.body.classList.add("arrastando"); });
    window.addEventListener("dragleave", (e) => {
      e.preventDefault();
      if (e.clientX <= 0 || e.clientY <= 0) document.body.classList.remove("arrastando");
    });
    window.addEventListener("drop", (e) => {
      e.preventDefault();
      document.body.classList.remove("arrastando");
      const arquivos = e.dataTransfer && e.dataTransfer.files;
      const arquivo = arquivos && arquivos.length ? arquivos[0] : null;
      if (abaAtiva) chamarGancho(abaAtiva, "soltarArquivo", arquivo);
    });
  }

  // --- Autoteste da janela (python -m raiox.app --autoteste) ---
  const proximoQuadro = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

  // Painéis com rolagem horizontal na aba ativa (a tabela de resultados e a DRE podem rolar: são tabelas).
  function rolagemHorizontal() {
    const achados = [];
    const doc = document.documentElement;
    if (doc.scrollWidth > doc.clientWidth + 1) achados.push({ painel: "página", largura: doc.scrollWidth, visivel: doc.clientWidth, permitido: false });
    const raiz = document.getElementById("aba-" + abaAtiva);
    const paineis = [document.querySelector(".topo"), ...raiz.querySelectorAll(".painel, .tabela-container, .sm-dre-container, .dica, .res-topo")];
    for (const p of paineis) {
      if (!p || !p.offsetWidth) continue;
      if (p.scrollWidth > p.clientWidth + 1) {
        achados.push({
          painel: p.id || p.className, largura: p.scrollWidth, visivel: p.clientWidth,
          permitido: p.classList.contains("tabela-container") || p.classList.contains("sm-dre-container")
        });
      }
    }
    return achados;
  }

  // Confere a ponte, as três abas, o envelope, o círculo de 1.500 m do lote de referência, VGV painel = tabela,
  // o foco atravessando as 3 abas, o quarteirão, as ferramentas L/R/D, as áreas prontas e a rolagem.
  // --- Teste de sobreposição do HUD do Prospectar: mede os retângulos de tudo o que flutua sobre o mapa ---
  const aguardarLayout = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ok, 80))));

  function medirSobreposicoesProspectar() {
    const raiz = document.getElementById("aba-prospectar");
    const alvos = [
      ["ferramentas", ".ferr"], ["opções da ferramenta", ".ferr-opcoes"], ["chips de camadas", "#pr-chips-camadas"], ["botão Camadas", "#pr-btn-camadas"],
      ["menu Camadas", "#pr-camadas-painel"], ["zoom", ".leaflet-control-zoom"], ["escala do mapa", "#pr-legenda .leaflet-control-scale"],
      ["créditos", ".leaflet-control-attribution"], ["legenda", "#pr-legenda .leg-caixa"], ["dica", "#pr-dica"],
      ["painel de busca", "#pr-painel-passos"], ["painel de detalhe", "#pr-painel-detalhe"], ["tabela", "#pr-painel-resultados"],
      ["cartão da área", "#pr-cartao-area"]
    ];
    // Peças de fora da aba que também flutuam sobre o mapa: trilho, topo e as faixas de aviso.
    const globais = [
      ["trilho", "#rail"], ["caminho", "#caminho"], ["terreno escolhido", "#foco"], ["premissas", "#premissas-rapidas"],
      ["aviso de dados velhos", "#faixa-atualizar"], ["aviso de versão nova", "#faixa-versao"],
      ["faixa de download", "#faixa-download"], ["erro geral", "#comum-erro"]
    ];
    const caixas = [];
    for (const [nome, sel] of [...alvos, ...globais]) {
      const e = raiz.querySelector(sel) || document.querySelector(sel);
      if (!e || e.hidden || e.classList.contains("hidden")) continue;
      const b = e.getBoundingClientRect();
      if (b.width < 2 || b.height < 2) continue;
      caixas.push({ nome, l: b.left, t: b.top, r: b.right, b: b.bottom });
    }
    raiz.querySelectorAll(".avisos-mapa > :not(.hidden)").forEach((e) => {
      const b = e.getBoundingClientRect();
      if (b.width >= 2 && b.height >= 2) caixas.push({ nome: "aviso do mapa", l: b.left, t: b.top, r: b.right, b: b.bottom });
    });
    const colisoes = [];
    // texto cortado: reticências ativas com conteúdo maior que a caixa, ou faixa de controles que não cabe
    raiz.querySelectorAll("*").forEach((e) => {
      if (!e.offsetWidth || !e.textContent.trim() || e.title) return;  // com title, o texto inteiro está no balão
      const estilo = getComputedStyle(e);
      const cortado = estilo.textOverflow === "ellipsis" && e.scrollWidth > e.clientWidth + 1;
      const faixaCortada = e.classList.contains("res-topo") && e.scrollWidth > e.clientWidth + 1;
      if (cortado || faixaCortada) colisoes.push("texto cortado: " + (e.className || e.tagName) + " «" + e.textContent.trim().slice(0, 28) + "» [0,0,0,0]");
    });
    for (let i = 0; i < caixas.length; i++) {
      for (let j = i + 1; j < caixas.length; j++) {
        const a = caixas[i], c = caixas[j];
        const w = Math.min(a.r, c.r) - Math.max(a.l, c.l);
        const h = Math.min(a.b, c.b) - Math.max(a.t, c.t);
        if (w > 2 && h > 2) colisoes.push(a.nome + " × " + c.nome + " [" + [a, c].map((x) => Math.round(x.l) + "," + Math.round(x.t) + "," + Math.round(x.r) + "," + Math.round(x.b)).join(" | ") + "]");
      }
    }
    return colisoes;
  }

  async function testarSobreposicoesHud() {
    const raiz = document.getElementById("aba-prospectar");
    const selEscala = document.getElementById("sel-escala");
    const trocarPainel = (idPainel, idSeta, recolher) => {
      const p = document.getElementById(idPainel);
      if (p.classList.contains("recolhido") !== recolher) document.getElementById(idSeta).click();
    };
    const botaoRaio = raiz.querySelector('[data-ferramenta="raio"]');
    const botaoLote = raiz.querySelector('[data-ferramenta="lote"]');
    const botaoIso = raiz.querySelector('[data-ferramenta="isocrona"]');
    const infoIso = document.getElementById("pr-iso-info");
    const textoIso = infoIso.textContent;
    const btnCamadas = document.getElementById("pr-btn-camadas");
    const menuCamadas = document.getElementById("pr-camadas-painel");
    // bit 32: as duas faixas de aviso abertas (dados velhos + download), com texto longo: elas têm de
    // empurrar a tela para baixo, não cobrir o topo nem os painéis (o caso que escapou até 08/12).
    const faixaDados = document.getElementById("faixa-atualizar");
    const textoDados = document.getElementById("faixa-atualizar-texto");
    const faixaDown = document.getElementById("faixa-download");
    const antes = { dadosOculta: faixaDados.hidden, dadosTexto: textoDados.textContent, downOculta: faixaDown.hidden, downTexto: faixaDown.textContent };
    const avisosAbertos = (sim) => {
      faixaDados.hidden = !sim; faixaDown.hidden = !sim;
      textoDados.textContent = sim ? "125 de 761 blocos de dados do GeoSampa têm mais de 30 dias (o mais velho, 34). Quer atualizar?" : antes.dadosTexto;
      faixaDown.textContent = sim ? "Baixando a cidade inteira: 312 de 761 blocos (41%)… o programa continua usável enquanto baixa." : antes.downTexto;
    };
    const problemas = {};
    let combinacoes = 0;
    for (const escala of Array.from(selEscala.options).map((o) => o.value)) {
      selEscala.value = escala;
      selEscala.dispatchEvent(new Event("change"));
      for (let m = 0; m < 64; m++) {
        avisosAbertos(Boolean(m & 32));
        trocarPainel("pr-painel-passos", "pr-seta-passos", Boolean(m & 1));
        trocarPainel("pr-painel-detalhe", "pr-seta-detalhe", Boolean(m & 2));
        trocarPainel("pr-painel-resultados", "pr-seta-resultados", Boolean(m & 4));
        const extra = Boolean(m & 8); // ferramenta raio ligada + menu Camadas aberto
        // bit 16: ferramenta Isócrona, com a linha de resultado no tamanho máximo
        infoIso.textContent = (m & 16) ? "15 min: 3,08 km² · 30 min: 12,35 km² · 1 h: 52,39 km² · de bicicleta, sem trânsito real · grande demais para prospectar (máx. 78 km²)" : textoIso;
        ((m & 16) ? botaoIso : (extra ? botaoRaio : botaoLote)).click();
        if (menuCamadas.classList.contains("hidden") === extra) btnCamadas.click();
        await aguardarLayout();
        combinacoes += 1;
        for (const c of medirSobreposicoesProspectar()) {
          const chave = c.replace(/ \[.*\]$/, "");
          (problemas[chave] = problemas[chave] || []).push(c.replace(/^.*?(\[.*\])$/, "$1") + "@" + Math.round(Number(escala) * 100) + "%/" + m);
        }
      }
    }
    // volta ao estado inicial da tela
    avisosAbertos(false);
    faixaDados.hidden = antes.dadosOculta; faixaDown.hidden = antes.downOculta;
    infoIso.textContent = textoIso;
    selEscala.value = "1"; selEscala.dispatchEvent(new Event("change"));
    trocarPainel("pr-painel-passos", "pr-seta-passos", false);
    trocarPainel("pr-painel-detalhe", "pr-seta-detalhe", true);
    trocarPainel("pr-painel-resultados", "pr-seta-resultados", false);
    botaoLote.click();
    if (!menuCamadas.classList.contains("hidden")) btnCamadas.click();
    await aguardarLayout();
    return { combinacoes, problemas };
  }

  // Ligar cada camada do menu "Camadas" (uma por vez) não pode dar erro na aba, em nenhum estado da tela.
  async function ligarTodasAsCamadas(estado) {
    const resultado = {};
    const falhas = [];
    await chamarGancho("prospectar", "desenharTodosEm", -23.50, -46.42, 16);
    for (const caixa of Array.from(document.querySelectorAll("#pr-camadas-ver input[data-layer-id]"))) {
      caixa.checked = true;
      caixa.dispatchEvent(new Event("change", { bubbles: true }));
      await new Promise((ok) => setTimeout(ok, 700));
      const faixa = document.querySelector("#aba-prospectar [data-erro-aba]:not(.hidden) .aba-erro-texto");
      resultado[caixa.dataset.layerId] = faixa ? faixa.textContent : "ok";
      if (faixa) {
        falhas.push("ligar a camada '" + caixa.dataset.layerId + "' (" + estado + ") deu erro: " + faixa.textContent);
        document.querySelector("#aba-prospectar .aba-erro-fechar").click();
      }
      caixa.checked = false;
      caixa.dispatchEvent(new Event("change", { bubbles: true }));
    }
    return { resultado, falhas };
  }

  // P1: nenhum texto visível abaixo do mínimo (11 px; kbd, selo numérico do trilho e créditos do mapa ficam fora)
  function textosPequenos(raiz) {
    const achados = [];
    const esc = Number(getComputedStyle(document.documentElement).getPropertyValue("--esc")) || 1;
    (raiz || document.body).querySelectorAll("*").forEach((e) => {
      if (!e.offsetWidth || e.closest("kbd, svg, .leaflet-control-attribution, #rail .n, .leaflet-tooltip, .leaflet-marker-icon")) return;
      const proprio = Array.from(e.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim());
      if (!proprio) return;
      const px = parseFloat(getComputedStyle(e).fontSize);
      // medido na escala de 100% (o autoteste chama com --esc = 1)
      if (px < 11 - 0.01 && esc === 1) achados.push((e.className || e.tagName) + " «" + e.textContent.trim().slice(0, 24) + "» " + px + "px");
    });
    return achados;
  }

  async function autoteste() {
    const r = { inicio: new Date().toISOString(), ponte: true, abas: {}, falhas: [] };
    const falha = (t) => r.falhas.push(t);
    for (const [nome, aba] of abas) {
      r.abas[nome] = { iniciou: Boolean(aba.api), erro: aba.erroInicio };
      if (!aba.api) falha("aba " + nome + " não iniciou: " + aba.erroInicio);
    }
    r.premissas_lidas = premissas !== null;
    r.viewport = { largura: window.innerWidth, altura: window.innerHeight, escala: window.devicePixelRatio };
    try { r.camadas = (await catalogoCamadas()).length; } catch (e) { falha("camadas: " + mensagemDeErro(e)); }

    const sim = await chamar("simulador_simular", {});
    r.envelope_simulador = sim;
    if (sim.ok !== false || sim.aba !== "simulador") falha("o envelope do simulador não devolveu ok=false/aba=simulador");

    // Lote, área e números de referência vêm de data/autoteste_referencia.json (só no PC do autor: o lote
    // de referência não vai ao código público). Contas com premissas de teste explícitas (não grava em disco).
    const refResp = await chamar("autoteste_referencia");
    const ref = (refResp.ok && refResp.referencia) || {};
    if (!ref.lote) falha("falta data/autoteste_referencia.json: as contas do autoteste não têm referência");
    const teste = Object.assign({}, premissas, {
      preco_m2: 7000, ticket_unidade: null, fator_privativo: 0.7, retiradas: [], base_vgv: "referencia_ca",
      acesso_via_estreita: false, vila: false, rua_sem_saida: false, meta_vgv: 100000000, criterio_meta: "vgv", area_max_lote_m2: 50000,
      limite_esconder_pct: 50, triagem_esconde: ["publica", "favela", "condominio"], divisa_min_m: 20, mostrar_duplas: true, mostrar_trincas: true,
      regime: "R2V_LIVRE", multiplicador_ehis_ehmp: false, limite_divergencia_area_pct: 5
    });
    const centro = await chamar("prospectar_escolher_centro", ref.lote);
    const ent = centro.ok ? await chamar("prospectar_entorno", 1500, teste) : centro;
    if (ent.ok) {
      const cs = ent.entorno.candidatos;
      const vis = cs.filter((c) => !c.escondido_por);
      r.entorno_1500 = {
        lotes: vis.filter((c) => c.tipo === "lote").length,
        escondidos: cs.filter((c) => c.escondido_por).length,
        duplas: vis.filter((c) => c.tipo === "dupla").length,
        trincas: vis.filter((c) => c.tipo === "trinca").length
      };
      const lote = await chamar("lote_escolher", ref.lote, teste);
      const linha = cs.find((c) => c.tipo === "lote" && c.ids[0] === ref.lote);
      r.vgv_painel = lote.ok ? lote.resultado.area_util.vgv : lote.erro;
      r.vgv_tabela = linha ? linha.vgv : null;
      if (r.vgv_painel !== r.vgv_tabela) falha("VGV do painel diferente do VGV da tabela");
    } else {
      r.entorno_1500 = { erro: ent.erro };
      falha("entorno: " + ent.erro);
    }

    // Fluxos da tela com as premissas de teste só em memória; o raio continua o salvo.
    const originais = premissas;
    premissas = Object.assign({}, teste, { raio_entorno_m: originais.raio_entorno_m });
    try {
      const camadasIni = await ligarTodasAsCamadas("sem área e sem terreno em foco");
      r.camadas_ligadas_inicio = camadasIni.resultado;
      camadasIni.falhas.forEach(falha);
      // 1. Foco pelo clique no mapa (ferramenta L) sobre o lote de referência, depois o círculo de 1.500 m.
      const ponto = await chamar("foco_definir", [ref.lote], premissas);
      if (!ponto.ok) throw new Error(ponto.erro);
      await limparFoco();
      ativarAba("prospectar");
      await chamarGancho("prospectar", "teclar", "l");
      await chamarGancho("prospectar", "clicarMapaEm", ponto.foco.ponto[0], ponto.foco.ponto[1]);
      r.foco_pelo_clique = foco ? foco.ids : null;
      if (!foco || !mesmosIds(foco.ids, [ref.lote])) falha("o clique com a ferramenta L não pôs o lote de referência em foco");
      r.barra_foco = barra.conteudo.textContent;
      if (!r.barra_foco.includes("133.280.0000") || !r.barra_foco.includes("CA 2,00")) falha("a barra do foco não mostrou SQL e CA: " + r.barra_foco);
      await chamarGancho("prospectar", "verEntornoDoFoco", 1500);
      const circ = chamarGancho("prospectar", "estadoTela");
      r.tela_circulo = { contagens: circ.contagens, area: circ.area, linhas: circ.linhas };
      if (JSON.stringify(circ.contagens) !== JSON.stringify(ref.contagens_circulo)) falha("círculo de 1.500 m pela tela diferente da referência " + JSON.stringify(ref.contagens_circulo) + ": " + JSON.stringify(circ.contagens));
      // B3: caminho sem ✓ falso. Com a área calculada e o terreno em foco, só Área está feita.
      const feitos = () => window.RaioX.estadoFluxo().filter((p) => p.feito).map((p) => p.rotulo);
      r.caminho_apos_area = feitos();
      if (JSON.stringify(r.caminho_apos_area) !== JSON.stringify(["Área"])) falha("caminho com ✓ falso logo após calcular a área: " + JSON.stringify(r.caminho_apos_area));
      // B1/B2/U7: vista Candidatos
      ativarAba("prospectar", "candidatos");
      await chamarGancho("prospectar", "enquadrar");
      await aguardarLayout();
      const selEsc = document.getElementById("sel-escala");
      r.candidatos_altura_meta = {};
      for (const esc of Array.from(selEsc.options).map((o) => o.value)) {
        selEsc.value = esc; selEsc.dispatchEvent(new Event("change"));
        await aguardarLayout();
        const h = Math.round(document.getElementById("pr-painel-passos").getBoundingClientRect().height);
        r.candidatos_altura_meta[esc] = h;
        if (!(h > 300)) falha("Candidatos: painel Meta e Filtros com " + h + " px na escala " + esc + " (deveria passar de 300)");
      }
      selEsc.value = "1"; selEsc.dispatchEvent(new Event("change"));
      await chamarGancho("prospectar", "enquadrar");
      await aguardarLayout();
      const fx = chamarGancho("prospectar", "faixaLivre");
      r.candidatos_enquadramento = fx;
      if (!fx || fx.area[0] < fx.livre[0] - 4 || fx.area[1] > fx.livre[1] + 4) falha("Candidatos: a área não ficou inteira na faixa livre do mapa: " + JSON.stringify(fx));
      const cand = chamarGancho("prospectar", "estadoTela");
      r.candidatos_colunas = cand.colunas;
      if (cand.colunas.length !== 10) falha("Candidatos: deveriam ser 10 colunas padrão, são " + cand.colunas.length + " (" + cand.colunas.join(", ") + ")");
      if (!(cand.estrelas > 0)) falha("Candidatos: as linhas não têm o ☆ de comparar");
      const semSelo = cand.linhas_com_bloqueio.filter((k) => !cand.linhas_com_selo.includes(k));
      r.candidatos_bloqueios = { com_bloqueio: cand.linhas_com_bloqueio.length, sem_selo: semSelo };
      if (semSelo.length) falha("Candidatos: linha com bloqueio de uso e porte sem o selo ⚠: " + semSelo.join(", "));
      if (!chamarGancho("prospectar", "clicarEstrelaPrimeira") || window.RaioX.comparar.lista().length !== 1) falha("Candidatos: o ☆ da linha não pôs o terreno na comparação");
      window.RaioX.comparar.limpar();
      r.caminho_apos_lista = feitos();
      if (!r.caminho_apos_lista.includes("Candidatos")) falha("caminho: abrir a lista não marcou Candidatos ✓");
      r.textos_pequenos_candidatos = textosPequenos(document.getElementById("aba-prospectar")).slice(0, 10);
      if (r.textos_pequenos_candidatos.length) falha("texto menor que 11 px na vista Candidatos: " + r.textos_pequenos_candidatos.slice(0, 3).join("; "));
      ativarAba("prospectar", "mapa");
      await aguardarLayout();
      const cartao = document.getElementById("pr-cartao-area");
      if (!cartao || cartao.classList.contains("hidden")) falha("Mapa: o cartão da área não apareceu depois do círculo");

      // 2. Raio-X do lote: só o quarteirão do foco, travado; Simulador recebe o mesmo terreno.
      await ativarAba("lote");
      const lt = chamarGancho("lote", "estadoTela");
      r.tela_lote = lt;
      if (!lt.aberto || lt.aberto !== ref.lote) falha("o Raio-X não abriu o lote em foco");
      if (!(lt.quarteirao.n >= 1) || !lt.quarteirao.todos_da_quadra) falha("o mapa do Raio-X mostrou lote fora da quadra do foco");
      if (!lt.quarteirao.aberto_destacado) falha("o lote em foco não ficou destacado no quarteirão");
      if (!lt.travado) falha("o mapa do Raio-X não ficou travado na quadra");
      if (!lt.texto.includes(ref.vgv_texto)) falha("o Raio-X não mostrou o VGV potencial de " + ref.vgv_texto);
      if (!lt.texto.includes("Área do desenho")) falha("o Raio-X não mostrou a área do desenho ao lado do cadastro");
      r.caminho_apos_terreno = feitos();
      if (!r.caminho_apos_terreno.includes("Terreno")) falha("caminho: abrir o Terreno não marcou Terreno ✓");
      if (r.caminho_apos_terreno.includes("Simulador")) falha("caminho: Simulador ✓ sem ter simulado");
      await ativarAba("simulador");
      const sm1 = chamarGancho("simulador", "estadoTela");
      r.tela_simulador_foco = sm1.terreno;
      if (!sm1.terreno || !mesmosIds(sm1.terreno.ids, [ref.lote])) falha("o Simulador não recebeu o lote em foco");

      // 3. Foco numa dupla escolhida na tabela do Prospectar: atravessa o Raio-X e o Simulador.
      await ativarAba("prospectar");
      await chamarGancho("prospectar", "filtrar", "dupla");
      r.dupla_escolhida = await chamarGancho("prospectar", "selecionarPrimeira", "dupla");
      await chamarGancho("prospectar", "filtrar", "todas");
      r.foco_dupla = foco ? { tipo: foco.tipo, ids: foco.ids } : null;
      if (!foco || foco.tipo !== "dupla") falha("a linha da dupla não pôs a dupla em foco");
      const idsDupla = foco ? foco.ids : [];
      // Comparar: o ☆ do detalhe põe o terreno na comparação, o trilho habilita a aba e a página mostra o cartão.
      const btnCmp = Array.from(document.querySelectorAll("#pr-detalhe button")).find((b) => b.textContent.includes("Comparar"));
      if (!btnCmp) falha("o detalhe do candidato não tem o botão ☆ Comparar");
      else {
        btnCmp.click();
        await proximoQuadro();
        const itemTrilho = document.querySelector('#rail .aba-botao[data-aba="comparar"]');
        r.comparar = { na_lista: window.RaioX.comparar.lista().length, trilho_habilitado: itemTrilho ? !itemTrilho.disabled : null };
        if (window.RaioX.comparar.lista().length !== 1) falha("☆ Comparar não pôs o terreno na comparação");
        if (!itemTrilho || itemTrilho.disabled) falha("o trilho não habilitou a aba Comparar");
        await ativarAba("comparar");
        await proximoQuadro();
        r.comparar.cartoes = document.querySelectorAll("#cp-corpo .cp-card").length;
        if (r.comparar.cartoes !== 1) falha("a aba Comparar não mostrou o cartão do terreno marcado");
        window.RaioX.comparar.limpar();
        await ativarAba("prospectar");
      }
      await ativarAba("lote");
      const ltDupla = chamarGancho("lote", "estadoTela");
      r.tela_lote_dupla = { aberto: ltDupla.aberto, composicao: ltDupla.composicao };
      if (ltDupla.aberto !== idsDupla[0] || ltDupla.composicao !== 2) falha("o Raio-X não mostrou a dupla em foco (lote 1 de 2)");
      await ativarAba("simulador");
      const smDupla = chamarGancho("simulador", "estadoTela");
      r.tela_simulador_dupla = smDupla.terreno;
      if (!smDupla.terreno || smDupla.terreno.tipo !== "dupla" || !mesmosIds(smDupla.terreno.ids, idsDupla)) falha("o Simulador não recebeu a dupla em foco");

      // 4. Área pronta de referência, detalhe da dupla, modo "Todos os lotes".
      await ativarAba("prospectar");
      let t0 = performance.now();
      await chamarGancho("prospectar", "usarAreaPronta", ref.area_pronta);
      r.tempo_area_pronta_s = Math.round((performance.now() - t0) / 100) / 10;
      const mt = chamarGancho("prospectar", "estadoTela");
      r.tela_area_pronta = { contagens: mt.contagens, area: mt.area, resumo_passo: mt.resumo_area };
      if (!mt.area.includes(ref.area_pronta) || !mt.area.includes("km²")) falha("a barra do mapa não diz a área usada e o tamanho");
      if (JSON.stringify(mt.contagens) !== JSON.stringify(ref.contagens_area_pronta)) falha("área pronta diferente da referência " + JSON.stringify(ref.contagens_area_pronta) + ": " + JSON.stringify(mt.contagens));
      await chamarGancho("prospectar", "filtrar", "dupla");
      await chamarGancho("prospectar", "selecionarPrimeira", "dupla");
      await chamarGancho("prospectar", "filtrar", "todas");
      const det = chamarGancho("prospectar", "estadoTela").selecionado;
      if (!det.includes("Lotes que compõem") || !det.includes("Soma da área computável")) falha("o detalhe da dupla não abriu com a conta");
      t0 = performance.now();
      await chamarGancho("prospectar", "definirModo", "todos");
      r.tempo_modo_todos_s = Math.round((performance.now() - t0) / 100) / 10;
      const todos = chamarGancho("prospectar", "estadoTela");
      r.tela_modo_todos = { linhas: todos.linhas, total_filtrado: todos.total_filtrado };
      if (!(todos.linhas === 100 && todos.total_filtrado > 70000)) falha("o modo 'Todos os lotes' não paginou a área inteira");
      r.tela_todos_mapa_z17 = await chamarGancho("prospectar", "desenharTodosEm", -23.50, -46.42, 17);
      if (!(r.tela_todos_mapa_z17.lotes_desenhados > 1000)) falha("o mapa do modo 'Todos os lotes' não desenhou os lotes no zoom 17");
      // HUD sem sobreposição em todos os tamanhos e combinações de painéis
      await chamarGancho("prospectar", "definirModo", "oportunidades");
      r.hud_sobreposicoes = await testarSobreposicoesHud();
      for (const [par, onde] of Object.entries(r.hud_sobreposicoes.problemas)) falha("HUD sobreposto: " + par + " (" + onde.length + " casos, ex.: " + onde.slice(0, 2).join("; ") + ")");
      await chamarGancho("prospectar", "definirModo", "oportunidades");
      const volta = chamarGancho("prospectar", "estadoTela");
      if (volta.linhas !== 15) falha("'Só oportunidades' não voltou às 15 primeiras: " + volta.linhas);

      // 5. Ferramentas pelo teclado: R marca o raio (clicar e ir), D desenha, L volta.
      await chamarGancho("prospectar", "teclar", "r");
      const comR = chamarGancho("prospectar", "estadoTela");
      r.ferramenta_r = { ferramenta: comR.ferramenta, cursor: comR.cursor };
      if (comR.ferramenta !== "raio" || comR.cursor !== "crosshair") falha("a tecla R não ligou 'Marcar raio' com cursor de mira");
      r.ponto_previa_ok = await chamarGancho("prospectar", "marcarPontoEm", -23.495, -46.415, 1000);
      const pt = chamarGancho("prospectar", "estadoTela");
      r.tela_ponto = { area: pt.area, contagens: pt.contagens };
      if (!r.ponto_previa_ok) falha("o círculo do ponto marcado não apareceu com o raio pedido");
      if (!pt.area.includes("ponto marcado") || !pt.area.includes("3,14 km²")) falha("a barra do mapa não diz o círculo do ponto marcado: " + pt.area);
      await chamarGancho("prospectar", "teclar", "d");
      const comD = chamarGancho("prospectar", "estadoTela");
      r.ferramenta_d = { ferramenta: comD.ferramenta, cursor: comD.cursor };
      if (comD.ferramenta !== "desenho" || comD.cursor !== "crosshair") falha("a tecla D não ligou 'Desenhar área'");
      const quadrado = [[-23.490, -46.420], [-23.490, -46.410], [-23.500, -46.410], [-23.500, -46.420]];
      r.desenho_vertices = await chamarGancho("prospectar", "desenharAreaEm", quadrado, "Autoteste desenho");
      const ds = chamarGancho("prospectar", "estadoTela");
      r.tela_desenho = { area: ds.area, ferramenta_depois: ds.ferramenta };
      if (r.desenho_vertices !== 4) falha("o desenho deveria ter 4 pontos (o duplo clique não pode repetir ponto), teve " + r.desenho_vertices);
      if (!ds.area.includes("área desenhada") || !ds.area.includes("km²")) falha("a barra do mapa não diz a área desenhada: " + ds.area);
      const regs = await chamar("prospectar_listar_regioes");
      r.desenho_salvo = regs.ok && regs.regioes.some((x) => x.id === "autoteste-desenho");
      if (!r.desenho_salvo) falha("a área desenhada não foi salva como região");
      await chamar("prospectar_excluir_regiao", "autoteste-desenho");
      // Isócrona [I] (offline): só confere o desenho quando o mapa de ruas já foi baixado neste PC.
      await chamarGancho("prospectar", "teclar", "i");
      const comI = chamarGancho("prospectar", "estadoTela");
      r.ferramenta_i = { ferramenta: comI.ferramenta, cursor: comI.cursor };
      if (comI.ferramenta !== "isocrona" || comI.cursor !== "crosshair") falha("a tecla I não ligou 'Isócrona' com cursor de mira");
      const estIso = await chamar("isocronas_estado");
      if (!estIso.ok || (estIso.modos || []).length !== 3) falha("isócronas: o estado não trouxe os 3 modos");
      if (estIso.ok && estIso.pronta) {
        const iso = await chamarGancho("prospectar", "isocronaEm", -23.5003, -46.4326, "a_pe", [15, 30, 60]);
        r.isocrona = iso;
        if (iso.feicoes.length !== 3 || !iso.desenhada) falha("isócrona: não desenhou as 3 áreas (15, 30 e 60 min)");
        const km = Object.fromEntries(iso.feicoes.map((f) => [f.minutos, f.km2]));
        if (!(km[60] > km[30] && km[30] > km[15] && km[15] > 0)) falha("isócrona: as áreas não crescem com o tempo: " + JSON.stringify(km));
        if (!iso.pode_prospectar || !iso.tempos_prospectar.includes("15")) falha("isócrona: 'Prospectar nesta área' deveria aceitar os 15 min a pé");
        await chamarGancho("prospectar", "prospectarIsocrona", 15);
        const pi = chamarGancho("prospectar", "estadoTela");
        r.isocrona_prospectada = { area: pi.area, contagens: pi.contagens };
        if (!pi.area.includes("km²")) falha("isócrona: a barra do mapa não mostrou a área prospectada: " + pi.area);
        const lim = chamarGancho("prospectar", "limparIsocrona");
        if (lim.camada || lim.habilitado) falha("isócrona: o botão Limpar não tirou as áreas do mapa");
        const car = await chamarGancho("prospectar", "isocronaEm", -23.5003, -46.4326, "carro", [60]);
        if (car.pode_prospectar) falha("isócrona: 1 h de carro (cidade toda) não deveria poder prospectar");
        chamarGancho("prospectar", "limparIsocrona");
      } else {
        r.isocrona = "pulado: mapa de ruas não baixado neste PC";
      }
      const camadasFim = await ligarTodasAsCamadas("com área e isócrona");
      r.camadas_ligadas = camadasFim.resultado;
      camadasFim.falhas.forEach(falha);
      await chamarGancho("prospectar", "teclar", "l");
      const comL = chamarGancho("prospectar", "estadoTela");
      if (comL.ferramenta !== "lote") falha("a tecla L não voltou para 'Escolher lote'");
    } catch (e) {
      falha("fluxo da tela: " + mensagemDeErro(e));
    } finally {
      premissas = originais;
    }

    // Simulador pela busca da aba (põe o lote em foco): Fs vazio em R2V marca o campo; Fs 1 simula.
    premissas = Object.assign({}, teste, { raio_entorno_m: originais.raio_entorno_m });
    try {
      await ativarAba("simulador");
      await chamarGancho("simulador", "buscar", ref.lote);
      if (!foco || !mesmosIds(foco.ids, [ref.lote])) falha("a busca do Simulador não pôs o lote em foco");
      chamarGancho("simulador", "definirCampo", "fs", "");
      await chamarGancho("simulador", "simular");
      const semFs = chamarGancho("simulador", "estadoTela");
      r.simulador_sem_fs = { mensagem: semFs.mensagem, campos_com_erro: semFs.campos_com_erro };
      if (!semFs.mensagem.includes("Fator Social (Fs)") || !semFs.campos_com_erro.includes("fs")) falha("simulador: Fs vazio em R2V não marcou o campo Fs");
      chamarGancho("simulador", "definirCampo", "fs", "1");
      await chamarGancho("simulador", "simular");
      const sm = chamarGancho("simulador", "estadoTela");
      r.simulador = { terreno: sm.terreno, linhas_dre: sm.linhas_dre, exportar_habilitado: sm.exportar_habilitado, mensagem: sm.mensagem };
      if (!sm.terreno || !sm.terreno.zona || !(sm.terreno.area_liquida_m2 > ref.area_min_m2)) falha("simulador: o topo não mostrou o terreno de referência");
      if (!(sm.linhas_dre >= 7) || !sm.exportar_habilitado || !sm.resultado.replace(/\s/g, " ").includes(ref.vgv_texto)) falha("simulador: o resultado do lote de referência não apareceu com a DRE e o VGV " + ref.vgv_texto);
      r.caminho_apos_simular = window.RaioX.estadoFluxo().filter((p) => p.feito).map((p) => p.rotulo);
      if (!r.caminho_apos_simular.includes("Simulador")) falha("caminho: simular não marcou Simulador ✓");
      // U6: nenhum rótulo do Simulador cortado
      const cortados = Array.from(document.querySelectorAll("#aba-simulador label, #aba-simulador .rotulo-texto")).filter((e) => e.offsetWidth && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent.trim().slice(0, 30));
      r.simulador_rotulos_cortados = cortados;
      if (cortados.length) falha("simulador: rótulos cortados: " + cortados.slice(0, 4).join("; "));
    } catch (e) {
      falha("simulador pela tela: " + mensagemDeErro(e));
    } finally {
      premissas = originais;
    }

    // B4/U9: cada item do trilho, ao ser clicado, fica como o único selecionado
    r.trilho = [];
    for (const b of Array.from(document.querySelectorAll("#rail .aba-botao"))) {
      if (b.disabled) continue;
      b.click();
      await proximoQuadro();
      const sel = Array.from(document.querySelectorAll('#rail .aba-botao[aria-selected="true"]'));
      const ok = sel.length === 1 && sel[0] === b;
      r.trilho.push({ item: b.textContent.trim(), ok });
      if (!ok) falha("trilho: ao abrir " + b.textContent.trim() + " ficaram selecionados " + sel.map((x) => x.textContent.trim()).join(", "));
    }

    // Rolagem horizontal de cada painel, aba por aba (só tabelas podem rolar de lado).
    r.rolagem_horizontal = {};
    for (const nome of abas.keys()) {
      await ativarAba(nome);
      await proximoQuadro();
      const achados = rolagemHorizontal();
      r.rolagem_horizontal[nome] = achados;
      for (const a of achados) if (!a.permitido) falha("rolagem horizontal na aba " + nome + ": " + a.painel + " (" + a.largura + " > " + a.visivel + " px)");
    }

    // Volta o backend às premissas da tela e tira o foco de teste.
    if (premissas) await chamar("lote_recalcular", premissas);
    await limparFoco();
    await ativarAba("prospectar");
    r.faixas_de_erro_visiveis = Array.from(document.querySelectorAll("[data-erro-aba]:not(.hidden), #comum-erro:not(.hidden)")).map((f) => f.textContent);
    r.fim = new Date().toISOString();
    r.ok = r.falhas.length === 0 && r.faixas_de_erro_visiveis.length === 0;
    await chamar("registrar_autoteste", r);
  }

  // --- Início ---
  async function aoPonteProntas() {
    const modo = await chamar("modo");
    const emAutoteste = Boolean(modo.ok && modo.autoteste);
    if (modo.ok && modo.instalado) aplicarModoInstalado();
    try { ligarDownloadCidade(); } catch (e) { /* o download da cidade é opcional */ }
    const res = await chamar("ler_premissas");
    if (res.ok) {
      premissas = res.premissas;
      if (!emAutoteste) {
        const iniciais = {};
        if (premissas.preco_m2 == null && premissas.ticket_unidade == null) iniciais.preco_m2 = 7000;
        if (!Array.isArray(premissas.retiradas) || premissas.retiradas.length === 0) {
          iniciais.retiradas = ["melhoramento", "alta_tensao", "duto"];
        }
        if (Object.keys(iniciais).length > 0) {
          const salvou = await chamar("salvar_premissas", Object.assign({}, premissas, iniciais));
          if (salvou.ok) premissas = salvou.premissas;
        }
      }
      sincronizarFormularioPremissas();
    } else {
      mostrarMsg(premissasForm.status, "Não consegui ler as premissas salvas: " + res.erro, "erro");
    }
    for (const nome of abas.keys()) chamarGancho(nome, "aoPonteProntas");
    if (premissas) for (const nome of abas.keys()) chamarGancho(nome, "aoMudarPremissas", "carga");

    avisoVersaoNova();  // fora do programa empacotado não vai à rede: só mostra o número da versão
    if (!emAutoteste) avisoDadosAntigos();
    if (emAutoteste) await autoteste();
  }

  window.addEventListener("error", (e) => mostrarErroComum("Erro inesperado na tela: " + (e.message || "desconhecido")));

  // A tela começa abaixo da casca de cima (topo + avisos). A altura dela muda quando um aviso aparece ou some,
  // ou quando a escala da interface muda; medida aqui, vira --alto-cima e todas as abas descem junto.
  function acompanharCascaDeCima() {
    const casca = document.getElementById("casca-cima");
    const medir = () => document.documentElement.style.setProperty("--alto-cima", Math.ceil(casca.getBoundingClientRect().bottom + 8) + "px");
    new ResizeObserver(medir).observe(casca);
    medir();
  }

  document.addEventListener("DOMContentLoaded", () => {
    acompanharCascaDeCima();
    try {
      iniciarPremissas();
      iniciarBarraFoco();
    } catch (e) {
      mostrarErroComum("A parte comum não iniciou: " + mensagemDeErro(e));
    }
    iniciarAbas();
    iniciarSoltar();
    let ponteIniciada = false;
    const iniciarPonte = () => { if (!ponteIniciada) { ponteIniciada = true; aoPonteProntas(); } };
    if (window.pywebview && window.pywebview.api) iniciarPonte();
    else window.addEventListener("pywebviewready", iniciarPonte, { once: true });
  });

  window.RaioX = {
    instalado: false,
    el, fmt, COR, formatarSQL, parsearNumeroDigitado, mostrarMsg, esconderMsg, mensagemDeErro, carregandoLinha, listaOpcoes,
    chamar, registrarAba, pedir, ativarAba, criarMapa, lerArquivoBase64, aplicarTema,
    definirFluxo(area, n, idArea) {
      if (idArea !== undefined && idArea !== fluxo.idArea) { fluxo.idArea = idArea; fluxo.listaVista = abaAtiva === "prospectar" && vistaAtual === "candidatos"; }
      fluxo.area = Boolean(area); fluxo.n = n || 0;
      if (!fluxo.area) fluxo.listaVista = false;
      atualizarFluxo();
    },
    marcarSimulado() { fluxo.simulou = true; atualizarFluxo(); },
    estadoFluxo() {
      return Array.from(document.querySelectorAll("#caminho .passo")).map((b) => ({ rotulo: b.textContent.replace(/^(✓|\d) /, ""), feito: b.dataset.feito === "1", atual: b.classList.contains("atual") }));
    },
    vista() { return vistaAtual; },
    comparar: {
      lista() { return Array.from(comparacao.values()); },
      tem(chave) { return comparacao.has(chave); },
      alternar(retrato) {
        if (comparacao.has(retrato.chave)) comparacao.delete(retrato.chave); else comparacao.set(retrato.chave, retrato);
        atualizarFluxo();
        chamarGancho("comparar", "aoMudarLista");
        return comparacao.has(retrato.chave);
      },
      remover(chave) { comparacao.delete(chave); atualizarFluxo(); chamarGancho("comparar", "aoMudarLista"); },
      limpar() { comparacao.clear(); atualizarFluxo(); chamarGancho("comparar", "aoMudarLista"); }
    },
    definirSecao(nome) { secaoAtual = nome; atualizarFluxo(); },
    abrirSecaoConfiguracoes(secao) {
      ativarAba("configuracoes");
      if (window.RaioX.abrirSecaoConfiguracoesAba) window.RaioX.abrirSecaoConfiguracoesAba(secao);
    },
    premissas: {
      atuais() { return premissas ? Object.assign({}, premissas) : null; },
      alterar: alterarPremissas,
      faltandoParaVgv
    },
    foco: {
      atual() { return foco; },
      definir: definirFoco,
      limpar: limparFoco,
      mesmosIds
    }
  };
})();
