#!/usr/bin/env node
/**
 * Empacota todo o curso de docs/aulas/ (index.html + Aulas 01 a 07 + aulas-kit.css/js)
 * em um único arquivo HTML autossuficiente para envio via WhatsApp / e-mail / off-line.
 *
 * Uso: node docs/aulas/build-bundle.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_FILE = path.join(__dirname, 'IDD-Curso-Completo-Aulas-01-a-07.html');

const PAGE_FILES = [
  'index.html',
  'aula-01-dev-do-futuro-idd.html',
  'aula-02-pipeline-idd-ide.html',
  'aula-03-etapa1-mer-uml.html',
  'aula-04-intent-engine.html',
  'aula-05-cerca-e-drift.html',
  'aula-06-grafo-store-loop.html',
  'aula-07-idd-sem-extensao.html',
];

const kitCss = fs.readFileSync(path.join(__dirname, 'aulas-kit.css'), 'utf8');
const kitJs = fs.readFileSync(path.join(__dirname, 'aulas-kit.js'), 'utf8');

const pages = {};
for (const file of PAGE_FILES) {
  pages[file] = fs.readFileSync(path.join(__dirname, file), 'utf8');
}

const payload = {
  version: '2026-12-13',
  entry: 'index.html',
  kitCss,
  kitJs,
  pages,
};

// Escapa </script para não encerrar prematuramente a tag <script type="application/json">
const safeJson = JSON.stringify(payload).replace(/<\/script/gi, '<\\/script');

const shellHtml = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>IDD na Prática — Curso Completo (Aulas 01 a 07)</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%;
      height: 100%;
      background: #0b1020;
      color: #e5e7eb;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      overflow: hidden;
    }
    #idd-mobile-bar {
      position: sticky;
      top: 0;
      z-index: 9999;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 12px;
      background: #060913;
      border-bottom: 1px solid #24324d;
      font-size: 13px;
    }
    #idd-mobile-bar select {
      flex: 1;
      max-width: 360px;
      background: #111827;
      color: #f8fafc;
      border: 1px solid #334155;
      border-radius: 8px;
      padding: 6px 10px;
      font-size: 13px;
    }
    #idd-mobile-bar button {
      background: #1e293b;
      color: #e2e8f0;
      border: 1px solid #334155;
      border-radius: 8px;
      padding: 6px 10px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    #idd-stage {
      width: 100%;
      height: calc(100vh - 46px);
      height: calc(100dvh - 46px);
      border: 0;
      display: block;
      background: #0b1020;
    }
    #idd-fallback {
      padding: 24px;
      max-width: 680px;
      margin: 40px auto;
      line-height: 1.6;
      background: #111827;
      border: 1px solid #334155;
      border-radius: 12px;
    }
  </style>
</head>
<body>
  <noscript>
    <div id="idd-fallback">
      <h2>JavaScript necessário</h2>
      <p>Este arquivo contém as 7 aulas interativas do curso IDD. Abra-o em um navegador (Chrome, Edge, Firefox ou Safari). Se estiver no iPhone pelo WhatsApp, toque em Compartilhar e escolha abrir no Safari ou salvar em Arquivos.</p>
    </div>
  </noscript>
  <div id="idd-mobile-bar">
    <button type="button" id="idd-btn-home">🏠 Início</button>
    <select id="idd-page-select" aria-label="Selecionar aula">
      <option value="index.html">🏠 Portal do Curso (Início)</option>
      <option value="aula-01-dev-do-futuro-idd.html">Aula 01 • Dev do Futuro &amp; IDD</option>
      <option value="aula-02-pipeline-idd-ide.html">Aula 02 • Pipeline idd-ide</option>
      <option value="aula-03-etapa1-mer-uml.html">Aula 03 • Etapa 1: MER &amp; UML</option>
      <option value="aula-04-intent-engine.html">Aula 04 • Intent Engine (Opcional)</option>
      <option value="aula-05-cerca-e-drift.html">Aula 05 • Cerca &amp; Drift</option>
      <option value="aula-06-grafo-store-loop.html">Aula 06 • Grafo, Store &amp; Loop</option>
      <option value="aula-07-idd-sem-extensao.html">Aula 07 • IDD Sem Extensão</option>
    </select>
  </div>
  <iframe id="idd-stage" title="Curso IDD — Aulas 01 a 07"></iframe>

  <script id="idd-bundle-data" type="application/json">${safeJson}</script>
  <script>
    (function () {
      const dataEl = document.getElementById('idd-bundle-data');
      const stage = document.getElementById('idd-stage');
      if (!dataEl || !stage) return;

      const BUNDLE = JSON.parse(dataEl.textContent);
      const VALID_PAGES = new Set(Object.keys(BUNDLE.pages));
      const memoryStore = {};

      // Ponte injetada dentro de cada aula para:
      // 1) Interceptar cliques em ./aula-0X-...html e ./index.html
      // 2) Sincronizar progresso em memória caso localStorage esteja bloqueado (ex.: content://)
      const bridgeScript = [
        '<script>',
        '(function(){',
        '  document.addEventListener("click", function(ev){',
        '    var a = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;',
        '    if (!a) return;',
        '    var href = a.getAttribute("href") || "";',
        '    if (href.startsWith("./") || href.endsWith(".html")) {',
        '      var clean = href.replace(/^\\.\\//, "").split("#")[0].split("?")[0];',
        '      if (clean && clean.endsWith(".html")) {',
        '        ev.preventDefault();',
        '        window.parent.postMessage({ type: "idd-bundle-nav", page: clean }, "*");',
        '      }',
        '    }',
        '  }, true);',
        '})();',
        '<\\/script>'
      ].join('\\n');

      function buildPageHtml(pageName) {
        let html = BUNDLE.pages[pageName] || BUNDLE.pages[BUNDLE.entry];
        const safeCss = BUNDLE.kitCss.replace(/<\\/style/gi, '<\\\\/style');
        const safeJs = BUNDLE.kitJs.replace(/<\\/script/gi, '<\\\\/script');

        // Inline aulas-kit.css
        html = html.replace(
          /<link\\s+rel=["']stylesheet["']\\s+href=["']\\.\\/aulas-kit\\.css["']\\s*\\/?>/i,
          '<style>\\n' + safeCss + '\\n</style>'
        );

        // Inline aulas-kit.js preservando data-aula="..."
        html = html.replace(
          /<script\\s+src=["']\\.\\/aulas-kit\\.js["']([^>]*)><\\/script>/i,
          function (_, attrs) {
            return bridgeScript + '\\n<script' + attrs + '>\\n' + safeJs + '\\n<\\/script>';
          }
        );

        // Remove qualquer link externo href="./...html" convertendo para navegação interna segura no celular
        html = html.replace(
          /href=["'](?:\\.\\/)?([a-z0-9\\-]+\\.html)(?:[#?][^"']*)?["']/gi,
          function (full, fname) {
            if (!VALID_PAGES.has(fname)) return full;
            return 'href="javascript:void(0)" data-idd-page="' + fname + '" onclick="window.parent.postMessage({type:\\'idd-bundle-nav\\',page:\\'' + fname + '\\'},\\'*\\');return false;"';
          }
        );

        return html;
      }

      let currentPage = null;
      const selectEl = document.getElementById('idd-page-select');
      const homeBtn = document.getElementById('idd-btn-home');

      function openPage(pageName, pushHash) {
        const target = VALID_PAGES.has(pageName) ? pageName : BUNDLE.entry;
        currentPage = target;
        if (selectEl) selectEl.value = target;
        stage.srcdoc = buildPageHtml(target);
        if (pushHash !== false) {
          try {
            if (window.location.hash !== '#' + target) {
              window.location.hash = target;
            }
          } catch (_) {}
        }
      }

      if (selectEl) {
        selectEl.addEventListener('change', function () {
          openPage(selectEl.value, true);
        });
      }
      if (homeBtn) {
        homeBtn.addEventListener('click', function () {
          openPage('index.html', true);
        });
      }

      window.addEventListener('message', function (ev) {
        const msg = ev && ev.data;
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'idd-bundle-nav' && VALID_PAGES.has(msg.page)) {
          openPage(msg.page, true);
        } else if (msg.type === 'idd-bundle-store-set' && msg.key) {
          memoryStore[msg.key] = msg.value;
        }
      });

      window.addEventListener('hashchange', function () {
        const h = (window.location.hash || '').replace(/^#/, '');
        if (h && VALID_PAGES.has(h) && h !== currentPage) {
          openPage(h, false);
        }
      });

      const initial = (window.location.hash || '').replace(/^#/, '');
      openPage(VALID_PAGES.has(initial) ? initial : BUNDLE.entry, false);
    })();
  </script>
</body>
</html>
`;

fs.writeFileSync(OUT_FILE, shellHtml, 'utf8');
const stats = fs.statSync(OUT_FILE);
console.log(`Bundle gerado: ${OUT_FILE}`);
console.log(`Páginas embutidas: ${PAGE_FILES.length} (${PAGE_FILES.join(', ')})`);
console.log(`Tamanho final: ${(stats.size / 1024).toFixed(1)} KB (${stats.size} bytes)`);
