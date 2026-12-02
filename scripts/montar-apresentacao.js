// Monta docs/apresentacoes/painel-sindica/apresentacao.html a partir de deck/.
// Uso: node scripts/montar-apresentacao.js
const fs = require("fs"), path = require("path");
const D = path.join(__dirname, "..", "docs", "apresentacoes", "painel-sindica");
const deck = JSON.parse(fs.readFileSync(path.join(D, "deck/deck.json"), "utf8"));
const css = fs.readFileSync(path.join(D, "deck/deck.css"), "utf8");
const blobs = {
  "7b1805b8bdfd28e95e16020183497cb4": "../../../public/login-logo.png",
  "b762ebbe489907675abc09265250184f": "imagens/painel-normal-computador.png",
  "d49872f633a0d72b3ceb185028756437": "imagens/painel-normal-celular.png",
  "9fffa4a3c9990f95a52baab6904441f0": "imagens/painel-alerta-celular.png",
  "9d27cd21f497d6ba35bf495ab083678d": "imagens/painel-historico.png",
};
const slides = deck.order
  .map(id => fs.readFileSync(path.join(D, "deck/slides", id + ".html"), "utf8"))
  .join("\n")
  .replace(/\/_blob\/([0-9a-f]{32})/g, (m, id) => { if (!blobs[id]) throw new Error("imagem sem mapa: " + id); return blobs[id]; });
const base = `* { margin: 0 }
html { background: #02061a; }
body { font: 32px/1.2 sans-serif; margin: 0; padding: 24px 0; }
body > section { width: 1920px; height: 1080px; overflow: hidden; box-sizing: border-box; position: relative; isolation: isolate; margin: 0 auto 32px; transform-origin: top left; }
aside { display: none !important }
x-shape, x-icon { display: block }
table { border-collapse: separate; border-spacing: 0; }
th, td { padding: .35em .6em; text-align: left; }`;
const html = `<!doctype html>
<html lang="pt-br">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Monitoramento de água — General</title>
<!-- Gerado a partir de deck/ — não editar à mão. Ver README.md desta pasta. -->
<link rel="stylesheet" href="${deck.faces.archivo.href}">
<style>${base}</style>
<style>${css}</style>
</head>
<body>
${slides}
<script>
// Encaixa os slides (1920x1080) na largura da janela.
function encaixar() {
  var k = Math.min(1, (window.innerWidth - 32) / 1920);
  document.querySelectorAll("body > section").forEach(function (s) {
    s.style.transform = "scale(" + k + ")";
    s.style.marginBottom = (32 - 1080 * (1 - k)) + "px";
    s.style.marginLeft = Math.max(16, (window.innerWidth - 1920 * k) / 2) + "px";
  });
}
window.addEventListener("resize", encaixar); encaixar();
</script>
</body>
</html>
`;
fs.writeFileSync(path.join(D, "apresentacao.html"), html);
console.log("ok", deck.order.length, "slides");
