"""Normalização e busca de logradouros e lotes para o Raio-X São Paulo Capital."""
from __future__ import annotations

from dataclasses import dataclass, field
import difflib
import re
import string
import unicodedata

from raiox import dados
from raiox.tipos import Candidatos, LoteCadastro, NaoEncontrado

_PONTUACAO_TABELA = str.maketrans({c: " " for c in string.punctuation})

# Dicionário de formas por extenso para abreviações oficiais do cadastro municipal.
# Cada entrada reflete tokens confirmados no cadastro de logradouros com seu respectivo número de ocorrências.
ABREVIACOES: dict[str, str] = {
    # Tipos de logradouro
    "RUA": "R",  # 34.581 logradouros
    "AVENIDA": "AV",  # 1.270 logradouros
    "ALAMEDA": "AL",  # 114 logradouros
    "TRAVESSA": "TV",  # 3.150 logradouros
    "PRACA": "PC",  # 968 logradouros (PCA tem 0)
    "ESTRADA": "ES",  # 104 logradouros
    "LARGO": "LG",  # 60 logradouros (LGO tem 0)
    "VIADUTO": "VD",  # 5 logradouros (VIAD tem 0)
    "VILA": "VL",  # 6 logradouros
    "PARQUE": "PQ",  # 4 logradouros
    "LADEIRA": "LD",  # 4 logradouros
    "BECO": "BC",  # 1 logradouro
    "PONTE": "PT",  # 1 logradouro (PTE tem 0)
    "CAMINHO": "CM",  # 13 logradouros
    "ACESSO": "AC",  # 12 logradouros
    "PASSAGEM": "PS",  # 193 logradouros
    # Títulos, patentes e honrarias
    "DOUTOR": "DR",  # 1.237 logradouros
    "DOUTORA": "DRA",  # 12 logradouros
    "PROFESSOR": "PROF",  # 613 logradouros
    "PROFESSORA": "PROFA",  # 75 logradouros
    "MARECHAL": "MAL",  # 45 logradouros
    "GENERAL": "GAL",  # 165 logradouros
    "CORONEL": "CEL",  # 251 logradouros
    "ENGENHEIRO": "ENG",  # 211 logradouros
    "ENGENHEIRA": "ENGA",  # 2 logradouros
    "PADRE": "PDE",  # 379 logradouros (PE aparece apenas em 2 logradouros como 'pé')
    "SANTA": "STA",  # 194 logradouros
    "SANTO": "STO",  # 102 logradouros
    "SENADOR": "SEN",  # 45 logradouros
    "DEPUTADO": "DEP",  # 28 logradouros
    "PRESIDENTE": "PRES",  # 26 logradouros
    "VEREADOR": "VER",  # 14 logradouros
    "BRIGADEIRO": "BRIG",  # 29 logradouros
    "CAPITAO": "CAP",  # 129 logradouros
    "TENENTE": "TEN",  # 1 logradouro
    "MONSENHOR": "MONS",  # 66 logradouros
    "CONSELHEIRO": "CONS",  # 29 logradouros
    "DESEMBARGADOR": "DESEM",  # 96 logradouros (DES tem 0)
    "JORNALISTA": "JORN",  # 15 logradouros
    "MINISTRO": "MIN",  # 70 logradouros
    "VISCONDE": "VISC",  # 68 logradouros
    "BARAO": "BR",  # 132 logradouros
    "COMENDADOR": "COMEN",  # 71 logradouros
    "MAESTRO": "MAEST",  # 70 logradouros
    "SOLDADO": "SOLD",  # 94 logradouros
}

TIPOS_LOGRADOURO: frozenset[str] = frozenset(
    {
        "RUA",
        "AVENIDA",
        "ALAMEDA",
        "TRAVESSA",
        "PRACA",
        "ESTRADA",
        "LARGO",
        "VIADUTO",
        "VILA",
        "PARQUE",
        "LADEIRA",
        "BECO",
        "PONTE",
        "CAMINHO",
        "ACESSO",
        "PASSAGEM",
    }
)


@dataclass(frozen=True)
class Achado:
    """Resultado da busca quando um lote específico é identificado."""

    lote: LoteCadastro
    avisos: list[str] = field(default_factory=list)


def normalizar_logradouro(texto: str) -> str:
    """Normaliza nome de logradouro para busca.

    Aplica em sequência:
    1. Sem acento (unicodedata NFKD decomposto, removendo marcas de combinação);
    2. Maiúsculas;
    3. Pontuação vira espaço (caracteres ASCII de pontuação e categorias de pontuação Unicode);
    4. Espaços colapsados e strip nas pontas.
    """
    if not texto:
        return ""

    texto_nfkd = unicodedata.normalize("NFKD", texto)
    sem_acento = "".join(c for c in texto_nfkd if not unicodedata.combining(c))

    maiusculas = sem_acento.upper()

    limpo = "".join(
        " " if unicodedata.category(c).startswith("P") or c in string.punctuation else c
        for c in maiusculas
    )

    return " ".join(limpo.split())


def interpretar_sql(texto: str) -> tuple[str, str, str, str | None] | None:
    """Interpreta texto livre como SQL de São Paulo (setor, quadra, lote, digito).

    Reconhece 10 dígitos (sem dígito verificador) ou 11 dígitos (com dígito verificador),
    aceitando pontos, traços e espaços em qualquer lugar. Texto contendo letras não é SQL.
    """
    if any(c.isalpha() for c in texto):
        return None

    digitos = "".join(c for c in texto if c.isdigit())
    if len(digitos) == 10:
        return digitos[:3], digitos[3:6], digitos[6:10], None
    if len(digitos) == 11:
        return digitos[:3], digitos[3:6], digitos[6:10], digitos[10]
    return None


def buscar(texto: str) -> Achado | Candidatos | NaoEncontrado:
    """Busca um lote por SQL (sem busca por endereço desde 06/11)."""
    t = texto.strip()
    if not t:
        return NaoEncontrado(texto=texto, motivo="Texto de busca vazio.")

    # 1. Tentar interpretar como SQL
    sql_info = interpretar_sql(t)
    if sql_info is not None:
        setor, quadra, lote, digito_informado = sql_info
        lotes_encontrados = dados.lote_por_sql(setor, quadra, lote)
        if lotes_encontrados:
            lote_cad = lotes_encontrados[0]
            avisos: list[str] = []
            if (
                digito_informado is not None
                and lote_cad.digito is not None
                and digito_informado != lote_cad.digito
            ):
                avisos.append(
                    f"Dígito informado ({digito_informado}) diferente do cadastro ({lote_cad.digito}); confira o SQL."
                )
            if lote_cad.cd_condominio and lote_cad.cd_condominio != "00":
                avisos.append("Lote de condomínio: a área é a do terreno inteiro do condomínio.")
            return Achado(lote=lote_cad, avisos=avisos)

        # Não achou: verificar se a quadra tem lote de condomínio
        lotes_quadra = dados.lotes_da_quadra(setor, quadra)
        lotes_condo = [
            l
            for l in lotes_quadra
            if l.lote == "0000" or (bool(l.cd_condominio) and l.cd_condominio != "00")
        ]
        if lotes_condo:
            return Candidatos(
                texto=texto,
                opcoes=lotes_condo,
                avisos=[
                    "Pode ser o SQL de uma unidade em condomínio; o cadastro de lotes guarda só o lote do condomínio. Confira o endereço."
                ],
            )

        return NaoEncontrado(
            texto=texto,
            motivo="SQL não encontrado no cadastro de lotes (não encontrado na base não quer dizer que não existe).",
        )

    # 2. Sem busca por endereço (decisão de 06/11: um modo só, igual ao programa instalado).
    return NaoEncontrado(
        texto=texto,
        motivo=(
            "Não há busca por endereço: marque o terreno no mapa, desenhe a área ou solte um KMZ. "
            "O SQL só é achado em áreas que você já abriu."
        ),
    )
