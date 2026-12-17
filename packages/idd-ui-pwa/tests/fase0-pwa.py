"""The PWA browser is the only client that changes the study during this test."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import json, os, re, subprocess, uuid

fixtures=Path(__file__).parent/'fixtures'
case='fila-'+uuid.uuid4().hex[:8]
base=os.getenv('IDD_TEST_UI','http://127.0.0.1:4179')
with sync_playwright() as pw:
    chromium=pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None,args=['--no-sandbox'])
    page=chromium.new_page(accept_downloads=True)
    page.set_default_timeout(12000)
    page.goto(base)
    real=page.locator('.real-root')
    def btn(name):return page.get_by_role('button',name=name,exact=True)
    page.get_by_label('Identificador do caso').fill(case)
    page.get_by_label('Autoria declarada').fill('Curadoria de teste e2e')
    page.get_by_label('Objetivo',exact=True).fill('Permitir que dois guichês peçam a próxima senha de uma mesma fila e exibam a senha atribuída.')
    page.get_by_label('Invariantes propostas').fill('Uma senha nunca pode ser atribuída duas vezes. Dentro da categoria vale a ordem de chegada. Fila vazia não altera o estado.')
    page.get_by_label('Contexto e decisões em aberto (opcional)').fill('Uma fila sintética; ordem entre categorias em aberto. Dois guichês pré-cadastrados.')
    btn('Criar caso e iniciar Loop 1').click()
    expect(real.get_by_text('Gate 1: não aprovado',exact=True)).to_be_visible()
    expect(real.get_by_text('Gate 2: aguardando Gate 1',exact=True)).to_be_visible()
    expect(real.get_by_role('heading',name='2. Proposta assistida · Intenções e invariantes')).to_be_visible()
    expect(btn('Gerar MER, UML e especificação')).to_have_count(0)
    page.get_by_label('Resposta JSON do assistente').fill('isto não é JSON')
    btn('Importar proposta e abrir curadoria').click()
    expect(real.get_by_role('alert')).to_contain_text('objeto JSON')
    def propose(name):
        page.get_by_label('Resposta JSON do assistente').fill((fixtures/f'{name}-01.resposta.json').read_text(encoding='utf-8'))
        btn('Importar proposta e abrir curadoria').click()
        expect(real.get_by_role('heading',name=re.compile('^3. Curadoria'))).to_be_visible()
    propose('rodada')
    page.get_by_label('Resposta P01 (número da opção ou texto)').fill('1')
    for i in range(1,10): page.get_by_label(f'Escolha PR{i:02}').select_option('aceitar')
    page.get_by_label('Redação final PR05 (opcional)').fill('Quando o [[Atendente]] solicitar a próxima [[Senha]] em um [[Guiche]], o [[Sistema]] deve selecionar, atribuir e exibir a [[Senha]] disponível de menor ordem de chegada na categoria prioritária, se houver, ou na comum.')
    btn('Registrar decisão no CLI').click()
    expect(real.get_by_text('Gate 1: aprovado',exact=True)).to_be_visible()
    expect(real.get_by_text('Gate 2: não aprovado',exact=True)).to_be_visible()
    btn('Avançar para Loop 2').click()
    for name,label in [('mer','MER'),('uc','Casos de uso'),('atividades','Atividades'),('estados','Estados'),('metodos','Métodos e contratos')]:
        expect(real.get_by_role('heading',name='2. Proposta assistida · '+label)).to_be_visible()
        propose(name)
        if name=='uc': page.get_by_label('Resposta P01 (número da opção ou texto)').fill('1')
        page.get_by_label('Decisão sobre o artefato').select_option('aprovar')
        btn('Registrar decisão no CLI').click()
    expect(real.get_by_text('Gate 2: aprovado',exact=True)).to_be_visible()
    btn('Gerar MER, UML e especificação').click()
    expect(btn('Ver MER · DBML')).to_be_visible()
    btn('Ver MER · DBML').click()
    expect(real.get_by_role('heading',name='dominio.dbml',exact=True)).to_be_visible()
    expect(real.locator('pre').last).to_contain_text('Table Senha')
    assert 'Guiche' in real.locator('pre').last.inner_text()
    for name,code in [('UML · classes','class Senha'),('UML · casos de uso','Chamar próxima senha'),('UML · atividades · UC-01','TN-01'),('UML · estados · Senha','Atribuida')]:
        with page.expect_download() as down:btn('Baixar '+name).click()
        assert code in Path(down.value.path()).read_text(encoding='utf-8')
    btn('Ver Histórico de decisões').click()
    expect(real.locator('pre').last).to_contain_text('autor: Curadoria de teste e2e')
    expect(real.locator('pre').last).not_to_contain_text('autor: Eliézer Rosa')
    page.reload()
    page.get_by_label('Identificador do caso').fill(case)
    btn('Abrir caso salvo').click()
    expect(btn('Ver MER · DBML')).to_be_visible()
    print(case+' · UI → objetivo/invariantes → pergunta → cinco rodadas de modelo → Gate 1/2 → DBML + quatro UML → reabre o caso')

    # Repete a forma do relato Windows sem usar nenhum dado real do estudo.
    duplicate = 'curadoria-'+uuid.uuid4().hex[:8]
    page.get_by_label('Identificador do caso').fill(duplicate)
    page.get_by_label('Autoria declarada').fill('Curadoria sintética')
    page.get_by_label('Objetivo',exact=True).fill('Registrar decisões humanas sobre uma fila de atendimento.')
    page.get_by_label('Invariantes propostas').fill('Uma senha nunca é atribuída duas vezes.')
    btn('Criar caso e iniciar Loop 1').click()
    seed=json.loads((fixtures/'rodada-01.resposta.json').read_text(encoding='utf-8'))
    terms=[p for p in seed['propostas'] if p['tipo']=='termo']
    intents=[p for p in seed['propostas'] if p['tipo']=='intencao']
    invariants=[p for p in seed['propostas'] if p['tipo']=='invariante']
    terms[0]['termo']['aliases']=['tíquete']
    terms[0]['termo']['proibidos']=['bilhete']
    extra=[dict(terms[0], alvo=n, termo=dict(terms[0]['termo'],kind='concept',aliases=[],proibidos=[]))
           for n in ('Fila','Local','Demanda','Ordem')]
    proposals=terms+extra+[dict(intents[i%len(intents)],alvo=f'INT-{i+1:03d}') for i in range(7)]
    proposals += [dict(invariants[i%len(invariants)],alvo=f'INV-{i+1:03d}') for i in range(9)]
    for i,proposal in enumerate(proposals,1):
        proposal['id']=f'PROP-{i:02d}'
    mixed=dict(perguntas=[dict(seed['perguntas'][0],id=f'P{i:02d}') for i in range(1,4)],
               propostas=proposals,contradicoes=['A fonte e a proposta divergem.'],
               observacoes='Revise PROP-16 e PROP-19.')
    page.get_by_label('Resposta JSON do assistente').fill(json.dumps(mixed,ensure_ascii=False))
    btn('Importar proposta e abrir curadoria').click()
    expect(page.get_by_role('heading',name='Contradições')).to_be_visible()
    expect(page.get_by_text('Revise PR16 e PR19.',exact=True)).to_be_visible()
    expect(page.get_by_text('tíquete',exact=True)).to_be_visible()
    expect(page.get_by_text('bilhete',exact=True)).to_be_visible()
    expect(page.get_by_text('Tipo de invariante:',exact=False).first).to_be_visible()
    expect(page.locator('fieldset ol').first).to_be_visible()

    review_calls=[]
    def observe(request):
        if request.method=='POST' and request.post_data_json.get('action')=='review':
            review_calls.append(request)
    page.on('request',observe)
    btn('Registrar decisão no CLI').click()
    expect(real.get_by_role('alert')).to_contain_text('Responda P01. Nenhuma decisão foi enviada.')
    assert not review_calls
    for i,v in enumerate((1,2,1),1):
        page.get_by_label(f'Resposta P{i:02d} (número da opção ou texto)').fill(str(v))
    rejects=(12,16,19)
    for i in range(1,25):
        page.get_by_label(f'Escolha PR{i:02d}').select_option('rejeitar' if i in rejects else 'aceitar')
    btn('Registrar decisão no CLI').click()
    expect(real.get_by_role('alert')).to_contain_text('Informe o motivo da rejeição de PR12')
    assert not review_calls
    for i in rejects:
        page.get_by_label(f'Motivo da rejeição PR{i:02d}').fill(f'Fora do escopo {i} nesta rodada.')
    # A ponte conclui a gravação, mas o navegador não recebe a resposta.
    pattern='**/__idd/fase0?caso='+duplicate
    def lose_response(route):
        result=route.fetch()
        assert result.ok and result.json()['saved']=={'round':'rodada-01','decisions':27}
        route.abort()
    page.route(pattern,lose_response)
    btn('Registrar decisão no CLI').click()
    expect(real.get_by_role('alert')).to_contain_text('Reabra o caso para conferir o histórico')
    page.unroute(pattern,lose_response)
    btn('Registrar decisão no CLI').click()
    receipt=real.get_by_text('Rodada 01 registrada no disco: 27 decisão(ões).',exact=True)
    expect(receipt).to_be_visible()
    real.get_by_text('Saída da última ação concluída',exact=True).click()
    expect(real.get_by_text('Esta rodada já foi registrada. Nenhuma decisão foi alterada.',exact=True)).to_be_visible()
    page.reload()
    page.get_by_label('Identificador do caso').fill(duplicate)
    btn('Abrir caso salvo').click()
    expect(receipt).to_be_visible()
    summary=real.get_by_text('Histórico de decisões (27)',exact=True)
    summary.click()
    history=summary.locator('..').locator('pre')
    for i in rejects:
        expect(history).to_contain_text(f'motivo: Fora do escopo {i} nesta rodada.')
    assert len(re.findall(r'sha256: [0-9a-f]{64}',history.inner_text()))==27
    # Se o preview é deste checkout, confirme a integridade com o CLI nativo.
    workspace=os.getenv('IDD_PWA_WORKSPACE')
    if workspace:
        cli=fixtures.resolve().parents[3]/'cli'/'dist'/'index.js'
        result=subprocess.run(['node',str(cli),'fase0','gate1',duplicate],cwd=workspace,
                              capture_output=True,text=True,encoding='utf-8',env=dict(os.environ,NO_COLOR='1'))
        assert result.returncode==0 and '27 decisão(ões) com SHA-256 íntegro' in result.stdout, result.stdout+result.stderr
    print(duplicate+' · 27 decisões humanas, 3 rejeições com motivo, recuperação sem duplicação')
