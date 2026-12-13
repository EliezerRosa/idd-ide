#!/usr/bin/env node
/**
 * Empacota a Trilha Pro (docs/aulas-pro/) em um único arquivo HTML autossuficiente
 * para envio via WhatsApp / e-mail / uso off-line.
 *
 * Uso: node docs/aulas-pro/build-bundle.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_FILE = path.join(__dirname, 'IDD-Curso-Avancado-Engenheiros-Aulas-01-a-07.html');

const PAGE_FILES = [
  'index.html',
  'aula-01-arquitetura-idd.html',
  'aula-02-yaml-contratos-dicionario.html',
  'aula-03-fase0-gates-sha256.html',
  'aula-04-ast-eslint-lsp.html',
  'aula-05-pbt-z3-smt.html',
  'aula-06-ci-github-actions-store.html',
  'aula-07-pipeline-pro-sem-extensao.html',
];

const kitCss = fs.readFileSync(path.join(__dirname, 'pro-kit.css'), 'utf8');
const kitJs = fs.readFileSync(path.join(__dirname, 'pro-kit.js'), 'utf8');

const pages = {};
for (const file of PAGE_FILES) {
  pages[file] = fs.readFileSync(path.join(__dirname, file), 'utf8');
}

// Embute os áudios neurais MP3 em base64 (se existirem em docs/aulas-pro/audio/)
const audio = {};
const audioDir = path.join(__dirname, 'audio');
if (fs.existsSync(audioDir)) {
  for (const f of fs.readdirSync(audioDir).sort()) {
    if (!f.endsWith('.mp3')) continue;
    const key = f.replace(/\.mp3$/i, '');
    const b64 = fs.readFileSync(path.join(audioDir, f)).toString('base64');
    audio[key] = 'data:audio/mpeg;base64,' + b64;
  }
}

const payload = {
  version: '2026-12-13',
  entry: 'index.html',
  kitCss,
  kitJs,
  pages,
  audio,
};

const safeJson = JSON.stringify(payload).replace(/<\/script/gi, '<\\/script');

const shellHtml = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>IDD Pro — Curso Avançado para Engenheiros (Aulas 01 a 07)</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%;
      height: 100%;
      background: #070b14;
      color: #e2e8f0;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      overflow: hidden;
    }
    #idd-stage {
      width: 100%;
      height: 100vh;
      height: 100dvh;
      border: 0;
      display: block;
      background: #070b14;
    }
  </style>
</head>
<body>
  <noscript>
    <p style="padding:24px;font-family:sans-serif">Ative o JavaScript e abra este arquivo no Chrome, Edge, Firefox ou Safari.</p>
  </noscript>
  <iframe id="idd-stage" title="IDD Pro — Aulas 01 a 07"></iframe>

  <script id="idd-bundle-data" type="application/json">${safeJson}</script>
  <script>
    (function () {
      const dataEl = document.getElementById('idd-bundle-data');
      const stage = document.getElementById('idd-stage');
      if (!dataEl || !stage) return;

      const BUNDLE = JSON.parse(dataEl.textContent);
      const VALID_PAGES = new Set(Object.keys(BUNDLE.pages));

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
        '        window.parent.postMessage({ type: "idd-pro-nav", page: clean }, "*");',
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

        html = html.replace(
          /<link\\s+rel=["']stylesheet["']\\s+href=["']\\.\\/pro-kit\\.css["']\\s*\\/?>/i,
          '<style>\\n' + safeCss + '\\n</style>'
        );
        html = html.replace(
          /<script\\s+src=["']\\.\\/pro-kit\\.js["']([^>]*)><\\/script>/i,
          function (_, attrs) {
            const mAula = attrs.match(/data-aula=["']([^"']+)["']/i);
            const aulaKey = mAula ? mAula[1] : 'index';
            const pageAudio = {};
            if (BUNDLE.audio) {
              Object.keys(BUNDLE.audio).forEach(function (k) {
                if (k.startsWith(aulaKey + '_')) pageAudio[k] = BUNDLE.audio[k];
              });
            }
            const audioScript = '<script>window.__IDD_PRO_AUDIO__ = ' + JSON.stringify(pageAudio) + ';<\\/script>';
            return bridgeScript + '\\n' + audioScript + '\\n<script' + attrs + '>\\n' + safeJs + '\\n<\\/script>';
          }
        );
        return html;
      }

      let currentPage = null;
      function openPage(pageName, pushHash) {
        const target = VALID_PAGES.has(pageName) ? pageName : BUNDLE.entry;
        currentPage = target;
        stage.srcdoc = buildPageHtml(target);
        if (pushHash !== false) {
          try {
            if (window.location.hash !== '#' + target) window.location.hash = target;
          } catch (_) {}
        }
      }

      window.addEventListener('message', function (ev) {
        const msg = ev && ev.data;
        if (msg && msg.type === 'idd-pro-nav' && VALID_PAGES.has(msg.page)) {
          openPage(msg.page, true);
        }
      });

      window.addEventListener('hashchange', function () {
        const h = (window.location.hash || '').replace(/^#/, '');
        if (h && VALID_PAGES.has(h) && h !== currentPage) openPage(h, false);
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
console.log(`Bundle Pro gerado: ${OUT_FILE}`);
console.log(`Páginas embutidas: ${PAGE_FILES.length}`);
console.log(`Tamanho final: ${(stats.size / 1024).toFixed(1)} KB (${stats.size} bytes)`);
