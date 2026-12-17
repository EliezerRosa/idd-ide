import { useEffect, useState } from 'react';
import './fase0-real.css';

type Check = { code: number; text: string };
type Question = { id: string; texto: string; porque?: string; opcoes?: string[]; bloqueante: boolean };
type Proposal = { id: string; tipo: string; alvo: string; texto: string; termo?: { definicao?: string }; justificativa?: string };
type Round = { id: string; markdown: string; proposal: { perguntas: Question[]; propostas?: Proposal[]; modelo?: string; artefato?: string; observacoes?: string } };
type State = {
  exists: boolean; gate1?: Check; gate2?: Check; request?: { id: string; prompt: string };
  pending?: Round; history?: string[]; artifacts?: Record<string, string>; message?: string;
};
const hosted = location.hostname === 'eliezerrosa.github.io';
const API = (hosted ? 'http://127.0.0.1:4179' : '') + '/__idd/fase0';
const stage = (id: string) => ({ rodada: 'Intenções e invariantes', mer: 'MER', uc: 'Casos de uso', atividades: 'Atividades', estados: 'Estados', metodos: 'Métodos e contratos' }[id.replace(/-\d+$/, '')] ?? id);
const ok = (check?: Check) => check?.code === 0;

async function call<T>(id: string, data?: object, key = ''): Promise<T> {
  const r = await fetch(API + '?caso=' + encodeURIComponent(id), {
    method: data ? 'POST' : 'GET',
    headers: { ...(data ? { 'Content-Type': 'application/json' } : {}), ...(key ? { 'X-IDD-Pairing': key } : {}) },
    ...(data ? { body: JSON.stringify(data) } : {}), cache: 'no-store',
  }).catch(() => { throw new Error(hosted ? 'Não consegui alcançar a ponte na porta 4179. Inicie o laboratório local, autorize o acesso à rede local se o navegador solicitar, ou abra a PWA no endereço local.' : 'A ponte local não está disponível. Inicie a PWA pelo servidor do repositório.'); });
  if (!(r.headers.get('Content-Type') ?? '').includes('application/json')) throw new Error('Este servidor só publicou a interface. Abra pelo laboratório local para executar o CLI.');
  const json = await r.json();
  if (!r.ok) throw new Error(json.error ?? 'Operação não concluída.');
  return json as T;
}

function Curadoria({ round, author, busy, send }: { round: Round; author: string; busy: boolean; send: (data: object) => void }) {
  const [answers, setAnswers] = useState<Record<string,string>>({});
  const [choices, setChoices] = useState<Record<string,string>>({});
  const [edits, setEdits] = useState<Record<string,string>>({});
  const [verdict, setVerdict] = useState('');
  const [comment, setComment] = useState('');
  const r = round.proposal;
  const isModel = !round.id.startsWith('rodada-');
  return <form className="real-card" onSubmit={e => {
    e.preventDefault(); send({ action:'review', round:round.id, author, answers, choices, edits, verdict, comment });
  }}>
    <h2>3. Curadoria · {stage(round.id)}</h2>
    <p>Leia a proposta e faça as escolhas. Nada é aprovado em nome de outra pessoa.</p>
    {r.perguntas.map(q => <fieldset key={q.id}>
      <legend>{q.id} · {q.texto}{q.bloqueante ? ' (obrigatória)' : ''}</legend>
      {q.porque && <p>{q.porque}</p>}
      {!!q.opcoes?.length && <ul>{q.opcoes.map((o,i) => <li key={i}>{i+1}. {o}</li>)}</ul>}
      <label>Resposta {q.id} (número da opção ou texto)
        <input value={answers[q.id] ?? ''} required={q.bloqueante} onChange={e=>setAnswers({...answers,[q.id]:e.target.value})}/>
      </label>
    </fieldset>)}
    {r.propostas?.map(p => <fieldset key={p.id}>
      <legend>{p.id} · {p.alvo || p.tipo}</legend>
      <p>{p.texto || p.termo?.definicao}</p>
      <label>Escolha {p.id}<select value={choices[p.id] ?? ''} required onChange={e=>setChoices({...choices,[p.id]:e.target.value})}>
        <option value="">Decida a proposta</option><option value="aceitar">Aceitar</option><option value="rejeitar">Rejeitar</option>
      </select></label>
      {choices[p.id] === 'aceitar' && <label>Redação final {p.id} (opcional)
        <textarea rows={2} value={edits[p.id] ?? ''} onChange={e=>setEdits({...edits,[p.id]:e.target.value})}/>
      </label>}
    </fieldset>)}
    {isModel && <>
      <details open><summary>Ver artefato proposto</summary><pre>{r.modelo ?? r.artefato}</pre></details>
      <label>Decisão sobre o artefato<select required value={verdict} onChange={e=>setVerdict(e.target.value)}>
        <option value="">Escolha</option><option value="aprovar">Aprovar</option><option value="rejeitar">Rejeitar e pedir outra proposta</option>
      </select></label>
      <label>Comentário<textarea value={comment} rows={2} required={verdict==='rejeitar'} onChange={e=>setComment(e.target.value)}/></label>
    </>}
    <details><summary>Rodada nativa, incluindo diagnósticos</summary><pre>{round.markdown}</pre></details>
    <button disabled={busy || !author.trim()}>Registrar decisão no CLI</button>
    {!author.trim() && <p>Informe a autoria no topo antes de decidir.</p>}
  </form>;
}

export default function Fase0Real({ demo }: { demo: () => void }) {
  const [id, setId] = useState('fila');
  const [opened, setOpened] = useState('');
  const [author, setAuthor] = useState('');
  const [key, setKey] = useState('');
  const [objective, setObjective] = useState('');
  const [invariants, setInvariants] = useState('');
  const [context, setContext] = useState('');
  const [proposal, setProposal] = useState('');
  const [state, setState] = useState<State>();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState<{name:string; text:string}>();
  const [copied, setCopied] = useState('');
  useEffect(() => { setProposal(''); setCopied(''); }, [state?.request?.id]);
  function act(data?: object, selected = opened || id) {
    setBusy(true); setErr(''); setShow(undefined);
    call<State>(selected, data, key).then(s => {
      setState(s); setOpened(s.exists ? selected : '');
      if (data && 'action' in data && data.action === 'proposal' && s.pending) setProposal('');
    }).catch(error => setErr(error.message)).finally(() => setBusy(false));
  }
  async function artifact(file: string, save: boolean) {
    setBusy(true); setErr('');
    try {
      const r = await call<{filename:string;content:string}>(opened, {action:'artifact',file}, key);
      if (save) {
        const url = URL.createObjectURL(new Blob([r.content],{type:'text/plain;charset=utf-8'}));
        const a = document.createElement('a');
        a.href=url; a.download=r.filename; a.click();
        setTimeout(()=>URL.revokeObjectURL(url),3000);
      } else setShow({ name:r.filename, text:r.content });
    } catch (error) { setErr((error as Error).message); }
    finally { setBusy(false); }
  }
  return <main className="real-root">
    <header className="real-top"><div><p className="real-eyebrow">IDD-IDE · PWA + CLI LOCAL</p><h1>Fase 0: da intenção ao modelo</h1>
      <p>O CLI oficial prepara as rodadas, confere as decisões e gera os arquivos. Os estados abaixo vêm do CLI, não da tela.</p></div>
      <button className="secondary" onClick={demo}>Abrir demonstração antiga</button>
    </header>
    {hosted && <section className="real-card"><h2>Conectar à ponte local</h2>
      <p>Inicie o laboratório no seu computador com o modo Pages. Cole o código de pareamento mostrado no terminal. Ele não vai para o GitHub.</p>
      <label>Código de pareamento<input type="password" autoComplete="off" value={key} onChange={e=>setKey(e.target.value)}/></label>
      <p><a href="http://127.0.0.1:4179/">Abrir o laboratório local</a> ou <a href="https://github.com/EliezerRosa/idd-ide/blob/pilot/pwa-fase0/docs/PWA-FASE0.md">ver instruções de instalação</a>.</p>
    </section>}
    <section className="real-card">
      <h2>1. Caso e fonte</h2>
      <div className="real-row">
        <label>Identificador do caso<input value={id} pattern="[a-z0-9][a-z0-9-]{0,39}" onChange={e=>{setId(e.target.value);setOpened('');setState(undefined);setShow(undefined);setErr('');}} disabled={busy}/></label>
        <button type="button" className="secondary" disabled={busy || !id || (hosted && !key)} onClick={()=>act(undefined,id)}>Abrir caso salvo</button>
        <label>Autoria declarada<input value={author} maxLength={100} onChange={e=>setAuthor(e.target.value)} placeholder="Quem está decidindo?"/></label>
      </div>
      {!state?.exists && <form onSubmit={e=>{e.preventDefault();act({action:'start',objective,invariants,context},id);}}>
        <label>Objetivo<textarea required rows={3} value={objective} onChange={e=>setObjective(e.target.value)}/></label>
        <label>Invariantes propostas<textarea required rows={4} value={invariants} onChange={e=>setInvariants(e.target.value)}/></label>
        <label>Contexto e decisões em aberto (opcional)<textarea rows={3} value={context} onChange={e=>setContext(e.target.value)}/></label>
        <button disabled={busy || (hosted && !key)}>Criar caso e iniciar Loop 1</button>
      </form>}
    </section>
    {busy && <p role="status" className="real-status">Executando a Fase 0 local…</p>}
    {err && <pre role="alert" className="real-error">{err}</pre>}
    {state?.exists && <section className="real-card">
      <h2>Resultado das verificações · {opened}</h2>
      <div className="real-row">{(['gate1','gate2'] as const).map((k,i)=><details key={k}><summary className={ok(state[k])?'pass':'fail'}>Gate {i+1}: {ok(state[k])?'aprovado':'não aprovado'}</summary><pre>{state[k]?.text}</pre></details>)}</div>
      {state.message && <details><summary>Saída da última ação</summary><pre>{state.message}</pre></details>}
      {state.history?.length ? <details><summary>Histórico de decisões ({state.history.length})</summary><pre>{state.history.join('\n')}</pre></details> : null}
      {!state.pending && !state.request && !(ok(state.gate1) && ok(state.gate2)) && <button disabled={busy} onClick={()=>act({action:'advance'})}>Avançar para {ok(state.gate1)?'Loop 2':'próxima rodada'}</button>}
    </section>}
    {state?.request && <section className="real-card">
      <h2>2. Proposta assistida · {stage(state.request.id)}</h2>
      <p>Modo manual do IDD: copie o pedido para um assistente de sua escolha e cole a resposta JSON. A PWA não envia os dados automaticamente.</p>
      <details><summary>Ver pedido nativo</summary><pre>{state.request.prompt}</pre></details>
      <button className="secondary" onClick={async()=>{try {await navigator.clipboard.writeText(state.request!.prompt);setCopied('Pedido copiado.');}catch{setCopied('Abra o pedido e copie o texto manualmente.');}}}>Copiar pedido</button>
      {copied && <small role="status">{copied}</small>}
      <form onSubmit={e=>{e.preventDefault();act({action:'proposal',round:state.request!.id,proposal});}}>
        <label>Resposta JSON do assistente<textarea required rows={6} value={proposal} onChange={e=>setProposal(e.target.value)}/></label>
        <button disabled={busy}>Importar proposta e abrir curadoria</button>
      </form>
    </section>}
    {state?.pending && <Curadoria key={state.pending.id} round={state.pending} author={author} busy={busy} send={act}/>}
    {state?.exists && ok(state.gate1) && ok(state.gate2) && <section className="real-card">
      <h2>4. Exportações reais</h2>
      <button disabled={busy} onClick={()=>act({action:'export'})}>Gerar MER, UML e especificação</button>
      {Object.entries(state.artifacts ?? {}).map(([f,label]) => <div className="real-file" key={f}>
        <span>{label} <small>{f}</small></span>
        <button className="secondary" disabled={busy} onClick={()=>void artifact(f,false)}>Ver {label}</button>
        <button className="secondary" disabled={busy} onClick={()=>void artifact(f,true)}>Baixar {label}</button>
      </div>)}
      {show && <div><h3>{show.name}</h3><pre>{show.text}</pre></div>}
    </section>}
  </main>;
}
