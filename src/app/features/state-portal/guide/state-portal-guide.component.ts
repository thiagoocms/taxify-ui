import { Component } from '@angular/core';

/** Guia curto do Fiscal (seção 5.4 e fase 1b): baixar no e-Fisco e importar, ou deixar a extensão fazer. */
@Component({
  selector: 'app-state-portal-guide',
  standalone: true,
  template: `
    <div class="guide">
      <section>
        <h2 class="section-title">Pela extensão do Chrome (recomendado)</h2>
        <ol>
          <li>Instale a extensão <strong>"Taxify Coletor e-Fisco"</strong> no Google Chrome (a CS Hub passa o arquivo ou o link).</li>
          <li>Na aba <strong>Extensão do Chrome</strong> desta tela, clique em <strong>Importar saídas de PE</strong>.</li>
          <li>A extensão abre o e-Fisco. Se pedir, escolha o seu certificado (e-CPF) na janela do próprio Chrome e digite o PIN, se for A3.</li>
          <li>Quando aparecer a janela pequena <strong>"Confirme que você não é um robô para a SEFAZ-PE"</strong>, marque o captcha. Só isso.</li>
          <li>A extensão consulta, pagina e baixa só as notas que faltam no Taxify, uma requisição por vez. Acompanhe e pare pelo ícone dela.</li>
          <li>
            Com o Chrome aberto e a sessão do e-Fisco válida, ela roda sozinha: uma rodada principal por dia e rodadas menores ao longo do
            dia (mais frequentes enquanto houver dias atrasados). Quando a sessão expira, ela avisa por notificação; clique e confirme o
            captcha de novo. Nada se perde: ela continua de onde parou.
          </li>
        </ol>
        <p class="cell-sub">
          Opcional (TI): a política do Chrome <code>AutoSelectCertificateForUrls</code> para <code>https://efisco.sefaz.pe.gov.br</code> e
          <code>https://efiscoi.sefaz.pe.gov.br</code> escolhe o certificado sozinha. Atenção: ela vale para qualquer página desses endereços
          naquele perfil do Chrome.
        </p>
      </section>

      <section>
        <h2 class="section-title">Baixando você mesmo (modo assistido)</h2>
        <ol>
          <li>No e-Fisco, abra <strong>Consulta e Download de NFe</strong> (ou <strong>NFCe</strong>). A janela abre em outra aplicação da SEFAZ.</li>
          <li>Escolha <strong>Emitente</strong> e informe a <strong>IE do emitente</strong>: obrigatória na NFC-e e recomendada na NF-e. A aba Cobertura mostra a IE de cada empresa para copiar.</li>
          <li>Use <strong>uma semana</strong> por consulta. Se aparecer "mais de 500 registros", divida o período ao meio.</li>
          <li>Marque o captcha e clique em Consultar. Em cada página (25 notas), <strong>marque todas</strong> e clique em Download. Trocar de página não pede o captcha de novo.</li>
          <li>Repita em todas as páginas e suba todos os <code>downloadNotas_*.zip</code> de uma vez na aba <strong>Importar ZIP do e-Fisco</strong>. Pode misturar empresas, semanas, NF-e e NFC-e.</li>
          <li>Os arquivos <code>_cteAtz</code> e <code>_RegPassag</code> podem ir junto: o Taxify ignora.</li>
        </ol>
      </section>

      <section>
        <h2 class="section-title">Bom saber</h2>
        <ul>
          <li>"Importado até" é a nota mais recente que veio do e-Fisco. Não garante que nenhuma página ficou de fora no meio do período.</li>
          <li>Notas que já estavam no Taxify (SIEG, SEFAZ, upload) não são duplicadas: só ganham a origem "portal estadual".</li>
          <li>ZIP baixado como <strong>destinatário</strong> (notas de entrada) não é gravado nesta fase.</li>
          <li>Empresa de PE fora da lista de vinculadas do contador fica "Não vinculada": vincule-a ao contador no e-Fisco.</li>
        </ul>
      </section>
    </div>
  `,
  styles: `
    @use '../../../shared/styles/page-patterns' as *;
    .guide { max-width: 900px; font-size: 14px; }
    .guide ol, .guide ul { padding-left: 20px; }
    .guide li { margin-bottom: 6px; }
    section:first-child .section-title { margin-top: 4px; }
  `,
})
export class StatePortalGuideComponent {}
