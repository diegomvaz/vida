export type Regra = {
  intervalo?: number;
  frequencia?: "semanal" | "mensal";
  dias_semana?: number[];
  dias_mes?: number[];
  unidade?: "dias" | "semanas" | "meses";
};

export type ItemDaLista = { texto: string; feito: boolean };

export type Tarefa = {
  id: string;
  titulo: string;
  area: string;
  pessoas: string[];
  detalhes: string;
  itens: ItemDaLista[];
  proximo_prazo: string | null;
  prioridade: "baixa" | "normal" | "alta";
  repeticao: "nenhuma" | "calendario" | "apos_conclusao";
  regra_repeticao: Regra;
  situacao: "ativa" | "pausada" | "concluida" | "cancelada";
  ultima_vez: string | null;
  arquivos: Arquivo[];
  origem: { titulo: string; rota: string | null } | null;
};

export type Execucao = {
  id: string;
  data: string;
  resultado: "feita" | "pulada";
  observacao: string;
  profissional: string | null;
  profissional_nome: string | null;
};

export type Pessoa = {
  id: string;
  nome: string;
  apelido: string;
  vinculo: string;
  /** Id do arquivo com a foto de perfil. */
  foto: string | null;
  aniversario_dia: number | null;
  aniversario_mes: number | null;
  aniversario_ano: number | null;
  telefone: string;
  email: string;
  como_conheci: string;
  observacoes: string;
  ocultar_no_painel: boolean;
};

export type Local = {
  id: string;
  nome: string;
  categoria: string;
  endereco: string;
  bairro: string;
  cidade: string;
  pais: string;
  telefone: string;
  site: string;
  cardapio: string;
  instagram: string;
  horario: string;
  cozinha: string;
  latitude: string | null;
  longitude: string | null;
  observacoes: string;
};

export type Evento = {
  id: string;
  tipo: string;
  titulo: string;
  detalhe: string;
  data: string;
  hora: string;
  rota: string;
};

export type Refeicao = {
  id: string;
  data_hora: string;
  tipo: string;
  descricao: string;
  calorias: number | null;
  observacao: string;
  favorita: boolean;
};

export type DiaAlimentar = {
  data: string;
  refeicoes: number;
  calorias: number | null;
  sem_calorias: number;
};

export type Peso = { id: string; data: string; peso_kg: string; atualizado_em: string };

export type Serie = { exercicio: string; repeticoes: number | null; carga_kg: string | number | null };

export type Atividade = {
  id: string;
  data: string;
  modalidade: string;
  distancia_km: string | null;
  esforco: number | null;
  observacao: string;
  series: Serie[];
};

export type Profissional = {
  id: string;
  pessoa: string;
  nome: string;
  especialidade: string;
  registro: string;
  local: string | null;
  ativo: boolean;
};

export type Pergunta = { texto: string; respondida: boolean };

export type Consulta = {
  id: string;
  profissional: string;
  profissional_nome: string;
  profissional_pessoa: string;
  especialidade: string;
  data_hora: string;
  local: string | null;
  local_nome: string | null;
  situacao: string;
  motivo: string;
  perguntas: Pergunta[];
  anotacoes: string;
  retorno_previsto: string | null;
};

export type Resultado = {
  marcador: string;
  valor: string;
  unidade: string;
  referencia_min: string | number | null;
  referencia_max: string | number | null;
  referencia_texto: string;
  dentro_da_faixa?: boolean | null;
};

export type Arquivo = {
  id: string;
  papel: string;
  nome: string;
  tipo_mime: string;
  tamanho: number;
  situacao: "local" | "no_drive" | "ausente";
};

export type Sistema = {
  avisos: string[];
  google: {
    configurado: boolean;
    endereco_de_retorno: string;
    situacao: "desconectado" | "conectado" | "revogado";
    email: string;
  };
  arquivos: { no_drive: number; no_app: number; ausentes: number };
  backup: {
    suportado: boolean;
    chave_criada_em: string | null;
    historico: {
      id: string;
      criado_em: string;
      situacao: "pedido" | "concluido" | "falhou";
      tamanho: number | null;
      erro: string;
    }[];
  };
};

export type Exame = {
  id: string;
  nome: string;
  consultas: string[];
  especialidade: string;
  especialidades: string[];
  situacao: string;
  data_agendada: string | null;
  data_realizacao: string | null;
  local_nome: string | null;
  observacao: string;
  resultados: Resultado[];
  anexos: Arquivo[];
};

export type Ponto = {
  exame: string;
  data: string;
  valor: number;
  minimo: number | null;
  maximo: number | null;
  dentro: boolean | null;
};
export type Marcador = { marcador: string; unidade: string; pontos: Ponto[] };

export type Precisao = "dia" | "mes" | "ano";

export type Recordacao = {
  id: string;
  titulo: string;
  tipo: string;
  inicio: string;
  inicio_precisao: Precisao;
  fim: string | null;
  fim_precisao: Precisao;
  locais: string[];
  pessoas: string[];
  relato: string;
  /** Vazia quando não foi classificada. */
  classificacao: "" | "ruim" | "medio" | "bom";
  /** A reação da pessoa, na ordem em que escolheu. */
  emojis: string[];
  /** Id do arquivo escolhido como capa; sem escolha, vale a primeira foto. */
  capa: string | null;
  /** Na galeria: imagem inteira, cortada para preencher o quadro ou num quadro de duas colunas. */
  capa_formato: "inteira" | "cortada" | "larga";
  resumo: string;
  fonte: string;
  detalhes: Record<string, string | string[]>;
  links: string[];
  arquivos: Arquivo[];
  parte_de: string | null;
  parte_de_titulo: string | null;
  ocultar_no_painel: boolean;
};

export type Curso = {
  id: string;
  nome: string;
  tipo: string;
  instituicao: string;
  situacao: string;
  inicio: string | null;
  fim_previsto: string | null;
  fim: string | null;
  meta_semanal_min: number | null;
  link: string;
  detalhes: Record<string, string>;
  observacoes: string;
  progresso: number | null;
  minutos_semana: number;
};

export type Disciplina = {
  id: string;
  nome: string;
  periodo: string;
  professor_nome: string | null;
  faltas: number | null;
  limite_faltas: number | null;
  media_minima: string | null;
  situacao: string;
  nota_final: string | null;
  media_parcial: number | null;
  arquivos: Arquivo[];
};

export type Avaliacao = {
  id: string;
  curso: string;
  curso_nome: string;
  disciplina_nome: string | null;
  tipo: string;
  titulo: string;
  data_hora: string;
  situacao: string;
  nota: string | null;
  nota_maxima: string;
  arquivos: Arquivo[];
};

export type Topico = {
  id: string;
  nome: string;
  ordem: number;
  topico_pai: string | null;
  peso: string | null;
  situacao: string;
  arquivos: Arquivo[];
};

export type Material = {
  id: string;
  titulo: string;
  tipo: string;
  autor: string;
  link: string;
  situacao: string;
  arquivos: Arquivo[];
};

export type Sessao = {
  id: string;
  data_hora: string;
  duracao_min: number;
  curso_nome: string;
  observacao: string;
};

export type Certificado = {
  id: string;
  data_emissao: string;
  validade: string | null;
  codigo: string;
  link: string;
  arquivos: Arquivo[];
};

export type DadosDia = {
  data: string;
  execucoes: {
    id: string;
    titulo: string;
    resultado: "feita" | "pulada";
    observacao: string;
    rota: string;
  }[];
  tarefas: Tarefa[];
  compromissos: Evento[];
  refeicoes: Refeicao[];
  peso: Peso | null;
  atividades: Atividade[];
  sessoes: (Sessao & { curso: string })[];
  recordacoes: Recordacao[];
  neste_dia: Recordacao[];
  aniversarios: DadosHoje["aniversarios"];
};

export type DadosHoje = {
  data: string;
  atrasadas: Tarefa[];
  do_dia: Tarefa[];
  compromissos: Evento[];
  registros: { id: string; titulo: string; detalhe: string; rota: string }[];
  recordacoes: Recordacao[];
  neste_dia: Recordacao[];
  aniversarios: { pessoa: string; nome: string; data: string; idade: number | null }[];
};

export type DadosSessao = { autenticado: boolean; usuario: string | null; demonstracao: boolean; assistente: boolean };
