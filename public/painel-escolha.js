// Confere se a página aberta é o painel deste login (20/11/2026).
//
// O /admin/painel serve o painel novo ou o antigo pelo cookie `gb_painel`.
// Quem acabou de entrar, trocou de login no mesmo navegador ou saiu da lista
// PAINEL_NOVO ainda pode estar com o cookie errado: este script pergunta ao
// servidor (GET /auth/painel, que também acerta o cookie) e, se a resposta
// não bate com o `data-painel` da página, recarrega uma vez.
// Carregado no <head> das duas páginas (public/admin.html e
// public/legado/admin.html). Ver src/services/painel-novo.service.js.
//
// ⚠️ O OPERADOR NÃO FICA AQUI (30/11/2026). Desde 27/08 o login manda o
// operador para o Turno (/operador/painel), mas esta página não conferia o
// perfil — e o admin legado ainda tem o modo operador (`_isOperador`, menu
// lateral com itens escondidos). Quem chegava por favorito antigo, ícone
// instalado antes de 27/08, autocompletar do navegador ou pelo link do e-mail
// de orçamento respondido (`/admin/painel?orcamento=N`) caía na versão de
// menu na esquerda, e a queixa era "minha tela mudou". O desvio é aqui, e
// não no admin.js, porque este script roda síncrono no <head>: sai antes de
// a casca do admin ser desenhada. O role vem do payload do JWT, como no
// `getMyRole` do admin.js — só decide para onde ir; a API continua sendo
// quem barra. Com `?orcamento=` vai para Aprovados, que é onde o operador
// vê orçamento.
(function () {
  var aqui = document.documentElement.getAttribute("data-painel");
  var token = null;
  try { token = localStorage.getItem("token"); } catch (e) {}

  var role = null;
  try { role = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role; } catch (e) {}
  if (role === "operador") {
    var temOrc = /[?&]orcamento=/.test(location.search);
    location.replace(temOrc ? "/operador/painel/orcamentos" : "/operador/painel");
    return;
  }

  if (!aqui || !token) return;

  fetch("/auth/painel", {
    headers: { Authorization: "Bearer " + token },
    credentials: "same-origin",
    cache: "no-store",
  })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) {
      if (!j || !j.painel || j.painel === aqui) {
        try { sessionStorage.removeItem("gb_painel_recarga"); } catch (e) {}
        return;
      }
      // Uma recarga só por destino: com cookie bloqueado o servidor
      // continuaria mandando a mesma página, e isso viraria um laço.
      var ja = null;
      try { ja = sessionStorage.getItem("gb_painel_recarga"); } catch (e) {}
      if (ja === j.painel) return;
      try { sessionStorage.setItem("gb_painel_recarga", j.painel); } catch (e) {}
      location.reload();
    })
    .catch(function () {});
})();
