# Publicação — CGB Interjornada

Segue o padrão `Documentacao/PADRAO-PUBLICACAO-VERCEL.md`.

- Repositório público: `CGB-ENERGIA/interjornada` (`igcarvalh0` com Write)
- Vercel: time `cgb1`, Framework **Other**
- Neon em `sa-east-1`, string **pooled**
- Variáveis no Vercel: `DATABASE_URL` e `ADMIN_SENHA` (mínimo 8 caracteres)
- Conferir: `/api/status` responde `{"ok":true,"banco":true}`
- Lista de colaboradores: `/admin.html` (escolher o .xlsx com a aba ATIVOS; substitui a anterior)

No servidor fica só a lista (chapa e nome). Registros e fotos ficam no aparelho, por `DIAS_GUARDA` (60) dias.

Teste local: `node servidor.js` → http://localhost:5180 (sem banco: chapa 1001, senha do admin `teste-local`).

Atualizar a lista pelo PC: crie `.env` a partir de `.env.example` e rode `npm run atualizar-lista`.
