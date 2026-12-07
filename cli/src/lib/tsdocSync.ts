// cli/src/lib/tsdocSync.ts — Verificador determinístico de bijeção entre .intent.yaml e cabeçalhos TSDoc in-tree.
// Garante o Princípio 1 (fonte única de autoridade: .intent.yaml → TSDoc → ESLint/CLI), bloqueando
// adulteração silenciosa de @intent, @mutates e @readonly em arquivos TypeScript/JavaScript.
import * as path from 'node:path';
import ts from 'typescript';
import type { IntentContract } from '@idd/core';

export interface ParsedTsDoc {
  intent?: string;
  mutates: string[];
  readOnly: string[];
  invariants: string[];
  /** "@mutates nenhum" (ou none, -, —) */
  mutatesNothing: boolean;
  /** Verdadeiro se ao menos uma tag IDD foi declarada no bloco de comentário */
  hasIddTags: boolean;
}

export type TipoViolacaoTsdoc =
  | 'missing-tsdoc'
  | 'intent-mismatch'
  | 'unauthorized-mutates'
  | 'missing-mutates'
  | 'readonly-in-mutates'
  | 'missing-readonly';

export interface ViolacaoTsdoc {
  codigo: 'INV-AUTH-01';
  tipo: TipoViolacaoTsdoc;
  campo?: string;
  line: number;
  column: number;
  mensagem: string;
}

const NENHUM = new Set(['nenhum', 'none', '-', '—']);

function getScriptKind(filePath: string): ts.ScriptKind {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.tsx') return ts.ScriptKind.TSX;
  if (ext === '.jsx') return ts.ScriptKind.JSX;
  if (ext === '.js' || ext === '.mjs' || ext === '.cjs') return ts.ScriptKind.JS;
  return ts.ScriptKind.TS;
}

function extractLeafClassName(targetClass?: string): string | undefined {
  if (!targetClass || !targetClass.trim()) return undefined;
  const parts = targetClass.trim().split('.');
  return parts[parts.length - 1] || undefined;
}

function getPropertyNameText(name: ts.PropertyName | undefined, sf: ts.SourceFile): string | undefined {
  if (!name) return undefined;
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name) || ts.isPrivateIdentifier(name)) {
    return name.text;
  }
  return name.getText(sf);
}

/**
 * Mesma separação canônica de cli/src/lib/fase0/tsdoc.ts:23-32:
 * entradas de estado da própria classe ("campo" ou "Classe.campo") viram campos próprios de `this`;
 * referências a outras entidades ("OutraClasse", "OutraClasse.campo") ou à própria classe ("Classe") ficam fora.
 */
function separarCamposProprios(lista: string[], targetClass: string): { proprios: string[]; outros: string[] } {
  const leaf = extractLeafClassName(targetClass) ?? targetClass;
  const proprios: string[] = [];
  const outros: string[] = [];
  for (const f of lista) {
    if (!f.includes('.')) {
      (f === targetClass || f === leaf ? outros : /^[A-Z]/.test(f) ? outros : proprios).push(f);
    } else if (f.startsWith(`${targetClass}.`)) {
      proprios.push(f.slice(targetClass.length + 1));
    } else if (f.startsWith(`${leaf}.`)) {
      proprios.push(f.slice(leaf.length + 1));
    } else {
      outros.push(f);
    }
  }
  return { proprios, outros };
}

/**
 * Faz parsing de um bloco de comentário TSDoc/JSDoc (ou texto extraído de múltiplos comentários)
 * preservando integralmente a semântica de packages/eslint-plugin-idd/src/utils/tsdoc-parser.ts.
 */
export function parseTsDocBlock(comment: string): ParsedTsDoc {
  const result: ParsedTsDoc = {
    mutates: [],
    readOnly: [],
    invariants: [],
    mutatesNothing: false,
    hasIddTags: false,
  };

  if (!comment) return result;

  const lines = comment
    .replace(/^\s*\/\*\*?/gm, '')
    .replace(/\*\/\s*$/gm, '')
    .replace(/^\s*\/\//gm, '')
    .split(/\r?\n/)
    .map(line => line.replace(/^\s*\*\s?/, '').trim());

  for (const line of lines) {
    if (!line) continue;

    // @intent <nome> (aceita Classe.metodo ou dominio/modulo)
    const matchIntent = line.match(/^@intent\s+([A-Za-z0-9_./-]+)/i);
    if (matchIntent) {
      result.intent = matchIntent[1];
      result.hasIddTags = true;
      continue;
    }

    // @mutates <campo1>, <campo2>, ... | nenhum | none | - | —
    const matchMutates = line.match(/^@mutates\s+(.+)/i);
    if (matchMutates) {
      const fields = matchMutates[1]
        .split(/[,;\s]+/)
        .map(f => f.trim())
        .filter(Boolean);
      if (fields.length === 1 && NENHUM.has(fields[0].toLowerCase())) {
        result.mutatesNothing = true;
        result.hasIddTags = true;
      } else if (fields.length > 0) {
        result.mutates.push(...fields);
        result.hasIddTags = true;
      }
      continue;
    }

    // @readonly <campo1>, <campo2>, ...
    const matchReadOnly = line.match(/^@readonly\s+(.+)/i);
    if (matchReadOnly) {
      const fields = matchReadOnly[1]
        .split(/[,;\s]+/)
        .map(f => f.trim())
        .filter(Boolean);
      if (fields.length === 1 && NENHUM.has(fields[0].toLowerCase())) {
        result.hasIddTags = true;
      } else if (fields.length > 0) {
        result.readOnly.push(...fields);
        result.hasIddTags = true;
      }
      continue;
    }

    // @invariant <expressão>
    const matchInvariant = line.match(/^@invariant\s+(.+)/i);
    if (matchInvariant) {
      result.invariants.push(matchInvariant[1].trim());
      result.hasIddTags = true;
      continue;
    }
  }

  return result;
}

function extractLeadingTsDoc(code: string, member: ts.ClassElement, sf: ts.SourceFile): ParsedTsDoc {
  const rangeMap = new Map<string, ts.CommentRange>();
  const addRanges = (list: readonly ts.CommentRange[] | undefined) => {
    if (!list) return;
    for (const r of list) {
      const key = `${r.pos}:${r.end}`;
      if (!rangeMap.has(key)) rangeMap.set(key, r);
    }
  };

  // 1. Comentários imediatamente antes do membro (antes do 1º decorator/modificador ou assinatura)
  addRanges(ts.getLeadingCommentRanges(code, member.getFullStart()));

  // 2. Comentários antes/depois de cada decorator (TS 5.x exclui decorators de ts.getModifiers)
  if (ts.canHaveDecorators(member)) {
    for (const dec of ts.getDecorators(member) ?? []) {
      addRanges(ts.getLeadingCommentRanges(code, dec.getFullStart()));
      addRanges(ts.getTrailingCommentRanges(code, dec.getEnd()));
    }
  }

  // 3. Comentários antes/depois de cada modificador (public, private, async, static, etc.)
  if (ts.canHaveModifiers(member)) {
    for (const mod of ts.getModifiers(member) ?? []) {
      addRanges(ts.getLeadingCommentRanges(code, mod.getFullStart()));
      addRanges(ts.getTrailingCommentRanges(code, mod.getEnd()));
    }
  }

  // 4. Comentários antes do nome do método/acessor/propriedade (ex.: entre @Intent(...) e calcularCotas())
  if ('name' in member && member.name) {
    addRanges(ts.getLeadingCommentRanges(code, member.name.getFullStart()));
  }

  // 5. Tokens de cabeçalho do membro antes dos parâmetros/corpo (ex.: get, set, constructor, *)
  for (const child of member.getChildren(sf)) {
    if (
      child.kind === ts.SyntaxKind.OpenParenToken
      || child.kind === ts.SyntaxKind.EqualsToken
      || child.kind === ts.SyntaxKind.Block
      || child.kind === ts.SyntaxKind.SemicolonToken
    ) {
      break;
    }
    if (child.kind !== ts.SyntaxKind.SyntaxList) {
      addRanges(ts.getLeadingCommentRanges(code, child.getFullStart()));
    }
  }

  if (rangeMap.size === 0) {
    return { mutates: [], readOnly: [], invariants: [], mutatesNothing: false, hasIddTags: false };
  }

  const ranges = [...rangeMap.values()].sort((a, b) => a.pos - b.pos);
  const combined: ParsedTsDoc = {
    mutates: [],
    readOnly: [],
    invariants: [],
    mutatesNothing: false,
    hasIddTags: false,
  };

  for (const r of ranges) {
    const raw = code.slice(r.pos, r.end);
    const parsed = parseTsDocBlock(raw);
    if (!parsed.hasIddTags) continue;
    combined.hasIddTags = true;
    if (parsed.intent) combined.intent = parsed.intent;
    if (parsed.mutatesNothing) combined.mutatesNothing = true;
    combined.mutates.push(...parsed.mutates);
    combined.readOnly.push(...parsed.readOnly);
    combined.invariants.push(...parsed.invariants);
  }

  return combined;
}

function findTargetMembers(sf: ts.SourceFile, targetClass: string, targetMethod: string): ts.ClassElement[] {
  const leafClass = extractLeafClassName(targetClass) ?? targetClass;
  const matchedClasses: ts.ClassLikeDeclaration[] = [];
  const seenClasses = new Set<ts.Node>();

  const registerClass = (classNode: ts.ClassLikeDeclaration, name: string, aliasName?: string) => {
    if (seenClasses.has(classNode)) return;
    if (
      name === leafClass
      || name === targetClass
      || (aliasName !== undefined && (aliasName === leafClass || aliasName === targetClass))
    ) {
      seenClasses.add(classNode);
      matchedClasses.push(classNode);
    }
  };

  const visit = (node: ts.Node) => {
    if (ts.isClassDeclaration(node) && node.name) {
      registerClass(node, node.name.text);
    } else if (
      ts.isVariableDeclaration(node)
      && ts.isIdentifier(node.name)
      && node.initializer
      && ts.isClassExpression(node.initializer)
    ) {
      registerClass(node.initializer, node.initializer.name?.text ?? node.name.text, node.name.text);
    } else if (ts.isClassExpression(node) && node.name) {
      registerClass(node, node.name.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);

  const members: ts.ClassElement[] = [];
  for (const cls of matchedClasses) {
    for (const member of cls.members) {
      if (ts.isConstructorDeclaration(member)) {
        if (targetMethod === 'constructor') members.push(member);
        continue;
      }
      if (ts.isMethodDeclaration(member)) {
        if (getPropertyNameText(member.name, sf) === targetMethod) members.push(member);
        continue;
      }
      if (ts.isGetAccessorDeclaration(member)) {
        const mName = getPropertyNameText(member.name, sf);
        if (mName && (mName === targetMethod || targetMethod === `get ${mName}`)) members.push(member);
        continue;
      }
      if (ts.isSetAccessorDeclaration(member)) {
        const mName = getPropertyNameText(member.name, sf);
        if (mName && (mName === targetMethod || targetMethod === `set ${mName}`)) members.push(member);
        continue;
      }
      if (
        ts.isPropertyDeclaration(member)
        && member.initializer
        && (ts.isArrowFunction(member.initializer) || ts.isFunctionExpression(member.initializer))
      ) {
        if (getPropertyNameText(member.name, sf) === targetMethod) members.push(member);
      }
    }
  }

  return members;
}

/**
 * Verifica bijeção determinística entre um contrato .intent.yaml e o cabeçalho TSDoc
 * imediatamente anterior ao método/acessor/construtor alvo no código TypeScript/JavaScript.
 */
export function verificarSincroniaTsdoc(
  code: string,
  filePath: string,
  contract: IntentContract,
  opts?: { requireTsdoc?: boolean },
): ViolacaoTsdoc[] {
  if (!contract.targetClass || !contract.targetMethod) return [];

  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.Latest, true, getScriptKind(filePath));
  const targetMembers = findTargetMembers(sf, contract.targetClass, contract.targetMethod);
  if (targetMembers.length === 0) return [];

  const leafClass = extractLeafClassName(contract.targetClass) ?? contract.targetClass;
  const { allowedFields, readOnlyFields } = contract.behavioralContract.stateMutation;
  const allowedOwn = new Set(separarCamposProprios(allowedFields, contract.targetClass).proprios);
  const readOnlyOwn = new Set(separarCamposProprios(readOnlyFields, contract.targetClass).proprios);
  const validIntents = new Set([
    `${leafClass}.${contract.targetMethod}`,
    `${contract.targetClass}.${contract.targetMethod}`,
    contract.module,
  ]);

  const violacoes: ViolacaoTsdoc[] = [];

  for (const member of targetMembers) {
    const pos = sf.getLineAndCharacterOfPosition(member.getStart(sf));
    const line = pos.line + 1;
    const column = pos.character + 1;
    const onde = `${leafClass}.${contract.targetMethod}, linha ${line}:${column}`;
    const tsdoc = extractLeadingTsDoc(code, member, sf);

    if (!tsdoc.hasIddTags) {
      if (opts?.requireTsdoc) {
        violacoes.push({
          codigo: 'INV-AUTH-01',
          tipo: 'missing-tsdoc',
          line,
          column,
          mensagem: `[INV-AUTH-01] Método '${leafClass}.${contract.targetMethod}' sem bloco TSDoc IDD (@intent/@mutates/@readonly) em ${onde}`,
        });
      }
      continue;
    }

    // 1. Validação de @intent
    if (tsdoc.intent && !validIntents.has(tsdoc.intent)) {
      violacoes.push({
        codigo: 'INV-AUTH-01',
        tipo: 'intent-mismatch',
        line,
        column,
        mensagem: `[INV-AUTH-01] TSDoc @intent '${tsdoc.intent}' diverge do contrato ('${leafClass}.${contract.targetMethod}' / '${contract.module}') em ${onde}`,
      });
    }

    // 2. Validação de @mutates contra readOnlyOwn e allowedOwn
    const seenMutates = new Set<string>();
    for (const campo of tsdoc.mutates) {
      if (seenMutates.has(campo)) continue;
      seenMutates.add(campo);

      if (readOnlyOwn.has(campo)) {
        violacoes.push({
          codigo: 'INV-AUTH-01',
          tipo: 'readonly-in-mutates',
          campo,
          line,
          column,
          mensagem: `[INV-AUTH-01] TSDoc @mutates declara '${campo}', mas o contrato .intent.yaml define '${campo}' em read_only_fields em ${onde}`,
        });
      } else if (!allowedOwn.has(campo)) {
        const lista = allowedOwn.size > 0 ? [...allowedOwn].join(', ') : 'nenhum';
        violacoes.push({
          codigo: 'INV-AUTH-01',
          tipo: 'unauthorized-mutates',
          campo,
          line,
          column,
          mensagem: `[INV-AUTH-01] TSDoc @mutates declara '${campo}' fora de allowed_fields (${lista}) do contrato .intent.yaml em ${onde}`,
        });
      }
    }

    // 3. @mutates nenhum quando o contrato autoriza campos próprios
    if (tsdoc.mutatesNothing && allowedOwn.size > 0) {
      violacoes.push({
        codigo: 'INV-AUTH-01',
        tipo: 'missing-mutates',
        line,
        column,
        mensagem: `[INV-AUTH-01] TSDoc declara '@mutates nenhum', mas o contrato .intent.yaml autoriza allowed_fields (${[...allowedOwn].join(', ')}) em ${onde}`,
      });
    }

    // 4. @readonly omitindo campos exigidos em read_only_fields
    if (readOnlyOwn.size > 0) {
      const tsdocReadOnlySet = new Set(tsdoc.readOnly);
      for (const campo of readOnlyOwn) {
        if (!tsdocReadOnlySet.has(campo)) {
          violacoes.push({
            codigo: 'INV-AUTH-01',
            tipo: 'missing-readonly',
            campo,
            line,
            column,
            mensagem: `[INV-AUTH-01] TSDoc @readonly omite campo '${campo}' exigido em read_only_fields do contrato .intent.yaml em ${onde}`,
          });
        }
      }
    }
  }

  return violacoes;
}
