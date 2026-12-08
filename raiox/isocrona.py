"""Isócronas offline: a área que se alcança a partir do terreno em 15, 30 ou 60 minutos.

Roda o Valhalla dentro do Python (pacote ``pyvalhalla``), sobre uma malha de ruas do município de São
Paulo montada uma única vez no PC a partir do OpenStreetMap. Depois de montada não usa internet, não
tem chave nem cota, e nenhuma coordenada sai do computador.

Limites que a tela avisa:

- o tempo vem da velocidade das vias, **sem trânsito real** (de carro, em SP, é otimista);
- sem transporte público (metrô e ônibus);
- só o município: a isócrona é cortada na divisa.

Montagem (``Preparo``): 1) baixa as ruas do OpenStreetMap em 4 pedaços (Overpass, com espera entre
tentativas); 2) junta num arquivo .pbf; 3) o Valhalla monta a malha (~110 MB, menos de 1 min).
"""
from __future__ import annotations

import json
import math
import os
import shutil
import subprocess
import threading
import time
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

from raiox.cidade import BBOX_SP

TEMPOS_PERMITIDOS: tuple[int, ...] = (15, 30, 60)
# Velocidades médias definidas pelo o autor (10/11/2026), sempre ao longo das ruas (não em linha reta).
# A pé e bicicleta: velocidade fixa. Carro: o Valhalla só aceita um TETO (``top_speed``), então 40 km/h
# vale nas vias rápidas e as ruas pequenas continuam mais lentas; a média real sai um pouco abaixo.
VELOCIDADE_KMH: dict[str, float] = {"carro": 40.0, "a_pe": 2.5, "bicicleta": 10.0}
_OPCAO_VELOCIDADE: dict[str, str] = {"carro": "top_speed", "a_pe": "walking_speed", "bicicleta": "cycling_speed"}
MODOS: dict[str, tuple[str, str]] = {
    # id da tela: (perfil do Valhalla, rótulo)
    "carro": ("auto", "De carro · até 40 km/h"),
    "a_pe": ("pedestrian", "A pé · 2,5 km/h"),
    "bicicleta": ("bicycle", "De bicicleta · 10 km/h"),
}
_MARGEM_GRAUS = 0.04  # folga além do retângulo do município, para as ruas da divisa
_OVERPASS = "https://overpass-api.de/api/interpreter"
_CONSULTA = (
    '[out:xml][timeout:600];way["highway"]["highway"!~"^(proposed|construction|raceway|bus_guideway|'
    'corridor|elevator|platform)$"]({s},{w},{n},{e});(._;>;);out;'
)
_ARQUIVO_PRONTA = "pronta.json"


class ErroIsocrona(Exception):
    """Falha esperada (malha não montada, ponto fora de SP, rede): a mensagem já está pronta."""


def modos() -> list[dict[str, str]]:
    return [{"id": k, "rotulo": v[1]} for k, v in MODOS.items()]


# --- Pastas ---

def pasta_malha(pasta_dados: Path) -> Path:
    return pasta_dados / "malha_ruas"


def malha_pronta(pasta_dados: Path) -> bool:
    return (pasta_malha(pasta_dados) / _ARQUIVO_PRONTA).exists()


def resumo(pasta_dados: Path) -> dict[str, Any]:
    pasta = pasta_malha(pasta_dados)
    pronta = malha_pronta(pasta_dados)
    tamanho = sum(a.stat().st_size for a in pasta.rglob("*") if a.is_file()) if pronta else 0
    return {"pronta": pronta, "tamanho_mb": round(tamanho / 1_048_576, 1)}


# --- Valhalla (carregado só quando precisa) ---

def _pastas_valhalla() -> tuple[Path, Path]:
    """(pasta dos executáveis, pasta das DLLs) do pacote pyvalhalla."""
    import valhalla

    base = Path(valhalla.__file__).resolve().parent
    return base / "bin", base.parent / "pyvalhalla.libs"


def _ambiente_valhalla() -> dict[str, str]:
    _, libs = _pastas_valhalla()
    return dict(os.environ, PATH=str(libs) + os.pathsep + os.environ.get("PATH", ""))


def _config(pasta_dados: Path, tiles: str = "tiles") -> dict[str, Any]:
    from valhalla import get_config

    pasta = pasta_malha(pasta_dados)
    cfg = get_config(tile_extract="", tile_dir=pasta / tiles)
    cfg["mjolnir"]["admin"] = ""
    cfg["mjolnir"]["timezone"] = ""
    return cfg


_ator: dict[str, Any] = {}
_trava_ator = threading.Lock()


def _obter_ator(pasta_dados: Path) -> Any:
    with _trava_ator:
        chave = str(pasta_malha(pasta_dados))
        if _ator.get("chave") != chave:
            os.environ["PATH"] = _ambiente_valhalla()["PATH"]  # DLLs do Valhalla (Windows)
            from valhalla import Actor

            _ator["ator"] = Actor(_config(pasta_dados))
            _ator["chave"] = chave
        return _ator["ator"]


def _esquecer_ator() -> None:
    with _trava_ator:
        _ator.clear()


# --- Pedido ---

def validar_pedido(lon: Any, lat: Any, modo: Any, minutos: Any) -> tuple[float, float, str, tuple[int, ...]]:
    def numero(v: Any, nome: str) -> float:
        if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v):
            raise ErroIsocrona(f"{nome} do terreno inválida.")
        return float(v)

    lon_f, lat_f = numero(lon, "Longitude"), numero(lat, "Latitude")
    w, s, e, n = BBOX_SP
    if not (w <= lon_f <= e and s <= lat_f <= n):
        raise ErroIsocrona("As isócronas cobrem só o município de São Paulo; este ponto está fora.")
    if modo not in MODOS:
        raise ErroIsocrona("Escolha o modo: de carro, a pé ou de bicicleta.")
    if not isinstance(minutos, (list, tuple)) or not minutos:
        raise ErroIsocrona("Marque pelo menos um tempo (15, 30 ou 60 minutos).")
    if any(isinstance(m, bool) or m not in TEMPOS_PERMITIDOS for m in minutos):
        raise ErroIsocrona("Tempos permitidos: 15, 30 e 60 minutos.")
    return lon_f, lat_f, modo, tuple(sorted(set(int(m) for m in minutos)))


def _area_km2(geom: dict[str, Any]) -> float:
    """Área aproximada (km²) de um polígono em graus; a conta plana é boa para uma cidade."""
    from shapely.geometry import shape

    g = shape(geom)
    if g.is_empty:
        return 0.0
    lat = g.centroid.y
    return g.area * 111.32 * math.cos(math.radians(lat)) * 110.57


def _montar(resposta: dict[str, Any], minutos: tuple[int, ...]) -> dict[str, Any]:
    """FeatureCollection com ``minutos`` em cada área, da maior para a menor."""
    feicoes = []
    for f in resposta.get("features") or []:
        tempo = (f.get("properties") or {}).get("contour")
        geom = f.get("geometry") or {}
        if not isinstance(tempo, (int, float)) or geom.get("type") not in ("Polygon", "MultiPolygon"):
            continue
        feicoes.append({
            "type": "Feature",
            "geometry": geom,
            "properties": {"minutos": int(round(tempo)), "area_km2": round(_area_km2(geom), 2)},
        })
    feicoes.sort(key=lambda f: f["properties"]["minutos"], reverse=True)
    if not feicoes:
        raise ErroIsocrona("Não achei rua perto deste ponto para esse modo.")
    return {"type": "FeatureCollection", "features": feicoes, "minutos": list(minutos)}


def gerar(pasta_dados: Path, lon: Any, lat: Any, modo: Any, minutos: Any) -> dict[str, Any]:
    """Isócronas do ponto, sem internet. Devolve ``{"geojson": ...}``."""
    lon_f, lat_f, modo_ok, tempos = validar_pedido(lon, lat, modo, minutos)
    if not malha_pronta(pasta_dados):
        raise ErroIsocrona("Falta baixar o mapa de ruas. Faça isso em Configurações > Isócronas (uma vez só).")
    pedido = {
        "locations": [{"lon": lon_f, "lat": lat_f}],
        "costing": MODOS[modo_ok][0],
        "costing_options": {MODOS[modo_ok][0]: {_OPCAO_VELOCIDADE[modo_ok]: VELOCIDADE_KMH[modo_ok]}},
        "contours": [{"time": m} for m in tempos],
        "polygons": True,
        "denoise": 0.3,
        "generalize": 50,
    }
    ator = _obter_ator(pasta_dados)
    try:
        with _trava_ator:
            resposta = ator.isochrone(pedido)
    except RuntimeError as exc:
        raise ErroIsocrona("Não achei rua perto deste ponto para esse modo.") from exc
    if isinstance(resposta, str):
        resposta = json.loads(resposta)
    return {"geojson": _montar(resposta, tempos)}


# --- Montagem da malha ---

def _pedacos() -> dict[str, tuple[float, float, float, float]]:
    w, s, e, n = BBOX_SP
    w, s, e, n = w - _MARGEM_GRAUS, s - _MARGEM_GRAUS, e + _MARGEM_GRAUS, n + _MARGEM_GRAUS
    mlat, mlon = (s + n) / 2, (w + e) / 2
    return {
        "sudoeste": (s, w, mlat, mlon),
        "sudeste": (s, mlon, mlat, e),
        "noroeste": (mlat, w, n, mlon),
        "nordeste": (mlat, mlon, n, e),
    }


def _xml_completo(arq: Path) -> bool:
    """O Overpass responde 200 mesmo quando estoura o tempo, e então entrega o arquivo cortado."""
    try:
        with open(arq, "rb") as f:
            f.seek(0, 2)
            f.seek(max(0, f.tell() - 4096))
            fim = f.read().decode("utf-8", "replace")
    except OSError:
        return False
    return "</osm>" in fim and "runtime error" not in fim


def _baixar_pedaco(destino: Path, caixa: tuple[float, float, float, float], cancelar: threading.Event) -> None:
    """Um pedaço do OpenStreetMap; o Overpass público vive lotado: espera e tenta de novo."""
    s, w, n, e = caixa
    corpo = urllib.parse.urlencode({"data": _CONSULTA.format(s=s, w=w, n=n, e=e)}).encode()
    espera = 20
    ultimo: Exception | None = None
    for _ in range(10):
        if cancelar.is_set():
            return
        try:
            req = urllib.request.Request(
                _OVERPASS, data=corpo, headers={"User-Agent": "RaioX-SaoPauloCapital/1.0", "Accept": "*/*"}
            )
            tmp = destino.with_suffix(".parte")
            with urllib.request.urlopen(req, timeout=900) as r, open(tmp, "wb") as f:
                shutil.copyfileobj(r, f, 1 << 20)
            if not _xml_completo(tmp):
                raise ErroIsocrona("o servidor devolveu o pedaço incompleto")
            tmp.replace(destino)
            return
        except Exception as exc:  # 502/504 do Overpass, rede caída: espera e repete
            ultimo = exc
            for _ in range(espera):
                if cancelar.is_set():
                    return
                time.sleep(1)
            espera = min(espera * 2, 300)
    raise ErroIsocrona(f"O servidor do OpenStreetMap não respondeu ({ultimo}). Tente de novo mais tarde.")


def _juntar(arquivos: list[Path], destino: Path) -> None:
    """Junta os pedaços (XML) num .pbf, sem repetir nós nem ruas da emenda entre pedaços."""
    import osmium

    nos: dict[int, tuple[float, float]] = {}
    vias: dict[int, tuple[list[int], dict[str, str]]] = {}
    for arq in arquivos:
        for o in osmium.FileProcessor(str(arq)):
            if o.is_node():
                nos[o.id] = (o.location.lon, o.location.lat)
            elif o.is_way() and o.id not in vias:
                vias[o.id] = ([r.ref for r in o.nodes], {k: v for k, v in o.tags})
    usados = {r for refs, _ in vias.values() for r in refs}
    w = osmium.SimpleWriter(str(destino))
    try:
        for i in sorted(usados):
            if i in nos:
                w.add_node(osmium.osm.mutable.Node(id=i, location=nos[i]))
        for i in sorted(vias):
            refs = [r for r in vias[i][0] if r in nos]
            if len(refs) >= 2:
                w.add_way(osmium.osm.mutable.Way(id=i, nodes=refs, tags=vias[i][1]))
    finally:
        w.close()


def _montar_malha(pasta_dados: Path, pbf: Path, tiles: str = "tiles") -> None:
    pasta = pasta_malha(pasta_dados)
    (pasta / tiles).mkdir(parents=True, exist_ok=True)
    cfg_arq = pasta / "valhalla.json"
    cfg_arq.write_text(json.dumps(_config(pasta_dados, tiles)), encoding="utf-8")
    exe = _pastas_valhalla()[0] / "valhalla_build_tiles.exe"
    r = subprocess.run(
        [str(exe), "-c", str(cfg_arq), str(pbf)], capture_output=True, text=True, env=_ambiente_valhalla()
    )
    if r.returncode != 0:
        raise ErroIsocrona(f"O Valhalla não conseguiu montar a malha (código {r.returncode}).")


class Preparo:
    """Monta a malha numa thread; a tela consulta ``estado()`` (mesmo jeito do download da cidade)."""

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

    def iniciar(self, pasta_dados: Path) -> dict[str, Any]:
        if self._thread is not None and self._thread.is_alive():
            return self.estado()
        self._cancelar.clear()
        self._estado = {"ativo": True, "etapa": "começando", "feito": 0, "total": 4, "inicio": time.time()}
        self._thread = threading.Thread(target=self._rodar, args=(pasta_dados,), daemon=True)
        self._thread.start()
        return self.estado()

    def cancelar(self) -> dict[str, Any]:
        self._cancelar.set()
        self._marcar(etapa="parando…")
        return self.estado()

    def _rodar(self, pasta_dados: Path) -> None:
        pasta = pasta_malha(pasta_dados)
        trabalho = pasta / "trabalho"
        try:
            trabalho.mkdir(parents=True, exist_ok=True)
            partes: list[Path] = []
            for i, (nome, caixa) in enumerate(_pedacos().items()):
                self._marcar(etapa=f"1/3 · baixando as ruas ({nome})", feito=i)
                arq = trabalho / f"{nome}.osm"
                if not arq.exists():
                    _baixar_pedaco(arq, caixa, self._cancelar)
                if self._cancelar.is_set():
                    self._marcar(ativo=False, etapa="cancelado: o que foi baixado fica guardado")
                    return
                partes.append(arq)
            self._marcar(etapa="2/3 · juntando as ruas", feito=4)
            pbf = trabalho / "ruas.osm.pbf"
            _juntar(partes, pbf)
            self._marcar(etapa="3/3 · montando a malha de rotas")
            # Monta numa pasta nova: se algo falhar, a malha que já funcionava continua valendo.
            shutil.rmtree(pasta / "tiles_novo", ignore_errors=True)
            _montar_malha(pasta_dados, pbf, "tiles_novo")
            _esquecer_ator()
            import gc

            gc.collect()  # solta os arquivos da malha antiga (o Windows não apaga arquivo aberto)
            shutil.rmtree(pasta / "tiles", ignore_errors=True)
            (pasta / "tiles_novo").replace(pasta / "tiles")
            (pasta / "valhalla.json").write_text(json.dumps(_config(pasta_dados)), encoding="utf-8")
            (pasta / _ARQUIVO_PRONTA).write_text(json.dumps({"montada_em": time.time()}), encoding="utf-8")
            shutil.rmtree(trabalho, ignore_errors=True)
            self._marcar(ativo=False, etapa="pronto", **resumo(pasta_dados))
        except Exception as exc:
            self._marcar(ativo=False, etapa=f"parou com erro: {exc}")
