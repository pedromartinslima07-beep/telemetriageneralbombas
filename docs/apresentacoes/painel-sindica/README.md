---
tags:
  - projeto
  - doc/apresentacao
aliases:
  - Apresentação para síndica
  - Apresentação do painel do cliente
---
# Apresentação do painel para síndicos

Apresentação comercial de 7 slides, centrada no
[painel do cliente](../../modulos/painel-cliente.md). Feita para a reunião com
uma síndica em 02/12/2026 e, no mesmo dia, deixada **genérica**: serve para
qualquer condomínio, sem nome, data ou valores para preencher.

**Para abrir:** [`apresentacao.html`](apresentacao.html) no navegador (com
internet, por causa das fontes do Google). A versão editável, com notas de fala
e exportação para PDF/PowerPoint, é o deck no claude.ai (privado, do Pedro).

## Roteiro

| # | Slide | O que mostra |
|---|---|---|
| 1 | Capa | Celular com a tela real "Seu prédio está abastecido." |
| 2 | A instalação | Sonda no reservatório, sensor de corrente na bomba e a caixa na casa de máquinas, com foto da sonda e da caixa |
| 3 | O painel | Tela real no computador: a frase, a cisterna, "Preciso de ajuda" |
| 4 | Quando algo sai do normal | Tela real em alerta ("A Cisterna está em 8%") + faixas 45% / 20% |
| 5 | Histórico | Tela real de "O que aconteceu" + relatório em PDF + orçamentos |
| 6 | Por trás do painel | Sensores, nossa central e nossa equipe |
| 7 | Próximo passo | 4 passos e contatos |

## Sem valores no arquivo

A apresentação não traz preço, mensalidade nem prazo de instalação: valores
ficam para depois da visita técnica. O [PRODUCT.md](../../../PRODUCT.md)
registra que preço e termos do piloto ainda não foram definidos.

## De onde vêm as telas

Todas as imagens em `imagens/` são **telas reais** do sistema, tiradas com o
puppeteer do projeto contra o **banco de teste** (condomínio DEMO
"Residencial Aurora", login `demo-cliente@teste.local`). Nenhum dado de
cliente real aparece. Cada slide leva a legenda "Tela real · prédio de
demonstração".

- Estado em alerta: o cenário de `scripts/seed-cenario-telemetria.js`.
- Estado normal: uma leitura nova por reservatório DEMO (88/82/74/91%) e os
  alertas abertos resolvidos, direto no banco de teste. Os reservatórios DEMO
  não têm calibração, então o `POST /telemetria` recusa leitura (422).
  Para voltar ao cenário original, rodar o seed de novo.
- O prefixo "DEMO " do nome do condomínio foi tirado do texto da página antes
  da captura.
- `instalacao-sonda.jpg` e `instalacao-caixa.jpg` (slide 2) **não** são telas:
  são fotos de produto (sonda de nível em inox e caixa plástica), recortadas
  das imagens que o Pedro mandou, sem marca nem texto de anúncio. Ficam
  referenciadas direto por `imagens/...` no slide, sem passar pelo mapa de
  `/_blob/` do script.

## Arquivos

- `deck/`: a fonte (o mesmo formato do deck no claude.ai): `deck.json` com a
  ordem, `deck.css` e um `slides/<id>.html` por slide. As notas de fala estão
  no `<aside>` de cada slide.
- `apresentacao.html`: **gerado**, não editar à mão. Depois de mexer em
  `deck/`, rodar `node scripts/montar-apresentacao.js`. O script troca os
  endereços das imagens do claude.ai (`/_blob/<id>`) pelos arquivos de
  `imagens/` e pelo `public/login-logo.png`.

Sistema visual: o "Chapa" do [DESIGN.md](../../../DESIGN.md) (marinho,
amarelo `#fbb329`, engrenagem, faixa amarela). As regras de texto seguem o
[PRODUCT.md](../../../PRODUCT.md): primeira pessoa do plural, sem número ou
depoimento inventado, sem falar mal da boia.
