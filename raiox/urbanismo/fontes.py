"""Cadastro único das regras urbanísticas do motor: de onde vem cada uma, como lemos e quão confiável é.

A tela mostra esta lista ("Regras e fontes") e o documento docs/fontes_regras.md deve repetir o que
está aqui. Ao mudar uma regra no motor, atualize a linha correspondente.

Selo:
- "conferida": lida no texto da lei (ou quadro oficial) e o código bate.
- "leitura_ia": vem de pesquisa de agente; ninguém abriu o texto legal para confirmar.
- "aproximacao": o código usa uma simplificação nossa (não é regra da lei).
"""
from __future__ import annotations

DEC_63728 = "https://legislacao.prefeitura.sp.gov.br/decreto-63728-de-10-de-setembro-de-2024"
LPUOS = "https://gestaourbana.prefeitura.sp.gov.br/marco-regulatorio/zoneamento/texto-da-lei/"
QUADRO_4 = (
    "https://app-plpconsulta-prd.azurewebsites.net/Forms/MostrarArquivo?TIPO=Lei&NUMERO=16402&ANO=2016"
    "&DOCUMENTO=ANEXO&Anexo=4"
)
QUADRO_4A = "https://gestaourbana.prefeitura.sp.gov.br/wp-content/uploads/2019/10/Quadro-4A.pdf"
LEI_18081 = "https://legislacao.prefeitura.sp.gov.br/lei-18081-de-19-de-janeiro-de-2023"
PDE_17975 = (
    "https://app-plpconsulta-prd.azurewebsites.net/Forms/MostrarArquivo?TIPO=Lei&NUMERO=17975&ANO=2023"
    "&DOCUMENTO=Atualizado"
)
DEC_63504 = "https://saopaulo.sp.leg.br/iah/fulltext/decretos/D63504.pdf"

REGRAS: list[dict[str, str]] = [
    {
        "tema": "CA básico e máximo por zona",
        "regra": "Cada zona tem CA básico e máximo (ex.: ZC 1 / 2; ZEU 1 / 4).",
        "fonte": "LPUOS (Lei 16.402/2016), Quadro 3 consolidado (alterado pela Lei 18.081/2024, art. 72 I)",
        "link": "https://gestaourbana.prefeitura.sp.gov.br/marco-regulatorio/zoneamento/texto-da-lei/",
        "interpretacao": "Conferido em 06/11 no PDF do Quadro 3: ZEU 1/4, ZEM 1/2 (nota d), ZC 1/2, ZM 1/2. ZEIS pelo Quadro 2 do Dec. 63.728; lote pequeno é 'igual ou inferior' ao limite.",
        "selo": "conferida"
    },
    {
        "tema": "CA de EHIS/EHMP fora de ZEIS",
        "regra": "CA da zona × 1,5 (EHIS) ou × 1,25 (EHMP); ex.: ZEU 6 / 5.",
        "fonte": "Decreto 63.728/2024, art. 9º XIX \"b\" e Quadro 2",
        "link": "https://legislacao.prefeitura.sp.gov.br/decreto-63728-de-10-de-setembro-de-2024",
        "interpretacao": "A lei traz valores prontos por zona; o × 1,5 / × 1,25 é atalho nosso que reproduz esses valores.",
        "selo": "conferida"
    },
    {
        "tema": "CA de EHIS/EHMP em ZEIS",
        "regra": "Valor único, sem multiplicador: ZEIS-1 2,5; ZEIS-2 4; ZEIS-3 4; ZEIS-4 2; ZEIS-5 4.",
        "fonte": "Decreto 63.728/2024, Quadro 2",
        "link": "https://legislacao.prefeitura.sp.gov.br/decreto-63728-de-10-de-setembro-de-2024",
        "interpretacao": "Corrigido em 06/11 (antes o motor multiplicava); confirmado pelo o autor.",
        "selo": "conferida"
    },
    {
        "tema": "Cota de solidariedade (teto do CA)",
        "regra": "Acréscimo de até 20% sobre o CA do Quadro 2 (ex.: 6 × 1,2 = 7,2).",
        "fonte": "Decreto 63.728/2024, art. 13 XVIII 'c' e 'd' (redação do Dec. 64.901/2026); cota: art. 13 XV e art. 18 VII",
        "link": "https://legislacao.prefeitura.sp.gov.br/decreto-63728-de-10-de-setembro-de-2024",
        "interpretacao": "Acréscimo de até 20% sobre o CA máximo (art. 13 XVIII). Com a cota ligada, o Simulador soma a HIS de 10% da computável à obra (art. 18 VII; venda da HIS fora do VGV) e avisa quando EHMP passa de 20.000 m² sem cota (art. 13 XV).",
        "selo": "conferida"
    },
    {
        "tema": "Outorga onerosa",
        "regra": "Contrapartida = (terreno ÷ computável) × V × Fp × Fs por m² acima do CA básico.",
        "fonte": "PDE (Lei 16.050/2014), art. 117: C = (At/Ac) × V × Fp × Fs; Dec. 63.504/2024, art. 3º",
        "link": "https://app-plpconsulta-prd.azurewebsites.net/Forms/MostrarArquivo?TIPO=Lei&NUMERO=17975&ANO=2023&DOCUMENTO=Atualizado",
        "interpretacao": "Fórmula confere; total = C × m² acima do CA básico (§1º do art. 117, visto em resumo). V, Fp e Fs são informados pelo usuário.",
        "selo": "conferida"
    },
    {
        "tema": "Fator social (Fs)",
        "regra": "EHIS = 0; EHMP até 50 m² = 0,4 e de 50 a 70 m² = 0,6; R2V livre pelo Quadro 5 (sugestão 1,0).",
        "fonte": "PDE Quadro 5 (Lei 17.975/2023); Dec. 63.728 arts. 19-20; Dec. 63.504 art. 27",
        "link": "https://app-plpconsulta-prd.azurewebsites.net/Forms/MostrarArquivo?TIPO=Lei&NUMERO=17975&ANO=2023&DOCUMENTO=Atualizado",
        "interpretacao": "Valores conferidos no Quadro 5 do Dec. 63.728. O Simulador avisa o Fs majorado (1 a 2) quando unidades > 70 m² têm cota-parte Q > 20 (Dec. 63.504, arts. 4º e 5º). Proporção por unidades em ZEU/ZEM (art. 20 §1º): com uma área média só, dá o mesmo valor.",
        "selo": "conferida"
    },
    {
        "tema": "Subcategoria R2v pela área computável",
        "regra": "R2v-1 até 2.500 m²; R2v-2 até 10.000; R2v-3 até 20.000; R2v-4 acima.",
        "fonte": "LPUOS (Lei 16.402/2016), art. 94 III",
        "link": "https://gestaourbana.prefeitura.sp.gov.br/marco-regulatorio/zoneamento/texto-da-lei/",
        "interpretacao": "Igual à lei.",
        "selo": "conferida"
    },
    {
        "tema": "Zonas permitidas por subcategoria R2v",
        "regra": "Ex.: R2v-4 não é permitido em ZC.",
        "fonte": "LPUOS, Quadro 4",
        "link": "https://app-plpconsulta-prd.azurewebsites.net/Forms/MostrarArquivo?TIPO=Lei&NUMERO=16402&ANO=2016&DOCUMENTO=ANEXO&Anexo=4",
        "interpretacao": "26 zonas × 4 subcategorias comparadas com o PDF em 29/10, sem diferença.",
        "selo": "conferida"
    },
    {
        "tema": "Via mínima",
        "regra": "R2v-1 ≥ 8 m; R2v-2, 3 e 4 ≥ 10 m (tolerância de 5%); EHIS/EHMP ≥ 8 m (tolerância de 10%); eixo com vaga ≥ 12 m.",
        "fonte": "LPUOS Quadro 4A (versão de 2019) e nota j (Lei 18.081, art. 74); Dec. 63.728 art. 9º IV",
        "link": "https://gestaourbana.prefeitura.sp.gov.br/wp-content/uploads/2019/10/Quadro-4A.pdf",
        "interpretacao": "Conferidos: EHIS/EHMP ≥ 8 m com 10% (Dec. 63.728 art. 9º IV) e 12 m com vagas só em ZEU e ZEUP ativada (corrigido em 06/11). Falta ler a linha do Quadro 4A para R2v-1 a R2v-4 (8 / 10 m).",
        "selo": "leitura_ia"
    },
    {
        "tema": "Lote em ZEIS exige EZEIS",
        "regra": "R2V livre bloqueado em lote > 1.000 m² em ZEIS (ZEIS-3: > 500 m²).",
        "fonte": "Decreto 63.728/2024, art. 9º XX (limites) e XIX 'a' + Quadro 3 (% mínimo de HIS)",
        "link": "https://legislacao.prefeitura.sp.gov.br/decreto-63728-de-10-de-setembro-de-2024",
        "interpretacao": "Limites conferidos (> 1.000 m²; ZEIS-3 > 500 m²). R2V livre é bloqueado; em EHIS/EHMP o Simulador avisa que há % mínimos de HIS (valores ainda não conferidos, não calculados).",
        "selo": "conferida"
    },
    {
        "tema": "Rebaixamento por via ≤ 10 m",
        "regra": "Eixo com via ≤ 10 m (tolerância de 5%) passa a ter parâmetros de ZM/ZMa.",
        "fonte": "Lei 18.081/2024 (redação da Lei 18.177/2024), art. 3º III e §2º IV",
        "link": "https://legislacao.prefeitura.sp.gov.br/lei-18081-de-19-de-janeiro-de-2023",
        "interpretacao": "Confere: ZEU, ZEUP, ZEUa e ZEUPa com via ≤ 10 m (5%) passam a ZM ou ZMa. A ZEM não está na lista.",
        "selo": "conferida"
    },
    {
        "tema": "Vila",
        "regra": "Vila ou rua sem saída de até 12 m → ZPR; rua sem saída acima de 12 m → ZM/ZMa.",
        "fonte": "Lei 18.081/2024, art. 3º II e §2º",
        "link": "https://legislacao.prefeitura.sp.gov.br/lei-18081-de-19-de-janeiro-de-2023",
        "interpretacao": "Confere no texto. Premissa nova (06/11): 'única frente para rua sem saída' leva zona de eixo a ZPR (até 12 m). Vila é avaliada caso a caso pela Prefeitura (§3º).",
        "selo": "conferida"
    },
    {
        "tema": "Área não computável",
        "regra": "Opção sem vaga: 10% da computável; zona de eixo: garagem máxima; demais: 32 m² por unidade.",
        "fonte": "LPUOS art. 62, I 'd' (sem vaga: até 10% da computável) e §2º (teto de 59%); demais valores do app antigo",
        "link": "https://gestaourbana.prefeitura.sp.gov.br/marco-regulatorio/zoneamento/texto-da-lei/",
        "interpretacao": "10% sem vaga confere. O teto de 59% (NC ordinária ≤ 0,59 da construída sem incentivos) já está no motor e bloqueia acima dele. Garagem em eixo e 32 m²/unidade são estimativas nossas.",
        "selo": "aproximacao"
    },
    {
        "tema": "VGV e unidades",
        "regra": "VGV = área computável × preço/m²; unidades = computável ÷ área privativa média.",
        "fonte": "Premissa do app antigo (não é regra legal)",
        "link": "",
        "interpretacao": "O fator privativo não entra no VGV; supõe 100% da computável como privativa nas unidades.",
        "selo": "aproximacao"
    }
]


def lista() -> list[dict[str, str]]:
    return [dict(r) for r in REGRAS]
