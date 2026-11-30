s = open("template.html", encoding="utf-8").read()

trocas = [
    ('<i style="height:${r[3]}%"></i>', '<i data-altura="${r[3]}"></i>'),
    ('<u style="bottom:${nota}%"></u>', '<u data-base="${nota}"></u>'),
    ('$("legenda").textContent=',
     'for(const e of $("graf").querySelectorAll("[data-altura]"))e.style.height=e.dataset.altura+"%";\n'
     ' for(const e of $("graf").querySelectorAll("[data-base]"))e.style.bottom=e.dataset.base+"%";\n'
     ' $("legenda").textContent='),
]

if "data-altura" in s:
    print("O template.html já está corrigido.")
elif all(s.count(antes) == 1 for antes, depois in trocas):
    for antes, depois in trocas:
        s = s.replace(antes, depois)
    open("template.html", "w", encoding="utf-8").write(s)
    print("Corrigido!")
else:
    print("Não encontrei as linhas no template.html. Nada foi alterado.")