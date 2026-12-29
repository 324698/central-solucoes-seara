// Configuração do sistema Lojas Alvo
// A chave abaixo é a chave PÚBLICA (anon) do Supabase: só consegue LER lojas_alvo
// e LER/GRAVAR a meta de corte por regional (regras de RLS no banco).
window.CFG = {
  supabaseUrl: "https://fvyvjluuznbuubogllem.supabase.co",
  supabaseKey: "sb_publishable_K56VL1HFn_4jzCNEifw4fw_9dCnd3UG",
  tabela: "lojas_alvo",
  tabelaMeta: "lojas_alvo_meta_regional",
  // true = nunca tenta o Supabase e usa só data.json (usado na prévia, que não pode acessar a internet)
  somenteLocal: false,
  baseRotulo: "Base fixa · referência agosto"
};
if(/[?&]local=1/.test(location.search)) window.CFG.somenteLocal=true;
