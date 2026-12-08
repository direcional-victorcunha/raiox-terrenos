"""Priorização transparente de terrenos para prospecção (Fase 1).

Calcula um índice explicável de 0 a 100 ("Atratividade") a partir de 4 pilares objetivos:
1. Subaproveitamento (0–35 pts): % construído e presença de condomínio.
2. Uso atual (0–25 pts): facilidade de aquisição/demolição (vago/estacionamento/galpão > casa > prédio).
3. Formato genérico (0–25 pts): largura útil interna (maior círculo inscrito em EPSG:31983) e compacidade.
4. Simplicidade de negociação (0–15 pts): 1 lote > dupla > trinca.

Funções puras, sem I/O e sem efeitos colaterais.
"""

from __future__ import annotations

from dataclasses import dataclass
import unicodedata

from pyproj import Transformer
import shapely
from shapely.ops import transform as shapely_transform, unary_union

_PARA_UTM = Transformer.from_crs("EPSG:4326", "EPSG:31983", always_xy=True)

_USO_DIFICIL: tuple[str, ...] = (
    "CONDOMINIO",
    "EDIFICIO",
    "APARTAMENTO",
    "VERTICAL",
    "IGREJA",
    "TEMPLO",
    "ESCOLA",
    "COLEGIO",
    "FACULDADE",
    "UNIVERSIDADE",
    "HOSPITAL",
    "PUBLICO",
    "CEMITERIO",
    "SHOPPING",
    "HOTEL",
    "FLAT",
    "PARQUE",
    "PRACA",
    "AREA VERDE",
    "CLUBE",
    "ESTADIO",
    "AEROPORTO",
    "ESTACAO",
    "TERMINAL",
    "PREFEITURA",
    "QUARTEL",
    "MUSEU",
    "TEATRO",
)

_USO_FACIL: tuple[str, ...] = (
    "TERRENO",
    "VAGO",
    "ESTACIONAMENTO",
    "GALPAO",
    "ARMAZEM",
    "DEPOSITO",
    "OFICINA",
    "POSTO",
    "FABRICA",
    "INDUSTRIA",
    "PATIO",
    "GARAGEM",
)

_USO_MEDIO: tuple[str, ...] = (
    "RESIDENCIA",
    "CASA",
    "COMERCIO",
    "LOJA",
    "SERVICO",
    "SOBRADO",
    "MISTO",
    "ESCRITORIO",
)


@dataclass(frozen=True)
class AvaliacaoAtratividade:
    """Resultado transparente da avaliação de atratividade de um lote ou composição."""

    nota: int
    subaproveitamento: int
    uso: int
    formato: int
    simplicidade: int
    largura_util_m: float
    compacidade: float
    verticalizado_ou_condominio: bool
    resumo: str


def _normalizar(texto: str | None) -> str:
    if not texto:
        return ""
    sem_acento = "".join(
        c for c in unicodedata.normalize("NFKD", texto) if not unicodedata.combining(c)
    )
    return sem_acento.upper().strip()


def eh_condominio(cd_condominio: str | None) -> bool:
    """True quando o código de condomínio do IPTU indica lote condominial (ex.: '01', '1')."""
    if not cd_condominio:
        return False
    limpo = cd_condominio.strip()
    return bool(limpo) and limpo not in ("0", "00", "000")


def avaliar_subaproveitamento(pct_construido: float | None, condominio: bool) -> int:
    """Pontua de 0 a 35 conforme o quanto o terreno está subaproveitado."""
    if condominio:
        return 0
    if pct_construido is None:
        return 15
    if pct_construido <= 30.0:
        return 35
    if pct_construido <= 80.0:
        return 25
    if pct_construido <= 150.0:
        return 10
    return 0


def _pontos_uso_unico(uso: str | None) -> int:
    norm = _normalizar(uso)
    if not norm:
        return 12
    if any(p in norm for p in _USO_DIFICIL):
        return 0
    if any(p in norm for p in _USO_FACIL):
        return 25
    if any(p in norm for p in _USO_MEDIO):
        return 15
    return 12


def avaliar_uso(usos: list[str | None], condominio: bool) -> int:
    """Pontua de 0 a 25 pela facilidade do uso atual (em composições, vale o pior membro)."""
    if condominio:
        return 0
    if not usos:
        return 12
    return min(_pontos_uso_unico(u) for u in usos)


def avaliar_formato(geometrias_wkt: list[str]) -> tuple[int, float, float]:
    """Avalia implantabilidade genérica (0–25 pts), largura útil interna (m) e compacidade (0–1)."""
    if not geometrias_wkt:
        return 0, 0.0, 0.0
    geoms = []
    for wkt in geometrias_wkt:
        if not wkt:
            continue
        g = shapely.from_wkt(wkt)
        if not g.is_empty:
            geoms.append(shapely_transform(_PARA_UTM.transform, g))
    if not geoms:
        return 0, 0.0, 0.0

    uniao = unary_union(geoms) if len(geoms) > 1 else geoms[0]
    if not uniao.is_valid:
        uniao = shapely.make_valid(uniao)
    area = float(uniao.area)
    if area <= 0.0:
        return 0, 0.0, 0.0

    # Para MultiPolygon (ex.: composição com pequeno gap), avalia o maior polígono.
    alvo = max(uniao.geoms, key=lambda g: g.area) if hasattr(uniao, "geoms") else uniao
    if alvo.geom_type != "Polygon" or alvo.area <= 0.0:
        return 0, 0.0, 0.0

    mrr_area = float(alvo.minimum_rotated_rectangle.area)
    compacidade = min(1.0, area / mrr_area) if mrr_area > 0.0 else 0.0

    linha_raio = shapely.maximum_inscribed_circle(alvo, tolerance=1.0)
    largura_util_m = round(2.0 * float(linha_raio.length), 1)

    if largura_util_m >= 25.0 and compacidade >= 0.65:
        pts = 25
    elif largura_util_m >= 25.0:
        pts = 20
    elif largura_util_m >= 18.0 and compacidade >= 0.55:
        pts = 15
    elif largura_util_m >= 18.0:
        pts = 10
    elif largura_util_m >= 12.0:
        pts = 5
    else:
        pts = 0
    return pts, largura_util_m, round(compacidade, 2)


def avaliar_simplicidade(n_lotes: int) -> int:
    """Pontua de 0 a 15 conforme o número de lotes a negociar."""
    if n_lotes <= 1:
        return 15
    if n_lotes == 2:
        return 9
    return 4


def avaliar(
    *,
    pct_construido: float | None,
    cd_condominios: list[str | None],
    usos: list[str | None],
    geometrias_wkt: list[str],
    n_lotes: int,
) -> AvaliacaoAtratividade:
    """Calcula a atratividade completa (0–100) e o resumo explicável dos 4 pilares."""
    cond = any(eh_condominio(c) for c in cd_condominios)
    pts_sub = avaliar_subaproveitamento(pct_construido, cond)
    pts_uso = avaliar_uso(usos, cond)
    pts_fmt, largura_m, comp = avaliar_formato(geometrias_wkt)
    pts_sim = avaliar_simplicidade(n_lotes)
    nota = pts_sub + pts_uso + pts_fmt + pts_sim

    uso_dificil = any(any(p in _normalizar(u) for p in _USO_DIFICIL) for u in usos)
    verticalizado = cond or (pct_construido is not None and pct_construido > 150.0) or uso_dificil

    lotes_txt = "1 lote" if n_lotes <= 1 else f"{n_lotes} lotes"
    larg_txt = f" ({largura_m:.0f} m)" if largura_m > 0 else ""
    resumo = f"Ocioso {pts_sub} · Uso {pts_uso} · Formato {pts_fmt}{larg_txt} · {lotes_txt} {pts_sim}"
    return AvaliacaoAtratividade(
        nota=nota,
        subaproveitamento=pts_sub,
        uso=pts_uso,
        formato=pts_fmt,
        simplicidade=pts_sim,
        largura_util_m=largura_m,
        compacidade=comp,
        verticalizado_ou_condominio=verticalizado,
        resumo=resumo,
    )
