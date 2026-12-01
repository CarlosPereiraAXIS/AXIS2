# Visualizador 3D para clientes

Cada cliente recebe um link secreto do tipo
`https://carlospereiraaxis.github.io/AXIS2/viewer/?id=k7f3q9x2m1ab`
que mostra só a peça dele. Nenhuma página do site liga para estes links.

> **Atenção:** o repositório AXIS2 é público. Quem abrir o repositório no GitHub vê a pasta
> `viewer/models/` e pode descarregar os STL. Usa o visualizador só para peças que aceitas
> que fiquem expostas. Quem tem o link também consegue sempre descarregar o STL.

## Adicionar um modelo novo (5 minutos)

1. **Exporta o STL do SolidWorks** (ver abaixo) para uma pasta qualquer, por ex. `Downloads`.
2. Abre o terminal na pasta do repositório AXIS2 e corre:

   ```
   py ferramentas\novo-modelo.py "C:\Users\...\Downloads\peca.STL" --peca "Tampa da consola" --cliente "Nome do cliente" --projeto "Renault 5 1989"
   ```

   Opções extra: `--notas "texto"`, `--data 2026-12-01` (por omissão é hoje),
   `--expira 2027-01-31` (depois deste dia o link mostra "Link inválido ou expirado").
3. O script cria `viewer/models/<ID>/` com `peca.stl` e `config.json`, e imprime o link.
4. Publica com os comandos que o script mostra:

   ```
   git add "viewer/models/<ID>"
   git commit -m "Modelo novo para cliente"
   git push
   ```

5. Espera 1 a 2 minutos (o GitHub Pages atualiza) e abre o link antes de o enviar.

Para corrigir o nome, data ou notas, edita o `config.json` dessa pasta.
Para retirar um modelo, apaga a pasta e faz commit + push
(atenção: continua no histórico do Git).

## Exportar STL no SolidWorks

1. `Ficheiro > Guardar como` e escolhe **STL (*.stl)**.
2. Clica em **Opções…** (os nomes podem variar ligeiramente com a versão e a língua):
   - **Formato de saída:** Binário (fica 4 a 5 vezes mais leve que ASCII).
   - **Unidades:** Milímetros.
   - **Resolução:** Personalizada. Valores de partida:
     - Desvio: cerca de 0,01 mm a 0,02 mm para peças até ~150 mm;
     - Ângulo: 5° a 10°.
3. Objetivo: ficheiro **abaixo de 10–15 MB**. Se ficar maior, aumenta o desvio/ângulo.
   Furos redondos com facetas visíveis = resolução demasiado grossa.

O eixo Y do SolidWorks fica para cima no visualizador, por isso a vista "Frente"
corresponde à vista de frente do SolidWorks.

## O que o cliente pode fazer

- Rodar (arrastar), zoom (roda do rato ou dois dedos) e mover (botão direito ou dois dedos).
- Vistas Frente, Topo, Lado, Iso e repor vista.
- Ver as dimensões gerais (caixa envolvente) em mm.
- Medir: carregar em "Medir distância" e tocar em dois pontos da peça.
- Cortar segundo X, Y ou Z, com slider e tampa azul na secção.
- Mostrar arestas, caixa envolvente e grelha.

## Ficheiros

| Ficheiro | Para quê |
| --- | --- |
| `viewer/index.html`, `viewer.css`, `viewer.js` | a página do visualizador (Three.js 0.170 por CDN, sem build) |
| `viewer/models/<ID>/config.json` | nome da peça, cliente, projeto, data, notas, unidades |
| `viewer/models/<ID>/peca.stl` | o modelo |
| `ferramentas/novo-modelo.py` | cria um modelo novo (só Python, sem pacotes) |
| `ferramentas/exemplo/gerar_exemplo.py` | gerou a peça de exemplo (precisa de cadquery) |

O visualizador não carrega Google Analytics, Clarity nem Metricool.
As páginas têm `noindex, nofollow`. O `robots.txt` também bloqueia `/viewer/`, mas no
GitHub Pages ele fica em `/AXIS2/robots.txt` e os motores de busca só leem o da raiz do
domínio, por isso a proteção que conta é a meta `noindex` e não haver links para os IDs.

Modelo de exemplo: `?id=pw55d0qbdenh`.
