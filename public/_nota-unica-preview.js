// Maquete da nota em uma página (17/12/2026). Só troca as telas de exemplo,
// abre o espelho e mostra o "depois de salvar"; nada aqui fala com a API.
(function () {
  const TITULO = { branco: "Nova nota", servico: "Nova nota", peca: "Nova nota" };
  const espAberto = () => document.querySelector(".nfp-esp-veu:not([hidden])");
  function fecharEsp() { const e = espAberto(); if (e) e.hidden = true; }
  function abrirEsp(id) { fecharEsp(); document.getElementById(id).hidden = false; }

  function salvo(sim) {
    const tela = document.querySelector('[data-tela="servico"]');
    tela.querySelector("[data-mq-selo]").textContent = sim ? "Rascunho" : "Não salva";
    tela.querySelector("[data-mq-sub]").innerHTML = sim
      ? '<span class="mq-salvo-ok">Salvo às 14:32.</span> Fica em Financeiro → Notas → Rascunhos. Daqui em diante cada mudança grava sozinha.'
      : "Sem orçamento · nada fica gravado até você salvar ou emitir.";
    const bt = tela.querySelector("[data-mq-salvar]");
    bt.textContent = sim ? "Salvo" : "Salvar rascunho";
    bt.disabled = sim;
    tela.querySelector("[data-mq-descartar]").textContent = sim ? "Descartar rascunho" : "Descartar";
    tela.querySelector("[data-mq-rodape]").textContent = sim
      ? "O rascunho não conta como orçamento aprovado sem nota. Descartar apaga."
      : "Saiu da página sem salvar? Não fica nada para trás: nem rascunho, nem pendência.";
    const muda = tela.querySelector("[data-mq-muda-servico]");
    if (sim) { muda.dataset.antes = muda.dataset.antes || muda.innerHTML; muda.innerHTML = "<b>Salvar não muda de página.</b> É a mesma tela, agora com endereço próprio (#/financeiro/notas/&lt;id&gt;). Quem abrir pelo Rascunhos cai aqui, igual."; }
    else if (muda.dataset.antes) muda.innerHTML = muda.dataset.antes;
  }

  function ir(t) {
    fecharEsp();
    const tela = t === "espelho" || t === "salva" ? "servico" : t;
    document.querySelectorAll(".mq-tela").forEach(el => { el.hidden = el.dataset.tela !== tela; });
    document.querySelectorAll("[data-ir]").forEach(b => b.classList.toggle("is-on", b.dataset.ir === t));
    document.getElementById("mqTitulo").textContent = TITULO[tela];
    salvo(t === "salva");
    if (t === "espelho") abrirEsp("espServico");
    history.replaceState(null, "", "#" + t);
    window.scrollTo(0, 0);
  }

  document.addEventListener("click", e => {
    const b = e.target.closest("[data-ir]");
    if (b) return ir(b.dataset.ir);
    const esp = e.target.closest("[data-esp]");
    if (esp) return abrirEsp(esp.dataset.esp);
    if (e.target.closest("[data-esp-fechar]") || e.target.classList.contains("nfp-esp-veu")) return fecharEsp();
    if (e.target.closest("[data-mq-salvar]")) return ir("salva");
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape") fecharEsp(); });
  window.addEventListener("hashchange", () => ir(location.hash.slice(1) || "branco"));
  document.addEventListener("DOMContentLoaded", () => {
    if (window.lucide) lucide.createIcons();
    const h = location.hash.slice(1);
    ir(["branco", "servico", "peca", "espelho", "salva"].includes(h) ? h : "branco");
  });
})();
