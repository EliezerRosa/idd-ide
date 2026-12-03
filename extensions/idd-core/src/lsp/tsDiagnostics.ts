// extensions/idd-core/src/lsp/tsDiagnostics.ts
// Motor AST determinístico de diagnósticos e CodeLens para arquivos TypeScript no LSP IDD.
// Alinhado com a cerca de mutação do CLI e do @idd/eslint-plugin, consumindo exclusivamente @idd/core.

import {
  CodeLens,
  Diagnostic,
  DiagnosticSeverity,
  Range,
} from 'vscode-languageserver/node';
import * as ts from 'typescript';
import {
  circumscriptionId,
  matchesIntentId,
  type IntentContract as CanonicalContract,
} from '@idd/core';

export interface LspIntentContract {
  id: string;
  module: string;
  targetClass?: string;
  leafClass?: string;
  targetMethod?: string;
  /** Em contratos v2 (ou com targetMethod), allowedFields vazio significa "nenhuma mutação em this permitida". */
  strictMutationScope: boolean;
  allowedFields: Set<string>;
  readOnlyFields: Set<string>;
  fileBasename?: string;
  canonical: CanonicalContract;
}

type MutationTarget =
  | { field: string; node: ts.Node }
  | { dynamic: true; node: ts.Node };

interface DecoratorIssue {
  kind: 'unknown' | 'mismatch';
  decoratorId: string;
  node: ts.Decorator;
  expectedContractId?: string;
}

interface BoundMethod {
  node: ts.ClassElement;
  body: ts.Node | undefined;
  contract?: LspIntentContract;
  nonCollectionFields: Set<string>;
  explicitIntentId?: string;
  decoratorIssue?: DecoratorIssue;
}

const MUTATOR_METHODS = new Set([
  'push', 'pop', 'shift', 'unshift', 'splice', 'sort', 'reverse', 'fill', 'copyWithin',
  'set', 'add', 'delete', 'clear',
]);

const COLLECTION_TYPES = new Set(['Array', 'Map', 'Set', 'WeakMap', 'WeakSet']);

const REFLECTIVE_WRITERS: Record<string, Set<string>> = {
  Object: new Set(['assign', 'defineProperty', 'defineProperties', 'setPrototypeOf']),
  Reflect: new Set(['set', 'defineProperty', 'deleteProperty', 'setPrototypeOf']),
};

export function extractLeafClassName(targetClass?: string): string | undefined {
  if (!targetClass || !targetClass.trim()) return undefined;
  const parts = targetClass.trim().split('.');
  return parts[parts.length - 1] || undefined;
}

/**
 * Normaliza entradas de allowed_fields / read_only_fields para campos próprios da classe alvo:
 * - "Mesa.taxa_servico_percentual" (targetClass="Mesa") → "taxa_servico_percentual"
 * - "Domain.Auth.User.status" (targetClass="Domain.Auth.User") → "status"
 * - "OutraClasse.campo" ou "OutraClasse" → ignorado como campo próprio de `this`
 */
export function normalizeOwnFields(fields: readonly string[], targetClass?: string): Set<string> {
  const out = new Set<string>();
  const leaf = extractLeafClassName(targetClass);
  for (const raw of fields) {
    const f = raw.trim();
    if (!f) continue;
    if (!f.includes('.')) {
      if (targetClass && (f === targetClass || f === leaf)) continue;
      if (/^[A-Z]/.test(f)) continue;
      out.add(f);
    } else {
      const dotIdx = f.lastIndexOf('.');
      const cls = f.slice(0, dotIdx);
      const field = f.slice(dotIdx + 1);
      if (!field) continue;
      if (!targetClass || cls === targetClass || cls === leaf) {
        out.add(field);
      }
    }
  }
  return out;
}

export function toLspContract(contract: CanonicalContract, fileBasename?: string): LspIntentContract {
  const leafClass = extractLeafClassName(contract.targetClass);
  const strictMutationScope = contract.version === '2.0' || Boolean(contract.targetMethod);
  return {
    id: circumscriptionId(contract),
    module: contract.module,
    targetClass: contract.targetClass,
    leafClass,
    targetMethod: contract.targetMethod,
    strictMutationScope,
    allowedFields: normalizeOwnFields(contract.behavioralContract.stateMutation.allowedFields, contract.targetClass),
    readOnlyFields: normalizeOwnFields(contract.behavioralContract.stateMutation.readOnlyFields, contract.targetClass),
    fileBasename,
    canonical: contract,
  };
}

function getScriptKind(uri: string): ts.ScriptKind {
  const lower = uri.toLowerCase();
  if (lower.endsWith('.tsx')) return ts.ScriptKind.TSX;
  if (lower.endsWith('.jsx')) return ts.ScriptKind.JSX;
  if (lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.cjs')) return ts.ScriptKind.JS;
  return ts.ScriptKind.TS;
}

function toRange(source: ts.SourceFile, start: number, end: number): Range {
  const from = source.getLineAndCharacterOfPosition(start);
  const to = source.getLineAndCharacterOfPosition(end);
  return {
    start: { line: from.line, character: from.character },
    end: { line: to.line, character: to.character },
  };
}

function unwrapExpression(expr: ts.Expression): ts.Expression {
  let current = expr;
  while (
    ts.isParenthesizedExpression(current)
    || ts.isAsExpression(current)
    || ts.isTypeAssertionExpression(current)
    || ts.isNonNullExpression(current)
    || ts.isSatisfiesExpression(current)
  ) {
    current = current.expression;
  }
  return current;
}

function isThisReference(expr: ts.Expression, aliases: ReadonlySet<string>, allowThisKeyword: boolean): boolean {
  const n = unwrapExpression(expr);
  if (allowThisKeyword && n.kind === ts.SyntaxKind.ThisKeyword) return true;
  return ts.isIdentifier(n) && aliases.has(n.text);
}

function extractThisRootTarget(
  expr: ts.Expression,
  aliases: ReadonlySet<string>,
  allowThisKeyword: boolean,
): MutationTarget | null {
  const n = unwrapExpression(expr);

  if (ts.isPropertyAccessExpression(n)) {
    if (isThisReference(n.expression, aliases, allowThisKeyword)) {
      return { field: n.name.text, node: n.name };
    }
    const parentTarget = extractThisRootTarget(n.expression, aliases, allowThisKeyword);
    if (!parentTarget) return null;
    if ('dynamic' in parentTarget) return parentTarget;
    return { field: parentTarget.field, node: n.name };
  }

  if (ts.isElementAccessExpression(n)) {
    if (isThisReference(n.expression, aliases, allowThisKeyword)) {
      const arg = n.argumentExpression;
      if (ts.isStringLiteralLike(arg)) {
        return { field: arg.text, node: arg };
      }
      return { dynamic: true, node: n };
    }
    return extractThisRootTarget(n.expression, aliases, allowThisKeyword);
  }

  return null;
}

function getPropertyNameText(name: ts.PropertyName | undefined, sf: ts.SourceFile): string | undefined {
  if (!name) return undefined;
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name) || ts.isPrivateIdentifier(name)) {
    return name.text;
  }
  return name.getText(sf);
}

function getIntentDecoratorInfo(node: ts.Node): { id: string; node: ts.Decorator } | undefined {
  if (!ts.canHaveDecorators(node)) return undefined;
  const decorators = ts.getDecorators(node);
  if (!decorators) return undefined;
  for (const decorator of decorators) {
    const expr = decorator.expression;
    if (!ts.isCallExpression(expr) || expr.arguments.length === 0) continue;
    const callee = expr.expression;
    const calleeName = ts.isIdentifier(callee)
      ? callee.text
      : ts.isPropertyAccessExpression(callee)
        ? callee.name.text
        : '';
    if (calleeName !== 'Intent') continue;
    const arg = expr.arguments[0];
    if (ts.isStringLiteralLike(arg)) return { id: arg.text, node: decorator };
  }
  return undefined;
}

function collectNonCollectionFields(cls: ts.ClassLikeDeclaration): Set<string> {
  const out = new Set<string>();
  const isCollectionType = (t: ts.TypeNode): boolean => {
    if (ts.isArrayTypeNode(t)) return true;
    if (ts.isTypeReferenceNode(t) && ts.isIdentifier(t.typeName)) return COLLECTION_TYPES.has(t.typeName.text);
    if (ts.isUnionTypeNode(t)) return t.types.some(isCollectionType);
    return false;
  };
  for (const m of cls.members) {
    if (ts.isPropertyDeclaration(m) && ts.isIdentifier(m.name) && m.type && !isCollectionType(m.type)) {
      out.add(m.name.text);
    }
    if (ts.isConstructorDeclaration(m)) {
      for (const p of m.parameters) {
        const isPropParam = p.modifiers?.some(md =>
          md.kind === ts.SyntaxKind.PrivateKeyword
          || md.kind === ts.SyntaxKind.PublicKeyword
          || md.kind === ts.SyntaxKind.ProtectedKeyword
          || md.kind === ts.SyntaxKind.ReadonlyKeyword,
        );
        if (isPropParam && ts.isIdentifier(p.name) && p.type && !isCollectionType(p.type)) {
          out.add(p.name.text);
        }
      }
    }
  }
  return out;
}

function matchesClassAndMethod(
  contract: LspIntentContract,
  classNames: readonly string[],
  memberKind: 'constructor' | 'method' | 'get' | 'set' | 'property-fn',
  memberName: string,
): boolean {
  if (!contract.targetClass || !contract.targetMethod) return false;
  const classMatches = classNames.some(cn => cn === contract.leafClass || cn === contract.targetClass);
  if (!classMatches) return false;

  if (memberKind === 'constructor') return contract.targetMethod === 'constructor';
  if (memberKind === 'get') return contract.targetMethod === memberName || contract.targetMethod === `get ${memberName}`;
  if (memberKind === 'set') return contract.targetMethod === memberName || contract.targetMethod === `set ${memberName}`;
  return contract.targetMethod === memberName;
}

function resolveMethodBindings(source: ts.SourceFile, contracts: readonly LspIntentContract[]): BoundMethod[] {
  if (contracts.length === 0) return [];
  const bindings: BoundMethod[] = [];
  const seenClasses = new Set<ts.Node>();

  const inspectClass = (cls: ts.ClassLikeDeclaration, classNames: string[]) => {
    if (seenClasses.has(cls)) return;
    seenClasses.add(cls);
    const nonCollectionFields = collectNonCollectionFields(cls);

    for (const member of cls.members) {
      let memberKind: 'constructor' | 'method' | 'get' | 'set' | 'property-fn' | undefined;
      let memberName: string | undefined;
      let body: ts.Node | undefined;

      if (ts.isConstructorDeclaration(member)) {
        memberKind = 'constructor';
        memberName = 'constructor';
        body = member.body;
      } else if (ts.isMethodDeclaration(member)) {
        memberKind = 'method';
        memberName = getPropertyNameText(member.name, source);
        body = member.body;
      } else if (ts.isGetAccessorDeclaration(member)) {
        memberKind = 'get';
        memberName = getPropertyNameText(member.name, source);
        body = member.body;
      } else if (ts.isSetAccessorDeclaration(member)) {
        memberKind = 'set';
        memberName = getPropertyNameText(member.name, source);
        body = member.body;
      } else if (
        ts.isPropertyDeclaration(member)
        && member.initializer
        && (ts.isArrowFunction(member.initializer) || ts.isFunctionExpression(member.initializer))
      ) {
        memberKind = 'property-fn';
        memberName = getPropertyNameText(member.name, source);
        body = member.initializer.body;
      }

      if (!memberKind || !memberName) continue;

      const decoratorInfo = getIntentDecoratorInfo(member);
      const byDecorator = decoratorInfo
        ? contracts.find(c => matchesIntentId(c.canonical, decoratorInfo.id, c.fileBasename))
        : undefined;
      const bySignature = contracts.find(c => matchesClassAndMethod(c, classNames, memberKind!, memberName!));

      let contract: LspIntentContract | undefined;
      let decoratorIssue: DecoratorIssue | undefined;

      if (decoratorInfo) {
        if (bySignature && (!byDecorator || byDecorator.id !== bySignature.id)) {
          // Fonte única de autoridade: contrato v2 (target_class, target_method) prevalece;
          // decorator @Intent inexistente ou divergente NUNCA desliga a fiscalização (fail-closed).
          contract = bySignature;
          decoratorIssue = {
            kind: byDecorator ? 'mismatch' : 'unknown',
            decoratorId: decoratorInfo.id,
            node: decoratorInfo.node,
            expectedContractId: bySignature.id,
          };
        } else if (byDecorator) {
          contract = byDecorator;
        } else {
          // @Intent aponta para contrato inexistente e método não tem contrato por assinatura
          decoratorIssue = {
            kind: 'unknown',
            decoratorId: decoratorInfo.id,
            node: decoratorInfo.node,
          };
        }
      } else {
        contract = bySignature;
      }

      if (contract || decoratorIssue) {
        bindings.push({
          node: member,
          body,
          contract,
          nonCollectionFields,
          explicitIntentId: decoratorInfo?.id,
          decoratorIssue,
        });
      }
    }
  };

  const visit = (node: ts.Node) => {
    if (ts.isClassDeclaration(node) && node.name) {
      inspectClass(node, [node.name.text]);
    } else if (
      ts.isVariableDeclaration(node)
      && ts.isIdentifier(node.name)
      && node.initializer
      && ts.isClassExpression(node.initializer)
    ) {
      const names = [node.name.text];
      if (node.initializer.name && !names.includes(node.initializer.name.text)) {
        names.push(node.initializer.name.text);
      }
      inspectClass(node.initializer, names);
    } else if (ts.isClassExpression(node) && node.name) {
      inspectClass(node, [node.name.text]);
    }
    ts.forEachChild(node, visit);
  };

  visit(source);
  return bindings;
}

function isAssignmentOperator(kind: ts.SyntaxKind): boolean {
  return kind >= ts.SyntaxKind.FirstAssignment && kind <= ts.SyntaxKind.LastAssignment;
}

export function analyzeTypeScriptDiagnostics(
  text: string,
  uri: string,
  contracts: readonly LspIntentContract[],
): Diagnostic[] {
  const source = ts.createSourceFile(uri, text, ts.ScriptTarget.Latest, true, getScriptKind(uri));
  const bindings = resolveMethodBindings(source, contracts);
  const diagnostics: Diagnostic[] = [];

  for (const binding of bindings) {
    if (binding.decoratorIssue) {
      const issue = binding.decoratorIssue;
      const start = issue.node.getStart(source);
      diagnostics.push({
        severity: DiagnosticSeverity.Error,
        range: toRange(source, start, issue.node.getEnd()),
        message: issue.kind === 'mismatch'
          ? `Decorator @Intent('${issue.decoratorId}') diverge do contrato '${issue.expectedContractId}' declarado para este método (INV-AUTH-01).`
          : issue.expectedContractId
            ? `Decorator @Intent('${issue.decoratorId}') referencia contrato inexistente; fiscalização mantida pelo contrato '${issue.expectedContractId}' (INV-AUTH-01).`
            : `Decorator @Intent('${issue.decoratorId}') referencia contrato inexistente no workspace (INV-AUTH-01).`,
        source: 'idd-lsp',
        code: 'idd.unknown-intent-decorator',
        data: {
          decoratorId: issue.decoratorId,
          contractId: binding.contract?.id,
          start,
        },
      });
    }

    if (!binding.contract || !binding.body) continue;
    const { contract, nonCollectionFields } = binding;
    const aliases = new Set<string>();

    const reportTarget = (target: MutationTarget | null): void => {
      if (!target) return;

      if ('dynamic' in target) {
        const start = target.node.getStart(source);
        diagnostics.push({
          severity: DiagnosticSeverity.Error,
          range: toRange(source, start, target.node.getEnd()),
          message: `Mutação dinâmica em 'this' não verificável estaticamente no contrato '${contract.id}' (INV-UI-05).`,
          source: 'idd-lsp',
          code: 'idd.dynamic-mutation',
          data: { contractId: contract.id, start },
        });
        return;
      }

      const { field, node } = target;
      const isReadOnly = contract.readOnlyFields.has(field);
      const isAllowed = contract.allowedFields.has(field);
      const mustEnforceAllowed = contract.strictMutationScope || contract.allowedFields.size > 0;

      if (isReadOnly || (mustEnforceAllowed && !isAllowed)) {
        const start = node.getStart(source);
        diagnostics.push({
          severity: DiagnosticSeverity.Error,
          range: toRange(source, start, node.getEnd()),
          message: isReadOnly
            ? `Atributo '${field}' é read-only no contrato '${contract.id}' (INV-ENCAP-01).`
            : `Atributo '${field}' não é autorizado pelo contrato '${contract.id}' (INV-UI-04).`,
          source: 'idd-lsp',
          code: isReadOnly ? 'idd.readonly-mutation' : 'idd.unauthorized-state-mutation',
          data: { field, contractId: contract.id, start },
        });
      }
    };

    const visitBody = (node: ts.Node, allowThisKeyword: boolean): void => {
      // Escopos aninhados que redefinem `this` (mantêm apelidos léxicos como `self`)
      if (
        node !== binding.body
        && (ts.isFunctionDeclaration(node)
          || ts.isFunctionExpression(node)
          || ts.isClassDeclaration(node)
          || ts.isClassExpression(node))
      ) {
        ts.forEachChild(node, child => visitBody(child, false));
        return;
      }

      // Apelido: const self = this (ou const self = this as any)
      if (
        ts.isVariableDeclaration(node)
        && ts.isIdentifier(node.name)
        && node.initializer
        && isThisReference(node.initializer, aliases, allowThisKeyword)
      ) {
        aliases.add(node.name.text);
      }

      // Atribuições binárias: this.x = v, self.x += 1, this[k] = 1, ({ a: this.x } = o), [this.x] = arr
      if (ts.isBinaryExpression(node) && isAssignmentOperator(node.operatorToken.kind)) {
        if (
          node.operatorToken.kind === ts.SyntaxKind.EqualsToken
          && ts.isIdentifier(node.left)
          && isThisReference(node.right, aliases, allowThisKeyword)
        ) {
          aliases.add(node.left.text);
        } else {
          const direct = extractThisRootTarget(node.left, aliases, allowThisKeyword);
          if (direct) {
            reportTarget(direct);
          } else if (ts.isObjectLiteralExpression(node.left)) {
            for (const prop of node.left.properties) {
              if (ts.isPropertyAssignment(prop)) {
                reportTarget(extractThisRootTarget(prop.initializer, aliases, allowThisKeyword));
              }
            }
          } else if (ts.isArrayLiteralExpression(node.left)) {
            for (const el of node.left.elements) {
              reportTarget(extractThisRootTarget(el, aliases, allowThisKeyword));
            }
          }
        }
      }

      // Incremento / decremento unário: this.count++ ou --self.count
      if (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) {
        if (node.operator === ts.SyntaxKind.PlusPlusToken || node.operator === ts.SyntaxKind.MinusMinusToken) {
          reportTarget(extractThisRootTarget(node.operand, aliases, allowThisKeyword));
        }
      }

      // delete this.campo / delete this[k]
      if (ts.isDeleteExpression(node)) {
        reportTarget(extractThisRootTarget(node.expression, aliases, allowThisKeyword));
      }

      // Chamadas reflexivas e mutadores de coleção
      if (ts.isCallExpression(node)) {
        const callee = unwrapExpression(node.expression);
        if (ts.isPropertyAccessExpression(callee)) {
          const methodName = callee.name.text;
          const receiver = unwrapExpression(callee.expression);

          // Object.assign(this, ...), Reflect.set(this, ...)
          if (ts.isIdentifier(receiver) && REFLECTIVE_WRITERS[receiver.text]?.has(methodName)) {
            const firstArg = node.arguments[0];
            if (firstArg) {
              if (isThisReference(firstArg, aliases, allowThisKeyword)) {
                reportTarget({ dynamic: true, node });
              } else {
                reportTarget(extractThisRootTarget(firstArg, aliases, allowThisKeyword));
              }
            }
          } else if (MUTATOR_METHODS.has(methodName)) {
            // this.itens.push(...), mas ignora colaboradores tipados como não-coleção (ex.: this.repo.delete(id))
            const isCollaborator =
              ts.isPropertyAccessExpression(receiver)
              && isThisReference(receiver.expression, aliases, allowThisKeyword)
              && nonCollectionFields.has(receiver.name.text);
            if (!isCollaborator) {
              reportTarget(extractThisRootTarget(receiver, aliases, allowThisKeyword));
            }
          }
        }
      }

      ts.forEachChild(node, child => visitBody(child, allowThisKeyword));
    };

    visitBody(binding.body, true);
  }

  return diagnostics;
}

export function buildTypeScriptCodeLenses(
  text: string,
  uri: string,
  contracts: readonly LspIntentContract[],
): CodeLens[] {
  const source = ts.createSourceFile(uri, text, ts.ScriptTarget.Latest, true, getScriptKind(uri));
  const bindings = resolveMethodBindings(source, contracts);
  if (bindings.length === 0) return [];

  const diagnostics = analyzeTypeScriptDiagnostics(text, uri, contracts);
  const lenses: CodeLens[] = [];

  for (const binding of bindings) {
    if (!binding.contract) continue;
    const contract = binding.contract;
    const hasDrift = diagnostics.some(d => {
      const data = d.data as { contractId?: string } | undefined;
      return data?.contractId === contract.id;
    });
    const position = source.getLineAndCharacterOfPosition(binding.node.getStart(source));
    lenses.push({
      range: { start: { line: position.line, character: 0 }, end: { line: position.line, character: 0 } },
      command: {
        title: !hasDrift
          ? `IDD (${contract.id}): Conforme · Abrir Intent Workspace`
          : `IDD (${contract.id}): Drift crítico · Abrir Intent Workspace`,
        command: 'idd.openIntentWorkspace',
        arguments: [contract.module ?? binding.explicitIntentId ?? contract.id],
      },
    });
  }

  return lenses;
}
