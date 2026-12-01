"""
Gera a peça de exemplo do visualizador (suporte com flange, 4 furos rebaixados e casquilho).
Só serviu para criar o exemplo; precisa de `pip install cadquery`.
    python gerar_exemplo.py exemplo.stl
"""
import sys
import cadquery as cq

saida = sys.argv[1] if len(sys.argv) > 1 else "exemplo.stl"

base = (
    cq.Workplane("XZ")
    .box(90, 60, 10, centered=(True, True, False))
    .edges("|Y").fillet(8)
    .faces(">Y").workplane()
    .rect(66, 36, forConstruction=True).vertices().cboreHole(6.6, 11, 4)
)
casquilho = (
    cq.Workplane("XZ").workplane(offset=-10)
    .circle(20).extrude(-35)
    .faces(">Y").edges().fillet(1.5)
)
peca = (
    base.union(casquilho)
    .faces(">Y").workplane().hole(24)
    .edges(cq.selectors.NearestToPointSelector((0, 10, 20))).fillet(4)
)
cq.exporters.export(peca, saida, tolerance=0.02, angularTolerance=0.12)
print("ok", saida)
