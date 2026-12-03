// Maquete da nota sem orçamento em uma página (02/12/2026). Só troca as telas
// de exemplo e desenha os ícones; nada aqui fala com a API.
(function () {
  const TITULO = { branco: "Nova nota", servico: "Nota fiscal", peca: "Nota fiscal", lista: "Financeiro" };
  function ir(t) {
    document.querySelectorAll(".mq-tela").forEach(el => { el.hidden = el.dataset.tela !== t; });
    document.querySelectorAll("[data-ir]").forEach(b => b.classList.toggle("is-on", b.dataset.ir === t));
    document.getElementById("mqTitulo").textContent = TITULO[t];
    history.replaceState(null, "", "#" + t);
    window.scrollTo(0, 0);
  }
  document.addEventListener("click", e => { const b = e.target.closest("[data-ir]"); if (b) ir(b.dataset.ir); });
  if (window.lucide) window.lucide.createIcons();
  const h = (location.hash || "").slice(1);
  ir(h in TITULO ? h : "branco");
})();
