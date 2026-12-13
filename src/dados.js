// Estado guardado no celular + fila do que ainda não foi enviado à planilha.
import { obterToken } from './auth.js'
import { localizarPlanilha, lerTabela, incluirLinha, excluirLinhaPorId, SemConexao } from './graph.js'
import {
  lancamentoParaLinha, acertoParaLinha, linhaParaLancamento, linhaParaAcerto, linhaVazia,
} from './regras.js'

const CHAVE = 'controle-acertos-v1'
export const T_LANC = 'tbLancamentos'
export const T_ACERTO = 'tbAcertos'
export const T_PESSOAS = 'tbPessoas'

const INICIAL = {
  config: { caminho: 'Controle de Acertos.xlsx' },
  itemId: null,
  pessoas: ['Ariane'],
  lancamentos: [],
  acertos: [],
  pendentes: [], // { tipo: 'incluir'|'excluir', tabela, id, obj? }
  ultimaSync: null,
}

export function carregar() {
  try {
    const s = JSON.parse(localStorage.getItem(CHAVE))
    return s ? { ...INICIAL, ...s, config: { ...INICIAL.config, ...s.config } } : INICIAL
  } catch {
    return INICIAL
  }
}
export const salvar = (s) => localStorage.setItem(CHAVE, JSON.stringify(s))

/** Envia a fila pendente e recarrega tudo da planilha. Devolve o novo estado. */
export async function sincronizar(estado) {
  const token = await obterToken()
  let itemId = estado.itemId
  if (!itemId) itemId = await localizarPlanilha(token, estado.config.caminho)

  const pendentes = [...estado.pendentes]
  let erro = null
  while (pendentes.length) {
    const p = pendentes[0]
    try {
      if (p.tipo === 'incluir') {
        const linha = p.tabela === T_LANC ? lancamentoParaLinha(p.obj) : acertoParaLinha(p.obj)
        await incluirLinha(token, itemId, p.tabela, linha)
      } else {
        await excluirLinhaPorId(token, itemId, p.tabela, p.id)
      }
      pendentes.shift()
    } catch (e) {
      erro = e
      break
    }
  }

  const [rp, rl, ra] = await Promise.all([
    lerTabela(token, itemId, T_PESSOAS),
    lerTabela(token, itemId, T_LANC),
    lerTabela(token, itemId, T_ACERTO),
  ])
  const pessoas = rp.filter((r) => r[0] && r[1] !== 'Não').map((r) => String(r[0]))
  let lancamentos = rl.filter((r) => !linhaVazia(r)).map(linhaParaLancamento)
  let acertos = ra.filter((r) => !linhaVazia(r)).map(linhaParaAcerto)

  // O que ficou na fila continua aparecendo no app até ser enviado.
  for (const p of pendentes) {
    if (p.tipo === 'incluir') {
      if (p.tabela === T_LANC) lancamentos.push(p.obj)
      else acertos.push(p.obj)
    } else {
      lancamentos = lancamentos.filter((l) => l.id !== p.id)
      acertos = acertos.filter((a) => a.id !== p.id)
    }
  }

  const novo = {
    ...estado, itemId, pessoas: pessoas.length ? pessoas : estado.pessoas,
    lancamentos, acertos, pendentes, ultimaSync: new Date().toISOString(),
  }
  return { estado: novo, erro }
}

export { SemConexao }
