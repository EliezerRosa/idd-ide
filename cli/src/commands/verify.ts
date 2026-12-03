// src/commands/verify.ts
import * as fs   from 'node:fs';
import * as path from 'node:path';
import ts        from 'typescript';
import yaml      from 'js-yaml';
import { header, success, error, info, warn, row, table, footer, spinner,
         statusBadge, BOLD, RESET, RED, YELLOW, GRAY, GREEN } from '../lib/ui.ts';
import { Store, findProjectRoot } from '../lib/store.ts';
import { loadConfig } from '../lib/config.ts';
import { loadDotEnv } from '../lib/security.ts';
import {
  parseContract, parseProject, checkFileImports, normalizeRel,
  type Acceptance, type ContractVersion, type ImportViolation, type IntentContract, type ProjectIntent,
} from '@idd/core';
import { checkIntentAgainstDictionary } from './dictionary.ts';
import { verificarCercaMutacao } from '../lib/mutationFence.ts';
import { verificarSincroniaTsdoc } from '../lib/tsdocSync.ts';
import { AnthropicProvider, type LlmProvider } from '../lib/llm/index.ts';
import { formatAcceptance, formatConstraint } from './generate.ts';

export interface IntentYaml {
  intent:          string;
  module:          string;
  constraints:     Array<string | { id?: string; type?: string; severity?: string; description?: string }>;
  acceptance:      Array<string | { id?: string; given?: string; when?: string; then?: string }>;
  depends_on?:     string[];
  language?:       string;
  target_class?:   string;
  target_method?:  string;
  state_mutation?: { allowed_fields?: string[]; read_only_fields?: string[] };
}

interface VerifyResult {
  module:       string;
  status:       'ok' | 'warn' | 'drift' | 'unknown';
  score:        number;
  violations:   string[];
  missingTests: string[];
  filePath:     string;
}

export interface ClassMethodAstMatch {
  classFound:       boolean;
  methodFound:      boolean;
  className:        string;
  availableClasses: string[];
  availableMethods: string[];
  line?:            number;
}

export interface SemanticVerifyResult {
  score:      number;
  violations: string[];
  status:     'ok' | 'warn' | 'drift' | 'unknown';
  error?:     string;
}

export const SEMANTIC_VERIFY_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    score:      { type: 'number', minimum: 0, maximum: 100 },
    violations: { type: 'array', items: { type: 'string' } },
    status:     { type: 'string', enum: ['ok', 'warn', 'drift'] },
  },
  required: ['score', 'violations', 'status'],
  additionalProperties: false,
};

const CRITICAL_VIOLATION_MESSAGES = new Set([
  'Credencial exposta em log',
  'eval() pode causar injeção de código',
]);

const SENSITIVE_CREDENTIAL_RE = /password|senha|secret|passwd/i;
const SENSITIVE_TOKEN_RE      = /token/i;
const CONSOLE_LOG_METHODS     = new Set(['log', 'info', 'debug', 'warn', 'error']);
const SELECT_STAR_RE          = /\bSELECT\s+\*/i;

const LOCKOUT_RE       = /getAttempts|lockout|attempt|failedLogin|recordFailed|checkLock/i;
const JWT_FN_RE        = /^(signJWT|createToken|generateToken|issueToken|signToken)$/i;
const HASH_FN_RE       = /^(bcrypt|argon2|scrypt|scryptSync|pbkdf2|pbkdf2Sync|createHash|hashPassword|verifyPassword|hash[A-Z0-9_]*)$/i;
const HASH_OBJ_RE      = /^(bcrypt|argon2)$/i;
const HASH_METHOD_RE   = /^(hash|hashSync|compare|compareSync|scrypt|scryptSync|pbkdf2|pbkdf2Sync|createHash|hashPassword|verifyPassword)$/i;
const VALIDATE_FN_RE   = /^(validate\w*|isValid\w*|assert\w*|parse\w*|safeParse\w*)$/i;
const TRANSACTION_RE   = /^(transaction|beginTransaction|startTransaction|withTransaction|runInTransaction)$/i;

// ── Helpers de classe alvo & AST ─────────────────────────────────

function extractLeafClassName(targetClass?: string): string | undefined {
  if (!targetClass || !targetClass.trim()) return undefined;
  const parts = targetClass.trim().split('.');
  return parts[parts.length - 1] || undefined;
}

function getScriptKind(filePath: string): ts.ScriptKind {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.tsx') return ts.ScriptKind.TSX;
  if (ext === '.jsx') return ts.ScriptKind.JSX;
  if (ext === '.js' || ext === '.mjs' || ext === '.cjs') return ts.ScriptKind.JS;
  return ts.ScriptKind.TS;
}

function getPropertyNameText(name: ts.PropertyName | undefined, sf: ts.SourceFile): string | undefined {
  if (!name) return undefined;
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name) || ts.isPrivateIdentifier(name)) {
    return name.text;
  }
  return name.getText(sf);
}

function languageToExt(language?: string): string {
  switch ((language ?? 'typescript').toLowerCase()) {
    case 'python':     return 'py';
    case 'javascript': return 'js';
    case 'go':         return 'go';
    case 'rust':       return 'rs';
    case 'java':       return 'java';
    default:           return 'ts';
  }
}

export function resolveCodeFile(
  yamlPath: string,
  contract: IntentContract | {
    module: string;
    language?: string;
    targetClass?: string;
    targetMethod?: string;
    target_class?: string;
    target_method?: string;
  },
  root: string,
): string {
  const [mod, sub] = contract.module.split('/');
  const ext        = languageToExt(contract.language);
  const dir        = path.dirname(yamlPath);
  const rawTarget  = ('targetClass' in contract ? contract.targetClass : undefined)
    ?? ('target_class' in contract ? contract.target_class : undefined);
  const className  = extractLeafClassName(rawTarget);

  if (className) {
    const cohesiveCandidates = [
      path.resolve(dir, '..', 'src', `${className}.${ext}`),
      ...(mod ? [path.join(root, 'fase0', mod, 'src', `${className}.${ext}`)] : []),
      ...(mod ? [path.join(root, 'src', mod, `${className}.${ext}`)] : []),
      path.join(root, 'src', `${className}.${ext}`),
      path.join(dir, `${className}.${ext}`),
    ];

    for (const candidate of cohesiveCandidates) {
      if (fs.existsSync(candidate)) return candidate;
    }

    // Fallback para arquivos legados por submódulo, caso existam em disco
    const legacyCandidates = [
      ...(sub ? [path.join(dir, `${sub}.${ext}`)] : []),
      ...(mod && sub ? [path.join(root, 'src', mod, `${sub}.${ext}`)] : []),
    ];
    for (const candidate of legacyCandidates) {
      if (fs.existsSync(candidate)) return candidate;
    }

    // Nenhum arquivo existe ainda: aponta para o caminho coeso preferencial
    return cohesiveCandidates[0];
  }

  const legacyCandidates = [
    path.join(dir, `${sub}.${ext}`),
    ...(mod && sub ? [path.join(root, 'src', mod, `${sub}.${ext}`)] : []),
  ];
  for (const candidate of legacyCandidates) {
    if (fs.existsSync(candidate)) return candidate;
  }

  return legacyCandidates[0];
}

export function findClassMethodInAst(
  code: string,
  targetClass: string,
  targetMethod?: string,
  filePath = 'source.ts',
): ClassMethodAstMatch {
  const leafClass = extractLeafClassName(targetClass) ?? targetClass;
  const sf        = ts.createSourceFile(filePath, code, ts.ScriptTarget.Latest, true, getScriptKind(filePath));

  const availableClasses: string[] = [];
  const availableMethods: string[] = [];
  let classFound  = false;
  let methodFound = false;
  let foundLine: number | undefined;

  const inspectClassMembers = (members: ts.NodeArray<ts.ClassElement>) => {
    for (const member of members) {
      if (ts.isConstructorDeclaration(member)) {
        availableMethods.push('constructor');
        if (targetMethod === 'constructor') {
          methodFound = true;
          foundLine = sf.getLineAndCharacterOfPosition(member.getStart(sf)).line + 1;
        }
        continue;
      }

      if (ts.isMethodDeclaration(member)) {
        const mName = getPropertyNameText(member.name, sf);
        if (mName) {
          availableMethods.push(mName);
          if (targetMethod && mName === targetMethod) {
            methodFound = true;
            foundLine = sf.getLineAndCharacterOfPosition(member.getStart(sf)).line + 1;
          }
        }
        continue;
      }

      if (ts.isGetAccessorDeclaration(member)) {
        const mName = getPropertyNameText(member.name, sf);
        if (mName) {
          availableMethods.push(mName);
          if (targetMethod && (mName === targetMethod || targetMethod === `get ${mName}`)) {
            methodFound = true;
            foundLine = sf.getLineAndCharacterOfPosition(member.getStart(sf)).line + 1;
          }
        }
        continue;
      }

      if (ts.isSetAccessorDeclaration(member)) {
        const mName = getPropertyNameText(member.name, sf);
        if (mName) {
          availableMethods.push(mName);
          if (targetMethod && (mName === targetMethod || targetMethod === `set ${mName}`)) {
            methodFound = true;
            foundLine = sf.getLineAndCharacterOfPosition(member.getStart(sf)).line + 1;
          }
        }
        continue;
      }

      if (
        ts.isPropertyDeclaration(member)
        && member.initializer
        && (ts.isArrowFunction(member.initializer) || ts.isFunctionExpression(member.initializer))
      ) {
        const mName = getPropertyNameText(member.name, sf);
        if (mName) {
          availableMethods.push(mName);
          if (targetMethod && mName === targetMethod) {
            methodFound = true;
            foundLine = sf.getLineAndCharacterOfPosition(member.getStart(sf)).line + 1;
          }
        }
      }
    }
  };

  const inspectedClasses = new Set<ts.Node>();
  const registerClass = (classNode: ts.ClassLikeDeclaration, name: string, aliasName?: string) => {
    if (inspectedClasses.has(classNode)) return;
    inspectedClasses.add(classNode);
    if (!availableClasses.includes(name)) availableClasses.push(name);
    if (
      name === leafClass
      || name === targetClass
      || (aliasName !== undefined && (aliasName === leafClass || aliasName === targetClass))
    ) {
      classFound = true;
      inspectClassMembers(classNode.members);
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

  if (!targetMethod) {
    methodFound = classFound;
  }

  return {
    classFound,
    methodFound,
    className: leafClass,
    availableClasses,
    availableMethods,
    line: foundLine,
  };
}

// ── Análise estática baseada em AST TypeScript (I13) ─────────────

function extractConstraintDescriptions(intent: IntentYaml | IntentContract): string[] {
  return intent.constraints.map(c =>
    typeof c === 'string' ? c : (typeof c?.description === 'string' ? c.description : formatConstraint(c))
  );
}

function collectArgumentTokens(arg: ts.Node, tokens: string[]): void {
  if (ts.isIdentifier(arg)) {
    tokens.push(arg.text);
  } else if (ts.isPropertyAccessExpression(arg)) {
    tokens.push(arg.name.text);
  } else if (
    ts.isStringLiteral(arg)
    || ts.isNoSubstitutionTemplateLiteral(arg)
    || ts.isTemplateHead(arg)
    || ts.isTemplateMiddle(arg)
    || ts.isTemplateTail(arg)
  ) {
    tokens.push(arg.text);
  }
  ts.forEachChild(arg, child => collectArgumentTokens(child, tokens));
}

function isErrorOrRejectionReturn(stmt: ts.ReturnStatement): boolean {
  const expr = stmt.expression;
  if (!expr) return false;

  if (expr.kind === ts.SyntaxKind.FalseKeyword || expr.kind === ts.SyntaxKind.NullKeyword) {
    return true;
  }

  if (ts.isNewExpression(expr)) {
    const target = ts.isIdentifier(expr.expression)
      ? expr.expression.text
      : ts.isPropertyAccessExpression(expr.expression)
        ? expr.expression.name.text
        : '';
    if (/error|exception|failure/i.test(target)) return true;
  }

  if (ts.isObjectLiteralExpression(expr)) {
    for (const prop of expr.properties) {
      if (ts.isPropertyAssignment(prop)) {
        const key = ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name) ? prop.name.text.toLowerCase() : '';
        if ((key === 'ok' || key === 'valid' || key === 'success') && prop.initializer.kind === ts.SyntaxKind.FalseKeyword) {
          return true;
        }
        if (key === 'error' || key === 'errors' || key === 'err' || key === 'rejection') {
          return true;
        }
        if (key === 'status' && ts.isNumericLiteral(prop.initializer) && Number(prop.initializer.text) >= 400) {
          return true;
        }
      } else if (ts.isShorthandPropertyAssignment(prop)) {
        const key = prop.name.text.toLowerCase();
        if (key === 'error' || key === 'errors' || key === 'err') return true;
      }
    }
  }

  if (ts.isCallExpression(expr)) {
    const calleeName = ts.isIdentifier(expr.expression)
      ? expr.expression.text
      : ts.isPropertyAccessExpression(expr.expression)
        ? expr.expression.name.text
        : '';
    if (/^(reject|fail|err|badRequest|unauthorized|forbidden)$/i.test(calleeName)) {
      return true;
    }
    // Ex.: return res.status(400).json(...)
    let cur: ts.Expression = expr;
    while (ts.isCallExpression(cur)) {
      if (
        ts.isPropertyAccessExpression(cur.expression)
        && cur.expression.name.text === 'status'
        && cur.arguments.length > 0
        && ts.isNumericLiteral(cur.arguments[0])
        && Number(cur.arguments[0].text) >= 400
      ) {
        return true;
      }
      if (ts.isPropertyAccessExpression(cur.expression)) {
        cur = cur.expression.expression;
      } else {
        break;
      }
    }
  }

  return false;
}

function branchContainsRejection(node: ts.Node): boolean {
  if (ts.isThrowStatement(node)) return true;
  if (ts.isReturnStatement(node)) return isErrorOrRejectionReturn(node);

  // Não atravessa o corpo de funções internas aninhadas
  if (
    ts.isFunctionDeclaration(node)
    || ts.isFunctionExpression(node)
    || ts.isArrowFunction(node)
    || ts.isMethodDeclaration(node)
  ) {
    return false;
  }

  let found = false;
  ts.forEachChild(node, child => {
    if (!found && branchContainsRejection(child)) {
      found = true;
    }
  });
  return found;
}

function isTrivialBooleanCondition(expr: ts.Expression): boolean {
  let cur = expr;
  while (ts.isParenthesizedExpression(cur)) {
    cur = cur.expression;
  }
  return cur.kind === ts.SyntaxKind.TrueKeyword || cur.kind === ts.SyntaxKind.FalseKeyword;
}

function findTargetAstNodes(
  sf: ts.SourceFile,
  targetClass?: string,
  targetMethod?: string,
): ts.Node[] {
  if (!targetClass && !targetMethod) return [];

  const leafClass = extractLeafClassName(targetClass);
  const matchedClasses: ts.ClassLikeDeclaration[] = [];
  const seenClasses = new Set<ts.Node>();

  const maybeAddClass = (classNode: ts.ClassLikeDeclaration, name: string, aliasName?: string) => {
    if (seenClasses.has(classNode)) return;
    if (
      !targetClass
      || name === leafClass
      || name === targetClass
      || (aliasName !== undefined && (aliasName === leafClass || aliasName === targetClass))
    ) {
      seenClasses.add(classNode);
      matchedClasses.push(classNode);
    }
  };

  if (targetClass) {
    const collectClasses = (node: ts.Node) => {
      if (ts.isClassDeclaration(node) && node.name) {
        maybeAddClass(node, node.name.text);
      } else if (
        ts.isVariableDeclaration(node)
        && ts.isIdentifier(node.name)
        && node.initializer
        && ts.isClassExpression(node.initializer)
      ) {
        maybeAddClass(node.initializer, node.initializer.name?.text ?? node.name.text, node.name.text);
      } else if (ts.isClassExpression(node) && node.name) {
        maybeAddClass(node, node.name.text);
      }
      ts.forEachChild(node, collectClasses);
    };
    collectClasses(sf);

    if (matchedClasses.length === 0) return [];
    if (!targetMethod) return matchedClasses;

    const matchedMembers: ts.Node[] = [];
    for (const cls of matchedClasses) {
      for (const member of cls.members) {
        if (ts.isConstructorDeclaration(member)) {
          if (targetMethod === 'constructor') matchedMembers.push(member);
          continue;
        }
        if (ts.isMethodDeclaration(member)) {
          const mName = getPropertyNameText(member.name, sf);
          if (mName === targetMethod) matchedMembers.push(member);
          continue;
        }
        if (ts.isGetAccessorDeclaration(member)) {
          const mName = getPropertyNameText(member.name, sf);
          if (mName && (mName === targetMethod || targetMethod === `get ${mName}`)) {
            matchedMembers.push(member);
          }
          continue;
        }
        if (ts.isSetAccessorDeclaration(member)) {
          const mName = getPropertyNameText(member.name, sf);
          if (mName && (mName === targetMethod || targetMethod === `set ${mName}`)) {
            matchedMembers.push(member);
          }
          continue;
        }
        if (
          ts.isPropertyDeclaration(member)
          && member.initializer
          && (ts.isArrowFunction(member.initializer) || ts.isFunctionExpression(member.initializer))
        ) {
          const mName = getPropertyNameText(member.name, sf);
          if (mName === targetMethod) matchedMembers.push(member);
        }
      }
    }
    return matchedMembers;
  }

  // targetMethod sem targetClass: procura função ou método correspondente
  const matchedStandalone: ts.Node[] = [];
  const collectStandalone = (node: ts.Node) => {
    if (ts.isFunctionDeclaration(node) && node.name?.text === targetMethod) {
      matchedStandalone.push(node);
    } else if (ts.isMethodDeclaration(node) && getPropertyNameText(node.name, sf) === targetMethod) {
      matchedStandalone.push(node);
    } else if (
      ts.isVariableDeclaration(node)
      && ts.isIdentifier(node.name)
      && node.name.text === targetMethod
      && node.initializer
      && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))
    ) {
      matchedStandalone.push(node.initializer);
    }
    ts.forEachChild(node, collectStandalone);
  };
  collectStandalone(sf);
  return matchedStandalone;
}

function analyzeStaticTypeScript(
  code: string,
  constraintTexts: string[],
  filePath = 'source.ts',
  scope?: { targetClass?: string; targetMethod?: string },
): { violations: string[]; critical: boolean } {
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.Latest, true, getScriptKind(filePath));
  const violations = new Set<string>();
  let critical = false;

  // Sinais estruturais reais coletados da AST executável (zero comentários)
  let hasLockout     = false;
  let hasJwt         = false;
  let hasHash        = false;
  let hasValidation  = false;
  let hasTransaction = false;
  let hasSqlBegin    = false;
  let hasSqlCommit   = false;

  const inspectStringLiteralText = (text: string) => {
    if (SELECT_STAR_RE.test(text)) {
      violations.add('SELECT * pode expor dados desnecessários');
    }
    if (/\bBEGIN\b/i.test(text))  hasSqlBegin  = true;
    if (/\bCOMMIT\b/i.test(text)) hasSqlCommit = true;
  };

  const visit = (node: ts.Node) => {
    // 1. Literais de string / template executáveis (nunca comentários)
    if (
      ts.isStringLiteral(node)
      || ts.isNoSubstitutionTemplateLiteral(node)
      || ts.isTemplateHead(node)
      || ts.isTemplateMiddle(node)
      || ts.isTemplateTail(node)
    ) {
      inspectStringLiteralText(node.text);
    }

    // 2. Chamadas de função (CallExpression)
    if (ts.isCallExpression(node)) {
      const expr = node.expression;

      if (ts.isIdentifier(expr)) {
        const fnName = expr.text;

        if (fnName === 'eval' || fnName === 'Function') {
          violations.add('eval() pode causar injeção de código');
          critical = true;
        }
        if (LOCKOUT_RE.test(fnName))     hasLockout     = true;
        if (JWT_FN_RE.test(fnName))      hasJwt         = true;
        if (HASH_FN_RE.test(fnName))     hasHash        = true;
        if (VALIDATE_FN_RE.test(fnName)) hasValidation  = true;
        if (TRANSACTION_RE.test(fnName)) hasTransaction = true;
      } else if (ts.isPropertyAccessExpression(expr)) {
        const methodName = expr.name.text;
        const objName    = ts.isIdentifier(expr.expression) ? expr.expression.text : '';

        // console.(log|info|debug|warn|error)(...)
        if (objName === 'console' && CONSOLE_LOG_METHODS.has(methodName)) {
          const tokens: string[] = [];
          for (const arg of node.arguments) {
            collectArgumentTokens(arg, tokens);
          }
          if (tokens.some(t => SENSITIVE_CREDENTIAL_RE.test(t))) {
            violations.add('Credencial exposta em log');
            critical = true;
          }
          if (tokens.some(t => SENSITIVE_TOKEN_RE.test(t))) {
            violations.add('Token exposto em log');
          }
        }

        // globalThis.eval / window.eval / global.eval
        if (methodName === 'eval' && ['globalThis', 'window', 'global'].includes(objName)) {
          violations.add('eval() pode causar injeção de código');
          critical = true;
        }

        // Math.random()
        if (objName === 'Math' && methodName === 'random') {
          violations.add('Math.random() não é seguro para criptografia');
        }

        // Constraints por chamada de método
        if (LOCKOUT_RE.test(methodName))                                            hasLockout     = true;
        if ((objName.toLowerCase() === 'jwt' && methodName === 'sign') || JWT_FN_RE.test(methodName)) hasJwt = true;
        if (HASH_OBJ_RE.test(objName) || HASH_METHOD_RE.test(methodName))           hasHash        = true;
        if (VALIDATE_FN_RE.test(methodName) && !(objName === 'JSON' && methodName === 'parse')) hasValidation = true;
        if (TRANSACTION_RE.test(methodName))                                        hasTransaction = true;
      }
    }

    // 3. Instanciações (NewExpression) — new Function(...) / new LockoutError(...)
    if (ts.isNewExpression(node)) {
      const targetName = ts.isIdentifier(node.expression)
        ? node.expression.text
        : ts.isPropertyAccessExpression(node.expression)
          ? node.expression.name.text
          : '';
      if (targetName === 'Function') {
        violations.add('eval() pode causar injeção de código');
        critical = true;
      }
      if (/lockout/i.test(targetName)) {
        hasLockout = true;
      }
    }

    // 4. Propriedade expiresIn em objeto literal (configuração de expiração JWT)
    if (ts.isPropertyAssignment(node)) {
      const propName = getPropertyNameText(node.name, sf);
      if (propName === 'expiresIn') hasJwt = true;
    } else if (ts.isShorthandPropertyAssignment(node)) {
      if (node.name.text === 'expiresIn') hasJwt = true;
    }

    // 5. Acesso a propriedades ou identificadores em expressões de lockout/attempts
    if (ts.isPropertyAccessExpression(node) && LOCKOUT_RE.test(node.name.text)) {
      hasLockout = true;
    } else if (
      (ts.isBinaryExpression(node) || ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node))
      && (
        (ts.isBinaryExpression(node) && (
          (ts.isIdentifier(node.left) && LOCKOUT_RE.test(node.left.text))
          || (ts.isIdentifier(node.right) && LOCKOUT_RE.test(node.right.text))
        ))
        || ((ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node))
          && ts.isIdentifier(node.operand) && LOCKOUT_RE.test(node.operand.text))
      )
    ) {
      hasLockout = true;
    }

    // 6. Controle de fluxo real de validação: IfStatement com condição não-trivial + throw/return de erro
    if (ts.isIfStatement(node) && !isTrivialBooleanCondition(node.expression)) {
      if (
        branchContainsRejection(node.thenStatement)
        || (node.elseStatement ? branchContainsRejection(node.elseStatement) : false)
      ) {
        hasValidation = true;
      }
    }

    ts.forEachChild(node, visit);
  };

  const targetNodes = findTargetAstNodes(sf, scope?.targetClass, scope?.targetMethod);
  if (targetNodes.length > 0) {
    for (const targetNode of targetNodes) {
      visit(targetNode);
    }
  } else {
    visit(sf);
  }

  if (hasSqlBegin && hasSqlCommit) {
    hasTransaction = true;
  }

  const constraintRequirements: Array<{ keywords: RegExp; satisfied: boolean; label: string }> = [
    { keywords: /bloquear|lockout|tentativa/i, satisfied: hasLockout,     label: 'mecanismo de lockout' },
    { keywords: /jwt|token.*expir/i,           satisfied: hasJwt,         label: 'geração de JWT' },
    { keywords: /hash|bcrypt|argon/i,          satisfied: hasHash,        label: 'hash de senha' },
    { keywords: /validar|validação/i,          satisfied: hasValidation,  label: 'validação de entrada' },
    { keywords: /transação|transaction/i,      satisfied: hasTransaction, label: 'transação de banco' },
  ];

  for (const req of constraintRequirements) {
    const hasConstraint = constraintTexts.some(c => req.keywords.test(c));
    if (hasConstraint && !req.satisfied) {
      violations.add(`Constraint requer ${req.label}, mas não foi encontrado no código`);
      critical = true;
    }
  }

  return { violations: [...violations], critical };
}

function stripPythonComments(code: string): string {
  return code
    .split('\n')
    .map(line => {
      let inSingle = false;
      let inDouble = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        const prev = i > 0 ? line[i - 1] : '';
        if (ch === "'" && !inDouble && prev !== '\\') inSingle = !inSingle;
        else if (ch === '"' && !inSingle && prev !== '\\') inDouble = !inDouble;
        else if (ch === '#' && !inSingle && !inDouble) return line.slice(0, i);
      }
      return line;
    })
    .join('\n');
}

function analyzeStaticFallback(
  code: string,
  constraintTexts: string[],
  lang: string,
): { violations: string[]; critical: boolean } {
  const cleanCode = lang === 'python'
    ? stripPythonComments(code)
    : code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

  const violations = new Set<string>();
  let critical = false;

  if (/(?:print|logging\.\w+|console\.\w+)\s*\(.*(?:password|senha|secret|passwd)/i.test(cleanCode)) {
    violations.add('Credencial exposta em log');
    critical = true;
  }
  if (/(?:print|logging\.\w+|console\.\w+)\s*\(.*token/i.test(cleanCode)) {
    violations.add('Token exposto em log');
  }
  if (/\beval\s*\(/.test(cleanCode)) {
    violations.add('eval() pode causar injeção de código');
    critical = true;
  }
  if (/['"`][^'"`]*\bSELECT\s+\*[^'"`]*['"`]/i.test(cleanCode)) {
    violations.add('SELECT * pode expor dados desnecessários');
  }

  const checks: Array<{ keywords: RegExp; pattern: RegExp; label: string }> = [
    { keywords: /bloquear|lockout|tentativa/i, pattern: /\b(?:get_attempts|getAttempts|lockout|attempt|failed_login|failedLogin)\b/i, label: 'mecanismo de lockout' },
    { keywords: /jwt|token.*expir/i,           pattern: /\b(?:sign_jwt|jwt\.encode|create_token|expires_in|expiresIn)\b/i,            label: 'geração de JWT' },
    { keywords: /hash|bcrypt|argon/i,          pattern: /\b(?:bcrypt|argon2|hashlib|scrypt|pbkdf2)\b/i,                               label: 'hash de senha' },
    { keywords: /validar|validação/i,          pattern: /\b(?:validate\w*|is_valid\w*|assert\w*)\s*\(|if\b[^\n:]*:\s*(?:\n\s+)?raise\b/i, label: 'validação de entrada' },
    { keywords: /transação|transaction/i,      pattern: /\b(?:transaction|begin_transaction)\b|\bBEGIN\b[\s\S]*\bCOMMIT\b/i,          label: 'transação de banco' },
  ];

  for (const chk of checks) {
    if (constraintTexts.some(c => chk.keywords.test(c)) && !chk.pattern.test(cleanCode)) {
      violations.add(`Constraint requer ${chk.label}, mas não foi encontrado no código`);
      critical = true;
    }
  }

  return { violations: [...violations], critical };
}

export function analyzeStatic(
  code: string,
  intent: IntentYaml | IntentContract,
  filePath?: string,
): {
  violations: string[];
  critical: boolean;
} {
  const constraintTexts = extractConstraintDescriptions(intent);
  const lang = (
    intent.language
    ?? (filePath?.endsWith('.py') ? 'python' : 'typescript')
  ).toLowerCase();

  const targetClass = 'targetClass' in intent
    ? intent.targetClass
    : ('target_class' in intent ? intent.target_class : undefined);
  const targetMethod = 'targetMethod' in intent
    ? intent.targetMethod
    : ('target_method' in intent ? intent.target_method : undefined);

  if (lang === 'typescript' || lang === 'javascript') {
    return analyzeStaticTypeScript(code, constraintTexts, filePath ?? 'source.ts', { targetClass, targetMethod });
  }

  return analyzeStaticFallback(code, constraintTexts, lang);
}

// ── Verificação de testes ────────────────────────────────────────

export function resolveTestFiles(
  yamlPath: string,
  sub: string,
  testSfx: string,
  root: string,
  targetClass?: string,
): string[] {
  const dir = path.dirname(yamlPath);
  const found = new Set<string>();
  const sibling = path.join(dir, `${sub}${testSfx}`);
  if (fs.existsSync(sibling)) found.add(sibling);

  const className = extractLeafClassName(targetClass);
  if (className) {
    for (const candidate of [
      path.join(dir, `${className}${testSfx}`),
      path.resolve(dir, '..', 'src', '__tests__', `${className}${testSfx}`),
      path.resolve(dir, '..', '__tests__', `${className}${testSfx}`),
      path.resolve(dir, '..', 'test', `${className}${testSfx}`),
      path.resolve(dir, '..', 'src', `${className}${testSfx}`),
    ]) {
      if (fs.existsSync(candidate)) found.add(candidate);
    }
  }

  const stop = path.resolve(root);
  let cur = path.resolve(dir);
  while (true) {
    const candidates = [
      path.join(cur, '__tests__', `${sub}${testSfx}`),
      path.join(cur, 'src', '__tests__', `${sub}${testSfx}`),
    ];
    if (className) {
      candidates.push(
        path.join(cur, '__tests__', `${className}${testSfx}`),
        path.join(cur, 'src', '__tests__', `${className}${testSfx}`),
        path.join(cur, 'test', `${className}${testSfx}`),
      );
    }
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) found.add(candidate);
    }
    if (cur === stop) break;
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  return [...found];
}

export function hasAcceptanceIdInTest(testCode: string, id: string): boolean {
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^A-Za-z0-9_-])${escaped}(?=$|[^A-Za-z0-9_-])`).test(testCode);
}

export function checkAcceptanceTests(
  testFiles: string[],
  acceptance: Acceptance[],
  version: ContractVersion = '1.0',
  strictIds = false,
): string[] {
  const formatLabel = (a: Acceptance) =>
    version === '2.0' || strictIds ? `[${a.id}] ${a.then}` : a.then;

  const existing = testFiles.filter(f => fs.existsSync(f));
  if (existing.length === 0) return acceptance.map(formatLabel);

  const testCode = existing.map(f => fs.readFileSync(f, 'utf8')).join('\n');
  const testCodeLower = testCode.toLowerCase();

  return acceptance
    .filter(a => {
      if (hasAcceptanceIdInTest(testCode, a.id)) return false;
      if (version === '2.0' || strictIds) return true;
      const keywords = a.then
        .split(/\s+/)
        .filter(w => w.length > 4)
        .slice(0, 4);
      return !keywords.some(kw => testCodeLower.includes(kw.toLowerCase()));
    })
    .map(formatLabel);
}

// ── Verificação semântica via LlmProvider centralizado (I6) ──────

export async function verifySemantic(
  intent: IntentYaml | IntentContract,
  code: string,
  opts?: { apiKey?: string; provider?: LlmProvider },
): Promise<SemanticVerifyResult> {
  let provider = opts?.provider;
  if (!provider) {
    const apiKey = opts?.apiKey ?? process.env.ANTHROPIC_API_KEY ?? process.env.ANTHROPIC_AUTH_TOKEN ?? '';
    if (!apiKey) {
      return {
        score: 0,
        violations: ['Análise semântica indisponível: ANTHROPIC_API_KEY não configurada.'],
        status: 'unknown',
      };
    }
    provider = new AnthropicProvider(opts?.apiKey ? { apiKey: opts.apiKey } : undefined);
  }

  const targetClass  = 'targetClass' in intent
    ? intent.targetClass
    : ('target_class' in intent ? intent.target_class : undefined);
  const targetMethod = 'targetMethod' in intent
    ? intent.targetMethod
    : ('target_method' in intent ? intent.target_method : undefined);
  const formattedConstraints = intent.constraints.map(c => formatConstraint(c)).join('; ');
  const formattedAcceptance  = intent.acceptance.map(a => formatAcceptance(a)).join('; ');

  const userLines = [
    `INTENÇÃO: ${intent.intent}`,
    ...(targetClass ? [`CLASSE ALVO: ${targetClass}`] : []),
    ...(targetMethod ? [`MÉTODO ALVO: ${targetMethod}`] : []),
    `CONSTRAINTS: ${formattedConstraints}`,
    `ACCEPTANCE: ${formattedAcceptance}`,
    `CÓDIGO (até 16000 chars — arquivos maiores são truncados):\n\`\`\`\n${code.slice(0, 16000)}\n\`\`\``,
  ];

  try {
    const raw = await provider.completeJson({
      system: [
        'Analise o alinhamento entre intenção e código.',
        'Retorne APENAS JSON: { "score": 0-100, "violations": string[], "status": "ok"|"warn"|"drift" }',
      ].join('\n'),
      user: userLines.join('\n'),
      schemaName: 'idd-verify-semantic',
      schema: SEMANTIC_VERIFY_SCHEMA,
      effort: 'medium',
      maxTokens: 1024,
    });

    if (!raw || typeof raw !== 'object') {
      return {
        score: 0,
        violations: ['Análise semântica indisponível: resposta inválida do provedor LLM.'],
        status: 'unknown',
      };
    }

    const parsed = raw as Record<string, unknown>;
    if (typeof parsed.score !== 'number' || Number.isNaN(parsed.score)) {
      return {
        score: 0,
        violations: ['Análise semântica indisponível: score numérico ausente na resposta do provedor LLM.'],
        status: 'unknown',
      };
    }

    const score = Math.max(0, Math.min(100, parsed.score));
    const status: 'ok' | 'warn' | 'drift' =
      parsed.status === 'drift' || parsed.status === 'warn' || parsed.status === 'ok'
        ? parsed.status
        : score < 50 ? 'drift' : score < 80 ? 'warn' : 'ok';
    const violations = Array.isArray(parsed.violations)
      ? parsed.violations.map(v => String(v))
      : [];

    return { score, violations, status };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'erro desconhecido';
    return {
      score: 0,
      violations: [`Análise semântica indisponível: ${msg}.`],
      status: 'unknown',
      error: msg,
    };
  }
}

// ── Comando principal ────────────────────────────────────────────

export async function cmdVerify(args: string[]): Promise<void> {
  if (args.includes('--project')) return cmdVerifyProject(args);

  const cfg            = loadConfig();
  const failOnCritical = args.includes('--fail-on=critical') || cfg.fail_on === 'critical';
  const strictTests    = args.includes('--strict-tests');
  const threshold      = Number(args.find(a => a.startsWith('--threshold='))?.split('=')[1] ?? cfg.drift_threshold);
  const semantic       = args.includes('--semantic');
  const semanticRequired = args.includes('--semantic-required');
  const target         = args.find(a => !a.startsWith('--'));

  header('verify');

  const root   = findProjectRoot() ?? process.cwd();
  loadDotEnv(root);
  const store  = new Store(root);
  store.open();

  const apiKey = process.env.ANTHROPIC_API_KEY ?? process.env.ANTHROPIC_AUTH_TOKEN ?? '';

  // Coletar arquivos .intent.yaml
  const yamlFiles = collectYamlFiles(root, target);

  if (yamlFiles.length === 0) {
    warn('Nenhum .intent.yaml encontrado.');
    store.close();
    return;
  }

  info(`Verificando ${yamlFiles.length} intenção(ões)...\n`);

  const results: VerifyResult[] = [];

  for (const yamlPath of yamlFiles) {
    const intentRaw = fs.readFileSync(yamlPath, 'utf8');
    const rawDoc    = yaml.load(intentRaw);
    const parsed    = parseContract(rawDoc);
    const contractVersion: ContractVersion = parsed.ok ? parsed.contract.version : '1.0';
    const acceptanceStruct: Acceptance[] = parsed.ok
      ? parsed.contract.acceptance
      : Array.isArray((rawDoc as any)?.acceptance)
        ? (rawDoc as any).acceptance.map((t: unknown, idx: number) => ({
            id: typeof t === 'object' && t && typeof (t as any).id === 'string' ? (t as any).id : `A-${String(idx + 1).padStart(2, '0')}`,
            given: typeof t === 'object' && t && typeof (t as any).given === 'string' ? (t as any).given : '',
            when: typeof t === 'object' && t && typeof (t as any).when === 'string' ? (t as any).when : '',
            then: typeof t === 'string' ? t : typeof t === 'object' && t && typeof (t as any).then === 'string' ? (t as any).then : String(t ?? ''),
          }))
        : [];
    const constraintStrings: string[] = parsed.ok
      ? parsed.contract.constraints.map(c => c.description)
      : Array.isArray((rawDoc as any)?.constraints)
        ? (rawDoc as any).constraints.map((c: unknown) => typeof c === 'string' ? c : String((c as any)?.description ?? ''))
        : [];
    const targetClass  = parsed.ok ? parsed.contract.targetClass  : (rawDoc as any)?.target_class;
    const targetMethod = parsed.ok ? parsed.contract.targetMethod : (rawDoc as any)?.target_method;
    const intent: IntentYaml = {
      intent: parsed.ok ? parsed.contract.intent : String((rawDoc as any)?.intent ?? ''),
      module: parsed.ok ? parsed.contract.module : String((rawDoc as any)?.module ?? ''),
      constraints: constraintStrings,
      acceptance: acceptanceStruct.map(a => a.then),
      depends_on: parsed.ok ? parsed.contract.dependsOn : (rawDoc as any)?.depends_on,
      language: parsed.ok ? parsed.contract.language : (rawDoc as any)?.language,
      target_class: targetClass,
      target_method: targetMethod,
    };

    const [mod, sub] = intent.module.split('/');
    const testSfx    = intent.language === 'python' ? '_test.py' : '.test.ts';
    const codeFile   = resolveCodeFile(
      yamlPath,
      parsed.ok ? parsed.contract : { module: intent.module, language: intent.language, targetClass, targetMethod },
      root,
    );
    const testFiles  = resolveTestFiles(yamlPath, sub, testSfx, root, targetClass);

    if (!fs.existsSync(codeFile)) {
      warn(`${intent.module} — código não gerado ainda (execute "idd generate ${intent.module}")`);
      results.push({
        module: intent.module, status: 'warn', score: 0,
        violations: ['Código ainda não gerado'],
        missingTests: acceptanceStruct.map(a => contractVersion === '2.0' || strictTests ? `[${a.id}] ${a.then}` : a.then),
        filePath: codeFile,
      });
      continue;
    }

    const code = fs.readFileSync(codeFile, 'utf8');

    // Análise estática via AST TypeScript
    let { violations: staticViol, critical: staticCritical } = analyzeStatic(
      code,
      parsed.ok ? parsed.contract : intent,
      codeFile,
    );

    // Verificação AST determinística de existência da classe e método alvo em arquivos TS/JS coesos
    const resolvedLang = (intent.language ?? 'typescript').toLowerCase();
    if (targetClass && (resolvedLang === 'typescript' || resolvedLang === 'javascript')) {
      const astMatch = findClassMethodInAst(code, targetClass, targetMethod, codeFile);
      if (!astMatch.classFound) {
        staticViol.push(`Classe alvo '${targetClass}' não encontrada em ${path.basename(codeFile)}`);
        staticCritical = true;
      } else if (targetMethod && !astMatch.methodFound) {
        staticViol.push(`Método alvo '${targetClass}.${targetMethod}' não encontrado em ${path.basename(codeFile)}`);
        staticCritical = true;
      }
    }

    // Cerca de Mutação AST (INV-ENCAP-01 e INV-UI-04)
    const allowedFields: string[] = parsed.ok
      ? parsed.contract.behavioralContract.stateMutation.allowedFields
      : (rawDoc as any)?.behavioral_contract?.state_mutation?.allowed_fields || (rawDoc as any)?.state_mutation?.allowed_fields || [];

    const readOnlyFields: string[] = parsed.ok
      ? parsed.contract.behavioralContract.stateMutation.readOnlyFields
      : (rawDoc as any)?.behavioral_contract?.state_mutation?.read_only_fields || (rawDoc as any)?.state_mutation?.read_only_fields || [];

    const leafClass = extractLeafClassName(targetClass);
    for (const v of verificarCercaMutacao(code, codeFile, { targetClass: leafClass, targetMethod, allowedFields, readOnlyFields })) {
      staticViol.push(v.mensagem);
      staticCritical = true;
      if (process.env.GITHUB_ACTIONS) {
        console.error(`::error file=${codeFile},line=${v.mutacao.line},col=${v.mutacao.column}::${v.mensagem}`);
      }
    }

    // Bijeção determinística .intent.yaml ↔ TSDoc (INV-AUTH-01)
    if (parsed.ok && targetClass && targetMethod && (resolvedLang === 'typescript' || resolvedLang === 'javascript')) {
      for (const v of verificarSincroniaTsdoc(code, codeFile, parsed.contract)) {
        staticViol.push(v.mensagem);
        staticCritical = true;
        if (process.env.GITHUB_ACTIONS) {
          console.error(`::error file=${codeFile},line=${v.line},col=${v.column}::${v.mensagem}`);
        }
      }
    }

    // Dicionário Ubíquo (warn, nunca drift): linguagem fora do dicionário é ambiguidade latente
    let termViol: string[] = [];
    try {
      termViol = checkIntentAgainstDictionary(root, rawDoc).map(w => `Dicionário: ${w.message}`);
    } catch { /* dicionário inválido é reportado por idd dictionary check */ }

    // Verificação de testes (em contratos v2 ou --strict-tests, exige referência formal ao ID do critério)
    const missingTests = checkAcceptanceTests(testFiles, acceptanceStruct, contractVersion, strictTests);
    const criticalTests = (contractVersion === '2.0' || strictTests) && missingTests.length > 0;
    const critical = staticCritical || criticalTests;

    // Análise semântica (opcional, mais lenta)
    let semanticScore  = 100;
    let semanticViol:  string[] = [];
    let semanticStatus: 'ok' | 'warn' | 'drift' | 'unknown' = 'ok';

    if (semantic) {
      const spin = spinner(`${intent.module} — análise semântica...`);
      ({ score: semanticScore, violations: semanticViol, status: semanticStatus } = await verifySemantic(
        parsed.ok ? parsed.contract : intent,
        code,
        { apiKey },
      ));
      spin.stop(semanticStatus !== 'unknown' && semanticScore >= 80);
    }

    const allViolations = [...staticViol, ...termViol, ...semanticViol];
    const score = semantic
      ? Math.min(semanticScore, critical ? 30 : staticViol.length > 0 ? 70 : 100)
      : critical ? 30 : staticViol.length > 0 ? 70 : 100;

    const status: 'ok' | 'warn' | 'drift' | 'unknown' =
      semantic && semanticStatus === 'unknown' ? 'unknown' :
      critical || (semantic && semanticScore < threshold / 2) ? 'drift' :
      allViolations.length > 0 || missingTests.length > 0 || (semantic && semanticScore < threshold) ? 'warn' : 'ok';

    results.push({
      module: intent.module, status, score,
      violations: allViolations, missingTests, filePath: codeFile,
    });

    // Atualiza store e grava score histórico
    const stored = store.getIntent(mod, sub);
    if (stored) {
      store.setStatus(stored.id, status);
      if (status === 'drift') store.recordDrift(stored.id, 'static');
      const source = semantic ? 'semantic' : 'static';
      store.recordAlignmentScore(stored.id, score, source);
    }
  }

  // Exibir resultados
  const tableRows = results.map(r => [
    r.module,
    statusBadge(r.status),
    `${r.score}%`,
    r.violations.length > 0 ? `${r.violations.length} problema(s)` : '—',
    r.missingTests.length  > 0 ? `${r.missingTests.length} teste(s)` : '—',
  ]);

  table(
    ['módulo', 'status', 'score', 'violações', 'testes faltando'],
    tableRows,
  );

  // Detalhes de drift e avisos
  const withIssues = results.filter(r => r.status !== 'ok');
  if (withIssues.length > 0) {
    console.log('');
    for (const r of withIssues) {
      console.log(`  ${BOLD}${r.module}${RESET}`);
      for (const v of r.violations) {
        const isCrit = CRITICAL_VIOLATION_MESSAGES.has(v)
          || v.startsWith('[INV-')
          || v.startsWith('Constraint requer')
          || v.startsWith('Classe alvo')
          || v.startsWith('Método alvo');
        console.log(`    ${isCrit ? `${RED}✗` : `${YELLOW}⚠`}  ${v}${RESET}`);
      }
      for (const t of r.missingTests) {
        const icon = r.status === 'drift' && t.startsWith('[') ? `${RED}✗` : `${YELLOW}⚠`;
        console.log(`    ${icon}  Teste faltando: "${t}"${RESET}`);
      }
    }
  }

  // Sumário
  const ok       = results.filter(r => r.status === 'ok').length;
  const drifts   = results.filter(r => r.status === 'drift').length;
  const warns    = results.filter(r => r.status === 'warn').length;
  const unknowns = results.filter(r => r.status === 'unknown').length;

  console.log('');
  row('alinhadas',   `${GREEN}${ok}${RESET}`);
  if (warns)    row('avisos',        `${YELLOW}${warns}${RESET}`);
  if (drifts)   row('drift',         `${RED}${drifts}${RESET}`);
  if (unknowns) row('inconclusivos', `${YELLOW}${unknowns}${RESET}`);

  store.close();

  const hasCritical = results.some(r => r.status === 'drift');
  const hasUnknown  = results.some(r => r.status === 'unknown');
  footer(hasUnknown
    ? 'Análise semântica inconclusiva — nenhuma conclusão de alinhamento foi emitida.'
    : hasCritical
    ? 'Corrija os drifts críticos antes de fazer commit.'
    : warns > 0
    ? 'Revise os avisos — podem virar drift em breve.'
    : 'Todas as intenções estão alinhadas. ✓'
  );

  if ((failOnCritical && hasCritical) || (semanticRequired && hasUnknown)) process.exit(1);
}

// ── idd verify --project ── governança de contextos (Camada 1) ──────

const SOURCE_EXT = new Set(['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs']);
const RESOLVE_EXT = ['.ts', '.tsx', '.mts', '.js', '.jsx', '.mjs', '.cjs'];

export function findProjectFile(startDir = process.cwd()): string | null {
  let dir = startDir;
  while (true) {
    const candidate = path.join(dir, 'project.intent.yaml');
    if (fs.existsSync(candidate)) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

export function verifyProjectImports(root: string, project: ProjectIntent): { files: number; violations: ImportViolation[] } {
  const violations: ImportViolation[] = [];
  let files = 0;
  const resolveRelative = (fromFile: string, spec: string): string | undefined => {
    const base = path.posix.join(path.posix.dirname(fromFile), spec);
    const abs = path.join(root, base);
    const candidates = [abs, ...RESOLVE_EXT.map(e => abs + e), ...RESOLVE_EXT.map(e => path.join(abs, 'index' + e))];
    // NodeNext idiom: ./x.js may point to ./x.ts on disk.
    if (/\.[cm]?js$/.test(abs)) candidates.push(abs.replace(/\.[cm]?js$/, '.ts'), abs.replace(/\.js$/, '.tsx'));
    const hit = candidates.find(c => fs.existsSync(c) && fs.statSync(c).isFile());
    return hit ? normalizeRel(path.relative(root, hit)) : normalizeRel(base);
  };
  for (const ctx of project.boundedContexts) {
    for (const rel of ctx.paths) {
      const dir = path.join(root, rel);
      if (!fs.existsSync(dir)) continue;
      for (const file of walkSources(dir)) {
        files++;
        const relFile = normalizeRel(path.relative(root, file));
        violations.push(...checkFileImports(project, relFile, fs.readFileSync(file, 'utf8'), resolveRelative));
      }
    }
  }
  return { files, violations };
}

function walkSources(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'out') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkSources(full));
    else if (SOURCE_EXT.has(path.extname(entry.name))) out.push(full);
  }
  return out;
}

async function cmdVerifyProject(args: string[]): Promise<void> {
  header('verify --project');
  const explicit = args.find(a => !a.startsWith('--'));
  const projectFile = explicit ? path.resolve(explicit) : findProjectFile();
  if (!projectFile || !fs.existsSync(projectFile)) {
    error('project.intent.yaml não encontrado. Crie-o na raiz do repositório com bounded_contexts[].path e allowed_dependencies.');
    process.exit(1);
  }
  const root = path.dirname(projectFile);

  let rawDoc: unknown;
  try {
    rawDoc = yaml.load(fs.readFileSync(projectFile, 'utf8'));
  } catch (e) {
    error(`YAML inválido em ${projectFile}: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  }
  const parsed = parseProject(rawDoc);
  if (!parsed.ok) {
    error(`project.intent.yaml inválido (${parsed.issues.length} problema(s)):`);
    for (const issue of parsed.issues) console.log(`    ${RED}✗${RESET}  ${BOLD}${issue.field}${RESET}: ${issue.message}`);
    footer('Corrija o project.intent.yaml antes de verificar as importações.');
    process.exit(1);
  }
  const project = parsed.project;
  info(`Fase: ${project.lifecycle.phase} — ${project.boundedContexts.length} contexto(s) declarado(s)\n`);

  const { files, violations } = verifyProjectImports(root, project);

  table(
    ['contexto', 'paths', 'allowed_dependencies', 'violações'],
    project.boundedContexts.map(ctx => [
      ctx.name,
      ctx.paths.join(', ') || `${GRAY}—${RESET}`,
      ctx.allowedDependencies.join(', ') || `${GRAY}—${RESET}`,
      String(violations.filter(v => v.fromContext === ctx.name).length),
    ]),
  );

  if (violations.length > 0) {
    console.log('');
    for (const v of violations) {
      console.log(`  ${RED}✗${RESET}  ${v.file}:${v.line}  ${BOLD}${v.fromContext}${RESET} → ${BOLD}${v.toContext}${RESET}  (${GRAY}${v.specifier}${RESET})`);
    }
  }

  console.log('');
  row('arquivos analisados', String(files));
  row('importações ilegais', violations.length ? `${RED}${violations.length}${RESET}` : `${GREEN}0${RESET}`);
  footer(violations.length
    ? 'Importações ilegais entre contextos bloqueiam o merge. Declare a dependência em allowed_dependencies ou remova o acoplamento.'
    : 'Todos os contextos respeitam as dependências declaradas. ✓');
  if (violations.length > 0) process.exit(1);
}

// ── Helpers ──────────────────────────────────────────────────────

function collectYamlFiles(root: string, target?: string): string[] {
  if (target) {
    const directCandidates = [path.resolve(process.cwd(), target), path.resolve(root, target)];
    for (const c of directCandidates) {
      if (fs.existsSync(c)) {
        const stat = fs.statSync(c);
        if (stat.isFile() && c.endsWith('.intent.yaml')) return [c];
        if (stat.isDirectory()) return findRecursive(c, '.intent.yaml');
      }
    }
    const [mod, sub] = target.split('/');
    if (mod && sub) {
      const candidates = [
        path.join(root, 'src', mod, `${sub}.intent.yaml`),
        path.join(root, mod, `${sub}.intent.yaml`),
        path.join(process.cwd(), `${sub}.intent.yaml`),
      ];
      return candidates.filter(p => fs.existsSync(p));
    }
    return [];
  }
  return findRecursive(process.cwd(), '.intent.yaml');
}

const IGNORED_VERIFY_DIRS = new Set(['node_modules', 'dist', 'out', '.vscode-test']);

function findRecursive(dir: string, ext: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || IGNORED_VERIFY_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...findRecursive(full, ext));
    else if (entry.name.endsWith(ext) && entry.name !== 'project.intent.yaml') results.push(full);
  }
  return results;
}
