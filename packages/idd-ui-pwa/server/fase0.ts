import { execFileSync } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { homedir } from 'node:os';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

const CASE = /^[a-z0-9][a-z0-9-]{0,39}$/;
const ROUND = /^(rodada|mer|uc|atividades|estados|metodos)-\d+$/;
const MARK = '.idd-pwa-workspace';
const PAGES = 'https://eliezerrosa.github.io';
const API = '/__idd/fase0';
const files = {
  'modelo/dominio.mmd': 'MER · Mermaid',
  'exportacoes/dominio.dbml': 'MER · DBML',
  'exportacoes/dominio.puml': 'UML · classes',
  'modelo/contexto.puml': 'UML · casos de uso',
  'exportacoes/schema.sql': 'Esquema SQL',
  'exportacoes/spec.md': 'Especificação compilada',
  'rastreabilidade.md': 'Rastreabilidade',
  'decisoes.md': 'Histórico de decisões',
};
type Json = Record<string, unknown>;
const asObject = (x: unknown): Json => x && typeof x === 'object' && !Array.isArray(x) ? x as Json : {};
const clean = (s: string) => s.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '').trim();
const read = (f: string) => fs.readFileSync(f, 'utf8');
const atomic = (f: string, contents: string) => {
  const tmp = f + '.pwa-temp';
  fs.writeFileSync(tmp, contents, { flag: 'wx', mode: 0o600 });
  try { fs.renameSync(tmp, f); } finally { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); }
};
class Invalid extends Error { constructor(message: string, readonly status = 400) { super(message); } }
const bounded = (v: unknown, label: string, max: number, optional = false) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if ((!s && !optional) || s.length > max || s.includes('\0')) throw new Invalid(label + ' inválido.');
  return s;
};
const line = (v: unknown, label: string, optional = false) => bounded(v, label, 3500, optional).replace(/\s+/gu, ' ');
const roundStage = (round: string) => round.slice(0, round.lastIndexOf('-'));
const ensureTree = (p: string) => {
  if (!fs.existsSync(p)) return;
  const st = fs.lstatSync(p);
  if (st.isSymbolicLink() || (!st.isDirectory() && !st.isFile())) throw new Invalid('O workspace contém um caminho não suportado.', 409);
  if (st.isDirectory()) for (const n of fs.readdirSync(p)) ensureTree(path.join(p, n));
};
function setOne(section: string, regex: RegExp, value: string) {
  if (!regex.test(section)) throw new Invalid('A rodada diverge do formato nativo; nenhuma decisão foi aplicada.', 409);
  return section.replace(regex, () => value);
}
function fillRound(markdown: string, proposal: Json, body: Json, round: string) {
  const options = asObject(body.answers), choices = asObject(body.choices), edits = asObject(body.edits);
  const reasons = asObject(body.reasons);
  const sections = markdown.split(/(?=^#{2,3} )/m);
  const by = (id: string, fn: (s: string) => string) => {
    if (!/^(P|PR)\d+$/.test(id)) throw new Invalid('Identificador inválido na rodada.', 409);
    const idx = sections.findIndex(s => s.startsWith('### ' + id + ' ·'));
    if (idx < 0) throw new Invalid('Pergunta ou proposta não encontrada.', 409);
    sections[idx] = fn(sections[idx]);
  };
  for (const q of Array.isArray(proposal.perguntas) ? proposal.perguntas : []) {
    const ans = line(options[q.id], 'Resposta ' + q.id, !q.bloqueante);
    if (ans) by(q.id, s => setOne(s, /^\*\*Resposta:\*\*[^\r\n]*$/m, '**Resposta:** ' + ans));
  }
  const stage = roundStage(round);
  if (stage === 'rodada') {
    for (const p of Array.isArray(proposal.propostas) ? proposal.propostas : []) {
      const sel = choices[p.id];
      if (sel !== 'aceitar' && sel !== 'rejeitar') throw new Invalid('Escolha aceitar ou rejeitar em ' + p.id + '.');
      const edit = line(edits[p.id], 'Texto final de ' + p.id, true);
      by(p.id, s => {
        const result = setOne(s, /^\*\*Decisão:\*\*[^\r\n]*$/m,
          sel === 'aceitar' ? '**Decisão:** [x] aceitar  [ ] rejeitar' : '**Decisão:** [ ] aceitar  [x] rejeitar');
        if (edit && sel === 'aceitar') return setOne(result, /^\*\*Texto final \(opcional\):\*\*[^\r\n]*$/m, '**Texto final (opcional):** ' + edit);
        if (sel === 'rejeitar' && body.reasons !== undefined) {
          const reason = line(reasons[p.id], 'Motivo da rejeição de ' + p.id);
          const field = /^\*\*Motivo da rejeição \(opcional\):\*\*[^\r\n]*$/m;
          const value = '**Motivo da rejeição (opcional):** ' + reason;
          // Rodadas criadas antes desta versão não contêm o novo campo.
          return field.test(result) ? setOne(result, field, value) : result.trimEnd() + '\n\n' + value + '\n\n';
        }
        return result;
      });
    }
  } else {
    const idx = sections.findIndex(s => /^## Decisão\s*$/m.test(s));
    const sel = body.verdict;
    if (idx < 0 || (sel !== 'aprovar' && sel !== 'rejeitar')) throw new Invalid('Escolha aprovar ou rejeitar o artefato.');
    const comment = line(body.comment, 'Comentário', sel === 'aprovar');
    const original = sections[idx];
    const label = original.match(/^(\*\*[^\r\n]+:\*\*)\s*\[ \] aprovar\s*\[ \] rejeitar/m)?.[1];
    if (!label) throw new Invalid('Artefato já respondido ou rodada fora do formato nativo.', 409);
    sections[idx] = setOne(original, /^\*\*[^\r\n]+:\*\* \[ \] aprovar\s*\[ \] rejeitar$/m,
      label + (sel === 'aprovar' ? ' [x] aprovar  [ ] rejeitar' : ' [ ] aprovar  [x] rejeitar'));
    if (comment) sections[idx] = setOne(sections[idx], /^\*\*Comentário \(opcional\):\*\*$/m, '**Comentário (opcional):** ' + comment);
  }
  const result = sections.join('');
  if (result === markdown) throw new Invalid('Não há decisões para registrar.');
  return result;
}

export function fase0Plugin(repo: string): Plugin {
  const workspace = path.resolve(process.env.IDD_PWA_WORKSPACE || path.join(homedir(), 'idd-pwa-workspace'));
  const cli = path.join(repo, 'cli', 'dist', 'index.js');
  const base = path.join(workspace, 'fase0');
  const pairing = process.env.IDD_PWA_PAGES === '1' ? randomBytes(24).toString('hex') : null;

  function ensureWorkspace(create: boolean) {
    if (!fs.existsSync(path.join(workspace, MARK))) {
      if (!create) return false;
      if (fs.existsSync(workspace) && fs.readdirSync(workspace).length) throw new Invalid('Use uma pasta de workspace nova e vazia.', 409);
      fs.mkdirSync(workspace, { recursive: true, mode: 0o700 });
      execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: workspace, timeout: 8000, stdio: 'pipe' });
      fs.writeFileSync(path.join(workspace, MARK), 'IDD PWA workspace\n', { flag: 'wx' });
    }
    if (fs.lstatSync(workspace).isSymbolicLink() || (fs.existsSync(base) && fs.lstatSync(base).isSymbolicLink())) throw new Invalid('O workspace não pode ser um link simbólico.', 409);
    return true;
  }

  function run(cmd: string, id: string, autor?: string, extra: string[] = []) {
    if (!fs.existsSync(cli)) throw new Invalid('O CLI local ainda não foi compilado. Execute npm run build em cli.', 503);
    try {
      const raw = execFileSync(process.execPath, [cli, 'fase0', cmd, id, ...(autor ? ['--autor=' + autor] : []), ...extra],
        { cwd: workspace, encoding: 'utf8', timeout: 15000, maxBuffer: 1024 * 1024, env: { ...process.env, IDD_LLM: 'manual', ANTHROPIC_API_KEY: '', NO_COLOR: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
      return { code: 0, text: clean(raw) };
    } catch (error) {
      const e = error as { status?: number; stdout?: string; stderr?: string };
      return { code: e.status ?? 124, text: clean([e.stdout, e.stderr].filter(Boolean).join('\n')) || 'A execução local não retornou diagnóstico.' };
    }
  }
  function checked(cmd: string, id: string, autor?: string, extra: string[] = []) {
    const result = run(cmd, id, autor, extra);
    if (result.code !== 0) throw new Invalid(result.text, 422);
    return result.text;
  }
  function artifactList(dir: string): Record<string, string> {
    const out: Record<string, string> = { ...files };
    for (const [folder, label] of [['modelo/atividades', 'UML · atividades'], ['modelo/estados', 'UML · estados']]) {
      const full = path.join(dir, folder);
      if (fs.existsSync(full)) for (const n of fs.readdirSync(full).sort()) {
        if (/^[a-zA-Z0-9_-]+\.puml$/.test(n)) out[folder + '/' + n] = label + ' · ' + n.slice(0, -5);
      }
    }
    return Object.fromEntries(Object.entries(out).filter(([file]) => fs.existsSync(path.join(dir, file))));
  }
  function status(id: string) {
    const dir = path.join(base, id);
    if (!ensureWorkspace(false)) return { exists: false };
    ensureTree(dir);
    if (!fs.existsSync(path.join(dir, 'fontes', 'pwa.md'))) return { exists: false };
    const g1 = run('gate1', id), g2 = g1.code === 0 ? run('gate2', id) : undefined;
    const list = fs.readdirSync(path.join(dir, 'rodadas')).sort();
    const notApplied = (r: string) => !list.includes(r + '.aplicada');
    const hasRound = (r: string) => list.includes(r + '.json') && list.includes(r + '.md');
    const feedback = list.filter(n => n.endsWith('.pedido.md')).map(n => n.slice(0, -10)).filter(r => ROUND.test(r) && notApplied(r)).at(-1);
    const draft = list.filter(n => n.endsWith('.json')).map(n => n.slice(0, -5)).filter(r => ROUND.test(r) && notApplied(r) && hasRound(r)).at(-1);
    const fp = (n: string) => path.join(dir, 'rodadas', n);
    const sanitize = (s: string) => s.split(workspace + path.sep).join('');
    const history = read(path.join(dir, 'decisoes.md')).split(/\r?\n/).filter(l => /^- \[[ x]\] D-\d+/.test(l));
    const applied = list.filter(n => n.endsWith('.aplicada')).map(n => n.slice(0, -9)).filter(r => ROUND.test(r));
    const last = applied.filter(r => roundStage(r) === 'rodada').sort((a, b) => Number(a.slice(7)) - Number(b.slice(7))).at(-1);
    const ref = last ? 'R' + last.slice(7) + '/' : '';
    const saved = last ? { round: last, decisions: history.filter(line => line.startsWith('- [x]') && line.split(' · ', 2)[1]?.startsWith(ref)).length } : undefined;
    const artifacts = g1.code === 0 && g2?.code === 0 && fs.existsSync(path.join(dir, 'exportacoes', 'spec.md')) ? artifactList(dir) : {};
    return { exists: true, gate1: g1, gate2: g2, history, artifacts, applied, saved,
      pending: draft ? { id: draft, proposal: JSON.parse(read(fp(draft + '.json'))), markdown: read(fp(draft + '.md')) } : null,
      request: !draft && feedback ? { id: feedback, prompt: sanitize(read(fp(feedback + '.pedido.md'))) } : null };
  }
  async function body(req: IncomingMessage) {
    if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) throw new Invalid('Formato de pedido não suportado.', 415);
    const chunks: Buffer[] = []; let size = 0;
    for await (const chunk of req) {
      const b = Buffer.from(chunk); size += b.length;
      if (size > 512 * 1024) throw new Invalid('Pedido excede 512 KB.', 413);
      chunks.push(b);
    }
    try { return asObject(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
    catch { throw new Invalid('Pedido JSON inválido.'); }
  }
  function json(res: ServerResponse, code: number, data: unknown) {
    res.statusCode = code;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(JSON.stringify(data));
  }
  function route(S: { middlewares: { use: (fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => unknown } }) {
    if (pairing) console.log('IDD PWA · código de pareamento temporário (não compartilhe): ' + pairing);
    S.middlewares.use((req, res, next) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      if (url.pathname !== API) { next(); return; }
      void (async () => {
        const host = req.headers.host ?? '';
        const origin = req.headers.origin ?? '';
        if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(host)) throw new Invalid('A ponte só aceita endereços de loopback.', 403);
        if (origin === PAGES && pairing) {
          res.setHeader('Access-Control-Allow-Origin', PAGES);
          res.setHeader('Vary', 'Origin');
          if (req.method === 'OPTIONS') {
            res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
            res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-IDD-Pairing');
            if (req.headers['access-control-request-private-network'] === 'true') res.setHeader('Access-Control-Allow-Private-Network', 'true');
            res.writeHead(204).end(); return;
          }
          const token = Buffer.from(String(req.headers['x-idd-pairing'] ?? ''));
          const expected = Buffer.from(pairing);
          if (token.length !== expected.length || !timingSafeEqual(token, expected)) throw new Invalid('Código de pareamento inválido ou expirado.', 403);
        } else if ((origin && origin !== 'http://' + host) ||
                   (req.headers['sec-fetch-site'] && !['same-origin', 'none'].includes(req.headers['sec-fetch-site']))) {
          throw new Invalid('Origem não autorizada para a ponte local.', 403);
        }
        const id = url.searchParams.get('caso') ?? '';
        if (!CASE.test(id)) throw new Invalid('Identificador do caso inválido.');
        if (req.method === 'GET') { json(res, 200, status(id)); return; }
        if (req.method !== 'POST') throw new Invalid('Método não permitido.', 405);
        const data = await body(req);
        const action = data.action;
        const dir = path.join(base, id), stages = path.join(dir, 'rodadas');
        let message = '';
        if (action === 'start') {
          const objective = bounded(data.objective, 'Objetivo', 12000), invariants = bounded(data.invariants, 'Invariantes', 16000);
          const context = bounded(data.context, 'Contexto', 12000, true);
          ensureWorkspace(true);
          if (fs.existsSync(dir)) throw new Invalid('Esse caso já existe. Abra o caso ou use outro identificador.', 409);
          message = checked('init', id);
          atomic(path.join(dir, 'fontes', 'pwa.md'),
            '# Objetivo\n\n' + objective + '\n\n# Invariantes propostas\n\n' + invariants + '\n\n# Contexto e decisões em aberto\n\n' + context + '\n');
          message = checked('loop1', id);
        } else {
          const s = status(id);
          if (!s.exists) throw new Invalid('Caso ainda não criado.', 404);
          if (action === 'source') { json(res, 200, { content: read(path.join(dir, 'fontes', 'pwa.md')) }); return; }
          if (action === 'advance') {
            if (s.pending || s.request) throw new Invalid('Resolva a rodada atual antes de avançar.', 409);
            message = checked(s.gate1!.code === 0 ? 'loop2' : 'loop1', id);
          } else if (action === 'proposal') {
            const r = s.request;
            if (!r || data.round !== r.id) throw new Invalid('Pedido de IA desatualizado.', 409);
            const txt = bounded(data.proposal, 'JSON de proposta', 180000);
            let parsed: unknown;
            try { parsed = JSON.parse(txt.replace(/^```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```\s*$/i, '$1')); }
            catch { throw new Invalid('A proposta deve ser um objeto JSON.', 422); }
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Invalid('A proposta deve ser um objeto JSON.', 422);
            const f = path.join(stages, r.id + '.resposta.json');
            atomic(f, JSON.stringify(parsed, null, 2) + '\n');
            try { message = checked(roundStage(r.id) === 'rodada' ? 'loop1' : 'loop2', id); }
            catch (e) { fs.unlinkSync(f); throw e; }
          } else if (action === 'review') {
            if (typeof data.round === 'string' && s.applied?.includes(data.round)) {
              json(res, 200, { ...s, message: 'Esta rodada já foi registrada. Nenhuma decisão foi alterada.' });
              return;
            }
            const r = s.pending;
            if (!r || data.round !== r.id) throw new Invalid('Rodada desatualizada. Reabra o caso antes de tentar novamente.', 409);
            const author = bounded(data.author, 'Autor', 100);
            if (/[·|\u0000-\u001f]/u.test(author)) throw new Invalid('Autor inválido.');
            const f = path.join(stages, r.id + '.md');
            const filled = fillRound(r.markdown, r.proposal, data, r.id);
            const isLoop1 = roundStage(r.id) === 'rodada';
            const marker = path.join(stages, r.id + '.aplicada');
            // O Loop 1 altera estes quatro arquivos antes de gravar o marcador.
            // Não misture a gravação da revisão com a geração da próxima rodada.
            const before = isLoop1 ? ['intencoes.md', 'invariantes.md', 'dicionario.json', 'decisoes.md']
              .map(name => { const full = path.join(dir, name); return [full, read(full)] as const; }) : [];
            atomic(f, filled);
            try {
              message = checked(isLoop1 ? 'loop1' : 'loop2', id, author, isLoop1 ? ['--sem-nova-rodada'] : []);
              if (isLoop1 && !fs.existsSync(marker)) throw new Invalid('O CLI não confirmou a aplicação da rodada. As alterações não foram mantidas.', 422);
            } catch (e) {
              if (!fs.existsSync(marker)) {
                for (const [full, original] of before) if (read(full) !== original) atomic(full, original);
                atomic(f, r.markdown);
                throw e;
              }
              if (!isLoop1) throw e;
              message = 'A rodada foi registrada, mas a execução não terminou normalmente. '
                + (e instanceof Invalid ? e.message : 'Confira os diagnósticos abaixo antes de avançar.');
            }
          } else if (action === 'export') {
            // Native export is itself gated; no --forcar path.
            message = checked('export', id);
          } else if (action === 'artifact') {
            const file = typeof data.file === 'string' ? data.file : '';
            if (!Object.hasOwn(s.artifacts ?? {}, file)) throw new Invalid('Arquivo ainda indisponível ou fora da lista de exportação.', 404);
            json(res, 200, { filename: path.basename(file), content: read(path.join(dir, file)) }); return;
          } else throw new Invalid('Etapa desconhecida.', 404);
        }
        json(res, 200, { ...status(id), message });
      })().catch((e: unknown) => {
        const known = e instanceof Invalid;
        json(res, known ? e.status : 500, { error: known ? e.message.split(workspace + path.sep).join('') : 'Erro local ao processar o caso. Consulte o terminal do servidor.' });
        if (!known) console.error('[IDD Fase 0]', e);
      });
    });
  }
  return { name: 'idd-fase0-native-local', configureServer: route, configurePreviewServer: route };
}
