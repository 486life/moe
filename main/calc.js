// Safe math expression evaluator — tokenizer + recursive descent parser.
// No eval(), Function(), or vm module. Supports: + - * / ^ sqrt() pi

const TOKEN_TYPES = {
  NUMBER: 'NUMBER',
  OP: 'OP',
  LPAREN: 'LPAREN',
  RPAREN: 'RPAREN',
  FUNC: 'FUNC',
  CONST: 'CONST',
};

const FUNCTIONS = { sqrt: Math.sqrt };
const CONSTANTS = { pi: Math.PI };

function tokenize(input) {
  const tokens = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i];

    if (/\s/.test(ch)) { i++; continue; }

    if (/[0-9.]/.test(ch)) {
      let num = '';
      while (i < input.length && /[0-9.]/.test(input[i])) {
        num += input[i++];
      }
      const val = parseFloat(num);
      if (isNaN(val)) return null;
      tokens.push({ type: TOKEN_TYPES.NUMBER, value: val });
      continue;
    }

    if (/[+\-*/^]/.test(ch)) {
      tokens.push({ type: TOKEN_TYPES.OP, value: ch });
      i++;
      continue;
    }

    if (ch === '(') { tokens.push({ type: TOKEN_TYPES.LPAREN }); i++; continue; }
    if (ch === ')') { tokens.push({ type: TOKEN_TYPES.RPAREN }); i++; continue; }

    // Identifiers: functions and constants
    if (/[a-z]/i.test(ch)) {
      let name = '';
      while (i < input.length && /[a-z]/i.test(input[i])) {
        name += input[i++];
      }
      const lower = name.toLowerCase();
      if (FUNCTIONS[lower]) {
        tokens.push({ type: TOKEN_TYPES.FUNC, value: lower });
      } else if (CONSTANTS[lower]) {
        tokens.push({ type: TOKEN_TYPES.CONST, value: CONSTANTS[lower] });
      } else {
        return null;
      }
      continue;
    }

    return null;
  }
  return tokens;
}

function parse(tokens) {
  let pos = 0;

  function peek() { return pos < tokens.length ? tokens[pos] : null; }
  function eat() { return tokens[pos++]; }

  // Handle unary minus: insert a leading 0 before unary - at start or after ( or operator
  function normalizedPeek() {
    const t = peek();
    if (!t) return null;
    if (t.type === TOKEN_TYPES.OP && t.value === '-') {
      const prev = pos > 0 ? tokens[pos - 1] : null;
      if (!prev || prev.type === TOKEN_TYPES.LPAREN || prev.type === TOKEN_TYPES.OP) {
        return { type: TOKEN_TYPES.NUMBER, value: 0 };
      }
    }
    return t;
  }

  function parseExpr() {
    let left = parseTerm();
    if (left === null) return null;
    while (peek() && peek().type === TOKEN_TYPES.OP && (peek().value === '+' || peek().value === '-')) {
      const op = eat().value;
      const right = parseTerm();
      if (right === null) return null;
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm() {
    let left = parsePower();
    if (left === null) return null;
    while (peek() && peek().type === TOKEN_TYPES.OP && (peek().value === '*' || peek().value === '/')) {
      const op = eat().value;
      const right = parsePower();
      if (right === null) return null;
      if (op === '/') {
        if (right === 0) return left === 0 ? NaN : (left > 0 ? Infinity : -Infinity);
        left = left / right;
      } else {
        left = left * right;
      }
    }
    return left;
  }

  function parsePower() {
    let base = parseUnary();
    if (base === null) return null;
    if (peek() && peek().type === TOKEN_TYPES.OP && peek().value === '^') {
      eat();
      const exp = parsePower(); // right-associative
      if (exp === null) return null;
      base = Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary() {
    if (peek() && peek().type === TOKEN_TYPES.OP && peek().value === '-') {
      eat();
      const val = parseAtom();
      if (val === null) return null;
      return -val;
    }
    return parseAtom();
  }

  function parseAtom() {
    const t = peek();
    if (!t) return null;

    if (t.type === TOKEN_TYPES.NUMBER) {
      eat();
      return t.value;
    }

    if (t.type === TOKEN_TYPES.CONST) {
      eat();
      return t.value;
    }

    if (t.type === TOKEN_TYPES.FUNC) {
      const fn = eat().value;
      if (!peek() || peek().type !== TOKEN_TYPES.LPAREN) return null;
      eat(); // (
      const arg = parseExpr();
      if (arg === null) return null;
      if (!peek() || peek().type !== TOKEN_TYPES.RPAREN) return null;
      eat(); // )
      return FUNCTIONS[fn](arg);
    }

    if (t.type === TOKEN_TYPES.LPAREN) {
      eat();
      const val = parseExpr();
      if (val === null) return null;
      if (!peek() || peek().type !== TOKEN_TYPES.RPAREN) return null;
      eat();
      return val;
    }

    return null;
  }

  const result = parseExpr();
  if (result === null || pos !== tokens.length) return null;
  return result;
}

function formatResult(num) {
  if (typeof num !== 'number' || isNaN(num)) return null;
  if (!isFinite(num)) return num > 0 ? 'Infinity' : '-Infinity';

  if (Number.isInteger(num) && Math.abs(num) < 1e15) {
    return num.toString();
  }

  const abs = Math.abs(num);
  if (abs >= 1e15 || (abs < 1e-10 && abs !== 0)) {
    return num.toExponential(6);
  }

  let str = num.toPrecision(10);
  if (str.includes('.')) {
    str = str.replace(/\.?0+$/, '');
  }
  return str;
}

function evaluate(input) {
  if (typeof input !== 'string' || !input.trim()) return { success: false };

  const tokens = tokenize(input);
  if (!tokens || tokens.length === 0) return { success: false };

  // Must contain at least one operator or function
  const hasOperator = tokens.some(t => t.type === TOKEN_TYPES.OP);
  const hasFunc = tokens.some(t => t.type === TOKEN_TYPES.FUNC);
  if (!hasOperator && !hasFunc) return { success: false };

  const result = parse(tokens);
  if (result === null) return { success: false };

  const formatted = formatResult(result);
  if (formatted === null) return { success: false };

  return { success: true, result, display: formatted };
}

module.exports = { evaluate };
