"""Baixar a cidade inteira do GeoSampa (lotes + camadas que o programa usa), por quadrado de 3 km.

Ordem pensada para gastar menos tempo e menos servidor:
1. Zoneamento primeiro (rápido): quadrado sem zona = fora do município, e nada mais é baixado nele.
2. Lotes (o mais pesado), 2 quadrados por vez, como o download sob demanda.
3. Demais camadas, 3 pedidos por vez.
Quadrado já baixado é pulado, então dá para parar e continuar depois. ``cancelar`` interrompe entre
quadrados (o quadrado em andamento termina e fica gravado).
"""
from __future__ import annotations

import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any, Callable

from raiox import camadas, camadas_wfs, lotes_wfs

# Retângulo do município de São Paulo (graus), com folga; o zoneamento recorta o que é de fato SP.
BBOX_SP = (-46.83, -24.01, -46.36, -23.35)
ZONEAMENTO = "perimetro_zona_lei_18177_24"
_EXTRAS = ("estacao_metro", "estacao_trem", "estacao_metro_projetada", "estacao_trem_projetada", "mancha_inundacao_100")


def camadas_necessarias() -> list[str]:
    """Camadas do GeoSampa que o programa lê (sem os lotes, que têm download próprio)."""
    nomes = {c for r in camadas.REGRAS for c in r.camadas_banco if c != "lotes"} | set(_EXTRAS)
    nomes.discard(ZONEAMENTO)
    return sorted(nomes)


def quadrados_da_cidade() -> list[tuple[int, int]]:
    return lotes_wfs.quadrados_do_bbox(*BBOX_SP)


def resumo(pasta: Path) -> dict[str, Any]:
    """Quanto da cidade já está em disco (para a tela)."""
    qs = quadrados_da_cidade()
    zona_ok = [q for q in qs if camadas_wfs.quadrado_baixado(pasta, ZONEAMENTO, *q)]
    dentro = [q for q in zona_ok if camadas_wfs.caminho_quadrado(pasta, ZONEAMENTO, *q).exists()]
    lotes_ok = sum(1 for q in dentro if lotes_wfs.caminho_quadrado(pasta, *q).exists())
    tamanho = sum(a.stat().st_size for a in pasta.rglob("q_*.parquet")) if pasta.exists() else 0
    return {
        "quadrados_retangulo": len(qs),
        "zoneamento_conferido": len(zona_ok),
        "quadrados_no_municipio": len(dentro),
        "lotes_baixados": lotes_ok,
        "tamanho_mb": round(tamanho / 1_048_576, 1),
    }


class Download:
    """Download da cidade numa thread; a tela consulta ``estado()`` e pode ``cancelar()``."""

    def __init__(self) -> None:
        self._thread: threading.Thread | None = None
        self._cancelar = threading.Event()
        self._estado: dict[str, Any] = {"ativo": False}
        self._trava = threading.Lock()

    def estado(self) -> dict[str, Any]:
        with self._trava:
            return dict(self._estado)

    def _marcar(self, **kw: Any) -> None:
        with self._trava:
            self._estado.update(kw)

    def iniciar(self, pasta: Path, ao_terminar: Callable[[], None] | None = None) -> dict[str, Any]:
        if self._thread is not None and self._thread.is_alive():
            return self.estado()
        self._cancelar.clear()
        self._estado = {"ativo": True, "etapa": "começando", "feito": 0, "total": 0, "erros": 0, "inicio": time.time()}
        self._thread = threading.Thread(target=self._rodar, args=(pasta, ao_terminar), daemon=True)
        self._thread.start()
        return self.estado()

    def cancelar(self) -> dict[str, Any]:
        self._cancelar.set()
        self._marcar(etapa="parando depois do quadrado atual…")
        return self.estado()

    def _lote_de_tarefas(self, etapa: str, tarefas: list[Callable[[], Any]], paralelo: int) -> None:
        self._marcar(etapa=etapa, feito=0, total=len(tarefas))

        def uma(t: Callable[[], Any]) -> None:
            if self._cancelar.is_set():
                return
            try:
                t()
            except Exception:  # falha de rede num quadrado: segue; ele fica para a próxima vez
                with self._trava:
                    self._estado["erros"] += 1
            with self._trava:
                self._estado["feito"] += 1

        with ThreadPoolExecutor(max_workers=paralelo) as pool:
            list(pool.map(uma, tarefas))

    def _rodar(self, pasta: Path, ao_terminar: Callable[[], None] | None) -> None:
        try:
            qs = quadrados_da_cidade()
            faltam_z = [q for q in qs if not camadas_wfs.quadrado_baixado(pasta, ZONEAMENTO, *q)]
            self._lote_de_tarefas(
                "1/3 · zoneamento (descobre o que é município)",
                [lambda q=q: camadas_wfs.baixar_quadrado(pasta, ZONEAMENTO, *q) for q in faltam_z],
                3,
            )
            dentro = [q for q in qs if camadas_wfs.caminho_quadrado(pasta, ZONEAMENTO, *q).exists()]
            faltam_l = [q for q in dentro if not lotes_wfs.caminho_quadrado(pasta, *q).exists()]
            self._lote_de_tarefas(
                "2/3 · lotes (a parte demorada)",
                [lambda q=q: lotes_wfs.baixar_quadrado(pasta, *q) for q in faltam_l],
                2,
            )
            tarefas: list[Callable[[], Any]] = []
            for camada in camadas_necessarias():
                for q in dentro:
                    if not camadas_wfs.quadrado_baixado(pasta, camada, *q):
                        tarefas.append(lambda c=camada, q=q: _baixar_camada(pasta, c, q))
            self._lote_de_tarefas("3/3 · camadas (inundação, água, viário, energia…)", tarefas, 3)
            fim = "cancelado: o que foi baixado fica guardado" if self._cancelar.is_set() else "pronto"
            self._marcar(ativo=False, etapa=fim, **resumo(pasta))
        except Exception as exc:
            self._marcar(ativo=False, etapa=f"parou com erro: {exc}")
        finally:
            if ao_terminar:
                ao_terminar()


_CAMADAS_INEXISTENTES: set[str] = set()


def _baixar_camada(pasta: Path, camada: str, q: tuple[int, int]) -> None:
    if camada in _CAMADAS_INEXISTENTES:
        return
    try:
        camadas_wfs.baixar_quadrado(pasta, camada, *q)
    except camadas_wfs.CamadaNaoExiste:
        _CAMADAS_INEXISTENTES.add(camada)  # não insiste em camada que o servidor não tem
