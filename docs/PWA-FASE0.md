# PWA da Fase 0: acesso e publicação

Dois acessos públicos no projeto:

- `/idd-ide/portal/`: portal de divulgação. A página inicial e as duas trilhas são preservadas.
- `/idd-ide/pwa/`: aplicação da Fase 0. Não é o portal de cursos nem o protótipo antigo.

O GitHub Pages só serve arquivos estáticos. **O CLI não roda na hospedagem do GitHub Pages.** A PWA pode ser usada inteiramente no endereço local ou pela página pública conectada a um laboratório local. Nenhum dado do caso é enviado ao GitHub. Para atender visitantes sem instalação, será necessário hospedar a execução do CLI fora do Pages, com autenticação e isolamento próprios; a ponte deste projeto não é um backend multiusuário.

## 1. Instalar e iniciar no Windows (PowerShell)

Use Git e Node.js 24 LTS. Enquanto a integração não está na branch principal, use a branch publicada do piloto. No PowerShell, faça o clone em uma pasta nova:

```powershell
git clone --branch pilot/pwa-fase0 https://github.com/EliezerRosa/idd-ide.git idd-ide-pwa
Set-Location idd-ide-pwa
```

Execute o próximo bloco na raiz desse checkout.

```powershell
Push-Location cli
npm ci
npm run build
Pop-Location

Push-Location packages/idd-ui-pwa
npm ci
npm run build
npm run preview -- --port 4179 --strictPort
```

Abra **http://127.0.0.1:4179/**. A execução fica nesse terminal; Ctrl+C encerra a ponte. Não use `--host 0.0.0.0`. O modo dev também tem a ponte (`npm run dev -- --port 4179 --strictPort`).

Os arquivos são gravados em `~/idd-pwa-workspace/fase0/<caso>/`, em um repositório local inicializado na primeira execução. Se desejar outra pasta, aponte `IDD_PWA_WORKSPACE` para uma pasta nova e vazia **antes** de iniciar. A ponte não faz commit nem push dos estudos.

## 2. Usar a página pública com o CLI local

Antes de iniciar `npm run preview` (depois do build local):

```powershell
$env:IDD_PWA_PAGES = "1"
npm run preview -- --port 4179 --strictPort
```

Copie o código temporário mostrado no terminal e cole no campo **Código de pareamento** em `https://eliezerrosa.github.io/idd-ide/pwa/`. Ao fechar a aplicação, o código é descartado no navegador; ao reiniciar a ponte é gerado outro código. Não publique esse código. Se o navegador pedir permissão de acesso à rede local, autorize apenas se você quiser usar a ponte. Se ele bloquear a conexão, use o endereço local acima. A fronteira de segurança é a máquina do usuário: não exponha essa ponte na rede ou a usuários não confiáveis.

A origem pública é restrita a `https://eliezerrosa.github.io`. Uma publicação em outro domínio não pode usar a ponte sem configurar explicitamente essa origem e o caminho do Pages no código.

## 3. Usar a Fase 0

1. Informe o objetivo, os invariantes propostos e as dúvidas. Crie o caso.
2. No modo manual oficial, copie o pedido do CLI para um assistente autorizado a receber esses dados e cole seu JSON. A ponte não faz chamada a provedores externos. Não envie material sensível a um assistente que não pode recebê-lo.
3. Na própria interface, responda às perguntas e aceite ou rejeite as propostas. Não é necessário editar YAML. A autoria declarada entra no registro nativo do CLI; o hash verifica integridade, não identidade. Ao rejeitar uma etapa de modelo, informe o motivo e solicite nova proposta.
4. Depois do Gate 1, avance para MER, casos de uso, atividades, estados e métodos; revise cada etapa. O Gate 2 verifica a cobertura e as referências.
5. Após os dois gates, solicite as exportações. MER (DBML/Mermaid), UML (PlantUML), SQL e a especificação podem ser visualizados como código-fonte ou baixados. Não são desenhos SVG renderizados nesta interface.
6. Reabra o caso pelo mesmo identificador para ver o histórico e as exportações. Revisão de artefatos já concluídos ainda é feita no fluxo avançado do repositório; esta versão cobre a revisão e a rejeição antes da aprovação.

## 4. Regenerar a PWA publicada no Pages

O Pages do repositório usa a branch `gh-pages`. Copie apenas o novo conteúdo de `docs/pwa/` para `pwa/` e o de `docs/portal/` para `portal/` na branch de publicação. Preserve a página inicial e as trilhas existentes.

Da raiz do checkout, com as dependências acima instaladas:

```powershell
Push-Location packages/idd-ui-pwa
$env:IDD_PWA_BUILD_PAGES = "1"
npm run build -- --outDir ../../docs/pwa --emptyOutDir
Remove-Item Env:IDD_PWA_BUILD_PAGES
Pop-Location
```

Faça commit dos arquivos de `docs/pwa/` junto com o código. Não altere o repositório-fonte dos estudos. O service worker da PWA fica restrito a `/idd-ide/pwa/`.

## Teste de interface

`packages/idd-ui-pwa/tests/fase0-pwa.py` abre uma PWA local e completa o estudo da fila até os dois gates, downloads reais e reabertura. Ele usa respostas JSON de teste, não um provedor externo. Instale Playwright/Chromium separadamente ou indique o Chromium instalado com `CHROMIUM`. Para não misturar ensaios com estudos reais, aponte `IDD_PWA_WORKSPACE` para uma pasta descartável antes de iniciar.
