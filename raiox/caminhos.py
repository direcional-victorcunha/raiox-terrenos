"""Onde ficam as coisas do Raio-X, no PC de desenvolvimento e no PC instalado.

Instalado em Arquivos de Programas, a pasta do programa é só leitura para o usuário comum:
nada que o app grava pode ficar lá. Regra:

- programa (código, tela, vendor): ao lado deste arquivo, somente leitura;
- dados baixados e cache: ``%LOCALAPPDATA%\\Raio-X\\dados`` (fora do Git e fora do programa);
- configuração, regiões salvas e log: ``%APPDATA%\\RaioX`` (ver ``abas/comum.py``);
- arquivos gerados (Excel, KMZ, CSV): ``Downloads\\RaioX`` (ver ``abas/comum.py``).

No PC de desenvolvimento a pasta ``data/`` ao lado do projeto continua valendo, para nada mudar.
"""
from __future__ import annotations

import os
from pathlib import Path

NOME_PASTA_USUARIO = "Raio-X"


def pasta_programa() -> Path:
    """Raiz do projeto/programa (a pasta que contém ``raiox/``). Tratar como somente leitura."""
    return Path(__file__).resolve().parent.parent


def pasta_dados_usuario() -> Path:
    """Pasta de dados baixados do usuário: ``%LOCALAPPDATA%\\Raio-X\\dados``."""
    base = os.environ.get("LOCALAPPDATA") or str(Path.home() / "AppData" / "Local")
    return Path(base) / NOME_PASTA_USUARIO / "dados"


def pasta_dados_padrao() -> Path:
    """Ordem: ``RAIOX_DADOS`` > pasta do usuário.

    Desde 06/11 o programa tem um modo só: no PC do autor ele também baixa do GeoSampa por quadrado,
    igual ao do colega. O ``data/`` do projeto (com ``lotes.parquet``) fica só para os testes, que
    apontam ``RAIOX_DADOS`` para ele em ``tests/conftest.py``.
    """
    env = os.environ.get("RAIOX_DADOS")
    if env:
        return Path(env)
    return pasta_dados_usuario()
