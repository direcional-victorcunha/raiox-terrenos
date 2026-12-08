"""Boa educação com o servidor do GeoSampa (da prefeitura): não insistir quando ele bloqueia, e nunca ir
à rede nos testes.

- ``RAIOX_SEM_REDE=1`` (ligado pelo ``--autoteste``): qualquer pedido ao GeoSampa falha na hora.
- Se o servidor bloquear (página de firewall, 403, 429), o programa para de pedir por
  ``ESPERA_BLOQUEIO_MIN`` minutos, também depois de fechar e abrir o programa, e diz a hora em que volta.
"""
from __future__ import annotations

import json
import os
import time
from datetime import datetime
from pathlib import Path

ESPERA_BLOQUEIO_MIN = 30
_bloqueado_ate = 0.0


def _arquivo() -> Path | None:
    if "PYTEST_CURRENT_TEST" in os.environ:  # nos testes não grava nada em disco
        return None
    base = os.environ.get("LOCALAPPDATA")
    return Path(base) / "Raio-X" / "bloqueio_geosampa.json" if base else None


def _ate() -> float:
    global _bloqueado_ate
    if _bloqueado_ate:
        return _bloqueado_ate
    arq = _arquivo()
    if arq is not None:
        try:
            _bloqueado_ate = float(json.loads(arq.read_text(encoding="utf-8")).get("ate", 0))
        except (OSError, ValueError, AttributeError):
            _bloqueado_ate = 0.0
    return _bloqueado_ate


def bloqueado_ate() -> float:
    """Instante (epoch) até quando o programa não vai ao GeoSampa; 0 se não está bloqueado."""
    ate = _ate()
    return ate if ate > time.time() else 0.0


def registrar_bloqueio(minutos: float = ESPERA_BLOQUEIO_MIN) -> None:
    global _bloqueado_ate
    _bloqueado_ate = time.time() + minutos * 60
    arq = _arquivo()
    if arq is not None:
        try:
            arq.parent.mkdir(parents=True, exist_ok=True)
            arq.write_text(json.dumps({"ate": _bloqueado_ate}), encoding="utf-8")
        except OSError:
            pass


def limpar() -> None:
    """Esquece o bloqueio (uso em testes e para o usuário tentar de novo por vontade própria)."""
    global _bloqueado_ate
    _bloqueado_ate = 0.0
    arq = _arquivo()
    if arq is not None:
        try:
            arq.unlink(missing_ok=True)
        except OSError:
            pass


def mensagem_bloqueio() -> str:
    hora = datetime.fromtimestamp(bloqueado_ate()).strftime("%H:%M")
    return (
        "O GeoSampa está bloqueando o acesso deste computador (costuma passar sozinho). "
        f"O programa espera até {hora} antes de tentar de novo, para não piorar. "
        "Enquanto isso, o que já foi baixado continua funcionando."
    )


def permitir() -> None:
    """Chame antes de cada pedido ao GeoSampa. Levanta ``ConnectionError`` (com mensagem pronta) se não pode."""
    if os.environ.get("RAIOX_SEM_REDE"):
        raise ConnectionError("Modo sem rede (teste): o programa não vai ao GeoSampa.")
    if bloqueado_ate():
        raise ConnectionError(mensagem_bloqueio())
