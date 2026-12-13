# Sessão 2026-12-13 — Portal de Aulas para Leigos, Kit Pedagógico e Aula 07 Sem Extensão

- **Data:** `2026-12-13`
- **Branch:** `feat/fusao-v2-e-honestidade`
- **Escopo:** Somente `docs/aulas/` e `docs/memoria-agente/` (nenhum código de produção em `cli/`, `packages/`, `extensions/` ou `fase0/` alterado).

## O que foi produzido

1. **Kit Pedagógico Compartilhado (`docs/aulas/aulas-kit.css` + `docs/aulas/aulas-kit.js`):**
   - Barra fixa de contexto com navegação entre trilha (`./index.html`), modal `🧪 Simulação` vs. `✅ Código Real` vs. `🔭 Futuro` (incluindo o aviso de **Validação × Verificação**), glossário com 25 termos em português claro e busca instantânea, e modal `🎯 Desafio` com comparação "Sem IDD × Com IDD" e micro-desafios salvos em `localStorage` (`idd_aulas_progress_v1`).
   - Verificação automática de voz pt-BR (`speechSynthesis`) com faixa discreta de fallback silencioso.
   - Nota na Aula 04 identificando-a como `🔧 Opcional — Por Dentro do Motor`.
2. **Integração nas Aulas 01–06 (`docs/aulas/aula-01-dev-do-futuro-idd.html` .. `aula-06-grafo-store-loop.html`):**
   - Inclusão de `./aulas-kit.css` e `./aulas-kit.js` (`data-aula="01".."06"`).
   - Na Aula 06, atualização do badge para `AULA 06 • PIPELINE` e do passo `5. Próximo Passo` apontando para `./aula-07-idd-sem-extensao.html` e `./index.html`.
3. **Aula 07 Prática Sem Extensão (`docs/aulas/aula-07-idd-sem-extensao.html`):**
   - Guia prático para aplicar o pipeline do `idd-ide` hoje em qualquer chat de IA sem instalar extensão.
   - 3 presets rápidos (`Cofrinho`, `Pizza`, `Agenda`), gerador ao vivo dos 5 arquivos Markdown simples (`01-intencao-e-regras.md` .. `05-checklist-verificacao.md`), Caçador de Ambiguidades (`02-duvidas-e-decisoes.md`), 3 prompts copiáveis (Etapa 1 MER/UML, Confirm-Once + Cerca + Testes, Auditor Independente em 2.º chat limpo), checklist de 3 cenários maliciosos, tabela 1-para-1 Extensão × Manual e download do kit completo (`.md`).
4. **Portal de Entrada (`docs/aulas/index.html`):**
   - Portal off-line compatível com `file:///` e GitHub Pages (somente links relativos `./`, zero `fetch()` local), barra de progresso agregada e botão `⚠️ O que o IDD NÃO faz por você`.

## Validação executada

- `node --check docs/aulas/aulas-kit.js` e verificação sintática via Node de todos os scripts inline dos 8 HTMLs em `docs/aulas/`, links relativos, presença de `aulas-kit.css`/`aulas-kit.js`, e ausência de termos hiperbólicos proibidos pelo `GEMINI.md`.
- Estado do motor técnico (E05 PBT/Z3 na Trilha A e Piloto na Trilha B) inalterado e pronto para início sob autorização.
