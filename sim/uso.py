#!/usr/bin/env python3
"""
Simulação de uso do Paper Trail: roda jornadas de uma pessoa usando o app (buscar, abrir casos,
etiquetar, trocar idioma, radar…) e gera um relatório com o que falhou em cada passo.

  python3 uso.py                 → todas as jornadas
  python3 uso.py caso_token radar → só algumas

Precisa do app web servido em PT_APP (padrão http://localhost:8765: `npx expo export -p web` + `npx serve -s dist -l 8765`).
Saída em sim/out/: um print e o texto de cada passo, e relatorio.md.
"""
import json, os, subprocess, sys, collections

APP = os.environ.get("PT_APP", "http://localhost:8765")
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out")


def main(only):
    res = subprocess.run(["node", os.path.join(HERE, "jornada.js"), APP, OUT, *only], capture_output=True, text=True, timeout=3600, cwd=HERE)
    steps = []
    for line in res.stdout.splitlines():
        try:
            steps.append(json.loads(line))
        except ValueError:
            pass
    if res.returncode and not steps:
        print(res.stderr[-2000:])
        sys.exit(1)
    by = collections.OrderedDict()
    for s in steps:
        by.setdefault(s["journey"], []).append(s)
    lines = ["# Simulação de uso · Paper Trail", ""]
    bad = 0
    for j, ss in by.items():
        okj = all(s["ok"] for s in ss)
        lines.append(f"## {'✓' if okj else '✗'} {j}")
        for s in ss:
            mark = "✓" if s["ok"] else "✗"
            lines.append(f"- {mark} {s['n']}. {s['step']} · {s['ms']/1000:.1f} s" + (f" · FALHOU: {s['fail']}" if s["fail"] else ""))
            for e in s["errors"]:
                lines.append(f"    - erro {e}")
            for i in s["issues"]:
                lines.append(f"    - layout {i}")
            bad += (not s["ok"]) + len(s["errors"]) + len(s["issues"])
        lines.append("")
    lines.insert(1, f"{len(steps)} passos em {len(by)} jornadas · {bad} problemas")
    rep = "\n".join(lines)
    open(os.path.join(OUT, "relatorio.md"), "w").write(rep)
    print(rep)


if __name__ == "__main__":
    main(sys.argv[1:])
