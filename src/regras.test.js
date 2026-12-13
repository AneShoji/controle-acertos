// Confere as regras de saldo com os mesmos exemplos da planilha. Rode com: npm test
import assert from 'node:assert/strict'
import {
  dividir, lerValor, saldoPorPessoa, situacao, isoParaSerial, serialParaIso, EU_PAGO, PESSOA_PAGOU,
} from './regras.js'

const L = (quemPagou, valor, divisao, minhaInf) => ({ pessoa: 'Ariane', quemPagou, valor, divisao, ...dividir(valor, divisao, minhaInf) })

const lancs = [
  L('Pessoa', 120, 'Metade'),        // janta: Ariane pagou → você deve 60
  L('Eu', 40, 'Metade'),             // cachorro-quente → ela deve 20
  L('Eu', 35, 'Só da pessoa'),       // farmácia → ela deve 35
  L('Pessoa', 180, 'Valores', 100),  // mercado → você deve 100
]
const acertos = [{ pessoa: 'Ariane', direcao: EU_PAGO, valor: 65 }]

const s = saldoPorPessoa(['Ariane'], lancs, acertos)
assert.equal(s.Ariane, -40)
assert.equal(situacao('Ariane', s.Ariane), 'Você deve a Ariane')

assert.deepEqual(dividir(33.33, 'Metade'), { minha: 16.67, parte: 16.66 })
assert.deepEqual(dividir(50, 'Só minha'), { minha: 50, parte: 0 })
assert.equal(saldoPorPessoa(['Ariane'], [], [{ pessoa: 'Ariane', direcao: PESSOA_PAGOU, valor: 10 }]).Ariane, -10)

assert.equal(lerValor('1.234,56'), 1234.56)
assert.equal(lerValor('12,5'), 12.5)
assert.equal(lerValor('R$ 40'), 40)
assert.ok(Number.isNaN(lerValor('abc')))

assert.equal(isoParaSerial('2026-12-05'), 46361)
assert.equal(serialParaIso(46361), '2026-12-05')
assert.equal(serialParaIso('05/12/2026'), '2026-12-05')

console.log('Regras OK: saldo dos exemplos = Você deve a Ariane R$ 40,00')
