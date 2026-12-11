// Cliente PostgreSQL mínimo, sem dependências (protocolo v3 do Postgres).
// Suporta: senha SCRAM-SHA-256 / MD5 / texto, SSL (sslmode=require), consultas com parâmetros, scripts SQL inteiros,
// e um conjunto pequeno de conexões reaproveitadas (pool). Feito para o Kairos: poucas conexões e consultas simples.
'use strict';
const net = require('node:net');
const tls = require('node:tls');
const crypto = require('node:crypto');

class PgError extends Error {
  constructor(campos) {
    super(campos.M || 'erro no banco');
    this.code = campos.C; this.detail = campos.D; this.hint = campos.H; this.severity = campos.S;
  }
}

function lerUrl(url) {
  const u = new URL(url);
  const ssl = u.searchParams.get('sslmode');
  return {
    host: u.hostname, port: Number(u.port || 5432),
    user: decodeURIComponent(u.username), password: decodeURIComponent(u.password),
    database: decodeURIComponent(u.pathname.slice(1) || 'postgres'),
    ssl: ssl === 'require' || ssl === 'verify-full' ? ssl : (ssl === 'disable' ? false : null),
  };
}

// conversão dos valores que voltam do banco (formato texto)
function converter(oid, txt) {
  if (txt === null) return null;
  switch (oid) {
    case 16: return txt === 't';
    case 20: case 21: case 23: case 26: return Number(txt);
    case 700: case 701: case 1700: return Number(txt);
    case 114: case 3802: return JSON.parse(txt);
    case 17: return Buffer.from(txt.slice(2), 'hex');
    case 1184: case 1114: return txt.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00');
    default: return txt;
  }
}
function paraTexto(v) {
  if (v === null || v === undefined) return null;
  if (Buffer.isBuffer(v)) return '\\x' + v.toString('hex');
  if (typeof v === 'object') return JSON.stringify(v);
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  return String(v);
}

class Conexao {
  constructor(cfg) { this.cfg = cfg; this.buf = Buffer.alloc(0); this.fila = Promise.resolve(); this.viva = false; this.ouvinte = null; }

  async abrir() {
    const { host, port } = this.cfg;
    let sock = await new Promise((ok, erro) => {
      const s = net.connect({ host, port }, () => ok(s));
      s.once('error', erro);
    });
    if (this.cfg.ssl !== false) {
      sock.write(Buffer.from([0, 0, 0, 8, 4, 210, 22, 47]));   // SSLRequest
      const resp = await new Promise((ok, erro) => { sock.once('data', d => ok(d[0])); sock.once('error', erro); });
      if (resp === 0x53) {
        sock = await new Promise((ok, erro) => {
          const t = tls.connect({ socket: sock, servername: net.isIP(host) ? undefined : host,
            rejectUnauthorized: this.cfg.ssl === 'verify-full' }, () => ok(t));
          t.once('error', erro);
        });
      } else if (this.cfg.ssl) throw new Error('o banco não aceita SSL');
    }
    this.sock = sock;
    sock.on('data', d => { this.buf = Buffer.concat([this.buf, d]); this.processar(); });
    sock.on('error', e => this.encerrar(e));
    sock.on('close', () => this.encerrar(new Error('conexão com o banco fechada')));
    const partes = [];
    const par = (k, v) => partes.push(Buffer.from(k + '\0' + v + '\0'));
    par('user', this.cfg.user); par('database', this.cfg.database); par('client_encoding', 'UTF8');
    par('application_name', 'kairos'); par('TimeZone', 'UTC');
    const corpo = Buffer.concat([...partes, Buffer.from([0])]);
    const cab = Buffer.alloc(8); cab.writeInt32BE(corpo.length + 8, 0); cab.writeInt32BE(196608, 4);
    sock.write(Buffer.concat([cab, corpo]));
    await this.esperar((tipo, corpo) => this.autenticar(tipo, corpo));
    this.viva = true;
  }

  encerrar(e) {
    if (!this.viva && !this.atual) return;
    this.viva = false;
    const a = this.atual; this.atual = null;
    if (a) a.erro(e);
  }
  fechar() { this.viva = false; try { this.sock.end(Buffer.from([0x58, 0, 0, 0, 4])); } catch {} }

  enviar(tipo, corpo) {
    const b = Buffer.alloc(5); b[0] = tipo.charCodeAt(0); b.writeInt32BE(corpo.length + 4, 1);
    this.sock.write(Buffer.concat([b, corpo]));
  }

  processar() {
    while (this.buf.length >= 5) {
      const len = this.buf.readInt32BE(1);
      if (this.buf.length < len + 1) return;
      const tipo = String.fromCharCode(this.buf[0]);
      const corpo = this.buf.subarray(5, len + 1);
      this.buf = this.buf.subarray(len + 1);
      if (tipo === 'N' || tipo === 'S' || tipo === 'K' || tipo === 'A') continue; // avisos, parâmetros, notificações
      if (this.atual) this.atual.msg(tipo, corpo);
    }
  }

  // espera mensagens até o banco dizer "pronto" (Z); trata = função chamada a cada mensagem
  esperar(trata) {
    return new Promise((ok, erro) => {
      let falha = null;
      this.atual = {
        erro: e => erro(e),
        msg: (tipo, corpo) => {
          try {
            if (tipo === 'E') { falha = new PgError(campos(corpo)); return; }
            if (tipo === 'Z') { this.atual = null; return falha ? erro(falha) : ok(trata.resultado); }
            trata(tipo, corpo);
          } catch (e) { falha = falha || e; }
        },
      };
    });
  }

  autenticar(tipo, corpo) {
    if (tipo !== 'R') return;
    const cod = corpo.readInt32BE(0);
    const senha = this.cfg.password;
    if (cod === 0) return;
    if (cod === 3) return this.enviar('p', Buffer.from(senha + '\0'));
    if (cod === 5) {
      const md5 = s => crypto.createHash('md5').update(s).digest('hex');
      const r = 'md5' + md5(Buffer.concat([Buffer.from(md5(senha + this.cfg.user)), corpo.subarray(4, 8)]));
      return this.enviar('p', Buffer.from(r + '\0'));
    }
    if (cod === 10) {
      this.nonce = crypto.randomBytes(18).toString('base64');
      this.primeira = 'n=*,r=' + this.nonce;
      const dados = Buffer.from('n,,' + this.primeira);
      const tam = Buffer.alloc(4); tam.writeInt32BE(dados.length);
      return this.enviar('p', Buffer.concat([Buffer.from('SCRAM-SHA-256\0'), tam, dados]));
    }
    if (cod === 11) {
      const srv = corpo.subarray(4).toString();
      const a = Object.fromEntries(srv.split(',').map(p => [p[0], p.slice(2)]));
      if (!a.r.startsWith(this.nonce)) throw new Error('resposta SCRAM inválida');
      const salgada = crypto.pbkdf2Sync(senha.normalize('NFKC'), Buffer.from(a.s, 'base64'), Number(a.i), 32, 'sha256');
      const hmac = (k, d) => crypto.createHmac('sha256', k).update(d).digest();
      const chaveCli = hmac(salgada, 'Client Key');
      const guardada = crypto.createHash('sha256').update(chaveCli).digest();
      const semProva = 'c=biws,r=' + a.r;
      const msgAuth = this.primeira + ',' + srv + ',' + semProva;
      const assin = hmac(guardada, msgAuth);
      const prova = Buffer.from(chaveCli.map((b, i) => b ^ assin[i])).toString('base64');
      return this.enviar('p', Buffer.from(semProva + ',p=' + prova));
    }
    if (cod === 12) return;
    throw new Error('método de senha não suportado: ' + cod);
  }

  // script com vários comandos (sem parâmetros)
  script(sql) {
    return this.enfileirar(() => {
      this.enviar('Q', Buffer.from(sql + '\0'));
      const trata = () => {};
      trata.resultado = true;
      return this.esperar(trata);
    });
  }

  // uma consulta com parâmetros ($1, $2…): devolve { rows, rowCount }
  query(sql, params = []) {
    return this.enfileirar(() => {
      const cstr = s => Buffer.from(s + '\0');
      const i16 = n => { const b = Buffer.alloc(2); b.writeInt16BE(n); return b; };
      const i32 = n => { const b = Buffer.alloc(4); b.writeInt32BE(n); return b; };
      this.enviar('P', Buffer.concat([cstr(''), cstr(sql), i16(0)]));
      const vals = params.map(v => { const t = paraTexto(v); return t === null ? i32(-1) : (() => { const b = Buffer.from(t); return Buffer.concat([i32(b.length), b]); })(); });
      this.enviar('B', Buffer.concat([cstr(''), cstr(''), i16(0), i16(params.length), ...vals, i16(0)]));
      this.enviar('D', Buffer.concat([Buffer.from('P'), cstr('')]));
      this.enviar('E', Buffer.concat([cstr(''), i32(0)]));
      this.enviar('S', Buffer.alloc(0));
      let colunas = [];
      const res = { rows: [], rowCount: 0 };
      const trata = (tipo, corpo) => {
        if (tipo === 'T') {
          const n = corpo.readInt16BE(0); let p = 2; colunas = [];
          for (let i = 0; i < n; i++) {
            const fim = corpo.indexOf(0, p); const nome = corpo.subarray(p, fim).toString(); p = fim + 1;
            const oid = corpo.readInt32BE(p + 6); p += 18;
            colunas.push({ nome, oid });
          }
        } else if (tipo === 'D') {
          const n = corpo.readInt16BE(0); let p = 2; const linha = {};
          for (let i = 0; i < n; i++) {
            const len = corpo.readInt32BE(p); p += 4;
            const txt = len === -1 ? null : corpo.subarray(p, p + len).toString(); if (len > 0) p += len;
            linha[colunas[i].nome] = converter(colunas[i].oid, txt);
          }
          res.rows.push(linha);
        } else if (tipo === 'C') {
          const m = corpo.toString().match(/(\d+)\0?$/); res.rowCount = m ? Number(m[1]) : 0;
        }
      };
      trata.resultado = res;
      return this.esperar(trata);
    });
  }

  enfileirar(fn) {
    const p = this.fila.then(() => { if (!this.viva) throw new Error('conexão com o banco fechada'); return fn(); });
    this.fila = p.catch(() => {});
    return p;
  }
}

function campos(corpo) {
  const c = {}; let p = 0;
  while (p < corpo.length && corpo[p] !== 0) {
    const k = String.fromCharCode(corpo[p]); const fim = corpo.indexOf(0, p + 1);
    c[k] = corpo.subarray(p + 1, fim).toString(); p = fim + 1;
  }
  return c;
}

class Pool {
  constructor(url, max = 8) { this.cfg = lerUrl(url); this.max = max; this.livres = []; this.total = 0; this.espera = []; }
  async pegar() {
    while (this.livres.length) { const c = this.livres.pop(); if (c.viva) return c; this.total--; }
    if (this.total < this.max) {
      this.total++;
      const c = new Conexao(this.cfg);
      try { await c.abrir(); return c; } catch (e) { this.total--; throw e; }
    }
    return new Promise(ok => this.espera.push(ok));
  }
  devolver(c) {
    if (!c.viva) { this.total--; const w = this.espera.shift(); if (w) this.pegar().then(w); return; }
    const w = this.espera.shift();
    if (w) w(c); else this.livres.push(c);
  }
  async query(sql, params) {
    const c = await this.pegar();
    try { return await c.query(sql, params); } finally { this.devolver(c); }
  }
  async script(sql) {
    const c = await this.pegar();
    try { return await c.script(sql); } finally { this.devolver(c); }
  }
  // transação: fn recebe a conexão; desfaz tudo se der erro
  async transacao(fn) {
    const c = await this.pegar();
    try {
      await c.query('begin');
      const r = await fn(c);
      await c.query('commit');
      return r;
    } catch (e) {
      try { await c.query('rollback'); } catch {}
      throw e;
    } finally { this.devolver(c); }
  }
  fechar() { this.livres.forEach(c => c.fechar()); this.livres = []; }
}

module.exports = { Pool, PgError, lerUrl };
