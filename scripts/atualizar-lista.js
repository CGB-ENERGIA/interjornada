// Envia a aba ATIVOS da planilha para o app publicado.
// Uso: npm run atualizar-lista            (usa C:\1 totvs\ATIVOS.xlsx)
//      npm run atualizar-lista -- "outro\caminho.xlsx"
// APP_URL e ADMIN_SENHA ficam no arquivo .env (não vai para o Git).
const fs = require('fs');
const { lerAtivos } = require('../xlsx.js');

(async () => {
  const { APP_URL, ADMIN_SENHA } = process.env;
  if (!APP_URL || !ADMIN_SENHA) throw new Error('Preencha APP_URL e ADMIN_SENHA no arquivo .env.');
  const destino = new URL('/api/lista', APP_URL);
  if (destino.protocol !== 'https:' && destino.hostname !== 'localhost') throw new Error('APP_URL precisa começar com https://');
  const b = fs.readFileSync(process.argv[2] || 'C:\\1 totvs\\ATIVOS.xlsx');
  const lista = await lerAtivos(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  const r = await fetch(destino, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ senha: ADMIN_SENHA, lista }) });
  const dados = await r.json();
  if (!r.ok) throw new Error(dados.erro);
  console.log(`Lista atualizada: ${dados.total} colaboradores (${lista.length} linhas na planilha).`);
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
