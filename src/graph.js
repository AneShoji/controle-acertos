// Leitura e gravação na planilha do OneDrive pela API da Microsoft (Microsoft Graph).
const GRAPH = 'https://graph.microsoft.com/v1.0'

export class SemConexao extends Error {}

async function chamar(token, caminho, opcoes = {}) {
  let resp
  try {
    resp = await fetch(GRAPH + caminho, {
      ...opcoes,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(opcoes.headers || {}) },
    })
  } catch {
    throw new SemConexao('Sem conexão com a internet.')
  }
  if (!resp.ok) {
    let msg = `Erro ${resp.status}`
    try {
      const j = await resp.json()
      msg = j?.error?.message || msg
    } catch { /* sem corpo */ }
    if (resp.status === 404) msg = 'Planilha ou tabela não encontrada no OneDrive. Confira o caminho em Configurações.'
    throw new Error(msg)
  }
  return resp.status === 204 ? null : resp.json()
}

/** Encontra o arquivo pelo caminho dentro do OneDrive, ex.: "Controle de Acertos.xlsx". */
export async function localizarPlanilha(token, caminho) {
  const limpo = caminho.replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/')
  const item = await chamar(token, `/me/drive/root:/${limpo}`)
  return item.id
}

const tabela = (itemId, nome) => `/me/drive/items/${itemId}/workbook/tables/${nome}`

/** Devolve as linhas da tabela como listas de valores. */
export async function lerTabela(token, itemId, nome) {
  const r = await chamar(token, `${tabela(itemId, nome)}/rows`)
  return (r.value || []).map((row) => row.values[0])
}

export async function incluirLinha(token, itemId, nome, valores) {
  await chamar(token, `${tabela(itemId, nome)}/rows`, {
    method: 'POST',
    body: JSON.stringify({ values: [valores] }),
  })
}

/** Exclui a linha cujo ID (primeira coluna) for igual ao informado. */
export async function excluirLinhaPorId(token, itemId, nome, id) {
  const linhas = await lerTabela(token, itemId, nome)
  const indice = linhas.findIndex((r) => String(r[0]) === String(id))
  if (indice < 0) return // já não existe
  await chamar(token, `${tabela(itemId, nome)}/rows/itemAt(index=${indice})`, { method: 'DELETE' })
}
