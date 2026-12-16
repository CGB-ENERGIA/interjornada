const $ = (id) => document.getElementById(id);

function ler() {
  return $('lista').value.split('\n').map((linha) => {
    const [chapa, ...resto] = linha.split(/\t|;|,/);
    return { chapa: chapa.trim(), nome: resto.join(' ').trim() };
  }).filter((c) => /\d/.test(c.chapa) && c.nome)
    .filter((c, i, todos) => todos.findIndex((o) => o.chapa === c.chapa) === i);
}

$('lista').oninput = () => {
  const n = ler().length;
  $('contagem').textContent = n ? `${n} colaborador(es) reconhecido(s).` : 'Nenhuma linha válida.';
  $('enviar').disabled = !n;
};

$('arquivo').onchange = async () => {
  const arquivo = $('arquivo').files[0];
  if (!arquivo) return;
  $('aviso').textContent = 'Lendo a planilha…';
  try {
    const lista = await lerAtivos(await arquivo.arrayBuffer());
    $('lista').value = lista.map((c) => `${c.chapa}\t${c.nome}`).join('\n');
    $('aviso').textContent = '';
  } catch (e) {
    $('lista').value = '';
    $('aviso').textContent = e.message;
  }
  $('lista').oninput();
};

$('form').onsubmit = async (e) => {
  e.preventDefault();
  const lista = ler();
  if (!confirm(`Substituir a lista atual por ${lista.length} colaborador(es)?`)) return;
  $('enviar').disabled = true;
  $('aviso').textContent = 'Enviando…';
  try {
    const r = await fetch('api/lista', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ senha: $('senha').value, lista }) });
    const dados = await r.json();
    $('aviso').textContent = r.ok ? `Lista atualizada: ${dados.total} colaborador(es).` : dados.erro;
  } catch {
    $('aviso').textContent = 'Sem conexão com o servidor. Tente de novo.';
  }
  $('enviar').disabled = false;
};
