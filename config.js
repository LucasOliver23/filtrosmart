// Banco na nuvem: URL + chave ANON (pública, só leitura para o público;
// escrita exige o e-mail do dono (RLS, ver seguranca-acesso.sql).
window.FILTROSMART_SUPABASE = {
  url: "https://myyckyejvtndseqqthzh.supabase.co",
  anonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im15eWNreWVqdnRuZHNlcXF0aHpoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcwMTgxNDEsImV4cCI6MjExMjU5NDE0MX0.eyv4rJSAzp6V214JqFbymn8M0Syro13JasN03kga_L0",
  // E-mail do dono (o mesmo do login atual e do SQL). Vazio = transicao:
  // login e-mail/senha atual continua funcionando, Google so cliente.
  // Preencha JUNTO com o SQL, antes de ligar o cliente Google.
  donoEmail: "tygabr25@gmail.com",
  // true so DEPOIS do SQL de seguranca + Google habilitado no Supabase.
  clienteGoogle: false
};
