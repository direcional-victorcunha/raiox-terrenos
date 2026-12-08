// Aba "Simulador": layout v3 com painéis flutuando sobre o mapa Leaflet do lote.
// Formulário em grade de cartões à esquerda (Terreno, Projeto, Outorga, Custos e margem, Alavancas);
// resultado à direita: resíduo grande, 3 cartões (Limites de CA, Área construída, Outorga), DRE, alertas,
// regras e fontes, com saídas no cabeçalho.
(function () {
  "use strict";
  const { el, fmt, parsearNumeroDigitado, mostrarMsg, esconderMsg, chamar, carregandoLinha, listaOpcoes } = window.RaioX;
  const focoComum = window.RaioX.foco;

  const fmtCampo = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 4 });
  const fmtPct = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const REGIMES = [["R2V_LIVRE", "R2V livre"], ["EHMP", "EHMP"], ["EHIS", "EHIS"]];

  // Campos do formulário (nomes = EntradaSimulador).
  // Ordem visual layout v3: Terreno | Projeto | Outorga | Custos e margem, e Alavancas ocupando a largura toda.
  const GRUPOS = [
    ["Terreno", [
      { nome: "area_liquida_m2", rotulo: "Área líquida do lote (m²)", erro: /Área líquida/ },
      { nome: "area_construida_existente_m2", rotulo: "Área construída existente (m²)", ajuda: "entra na demolição", erro: /construída existente/ }
    ]],
    ["Projeto", [
      { nome: "regime", rotulo: "Regime", tipo: "regime", erro: /Regime/ },
      { nome: "alvo", tipo: "alvo" },
      { nome: "ca_alvo", dica: "Coeficiente de aproveitamento: quantas vezes a área do terreno pode virar área computável. Teto = CA máximo da zona (LPUOS, Quadro 3).", rotulo: "CA alvo", opcional: true, erro: /CA alvo/ },
      { nome: "area_computavel_alvo_m2", dica: "Área que conta no CA. Alternativa ao CA alvo: informe uma das duas.", rotulo: "Área computável alvo (m²)", opcional: true, erro: /computável alvo|area_computavel_alvo/ },
      { nome: "area_privativa_media_m2", dica: "Área média de cada unidade. Unidades = área computável ÷ este valor.", rotulo: "Área privativa média (m²/UH)", erro: /privativa média/ },
      { nome: "n_unidades", rotulo: "Nº de unidades", opcional: true, inteiro: true, placeholder: "automático: computável ÷ área privativa", erro: /unidades/ },
      { nome: "via_acesso_largura_m", rotulo: "Largura da via de acesso (m)", erro: /via de acesso/ },
      { nome: "preco_m2", rotulo: "Preço por m² (R$)", erro: /Preço por m²/ }
    ]],
    ["Outorga", [
      { nome: "v_reais", dica: "Valor do m² de terreno do Cadastro de Valor de Terreno (Quadro 14 do PDE). Entra na contrapartida da outorga.", rotulo: "Valor do m² (V), Quadro 14 (R$)", erro: /\(V\)/ },
      { nome: "fp", dica: "Fator de planejamento (Quadro 6 do PDE): varia por macroárea e uso.", rotulo: "Fator de planejamento (Fp)", erro: /\(Fp\)/ },
      { nome: "fs", dica: "Fator social (Quadro 5 do PDE): reduz a outorga para usos de interesse social; EHIS = 0.", rotulo: "Fator social (Fs)", opcional: true, erro: /\(Fs\)/ }
    ]],
    ["Custos e margem", [
      { nome: "custo_obra_m2", rotulo: "Custo de obra (R$/m²)", erro: /[Cc]usto de obra/ },
      { nome: "custo_demolicao_m2", rotulo: "Custo de demolição (R$/m²)", erro: /[Cc]usto de demolição/ },
      { nome: "margem_lucro_desejada", dica: "Lucro sobre o VGV que o projeto precisa entregar. Entra antes do resíduo.", rotulo: "Margem de lucro desejada (%)", pct: true, erro: /[Mm]argem/ },
      { nome: "custo_terreno", dica: "Se informar, o programa calcula o lucro com este preço de terreno no lugar do resíduo.", rotulo: "Custo do terreno (R$)", opcional: true, placeholder: "opcional: dá o lucro projetado", erro: /[Cc]usto do terreno/ }
    ]],
    ["Alavancas", [
      { nome: "opcao_sem_vaga", dica: "Art. 62 da LPUOS: sem vagas, a área não computável fica estimada em 10% da computável.", rotulo: "Opção sem vaga (art. 62)", tipo: "bool" },
      { nome: "cota_solidariedade", rotulo: "Cota de solidariedade", tipo: "bool" },
      { nome: "doacao_calcada_m2", rotulo: "Doação de calçada (m²)", ajuda: "só gera desconto em zona de eixo", erro: /calçada/ },
      { nome: "fruicao_publica_m2", rotulo: "Fruição pública (m²)", erro: /[Ff]ruição/ }
    ]]
  ];
  const CAMPOS = GRUPOS.flatMap((g) => g[1]).filter((c) => c.tipo !== "alvo");

  function iniciar(ctx) {
    const $ = ctx.$;
    const inputBusca = $("sm-busca");
    const btnBuscar = $("sm-btn-buscar");
    const msg = $("sm-mensagem");
    const candidatosEl = $("sm-candidatos");
    const terrenoEl = $("sm-terreno");
    const form = $("sm-form");
    const formAcoes = $("sm-form-acoes");
    const btnSimular = $("sm-btn-simular");
    const btnIniciais = $("sm-btn-iniciais");
    const resultadoEl = $("sm-resultado");
    const btnResumo = $("sm-btn-resumo");
    const btnExcel = $("sm-btn-excel");
    const btnPasta = $("sm-btn-pasta");
    const acoesMsg = $("sm-acoes-msg");
    const reservaClip = $("sm-clipboard-reserva");
    const textareaResumo = $("sm-textarea-resumo");
    const fontesEl = $("sm-fontes");
    const fontesLista = $("sm-fontes-lista");
    const SELOS = { conferida: "✅", leitura_ia: "🟡", aproximacao: "⚙" };

    // --- Injeção do Mapa Leaflet da aba Simulador (v3) ---
    const gradeSim = ctx.raiz.querySelector(".grade-sim");
    if (gradeSim && !ctx.raiz.querySelector("#sm-mapa")) {
      const painelMapa = el("section", "painel mapa-painel");
      painelMapa.id = "sm-mapa-painel";
      painelMapa.setAttribute("aria-label", "Mapa do terreno");

      const divMapa = el("div", "mapa");
      divMapa.id = "sm-mapa";
      painelMapa.appendChild(divMapa);

      const mapaCamadas = el("div", "mapa-camadas");
      const btnCamadas = el("button", "bt", "Camadas");
      btnCamadas.id = "sm-btn-camadas";
      btnCamadas.type = "button";
      btnCamadas.setAttribute("aria-expanded", "false");
      btnCamadas.setAttribute("aria-controls", "sm-camadas-painel");
      mapaCamadas.appendChild(btnCamadas);

      const painelCamadasEl = el("div", "camadas-painel hidden");
      painelCamadasEl.id = "sm-camadas-painel";
      const erroCamadas = el("div", "campo-erro hidden");
      erroCamadas.id = "sm-camadas-erro";
      painelCamadasEl.appendChild(erroCamadas);

      const chkLabel = el("label", "chk");
      const chkSat = el("input");
      chkSat.type = "checkbox";
      chkSat.id = "sm-chk-satelite";
      chkSat.checked = true;
      chkLabel.appendChild(chkSat);
      chkLabel.appendChild(el("span", null, " Fundo de satélite"));
      painelCamadasEl.appendChild(chkLabel);

      painelCamadasEl.appendChild(el("div", "grupo-rot", "Ver no mapa"));
      const listaVer = el("div", "lista-chk");
      listaVer.id = "sm-camadas-ver";
      painelCamadasEl.appendChild(listaVer);
      mapaCamadas.appendChild(painelCamadasEl);
      painelMapa.appendChild(mapaCamadas);

      const avisosMapa = el("div", "avisos-mapa");
      const tileAviso = el("div", "aviso-mapa hidden", "Sem fundo de satélite (sem internet?)");
      tileAviso.id = "sm-tile-aviso";
      const mapaAviso = el("div", "aviso-mapa hidden");
      mapaAviso.id = "sm-mapa-aviso";
      avisosMapa.appendChild(tileAviso);
      avisosMapa.appendChild(mapaAviso);
      painelMapa.appendChild(avisosMapa);

      gradeSim.insertBefore(painelMapa, gradeSim.firstChild);
    }

    const mapa = window.RaioX.criarMapa(ctx, "sm", []);
    let camadaTerreno = null;

    // --- Reorganização visual dos cabeçalhos nos painéis flutuantes ---
    const painelEsq = ctx.raiz.querySelector(".sm-parametros");
    if (painelEsq && !painelEsq.querySelector(".sm-cabecalho-painel")) {
      const cabEsq = el("div", "sm-cabecalho-painel");
      cabEsq.appendChild(el("span", null, "Parâmetros"));
      painelEsq.insertBefore(cabEsq, painelEsq.firstChild);
    }

    const painelDir = ctx.raiz.querySelector(".sm-resultado-painel");
    if (painelDir && !painelDir.querySelector(".sm-cabecalho-painel")) {
      const cabDir = el("div", "sm-cabecalho-painel");
      cabDir.appendChild(el("span", null, "Resultado"));
      painelDir.insertBefore(cabDir, painelDir.firstChild);
    }
    // Saídas: barra fixa no rodapé do painel de resultado, igual à do Terreno (mesmos nomes de botão)
    btnResumo.textContent = "Copiar resumo";
    btnExcel.textContent = "Excel";
    btnPasta.textContent = "Abrir pasta";

    fontesEl.addEventListener("toggle", async () => {
      if (!fontesEl.open || fontesLista.childElementCount) return;
      const res = await chamar("regras_fontes");
      if (!res.ok) { fontesLista.replaceChildren(el("p", "msg erro", res.erro)); return; }
      for (const r of res.regras) {
        const item = el("div", "fonte-regra");
        item.appendChild(el("strong", null, (SELOS[r.selo] || "") + " " + r.tema));
        item.appendChild(el("div", null, r.regra));
        item.appendChild(el("div", "nota", "Fonte: " + r.fonte + (r.link ? " · " + r.link : "")));
        item.appendChild(el("div", "nota", "Como lemos: " + r.interpretacao));
        fontesLista.appendChild(item);
      }
    });

    let terreno = null;        // descrição do terreno vinda do Python
    let simulado = false;      // há resultado válido para os parâmetros na tela
    let pendente = true;       // o foco mudou e a aba ainda não carregou
    let carga = null;          // promessa da última carga (o autoteste espera por ela)
    let contadorReq = 0;
    const entradas = {};       // nome -> { input, erro, campo, origem }
    let radioCa = null, radioArea = null, notaFs = null, notaRegime = null;

    const mensagem = (t, tipo) => mostrarMsg(msg, t, tipo);
    const limparMensagem = () => esconderMsg(msg);
    const acoes = (t, tipo) => mostrarMsg(acoesMsg, t, tipo);
    function limparAcoes() { esconderMsg(acoesMsg); reservaClip.classList.add("hidden"); }

    function premissasOuErro() {
      const p = window.RaioX.premissas.atuais();
      if (!p) throw new Error("as premissas ainda não foram lidas; aguarde a ponte com o Python");
      return p;
    }

    function desenharTerrenoNoMapa() {
      if (camadaTerreno) {
        mapa.map.removeLayer(camadaTerreno);
        camadaTerreno = null;
      }
      const geojson = (terreno && terreno.geojson) || (focoComum.atual() && focoComum.atual().geojson);
      if (!geojson) return;
      camadaTerreno = L.geoJSON(geojson, {
        pane: "foco",
        renderer: mapa.rendFoco,
        style: {
          color: window.RaioX.COR ? window.RaioX.COR.foco : "#f06a28",
          weight: 3,
          dashArray: "4 2",
          fillColor: window.RaioX.COR ? window.RaioX.COR.foco : "#f06a28",
          fillOpacity: 0.22
        }
      }).addTo(mapa.map);
      const bounds = camadaTerreno.getBounds();
      if (bounds.isValid()) {
        mapa.map.fitBounds(bounds, { padding: [60, 60], maxZoom: 18, animate: false });
      }
    }

    // --- Formulário em Grade ---
    function montarFormulario() {
      form.replaceChildren();
      for (const [titulo, campos] of GRUPOS) {
        const bloco = el("fieldset", "sm-grupo" + (titulo === "Alavancas" ? " sm-grupo-alavancas" : ""));
        bloco.appendChild(el("legend", null, titulo));

        if (titulo === "Projeto") {
          // Linha 1: Regime e Alvo
          const l1 = el("div", "sm-linha2");
          l1.appendChild(criarCampo(campos[0])); // regime
          l1.appendChild(montarAlvo());          // alvo
          bloco.appendChild(l1);

          // Linha 2: CA alvo e Área computável alvo
          const l2 = el("div", "sm-linha2");
          l2.appendChild(criarCampo(campos[2])); // ca_alvo
          l2.appendChild(criarCampo(campos[3])); // area_computavel_alvo_m2
          bloco.appendChild(l2);

          // Linha 3: Área privativa média e Unidades
          const l3 = el("div", "sm-linha2");
          l3.appendChild(criarCampo(campos[4])); // area_privativa_media_m2
          l3.appendChild(criarCampo(campos[5])); // n_unidades
          bloco.appendChild(l3);

          // Linha 4: Via de acesso e Preço por m²
          const l4 = el("div", "sm-linha2");
          l4.appendChild(criarCampo(campos[6])); // via_acesso_largura_m
          l4.appendChild(criarCampo(campos[7])); // preco_m2
          bloco.appendChild(l4);
        } else if (titulo === "Outorga") {
          // Linha 1: V e Fp
          const l1 = el("div", "sm-linha2");
          l1.appendChild(criarCampo(campos[0])); // v_reais
          l1.appendChild(criarCampo(campos[1])); // fp
          bloco.appendChild(l1);
          // Linha 2: Fs
          bloco.appendChild(criarCampo(campos[2])); // fs
        } else if (titulo === "Custos e margem") {
          // Linha 1: Obra e Demolição
          const l1 = el("div", "sm-linha2");
          l1.appendChild(criarCampo(campos[0])); // custo_obra_m2
          l1.appendChild(criarCampo(campos[1])); // custo_demolicao_m2
          bloco.appendChild(l1);
          // Linha 2: Margem e Terreno
          const l2 = el("div", "sm-linha2");
          l2.appendChild(criarCampo(campos[2])); // margem_lucro_desejada
          l2.appendChild(criarCampo(campos[3])); // custo_terreno
          bloco.appendChild(l2);
        } else if (titulo === "Alavancas") {
          // Linha 1: Sem vaga e Cota de solidariedade
          const l1 = el("div", "sm-linha2");
          l1.appendChild(criarCampo(campos[0])); // opcao_sem_vaga
          l1.appendChild(criarCampo(campos[1])); // cota_solidariedade
          bloco.appendChild(l1);
          // Linha 2: Doação de calçada e Fruição pública
          const l2 = el("div", "sm-linha2");
          l2.appendChild(criarCampo(campos[2])); // doacao_calcada_m2
          l2.appendChild(criarCampo(campos[3])); // fruicao_publica_m2
          bloco.appendChild(l2);
        } else {
          // Terreno e outros
          for (const c of campos) {
            bloco.appendChild(criarCampo(c));
          }
        }
        form.appendChild(bloco);
      }
      entradas.regime.input.addEventListener("change", ctx.proteger(ajustarFs));
    }

    function criarCampo(c) {
      const linha = el("div", "sm-campo");
      let input;
      const origem = el("span", "i", "ⓘ");
      const dicaBase = [c.dica, c.ajuda].filter(Boolean).join(" · ");
      if (dicaBase) origem.title = dicaBase;
      origem.style.display = dicaBase ? "inline-flex" : "none";

      if (c.tipo === "bool") {
        const rot = el("label", "chk");
        input = el("input");
        input.type = "checkbox";
        rot.appendChild(input);
        const spanTxt = el("span", "rotulo-texto", c.rotulo);
        rot.appendChild(spanTxt);
        rot.appendChild(origem);
        linha.appendChild(rot);
      } else {
        const rot = el("label");
        rot.htmlFor = "sm-c-" + c.nome;
        const spanTxt = el("span", "rotulo-texto", c.rotulo);
        rot.appendChild(spanTxt);
        rot.appendChild(origem);
        linha.appendChild(rot);

        if (c.tipo === "regime") {
          input = el("select");
          for (const [v, t] of REGIMES) {
            const o = el("option", null, t);
            o.value = v;
            input.appendChild(o);
          }
        } else {
          input = el("input");
          input.type = "text";
          input.inputMode = "decimal";
          if (c.placeholder) input.placeholder = c.placeholder;
        }
        linha.appendChild(input);
      }
      input.id = "sm-c-" + c.nome;

      if (c.nome === "fs") {
        notaFs = origem;
        const chips = el("div", "sm-chips-fs");
        for (const [val, txt] of [["1", "Fs 1,0"], ["0,85", "Fs 0,85"], ["0,4", "Fs 0,4"]]) {
          const b = el("button", "chip-atalho", txt);
          b.type = "button";
          b.addEventListener("click", ctx.proteger(() => {
            if (input.disabled) return;
            input.value = val;
            aoEditar();
          }));
          chips.appendChild(b);
        }
        linha.appendChild(chips);
      }

      if (c.nome === "regime") {
        notaRegime = origem;
      }

      const erro = el("div", "campo-erro hidden");
      linha.appendChild(erro);
      entradas[c.nome] = { input, erro, campo: c, origem };

      input.addEventListener(c.tipo === "bool" || c.tipo === "regime" ? "change" : "input", ctx.proteger(aoEditar));
      if (c.tipo !== "bool" && c.tipo !== "regime") {
        input.addEventListener("keydown", ctx.proteger((e) => {
          if (e.key !== "Enter") return undefined;
          e.preventDefault();
          return simular();
        }));
      }
      return linha;
    }

    function montarAlvo() {
      const linha = el("div", "sm-campo");
      const rot = el("label");
      rot.appendChild(el("span", "rotulo-texto", "Definir projeto por"));
      linha.appendChild(rot);

      const opcoes = el("div", "sm-alvo");
      function radio(valor, texto) {
        const rLabel = el("label", "chk");
        const r = el("input");
        r.type = "radio";
        r.name = "sm_alvo";
        r.value = valor;
        r.addEventListener("change", ctx.proteger(() => { ajustarAlvo(); aoEditar(); }));
        rLabel.appendChild(r);
        rLabel.appendChild(el("span", null, texto));
        opcoes.appendChild(rLabel);
        return r;
      }
      radioCa = radio("ca", "CA alvo");
      radioArea = radio("area", "Área comp.");
      linha.appendChild(opcoes);
      return linha;
    }

    function ajustarAlvo() {
      const porCa = radioCa.checked;
      entradas.ca_alvo.input.disabled = !porCa;
      entradas.area_computavel_alvo_m2.input.disabled = porCa;
    }

    // Fs: R2V livre sem padrão (obrigatório); EHIS 0; EHMP automático pela área privativa.
    function ajustarFs() {
      const regime = entradas.regime.input.value;
      const fs = entradas.fs.input;
      if (regime === "EHIS") {
        fs.value = "0";
        fs.disabled = true;
        fs.placeholder = "";
        notaFs.title = "EHIS: Fs = 0 (isento, Dec. 63.728).";
        notaFs.style.display = "inline-flex";
      } else if (regime === "EHMP") {
        if (fs.disabled) fs.value = "";
        fs.disabled = false;
        fs.placeholder = "automático pela área privativa";
        notaFs.title = "EHMP: vazio = Fs do Dec. 63.728 arts. 19-20 (0,4 até 50 m²; 0,6 de 50 a 70 m²).";
        notaFs.style.display = "inline-flex";
      } else {
        if (fs.disabled) fs.value = "";
        fs.disabled = false;
        fs.placeholder = "obrigatório: Quadro 5 do PDE";
        if (fs.value === "") fs.value = "1";
        notaFs.title = "R2V livre: informe o Fs oficial (Quadro 5 do PDE; sugestão inicial 1,0).";
        notaFs.style.display = "inline-flex";
      }

      const p = window.RaioX.premissas.atuais();
      const txtRegime = regime !== "R2V_LIVRE" && p && !p.multiplicador_ehis_ehmp
        ? "O teto de CA do simulador é o do motor (com ×1,5/×1,25 em EHIS/EHMP); o CA alvo inicial vem do Raio-X, sem o multiplicador (premissa desligada)."
        : "";
      if (txtRegime) {
        notaRegime.title = txtRegime;
        notaRegime.style.display = "inline-flex";
      }
    }

    function escreverNumero(c, v) {
      if (v == null) return "";
      return fmtCampo.format(c.pct ? v * 100 : v);
    }

    function preencher(valores, origens) {
      for (const c of CAMPOS) {
        const { input, origem } = entradas[c.nome];
        const v = valores[c.nome];
        if (c.tipo === "bool") input.checked = Boolean(v);
        else if (c.tipo === "regime") input.value = v;
        else input.value = escreverNumero(c, v);

        if (c.nome !== "fs") {
          const o = origens[c.nome] || (c.ajuda ? null : origens.demais);
          const partes = [c.dica, c.ajuda, o ? "valor inicial: " + o : null].filter(Boolean);
          const txt = partes.join(" · ");
          origem.title = txt;
          origem.style.display = txt ? "inline-flex" : "none";
        }
      }
      const porCa = valores.area_computavel_alvo_m2 == null;
      radioCa.checked = porCa;
      radioArea.checked = !porCa;
      ajustarAlvo();
      ajustarFs();
      limparErrosCampos();
    }

    function limparErrosCampos() {
      for (const { input, erro } of Object.values(entradas)) {
        input.classList.remove("campo-com-erro");
        erro.textContent = "";
        erro.classList.add("hidden");
      }
    }

    function marcarCampo(nome, texto) {
      const { input, erro } = entradas[nome];
      input.classList.add("campo-com-erro");
      erro.textContent = texto;
      erro.classList.remove("hidden");
    }

    // Lê o formulário: devolve os parâmetros (todo campo presente; vazio = null) ou null se algum é inválido.
    function lerFormulario() {
      limparErrosCampos();
      const saida = {};
      let ok = true;
      for (const c of CAMPOS) {
        const { input } = entradas[c.nome];
        if (c.tipo === "bool") { saida[c.nome] = input.checked; continue; }
        if (c.tipo === "regime") { saida[c.nome] = input.value; continue; }
        if (input.disabled) { saida[c.nome] = null; continue; }
        const v = parsearNumeroDigitado(input.value);
        if (Number.isNaN(v)) { marcarCampo(c.nome, "Use só números (ex.: 1.500 ou 0,75)."); ok = false; continue; }
        if (v !== null && c.inteiro && !Number.isInteger(v)) { marcarCampo(c.nome, "Use um número inteiro."); ok = false; continue; }
        saida[c.nome] = v === null ? null : (c.pct ? v / 100 : v);
      }
      // EHIS: o Fs é 0 por lei; o motor ignora o campo.
      if (saida.regime === "EHIS") saida.fs = null;
      return ok ? saida : null;
    }

    function aoEditar() {
      if (!simulado) return;
      simulado = false;
      habilitarSaidas(false);
      const aviso = resultadoEl.querySelector(".sm-desatualizado");
      if (aviso) aviso.classList.remove("hidden");
    }

    function habilitarSaidas(sim) {
      btnResumo.disabled = !sim;
      btnExcel.disabled = !sim;
    }

    // --- Terreno ---
    function renderizarTerreno(t) {
      // Uma linha (o cartão do topo já mostra endereço, SQL, zona e CA): o que importa aqui é a área
      // que entra na conta. O resto fica em "Detalhes ▸".
      const caixa = el("div", "bloco sm-terreno-linha");
      const tipo = { lote: "Lote", dupla: "Dupla", trinca: "Trinca" }[t.tipo] || t.tipo;
      const linha = el("div", "sm-terreno-resumo");
      linha.appendChild(el("span", "tag tag-" + t.tipo, tipo));
      linha.appendChild(el("b", null, fmt.inteiro.format(t.area_liquida_m2) + " m² líquidos"));
      linha.appendChild(el("span", "nota", "de " + fmt.inteiro.format(t.area_bruta_m2) + " m² do cadastro" + (t.retiradas.length ? " · " + t.retiradas.length + " retirada(s)" : "")));
      caixa.appendChild(linha);
      const det = el("details", "sm-terreno-det");
      det.appendChild(el("summary", null, "Detalhes ▸"));
      det.appendChild(el("div", "titulo-lote", t.enderecos.join(" + ")));
      const lista = el("dl", "dl");
      for (const [rot, val] of [
        ["SQL", t.sql],
        ["Área líquida", fmt.inteiro.format(t.area_liquida_m2) + " m²"],
        ["Área do cadastro", fmt.inteiro.format(t.area_bruta_m2) + " m²"],
        ["Zona", t.zona_base + (t.zonas.length > 1 ? " (lotes: " + t.zonas.join(", ") + ")" : "")],
        ["CA do Raio-X", fmt.ca.format(t.ca_lote)]
      ]) {
        lista.appendChild(el("dt", null, rot));
        lista.appendChild(el("dd", null, val));
      }
      det.appendChild(lista);
      caixa.appendChild(det);
      if (t.retiradas.length) {
        det.appendChild(el("p", "nota", "Retiradas: " + t.retiradas.map((r) =>
          r.rotulo + " – " + fmt.inteiro.format(r.area_m2) + " m²" + (t.ids.length > 1 ? " (" + r.sql + ")" : "")).join(" · ")));
      }
      if (t.avisos.length) {
        const ul = el("ul", "lista-avisos");
        for (const a of t.avisos) ul.appendChild(el("li", null, a));
        caixa.appendChild(ul);  // avisos ficam à vista
      }
      terrenoEl.replaceChildren(caixa);
    }

    function mostrarParametros(sim) {
      form.classList.toggle("hidden", !sim);
      formAcoes.classList.toggle("hidden", !sim);
    }

    function semTerreno(texto) {
      terreno = null;
      simulado = false;
      habilitarSaidas(false);
      mostrarParametros(false);
      if (camadaTerreno) {
        mapa.map.removeLayer(camadaTerreno);
        camadaTerreno = null;
      }
      terrenoEl.replaceChildren(el("p", "vazio-painel", texto));
      resultadoEl.replaceChildren(el("p", "vazio-painel", "Escolha um terreno; os parâmetros aparecem à esquerda. Confira e clique em “Simular”."));
    }

    // Abre o terreno (busca ou ids); `aoAbrir(t)` roda quando abriu (a busca põe o achado em foco).
    function executarTerreno(metodo, args, aoAbrir) {
      const meu = ++contadorReq;
      carga = (async () => {
        limparMensagem();
        limparAcoes();
        candidatosEl.replaceChildren();
        terrenoEl.replaceChildren(carregandoLinha("Abrindo o terreno…"));
        const res = await chamar(metodo, ...args);
        if (meu !== contadorReq) return res;
        if (!res.ok) {
          semTerreno("Nenhum terreno aberto.");
          mensagem(res.erro, "erro");
          return res;
        }
        if (res.tipo === "Terreno") {
          terreno = res.terreno;
          simulado = false;
          habilitarSaidas(false);
          renderizarTerreno(terreno);
          preencher(terreno.valores_iniciais, terreno.origem_iniciais);
          mostrarParametros(true);
          resultadoEl.replaceChildren(el("p", "vazio-painel", "Confira os parâmetros à esquerda e clique em “Simular”."));
          desenharTerrenoNoMapa();
          if (aoAbrir) await aoAbrir(terreno);
          // Primeira leitura já pronta: simula com os valores iniciais. Se faltar algo (ex.: Fs em R2V),
          // o campo fica marcado e a mensagem diz o que preencher.
          if (meu === contadorReq) await simular(true);
        } else if (res.tipo === "Candidatos") {
          semTerreno("Escolha uma das opções abaixo.");
          candidatosEl.replaceChildren(listaOpcoes(ctx, fmt.inteiro.format(res.resultado.opcoes.length) + " opções para “" + (res.resultado.texto || "") + "”. Escolha uma:",
            res.resultado.opcoes, (op) => abrirTerreno([op.cd_identificador], porEmFoco)));
          for (const a of res.resultado.avisos || []) candidatosEl.appendChild(el("p", "nota", a));
        } else if (res.tipo === "NaoEncontrado") {
          semTerreno("Não encontrado na base para “" + (res.resultado.texto || "") + "”. " + (res.resultado.motivo || "") +
            " Isso não prova que o lote não exista: confira a grafia ou tente pelo SQL.");
        } else {
          throw new Error("tipo de resposta desconhecido: " + res.tipo);
        }
        return res;
      })();
      return carga;
    }

    // O terreno achado pela busca desta aba vai para o foco (as outras abas reagem quando abertas).
    const porEmFoco = (t) => focoComum.definir(t.ids, "simulador");

    function buscar(texto) {
      return executarTerreno("simulador_buscar", [texto, premissasOuErro()], porEmFoco);
    }

    function abrirTerreno(ids, aoAbrir) {
      return executarTerreno("simulador_abrir", [ids, premissasOuErro()], aoAbrir);
    }

    function carregarFoco() {
      pendente = false;
      const f = focoComum.atual();
      if (!f) {
        semTerreno("Nenhum terreno em foco. Escolha um no Prospectar ou no Raio-X; ele aparece aqui já preenchido. Ou busque:");
        return Promise.resolve();
      }
      desenharTerrenoNoMapa();
      if (terreno && focoComum.mesmosIds(terreno.ids, f.ids)) return carga || Promise.resolve();
      return abrirTerreno(f.ids, null);
    }

    // --- Resultado v3 ---
    const m2 = (v) => fmt.inteiro.format(v) + " m²";
    const reais = (v) => fmt.moeda.format(v);

    function cardDl(titulo, pares) {
      const c = el("div", "sm-card");
      c.appendChild(el("h3", null, titulo));
      const kv = el("div", "sm-kv");
      for (const [rot, val, dica] of pares) {
        const dt = el("span", null, rot);
        if (dica) dt.title = dica;
        const dd = el("span", null, val);
        kv.appendChild(dt);
        kv.appendChild(dd);
      }
      c.appendChild(kv);
      return c;
    }

    function renderizarResultado(res) {
      const r = res.resultado;
      const frag = document.createDocumentFragment();
      frag.appendChild(el("p", "msg aviso sm-desatualizado hidden", "Os parâmetros mudaram: clique em “Simular” para refazer a conta."));
      if (r.bloqueado) {
        frag.appendChild(el("p", "faixa-bloqueio", "Resultado com bloqueio legal: confira antes de usar os números. Os números abaixo seguem a conta do motor."));
      }
      frag.appendChild(el("p", "nota", "Zona base " + r.zona_base + " · zona efetiva " + (r.zona_efetiva || "nenhuma (bloqueado)") +
        " · Fs usado " + (res.fs_usado == null ? "—" : fmt.decimal.format(res.fs_usado))));

      // 1. Resíduo grande
      const blocoResiduo = el("div", "sm-residuo-bloco");
      blocoResiduo.appendChild(el("h3", null, "Resíduo do terreno"));
      blocoResiduo.appendChild(el("div", r.residuo_terreno >= 0 ? "sm-residuo-valor grande" : "sm-residuo-valor grande neg", reais(r.residuo_terreno)));
      blocoResiduo.appendChild(el("p", "nota", (r.residuo_terreno >= 0 ? "Teto que dá para pagar pelo terreno" : "Resíduo negativo") +
        " mantendo a margem de " + fmtPct.format(res.entrada.margem_lucro_desejada * 100) +
        "% (VGV − obra − outorga líquida − demolição − lucro desejado). Se o resíduo cai ao subir o CA, a alavanca não compensa."));
      frag.appendChild(blocoResiduo);

      // 2. Três cartões: Limites de CA · Área construída · Outorga
      const cards = el("div", "sm-cards3");
      cards.appendChild(cardDl("Limites de CA", [
        ["CA básico", fmt.ca.format(r.ca_basico)],
        ["CA máx. zona", fmt.ca.format(r.ca_max_zona)],
        ["CA produto", fmt.ca.format(r.ca_max_produto)],
        ["CA teto", fmt.ca.format(r.ca_teto)],
        ["CA alvo", fmt.ca.format(r.ca_alvo)]
      ]));
      cards.appendChild(cardDl("Área construída", [
        ["Computável", m2(r.area_computavel_m2)],
        ["Não comp.", m2(r.area_nc_m2), res.entrada.opcao_sem_vaga ? "10% da computável (opção sem vaga)" : "garagem estimada pelo motor"],
        ["Total constr.", m2(r.area_total_construida_m2)],
        ["Unidades", fmt.inteiro.format(r.n_unidades)]
      ]));
      cards.appendChild(cardDl("Outorga", [
        ["Bruta", reais(r.outorga_bruta)],
        ["Descontos", reais(r.descontos_total)],
        ["Líquida", reais(r.outorga_liquida)],
        ["Fs", res.fs_usado == null ? "—" : fmt.decimal.format(res.fs_usado)]
      ]));
      frag.appendChild(cards);

      // 3. DRE em tabela
      const dre = el("div", "bloco sm-dre-bloco");
      dre.appendChild(el("h3", null, "DRE simplificada"));
      const caixaTabela = el("div", "sm-dre-container");
      const tabela = el("table", "sm-dre");
      const cab = el("tr");
      for (const [t, cls] of [["Rubrica", null], ["Valor", "n"], ["% do VGV", "n"], ["Detalhe", null]]) cab.appendChild(el("th", cls, t));
      const thead = el("thead");
      thead.appendChild(cab);
      tabela.appendChild(thead);
      const corpo = el("tbody");
      r.dre.forEach((l, i) => {
        const tr = el("tr", i === r.dre.length - 1 ? "tot" : null);
        tr.appendChild(el("td", null, l.rubrica));
        tr.appendChild(el("td", "n", reais(l.valor)));
        tr.appendChild(el("td", "n", l.percentual_vgv == null ? "—" : fmtPct.format(l.percentual_vgv) + "%"));
        tr.appendChild(el("td", "detalhe-dre", l.detalhe));
        corpo.appendChild(tr);
      });
      tabela.appendChild(corpo);
      caixaTabela.appendChild(tabela);
      dre.appendChild(caixaTabela);
      frag.appendChild(dre);

      // 4. Alertas do motor
      const al = el("div", "bloco sm-alertas-bloco");
      al.appendChild(el("h3", null, "Alertas do motor"));
      if (r.alertas.length) {
        const ul = el("ul", "lista-avisos");
        for (const a of r.alertas) ul.appendChild(el("li", a.startsWith("[BLOQUEIO]") ? "alerta-bloqueio" : null, a));
        al.appendChild(ul);
      } else {
        al.appendChild(el("p", "nota", "(nenhum)"));
      }
      frag.appendChild(al);

      resultadoEl.replaceChildren(frag);
    }

    // Marca o campo citado pela mensagem do motor (a mensagem também aparece na aba).
    function marcarPeloErro(texto) {
      for (const c of CAMPOS) {
        if (c.erro && c.erro.test(texto) && !entradas[c.nome].input.disabled) { marcarCampo(c.nome, texto); return c.nome; }
      }
      return null;
    }

    // Simula o terreno aberto pelos ids (o ponto único do Python): o Python reabre o terreno e roda o motor.
    async function simular(automatico) {
      if (!terreno) { mensagem("Escolha um terreno antes de simular.", "erro"); return { ok: false }; }
      limparMensagem();
      limparAcoes();
      const parametros = lerFormulario();
      if (!parametros) { mensagem("Corrija os campos marcados em vermelho.", "erro"); return { ok: false }; }
      btnSimular.disabled = true;
      resultadoEl.replaceChildren(carregandoLinha("Simulando…"));
      try {
        const res = await chamar("simulador_simular_terreno", terreno.ids, parametros, premissasOuErro());
        if (!res.ok) {
          simulado = false;
          habilitarSaidas(false);
          const campo = marcarPeloErro(res.erro);
          mensagem(res.erro, "erro");
          resultadoEl.replaceChildren(el("p", "vazio-painel", "Sem resultado: corrija " + (campo ? "o campo marcado" : "os parâmetros") + " e simule de novo."));
          return res;
        }
        terreno = res.terreno;
        desenharTerrenoNoMapa();
        renderizarResultado(res);
        simulado = true;
        if (!automatico && window.RaioX.marcarSimulado) window.RaioX.marcarSimulado();
        if (automatico) resultadoEl.prepend(el("p", "nota sm-auto", "Simulado com os valores iniciais. Ajuste os parâmetros e clique em “Simular” para refazer."));
        habilitarSaidas(true);
        return res;
      } finally {
        btnSimular.disabled = false;
      }
    }

    // --- Saídas ---
    async function comBotao(btn, texto, fn) {
      const original = btn.textContent;
      btn.textContent = texto;
      btn.disabled = true;
      limparAcoes();
      try {
        await fn();
      } finally {
        btn.textContent = original;
        btn.disabled = btn === btnPasta ? false : !simulado;
      }
    }

    btnResumo.addEventListener("click", ctx.proteger(() => comBotao(btnResumo, "Gerando…", async () => {
      const res = await chamar("simulador_copiar_resumo");
      if (!res.ok) { acoes(res.erro, "erro"); return; }
      try {
        await navigator.clipboard.writeText(res.texto);
        acoes("Resumo da simulação copiado.", "ok");
      } catch (eNavegador) {
        const clip = await chamar("copiar_texto", res.texto);
        if (clip.ok) { acoes("Resumo da simulação copiado.", "ok"); return; }
        textareaResumo.value = res.texto;
        reservaClip.classList.remove("hidden");
        textareaResumo.focus();
        textareaResumo.select();
        acoes("Não consegui copiar sozinha: selecione e use Ctrl+C.", "erro");
      }
    })));

    btnExcel.addEventListener("click", ctx.proteger(() => comBotao(btnExcel, "Gerando…", async () => {
      const res = await chamar("simulador_exportar_excel");
      acoes(res.ok ? "Excel salvo em " + res.caminho : res.erro, res.ok ? "ok" : "erro");
    })));

    btnPasta.addEventListener("click", ctx.proteger(() => comBotao(btnPasta, "Abrindo…", async () => {
      const res = await chamar("abrir_pasta_saida");
      if (!res.ok) acoes(res.erro, "erro");
    })));

    // --- Busca e botões ---
    function aoBuscar() {
      const texto = inputBusca.value.trim();
      if (!texto) { mensagem("Digite um SQL ou identificador.", "erro"); return undefined; }
      return buscar(texto);
    }
    inputBusca.addEventListener("keydown", ctx.proteger((e) => {
      if (e.key !== "Enter") return undefined;
      e.preventDefault();
      return aoBuscar();
    }));
    btnBuscar.addEventListener("click", ctx.proteger(aoBuscar));
    btnSimular.addEventListener("click", ctx.proteger(() => simular(false)));
    btnIniciais.addEventListener("click", ctx.proteger(() => {
      if (!terreno) return;
      preencher(terreno.valores_iniciais, terreno.origem_iniciais);
      aoEditar();
    }));

    montarFormulario();
    habilitarSaidas(false);

    return {
      aoMudarFoco(f, origem) {
        if (origem === "simulador") return undefined;
        pendente = true;
        desenharTerrenoNoMapa();
        return ctx.ativa() ? carregarFoco() : undefined;
      },
      aoAtivar() {
        mapa.map.invalidateSize();
        desenharTerrenoNoMapa();
        if (pendente) return carregarFoco();
        return carga || Promise.resolve();
      },
      // Autoteste: busca pela caixa da aba, troca um campo e simula pela tela.
      buscar: (texto) => { inputBusca.value = texto; return buscar(texto); },
      definirCampo(nome, valor) {
        const { input, campo } = entradas[nome];
        if (campo.tipo === "bool") input.checked = Boolean(valor);
        else input.value = valor;
        input.dispatchEvent(new Event(campo.tipo === "bool" || campo.tipo === "regime" ? "change" : "input"));
      },
      simular: () => simular(),
      estadoTela() {
        const erros = Object.entries(entradas).filter(([, x]) => !x.erro.classList.contains("hidden")).map(([n]) => n);
        return {
          terreno: terreno ? { ids: terreno.ids, tipo: terreno.tipo, sql: terreno.sql, area_liquida_m2: terreno.area_liquida_m2, zona: terreno.zona_base } : null,
          cabecalho: terrenoEl.textContent,
          mensagem: msg.classList.contains("hidden") ? "" : msg.textContent,
          campos_com_erro: erros,
          resultado: resultadoEl.textContent,
          linhas_dre: resultadoEl.querySelectorAll(".sm-dre tbody tr").length,
          exportar_habilitado: !btnExcel.disabled
        };
      }
    };
  }

  window.RaioX.registrarAba("simulador", "Simulador", iniciar);
})();
