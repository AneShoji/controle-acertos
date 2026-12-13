// Regras de negócio e conversão entre o app e as linhas da planilha.
// Mantidas sem dependências para poderem ser testadas com `npm test`.

export const EU_PAGO = 'Eu → Pessoa'
export const PESSOA_PAGOU = 'Pessoa → Eu'
export const DIVISOES = ['Metade', 'Só minha', 'Só da pessoa', 'Valores']
export const FORMAS = ['Pix', 'Dinheiro', 'Cartão', 'Outro']

export const arred = (n) => Math.round((Number(n) || 0) * 100) / 100

/** Converte "1.234,56", "12,5" ou "12.5" em número. */
export function lerValor(txt) {
  if (typeof txt === 'number') return txt
  let s = String(txt || '').trim().replace(/[R$\s]/g, '')
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  const n = parseFloat(s)
  return Number.isFinite(n) ? arred(n) : NaN
}

export const moeda = (n) =>
  (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

/** Divide o valor total entre "minha parte" e "parte da pessoa". */
export function dividir(total, divisao, minhaInformada) {
  total = arred(total)
  switch (divisao) {
    case 'Metade': {
      const minha = arred(total / 2)
      return { minha, parte: arred(total - minha) }
    }
    case 'Só minha':
      return { minha: total, parte: 0 }
    case 'Só da pessoa':
      return { minha: 0, parte: total }
    case 'Valores': {
      const minha = arred(minhaInformada)
      return { minha, parte: arred(total - minha) }
    }
    default:
      throw new Error('Divisão inválida')
  }
}

/** Positivo: a pessoa te deve. Negativo: você deve à pessoa. */
export const efeitoLancamento = (l) => (l.quemPagou === 'Eu' ? arred(l.parte) : -arred(l.minha))
export const efeitoAcerto = (a) => (a.direcao === EU_PAGO ? arred(a.valor) : -arred(a.valor))

export function saldoPorPessoa(pessoas, lancamentos, acertos) {
  const s = Object.fromEntries(pessoas.map((p) => [p, 0]))
  for (const l of lancamentos) s[l.pessoa] = arred((s[l.pessoa] || 0) + efeitoLancamento(l))
  for (const a of acertos) s[a.pessoa] = arred((s[a.pessoa] || 0) + efeitoAcerto(a))
  return s
}

export function situacao(pessoa, saldo) {
  if (saldo > 0) return `${pessoa} te deve`
  if (saldo < 0) return `Você deve a ${pessoa}`
  return 'Tudo acertado'
}

// ---- Datas no formato do Excel (número de dias desde 30/12/1899) ----
const EPOCA = Date.UTC(1899, 11, 30)
export function isoParaSerial(iso) {
  const [a, m, d] = iso.split('-').map(Number)
  return (Date.UTC(a, m - 1, d) - EPOCA) / 86400000
}
export function serialParaIso(v) {
  if (typeof v === 'string') {
    if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10)
    const br = v.match(/^(\d{2})\/(\d{2})\/(\d{4})/)
    if (br) return `${br[3]}-${br[2]}-${br[1]}`
    v = Number(v)
  }
  if (!Number.isFinite(v) || v === 0) return ''
  return new Date(EPOCA + Math.floor(v) * 86400000).toISOString().slice(0, 10)
}
export function agoraSerial() {
  const d = new Date()
  const local = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes())
  return (local - EPOCA) / 86400000
}
export const hojeIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const dataBr = (iso) => (iso ? iso.split('-').reverse().join('/') : '')

// ---- Linhas das tabelas (mesma ordem das colunas da planilha) ----
// tbLancamentos: ID, Data, Descrição, Pessoa, Quem pagou, Valor total, Divisão,
//                Minha parte, Parte da pessoa, Efeito no saldo, Confere, Origem, Observação, Criado em
const F_EFEITO_L = '=IF([@[Quem pagou]]="Eu",[@[Parte da pessoa]],-[@[Minha parte]])'
const F_CONFERE =
  '=IF([@[Valor total]]="","",IF(ROUND([@[Minha parte]]+[@[Parte da pessoa]]-[@[Valor total]],2)=0,"OK","Revisar"))'
// tbAcertos: ID, Data, Pessoa, Direção, Valor, Forma, Observação, Efeito no saldo, Criado em
const F_EFEITO_A = '=IF([@[Direção]]="Eu → Pessoa",[@Valor],-[@Valor])'

export const lancamentoParaLinha = (l) => [
  l.id, isoParaSerial(l.data), l.descricao, l.pessoa, l.quemPagou, l.valor, l.divisao,
  l.minha, l.parte, F_EFEITO_L, F_CONFERE, l.origem || 'Manual', l.obs || '', agoraSerial(),
]

export const linhaParaLancamento = (r) => ({
  id: String(r[0]), data: serialParaIso(r[1]), descricao: String(r[2] ?? ''), pessoa: String(r[3] ?? ''),
  quemPagou: String(r[4] ?? ''), valor: arred(r[5]), divisao: String(r[6] ?? ''),
  minha: arred(r[7]), parte: arred(r[8]), origem: String(r[11] ?? ''), obs: String(r[12] ?? ''),
})

export const acertoParaLinha = (a) => [
  a.id, isoParaSerial(a.data), a.pessoa, a.direcao, a.valor, a.forma, a.obs || '', F_EFEITO_A, agoraSerial(),
]

export const linhaParaAcerto = (r) => ({
  id: String(r[0]), data: serialParaIso(r[1]), pessoa: String(r[2] ?? ''), direcao: String(r[3] ?? ''),
  valor: arred(r[4]), forma: String(r[5] ?? ''), obs: String(r[6] ?? ''),
})

export const linhaVazia = (r) => r.every((c) => c === '' || c === null)
