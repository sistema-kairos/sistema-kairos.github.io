// Rotinas automáticas, no lugar do pg_cron e do pg_net do Supabase:
//   agenda  – lê cron.job a cada 30 segundos e roda os comandos na hora marcada (horário UTC, como no Supabase)
//   fila    – envia os pedidos HTTP que o banco colocou em net.http_request_queue e grava as respostas
'use strict';

// ---------- expressões de agenda (5 campos: minuto hora dia mês dia-da-semana) ----------
function campo(txt, min, max) {
  const ok = new Set();
  for (const parte of txt.split(',')) {
    const [faixa, passoTxt] = parte.split('/');
    const passo = passoTxt ? Number(passoTxt) : 1;
    let [a, b] = faixa === '*' ? [min, max] : faixa.split('-').map(Number);
    if (b === undefined) b = passoTxt ? max : a;
    if (!Number.isInteger(a) || !Number.isInteger(b) || !Number.isInteger(passo) || passo < 1) throw new Error('agenda inválida: ' + txt);
    for (let i = a; i <= b; i += passo) ok.add(i === 7 && max === 6 ? 0 : i);
  }
  return ok;
}
function agendaBate(expr, d) {
  const p = expr.trim().split(/\s+/);
  if (p.length !== 5) throw new Error('agenda inválida: ' + expr);
  const [mi, h, dia, mes, sem] = p;
  if (!campo(mi, 0, 59).has(d.getUTCMinutes()) || !campo(h, 0, 23).has(d.getUTCHours()) || !campo(mes, 1, 12).has(d.getUTCMonth() + 1)) return false;
  const bDia = campo(dia, 1, 31).has(d.getUTCDate()), bSem = campo(sem, 0, 6).has(d.getUTCDay());
  if (dia !== '*' && sem !== '*') return bDia || bSem;   // regra do cron: qualquer um dos dois
  return bDia && bSem;
}

function iniciarAgenda(pool, log = console.log) {
  let rodando = false;
  async function verificar() {
    if (rodando) return;
    rodando = true;
    try {
      const agora = new Date(); agora.setUTCSeconds(0, 0);
      const jobs = (await pool.query('select jobname, schedule, command from cron.job where active')).rows;
      for (const j of jobs) {
        let bate = false;
        try { bate = agendaBate(j.schedule, agora); } catch (e) { log('agenda', j.jobname, e.message); }
        if (!bate) continue;
        // marca a execução antes de rodar: mesmo com dois servidores, cada horário roda uma vez só
        const r = await pool.query('insert into cron.execucao (jobname, minuto) values ($1, $2) on conflict do nothing returning 1', [j.jobname, agora.toISOString()]);
        if (!r.rowCount) continue;
        try {
          await pool.script(j.command);
          await pool.query('update cron.execucao set ok = true, fim = now() where jobname = $1 and minuto = $2', [j.jobname, agora.toISOString()]);
          log(`rotina ${j.jobname}: ok`);
        } catch (e) {
          await pool.query('update cron.execucao set ok = false, erro = $3, fim = now() where jobname = $1 and minuto = $2', [j.jobname, agora.toISOString(), e.message]).catch(() => {});
          log(`rotina ${j.jobname}: ERRO ${e.message}`);
        }
      }
    } catch (e) { log('agenda: erro', e.message); }
    finally { rodando = false; }
  }
  verificar();
  return setInterval(verificar, 30000);
}

function iniciarFila(pool, log = console.log) {
  let rodando = false;
  async function enviarPendentes() {
    if (rodando) return;
    rodando = true;
    try {
      for (;;) {
        // tira da fila só o que será enviado agora (outro servidor não pega o mesmo pedido)
        const lote = (await pool.query(`delete from net.http_request_queue where id in
          (select id from net.http_request_queue order by id limit 10 for update skip locked) returning *`)).rows;
        if (!lote.length) break;
        await Promise.all(lote.map(async p => {
          const resp = { id: p.id, status_code: null, content: null, error_msg: null, timed_out: false, content_type: null, headers: null };
          try {
            const r = await fetch(p.url, {
              method: p.method, headers: p.headers || {}, redirect: 'follow',
              body: p.method === 'POST' ? JSON.stringify(p.body ?? {}) : undefined,
              signal: AbortSignal.timeout(Math.max(1000, p.timeout_milliseconds || 5000)),
            });
            resp.status_code = r.status;
            resp.content_type = r.headers.get('content-type');
            resp.headers = Object.fromEntries(r.headers);
            resp.content = (await r.text()).slice(0, 1_000_000);
          } catch (e) {
            resp.timed_out = e.name === 'TimeoutError';
            resp.error_msg = e.name === 'TimeoutError' ? 'Timeout' : (e.cause?.message || e.message);
          }
          await pool.query(`insert into net._http_response (id, status_code, content_type, headers, content, timed_out, error_msg)
            values ($1, $2, $3, $4, $5, $6, $7) on conflict (id) do nothing`,
          [resp.id, resp.status_code, resp.content_type, resp.headers, resp.content, resp.timed_out, resp.error_msg]);
          log(`http ${p.method} ${p.url.replace(/\?.*/, '')}: ${resp.status_code ?? resp.error_msg}`);
        }));
      }
    } catch (e) { log('fila http: erro', e.message); }
    finally { rodando = false; }
  }
  enviarPendentes();
  return setInterval(enviarPendentes, 2000);
}

module.exports = { agendaBate, iniciarAgenda, iniciarFila };
