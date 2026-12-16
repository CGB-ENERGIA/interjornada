// Build do Vercel: copia só os arquivos do site para public/
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
const saida = path.join(raiz, 'public');

fs.rmSync(saida, { recursive: true, force: true });
fs.mkdirSync(saida);
for (const item of ['index.html', 'style.css', 'app.js', 'admin.html', 'admin.js', 'xlsx.js', 'sw.js', 'manifest.webmanifest', 'icons']) {
  fs.cpSync(path.join(raiz, item), path.join(saida, item), { recursive: true });
}
console.log('public/ montado');
