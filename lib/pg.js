'use strict';
/* Neon + criação da tabela na primeira chamada (db/schema.sql). */
const fs = require('fs');
const path = require('path');
let sql = null, pronto = null;

async function conexao() {
  if (!sql) {
    if (!process.env.DATABASE_URL) throw new Error('Variável DATABASE_URL não configurada.');
    sql = require('@neondatabase/serverless').neon(process.env.DATABASE_URL);
  }
  pronto = pronto || sql.query(fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8'));
  try { await pronto; } catch (e) { pronto = null; throw e; }
  return sql;
}

module.exports = {
  async buscar(chapa) {
    const s = await conexao();
    const [linha] = await s.query('select nome from colaboradores where chapa = $1', [chapa]);
    return linha?.nome ?? null;
  },
  // cada parte digitada precisa começar uma palavra do nome
  async pesquisar(partes, limite) {
    const s = await conexao();
    const padroes = partes.map((p) => `% ${p.replace(/[\\%_]/g, '\\$&')}%`);
    return s.query("select chapa, nome from colaboradores where ' ' || busca like all($1::text[]) order by nome limit $2", [padroes, limite]);
  },
  async substituir(chapas, nomes, buscas) {
    const s = await conexao();
    await s.transaction([
      s.query('delete from colaboradores'),
      s.query('insert into colaboradores (chapa, nome, busca) select * from unnest($1::text[], $2::text[], $3::text[])', [chapas, nomes, buscas]),
    ]);
  },
};
