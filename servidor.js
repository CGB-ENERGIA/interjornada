// Servidor local só para testes: node servidor.js
// Sem DATABASE_URL, usa uma lista fictícia em memória (senha do admin: teste-local).
const http = require('http');
const fs = require('fs');
const path = require('path');

const memoria = new Map([['1001', ['João de Teste', 'JOAO DE TESTE']], ['1002', ['JOAO EXEMPLO', 'JOAO EXEMPLO']]]);
const comBanco = !!process.env.DATABASE_URL;
const banco = comBanco ? require('./lib/pg') : {
  buscar: async (c) => memoria.get(c)?.[0] ?? null,
  pesquisar: async (partes, limite) => [...memoria].filter(([, [, b]]) => partes.every((p) => ` ${b}`.includes(` ${p}`)))
    .slice(0, limite).map(([chapa, [nome]]) => ({ chapa, nome })),
  substituir: async (chapas, nomes, buscas) => { memoria.clear(); chapas.forEach((c, i) => memoria.set(c, [nomes[i], buscas[i]])); },
};
const api = require('./lib/api')(banco, () => (comBanco ? process.env.ADMIN_SENHA : 'teste-local'));
const site = /^\/(index\.html|admin\.html|style\.css|app\.js|admin\.js|xlsx\.js|sw\.js|manifest\.webmanifest|icons\/[\w-]+\.png)$/;
const tipos = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

http.createServer((req, res) => {
  let url = req.url.split('?')[0];
  if (url.startsWith('/api/')) return api(req, res);
  if (url === '/') url = '/index.html';
  if (!site.test(url)) return res.writeHead(404).end();
  fs.readFile(path.join(__dirname, url), (erro, dados) => {
    if (erro) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': tipos[path.extname(url)] }).end(dados);
  });
}).listen(5180, '127.0.0.1', () => console.log('http://localhost:5180'));
