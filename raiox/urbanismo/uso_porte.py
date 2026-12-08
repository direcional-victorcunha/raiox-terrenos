# Cópia congelada do app antigo de prospecção (core/uso_porte.py) em 2026-10-28.
# NOTA: regras sem fonte na SPEC — HISTORICO item 10.
"""
Validações de uso e porte (subcategorias R2v, via mínima, ZEIS) por regime/produto.

ATENÇÃO: estas regras vieram do app.py e NÃO constam na SPEC_motor_CA_SP.md — os limites
de área (2.500 / 10.000 / 20.000 m²), as listas de zonas por subcategoria e as vias mínimas
precisam ser conferidos na LPUOS (Lei 18.081/2024) antes de qualquer uso decisório.
Mantidas aqui, fora da tela, para serem testáveis e para ter um único lugar a corrigir.
"""

from raiox.urbanismo.ca_engine import EIXO_ZONAS, Alerta

_EIXOS = ["ZEU", "ZEUa", "ZEUP", "ZEUPa", "ZEM", "ZEMP"]
_ZEIS = ["ZEIS-1", "ZEIS-2", "ZEIS-3", "ZEIS-4", "ZEIS-5"]
_R2V4 = _EIXOS + _ZEIS
_R2V3 = _R2V4 + ["ZC", "ZCa", "ZM", "ZMa"]
_R2V2 = _R2V3 + ["ZCOR-3", "ZCORa", "ZDE-1"]
_R2V1 = _R2V2 + ["ZCOR-2"]
ZONAS_POR_SUBCATEGORIA = {
    "R2v-1": _R2V1,
    "R2v-2": _R2V2,
    "R2v-3": _R2V3,
    "R2v-4": _R2V4,
}


def subcategoria_r2v(area_computavel_m2: float) -> str:
    if area_computavel_m2 <= 2500:
        return "R2v-1"
    if area_computavel_m2 <= 10000:
        return "R2v-2"
    if area_computavel_m2 <= 20000:
        return "R2v-3"
    return "R2v-4"


def validar_uso_porte(
    regime: str,
    zona_base: str,
    area_computavel_m2: float,
    area_lote_m2: float,
    via_acesso_m: float,
    opcao_sem_vaga: bool,
) -> list[Alerta]:
    """Devolve alertas de BLOQUEIO de uso/porte (lista vazia = sem impedimento conhecido)."""
    al: list[Alerta] = []

    def bloq(codigo: str, msg: str) -> None:
        al.append(Alerta("BLOQUEIO", codigo, msg))

    if regime == "R2V_LIVRE":
        sub = subcategoria_r2v(area_computavel_m2)
        if zona_base not in ZONAS_POR_SUBCATEGORIA[sub]:
            bloq(
                "USO_NAO_PERMITIDO",
                f"{sub} (Ac ≤ {area_computavel_m2:,.0f} m²) NÃO é permitido na zona {zona_base}.",
            )
        # LPUOS Quadro 4A: R2v-1 ≥ 8 m; R2v-2, 3 e 4 ≥ 10 m; tolerância de 5%.
        min_via = 8 if sub == "R2v-1" else 10
        if via_acesso_m < min_via * 0.95:
            bloq("VIA_ESTREITA", f"{sub} exige via ≥ {min_via} m (tolerância de 5%, LPUOS Quadro 4A).")
        if not opcao_sem_vaga and zona_base in ("ZEU", "ZEUP") and via_acesso_m < 12:  # Lei 18.081 art. 74 II (nota j do Quadro 4A)
            bloq(
                "VIA_ESTREITA_EIXO_VAGAS",
                "Em ZEU e ZEUP ativada, R2V com vagas exige via de 12 m (Quadro 4A, nota j; Lei 18.081, art. 74 II).",
            )
        # Dec. 63.728/2024 art. 9º XIX "a" e XX: > 1.000 m² (ZEIS-3: > 500 m²) exige EZEIS.
        lim_ezeis = 500 if zona_base == "ZEIS-3" else 1000
        if "ZEIS" in zona_base and area_lote_m2 > lim_ezeis:
            bloq(
                "ZEIS_EXIGE_EZEIS",
                f"Lotes > {lim_ezeis:,} m² em {zona_base} exigem EZEIS (bloqueia R2V livre; Dec. 63.728, art. 9º).".replace(",", "."),
            )
    elif regime == "EHIS":
        if "ZCOR-1" in zona_base:
            bloq("USO_NAO_PERMITIDO", "EHIS não é permitido em ZCOR-1.")
        if via_acesso_m < 8 * 0.90:  # Dec. 63.728 art. 9º IV: ≥ 8 m, tolerância de 10%
            bloq("VIA_ESTREITA", "EHIS exige via ≥ 8 m (tolerância de 10%, Dec. 63.728, art. 9º IV).")
    elif regime == "EHMP":
        if zona_base in ("ZPR", "ZER-1", "ZER-2", "ZCOR-1"):
            bloq("USO_NAO_PERMITIDO", f"EHMP não permitido em {zona_base}.")
        if via_acesso_m < 8 * 0.90:  # Dec. 63.728 art. 9º IV: ≥ 8 m, tolerância de 10%
            bloq("VIA_ESTREITA", "EHMP exige via ≥ 8 m (tolerância de 10%, Dec. 63.728, art. 9º IV).")
    return al
