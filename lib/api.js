'use strict';
/* Rotas da API. Só a lista de colaboradores fica no servidor; os registros ficam no aparelho. */
const crypto = require('crypto');

const normalizar = (c) => String(c ?? '').trim().toUpperCase().replace(/^0+(?=.)/, '');
// JOÃO, João e joao viram JOAO
const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().replace(/\s+/g, ' ').trim();
const LIMITE = 5;
const hash = (t) => crypto.createHash('sha256').update(String(t)).digest();

function responder(res, status, dados) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(dados));
}

async function corpo(req) {
  if (req.body) return typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  let texto = '';
  for await (const parte of req) {
    texto += parte;
    if (texto.length > 2e6) throw new Error('corpo grande demais');
  }
  return JSON.parse(texto);
}

module.exports = (banco, senhaAdmin) => async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    // chapa exata ou nome; devolve no máximo LIMITE, a lista completa nunca sai do servidor
    if (req.method === 'GET' && url.pathname === '/api/colaborador') {
      const q = String(url.searchParams.get('q') ?? '').slice(0, 80).trim();
      if (/^\d+$/.test(q)) {
        const chapa = normalizar(q);
        const nome = await banco.buscar(chapa);
        return responder(res, 200, { itens: nome ? [{ chapa, nome }] : [] });
      }
      const partes = semAcento(q).split(' ').filter(Boolean);
      if (partes.join('').length < 3) return responder(res, 200, { itens: [] });
      const achados = await banco.pesquisar(partes, LIMITE + 1);
      return responder(res, 200, { itens: achados.slice(0, LIMITE), mais: achados.length > LIMITE });
    }
    if (req.method === 'POST' && url.pathname === '/api/lista') {
      const { senha, lista } = await corpo(req);
      const certa = senhaAdmin();
      if (!certa || certa.length < 8) return responder(res, 503, { erro: 'ADMIN_SENHA não configurada (mínimo 8 caracteres).' });
      if (!crypto.timingSafeEqual(hash(senha), hash(certa))) {
        await new Promise((ok) => setTimeout(ok, 1500));
        return responder(res, 401, { erro: 'Senha incorreta.' });
      }
      const mapa = new Map();
      for (const item of Array.isArray(lista) ? lista : []) {
        const chapa = normalizar(item?.chapa);
        const nome = String(item?.nome ?? '').trim().slice(0, 80);
        if (chapa && nome) mapa.set(chapa, nome);
      }
      if (!mapa.size) return responder(res, 400, { erro: 'A lista está vazia.' });
      await banco.substituir([...mapa.keys()], [...mapa.values()], [...mapa.values()].map(semAcento));
      return responder(res, 200, { total: mapa.size });
    }
    if (url.pathname === '/api/status') {
      await banco.buscar('0');
      return responder(res, 200, { ok: true, banco: true });
    }
    return responder(res, 404, { erro: 'Rota inexistente.' });
  } catch (e) {
    console.error(e);
    return responder(res, 500, { erro: 'Falha no servidor. Tente de novo em instantes.' });
  }
};
