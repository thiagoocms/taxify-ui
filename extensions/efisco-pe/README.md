# Taxify Coletor e-Fisco (extensão do Chrome, MV3)

Importa ao Taxify as NF-e (modelo 55, `tipoContrib=E`) e NFC-e (65) de **saída** das empresas de PE, usando a sessão
do e-Fisco do próprio Fiscal (spec `docs/specs/2026-12-04-captura-saidas-por-uf.md`, PES-RN-16 a 28).

## Build e carregar sem empacotar

```bash
cd extensions/efisco-pe
npm install          # só o linkedom, para os testes
npm test             # node --test (seletores com HTML fictício, ritmo, plano, agenda, rodada simulada, proibições)
npm run build        # produção: taxify.cshub.com.br  -> dist/
npm run build:dev    # local: app http://localhost:4200, API http://localhost:5000 (ou --app=URL --api=URL)
```

No Chrome, abra `chrome://extensions`, ligue o **Modo do desenvolvedor**, clique em **Carregar sem compactação** e
escolha a pasta `dist/`. O `key` do manifesto fixa o ID `dfjgkdifdnipnoeanbjibddpjjkeajkd`, que é o mesmo usado
pelo front em `src/app/core/models/state-portal-contract.ts`. Depois, no Taxify, abra Captura > Saídas de PE >
Coletor e clique em "Importar saídas de PE". Isso conecta a extensão e começa a primeira rodada.

## Como funciona

- **Autenticação no Taxify.** O Taxify emite um token do coletor (escopo próprio, TTL e revogável; PES-RN-23) e o
  entrega pela página via `externally_connectable`. A extensão só aceita essa mensagem vindo das origens fixadas no
  build. O token fica em `chrome.storage.session` e some ao fechar o Chrome. Ela nunca reutiliza o token de login
  nem a senha.
- **Captcha.** O captcha é sempre do Fiscal. A aba da SEFAZ vem para a frente com a faixa "Confirme que você não é
  um robô para a SEFAZ-PE", e a extensão só detecta *que* ele foi marcado, como um booleano. Ela nunca resolve,
  preenche ou contorna o captcha, e nunca envia a consulta sem ele.
- **Ritmo e limites, embutidos.**
  - Pausa mínima de 2,5 s entre o início de duas requisições (no máximo 24 por minuto), uma de cada vez.
  - A cota do dia vem do backend, reservada em blocos.
  - O teto por sessão só vale com `limits.sessionCapEnabled` (desligado por padrão).
- **Paradas.** A rodada para na hora em qualquer destes casos:
  - página de login (sessão expirada), com notificação; o clique na notificação abre o login e o captcha;
  - captcha não confirmado;
  - HTTP diferente de 200;
  - página ou download inesperado;
  - aba fechada;
  - Parar.
  Erro de rede tem **uma** nova tentativa depois de 30 s. Não há laço de tentativas nem keep-alive.
- **Agenda (`chrome.alarms`, horário de Recife).**
  - Principal às 08:00, configurável pelo plano.
  - A cada 2 h, a qualquer hora.
  - A cada 10 min, só quando há dias atrasados (`CATCH_UP`).
  - A janela de horário é opcional (`schedule.intradayWindowEnabled`).
- **Consulta.**
  - O período é dividido em semana, depois dia, depois meio-dia quando aparece "mais de 500 registros". Meio-dia
    só se o formulário tiver campo de hora; sem ele, o dia fica `TOO_MANY_RESULTS`.
  - Para cada página de 25 linhas, pergunta ao Taxify quais chaves faltam e baixa só essas.
  - O dia de hoje nunca é marcado como concluído.
- **Privacidade.**
  - O Taxify recebe só ZIPs, chaves, contagens, códigos de parada e os tempos da sessão (início, primeira e
    última requisição OK, maior ociosidade, fim detectado e motivo).
  - O `id_sessao`, cookies, URLs e HTML do e-Fisco nunca saem do navegador.
  - Não usa `localStorage`.
  - Permissões: `alarms`, `storage` e `notifications`, mais os hosts da SEFAZ-PE e do Taxify. Não pede
    `cookies`, `webRequest` nem `tabs`.

O conhecimento das telas fica todo em `src/lib/selectors.js`. Quando a SEFAZ mudar a tela, só esse arquivo muda.

## O que só se valida no teste real com o Fiscal

Os seletores foram testados com HTML **fictício** no formato observado na LEV-PE. Só se confirmam em produção:

- **Login.** A URL de entrada e o fluxo de login com certificado (escolha do A1 pelo Chrome).
- **Abertura da consulta.**
  - O link do menu (`window.open` com a sessão).
  - Se o clique sintético é barrado pelo bloqueador de pop-up. Nesse caso a extensão abre a mesma URL numa aba.
- **Captcha.**
  - A detecção de "captcha marcado" (`g-recaptcha-response` preenchido).
  - A mensagem de "captcha de novo".
- **Formulário e resultados.**
  - Os nomes dos campos de hora.
  - As classes da tabela e da paginação displaytag.
  - O texto de "nenhum registro" e de "mais de 500".
- **Download.** O envio do Download (`FormData` com o botão como submitter), o `Content-Type` do ZIP e o charset.
- **Sessão.**
  - A duração real da sessão do e-Fisco.
  - O status HTTP lido via Navigation Timing.
