#!/usr/bin/env python3
"""
AXIS · Adicionar um modelo novo ao visualizador 3D.

Corre só no teu PC (não faz parte do site). Usa apenas Python 3.8+, sem pacotes extra.

Exemplo (Windows, na pasta do repositório):
    py ferramentas\\novo-modelo.py "C:\\caminho\\peca.STL" --peca "Tampa do porta-luvas" --cliente "João S." --projeto "Hilux 1988"

O que faz:
  1. gera um ID aleatório difícil de adivinhar (12 caracteres por omissão);
  2. cria viewer/models/<ID>/ com peca.stl e config.json;
  3. imprime o link pronto a enviar ao cliente e os comandos git para publicar.
"""
import argparse
import datetime as dt
import json
import secrets
import shutil
import string
import struct
import sys
from pathlib import Path

SITE = "https://carlospereiraaxis.github.io/AXIS2"
ALFABETO = string.ascii_lowercase + string.digits  # 36 símbolos
REPO = Path(__file__).resolve().parent.parent
MODELOS = REPO / "viewer" / "models"
AVISO_MB = 15


def novo_id(n: int) -> str:
    while True:
        i = "".join(secrets.choice(ALFABETO) for _ in range(n))
        if not (MODELOS / i).exists():
            return i


def verificar_stl(caminho: Path) -> int:
    """Confirma que parece um STL válido e devolve o nº de triângulos (0 se ASCII)."""
    dados = caminho.read_bytes()
    if len(dados) < 84:
        sys.exit("Erro: o ficheiro é demasiado pequeno para ser um STL.")
    n = struct.unpack("<I", dados[80:84])[0]
    if 84 + n * 50 == len(dados):
        return n  # binário
    if dados[:5].lower() == b"solid" and b"facet" in dados[:2000]:
        print("Aviso: STL em ASCII. Funciona, mas exporta em Binário para ficar 4 a 5 vezes mais leve.")
        return 0
    sys.exit("Erro: não parece um ficheiro STL válido.")


def main() -> None:
    p = argparse.ArgumentParser(description="Adiciona um modelo STL ao visualizador 3D da AXIS.")
    p.add_argument("stl", type=Path, help="caminho do ficheiro STL exportado do SolidWorks")
    p.add_argument("--peca", required=True, help='nome da peça, ex.: "Suporte do veio Ø40"')
    p.add_argument("--cliente", default="", help="nome do cliente (aparece no cabeçalho)")
    p.add_argument("--projeto", default="", help="nome do projeto (aparece no cabeçalho)")
    p.add_argument("--data", default=dt.date.today().isoformat(), help="AAAA-MM-DD (por omissão: hoje)")
    p.add_argument("--notas", default="", help="notas opcionais para o cliente")
    p.add_argument("--unidades", default="mm", choices=["mm", "cm", "m", "in"], help="unidades do STL (por omissão: mm)")
    p.add_argument("--expira", default="", help="AAAA-MM-DD: a partir do dia seguinte o link mostra 'expirado' (opcional)")
    p.add_argument("--tamanho-id", type=int, default=12, help="nº de caracteres do ID (mínimo 10)")
    a = p.parse_args()

    stl = a.stl.expanduser()
    if not stl.is_file():
        sys.exit(f"Erro: não encontrei o ficheiro {stl}")
    if a.tamanho_id < 10:
        sys.exit("Erro: o ID tem de ter pelo menos 10 caracteres.")
    for campo, valor in (("--data", a.data), ("--expira", a.expira)):
        if valor:
            try:
                dt.date.fromisoformat(valor)
            except ValueError:
                sys.exit(f"Erro: {campo} tem de estar no formato AAAA-MM-DD.")

    triangulos = verificar_stl(stl)
    mb = stl.stat().st_size / 1048576

    i = novo_id(a.tamanho_id)
    pasta = MODELOS / i
    pasta.mkdir(parents=True)
    destino = pasta / "peca.stl"
    shutil.copyfile(stl, destino)

    config = {
        "peca": a.peca,
        "cliente": a.cliente,
        "projeto": a.projeto,
        "data": a.data,
        "notas": a.notas,
        "unidades": a.unidades,
        "ficheiro": "peca.stl",
        "tamanho": destino.stat().st_size,
    }
    if a.expira:
        config["expira"] = a.expira
    (pasta / "config.json").write_text(json.dumps(config, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    rel = pasta.relative_to(REPO).as_posix()
    print()
    print(f"Modelo criado em {rel}/")
    print(f"  {mb:.1f} MB" + (f", {triangulos:,} triângulos".replace(",", " ") if triangulos else ""))
    if mb > AVISO_MB:
        print(f"  Aviso: mais de {AVISO_MB} MB. No telemóvel pode demorar; exporta com resolução mais grossa.")
    print()
    print("Para publicar (na pasta do repositório):")
    print(f'  git add "{rel}"')
    print(f'  git commit -m "Modelo novo para cliente"')
    print("  git push")
    print()
    print("Link para enviar ao cliente (funciona 1 a 2 minutos depois do push):")
    print(f"  {SITE}/viewer/?id={i}")
    print()


if __name__ == "__main__":
    main()
