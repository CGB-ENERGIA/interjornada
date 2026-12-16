create table if not exists colaboradores (
  chapa text primary key,
  nome  text not null,
  busca text not null  -- nome sem acento, para a pesquisa
);
