import { useEffect, useMemo, useState, useCallback, useRef } from 'react'
import { contaAtual, entrar, sair, REDIRECT_URI, RenovandoLogin } from './auth.js'
import { carregar, salvar, sincronizar, SemConexao, T_LANC, T_ACERTO } from './dados.js'
import {
  DIVISOES, FORMAS, EU_PAGO, PESSOA_PAGOU, dividir, lerValor, moeda, saldoPorPessoa, situacao,
  efeitoLancamento, efeitoAcerto, hojeIso, dataBr,
} from './regras.js'

// Modo demonstração (?demo na URL): mostra as telas com os exemplos, sem login.
const DEMO = new URLSearchParams(location.search).has('demo')
const ESTADO_DEMO = {
  config: { caminho: 'Controle de Acertos.xlsx' }, itemId: null, pessoas: ['Ariane'], pendentes: [], ultimaSync: null,
  lancamentos: [
    { id: 'ex-1', data: '2026-12-05', descricao: 'Janta', pessoa: 'Ariane', quemPagou: 'Pessoa', valor: 120, divisao: 'Metade', minha: 60, parte: 60 },
    { id: 'ex-2', data: '2026-12-04', descricao: 'Cachorro-quente', pessoa: 'Ariane', quemPagou: 'Eu', valor: 40, divisao: 'Metade', minha: 20, parte: 20 },
    { id: 'ex-3', data: '2026-12-02', descricao: 'Farmácia', pessoa: 'Ariane', quemPagou: 'Eu', valor: 35, divisao: 'Só da pessoa', minha: 0, parte: 35 },
    { id: 'ex-4', data: '2026-12-01', descricao: 'Mercado', pessoa: 'Ariane', quemPagou: 'Pessoa', valor: 180, divisao: 'Valores', minha: 100, parte: 80 },
  ],
  acertos: [{ id: 'ex-5', data: '2026-12-06', pessoa: 'Ariane', direcao: EU_PAGO, valor: 65, forma: 'Pix' }],
}

// Aplica inclusões/exclusões às listas do app.
function aplicar(s, ops) {
  let { lancamentos, acertos } = s
  for (const op of ops) {
    if (op.tipo === 'incluir') {
      if (op.tabela === T_LANC) lancamentos = [...lancamentos, op.obj]
      else acertos = [...acertos, op.obj]
    } else {
      lancamentos = lancamentos.filter((l) => l.id !== op.id)
      acertos = acertos.filter((a) => a.id !== op.id)
    }
  }
  return { ...s, lancamentos, acertos }
}

const novoId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random()).slice(0, 8)

export default function App() {
  const [estado, setEstado] = useState(() => (DEMO ? ESTADO_DEMO : carregar()))
  const [tela, setTela] = useState({ nome: 'inicio' })
  const [status, setStatus] = useState({ tipo: 'ok', msg: '' })
  const logado = DEMO || !!contaAtual()

  useEffect(() => { if (!DEMO) salvar(estado) }, [estado])

  // Uma sincronização por vez; o que for lançado durante uma delas vai na seguinte.
  const atual = useRef(estado)
  const rodando = useRef(false)
  const denovo = useRef(false)
  // O estado oficial fica em `atual` (atualizado na hora); o React só redesenha a tela.
  const definir = (fn) => { atual.current = fn(atual.current); if (!DEMO) salvar(atual.current); setEstado(atual.current) }

  const sync = useCallback(async () => {
    if (DEMO || !contaAtual()) return
    if (rodando.current) { denovo.current = true; return }
    rodando.current = true
    try {
      do {
        denovo.current = false
        setStatus({ tipo: 'sync', msg: 'Sincronizando…' })
        const base = atual.current
        let resultado
        try {
          resultado = await sincronizar(base)
        } catch (e) {
          if (e instanceof SemConexao || !navigator.onLine) setStatus({ tipo: 'offline', msg: 'Sem internet. Mostrando os últimos dados.' })
          else if (e instanceof RenovandoLogin) setStatus({ tipo: 'sync', msg: e.message })
          else setStatus({ tipo: 'erro', msg: e.message })
          break
        }
        const { estado: novo, erro } = resultado
        definir((cur) => {
          const extras = cur.pendentes.filter((p) => !base.pendentes.includes(p))
          if (extras.length) denovo.current = true
          return aplicar({ ...novo, config: cur.config, pendentes: [...novo.pendentes, ...extras] }, extras)
        })
        if (erro instanceof SemConexao) { setStatus({ tipo: 'offline', msg: 'Sem internet. Envio quando a conexão voltar.' }); break }
        if (erro) { setStatus({ tipo: 'erro', msg: erro.message }); break }
        setStatus({ tipo: 'ok', msg: '' })
      } while (denovo.current)
    } finally {
      rodando.current = false
    }
  }, [])

  useEffect(() => {
    if (!logado) return
    sync()
    window.addEventListener('online', sync)
    return () => window.removeEventListener('online', sync)
  }, [logado, sync])

  // Inclui no app na hora e coloca na fila para a planilha.
  function registrar(op) {
    definir((s) => aplicar({ ...s, pendentes: DEMO ? [] : [...s.pendentes, op] }, [op]))
    sync()
  }

  if (!logado) return <Login />

  const voltar = () => setTela({ nome: 'inicio' })
  const props = { estado, registrar, voltar, setTela }

  return (
    <div className="app">
      {tela.nome === 'inicio' && <Inicio {...props} status={status} sync={sync} />}
      {tela.nome === 'despesa' && <NovaDespesa {...props} pessoaInicial={tela.pessoa} />}
      {tela.nome === 'acerto' && <NovoAcerto {...props} pessoaInicial={tela.pessoa} />}
      {tela.nome === 'extrato' && <Extrato {...props} pessoa={tela.pessoa} />}
      {tela.nome === 'config' && <Config {...props} definir={definir} sync={sync} />}
    </div>
  )
}

function Login() {
  return (
    <div className="app login">
      <div className="logo">R$</div>
      <h1>Controle de Acertos</h1>
      <p className="mut">Entre com a sua conta Microsoft pessoal para ligar o app à sua planilha no OneDrive.</p>
      <button className="pri" onClick={entrar}>Entrar com Microsoft</button>
    </div>
  )
}

function Topo({ titulo, voltar, direita }) {
  return (
    <header className="topo">
      {voltar ? <button className="ico" onClick={voltar} aria-label="Voltar">‹</button> : <span className="ico" />}
      <h2>{titulo}</h2>
      {direita || <span className="ico" />}
    </header>
  )
}

function Inicio({ estado, setTela, status, sync }) {
  const saldos = useMemo(
    () => saldoPorPessoa(estado.pessoas, estado.lancamentos, estado.acertos),
    [estado],
  )
  const recentes = useMemo(() => {
    const l = estado.lancamentos.map((x) => ({ ...x, tipo: 'L', efeito: efeitoLancamento(x) }))
    const a = estado.acertos.map((x) => ({ ...x, tipo: 'A', descricao: 'Acerto ' + (x.forma || ''), efeito: efeitoAcerto(x) }))
    return [...l, ...a].sort((x, y) => (y.data || '').localeCompare(x.data || '')).slice(0, 8)
  }, [estado])
  const pessoaUnica = estado.pessoas.length === 1 ? estado.pessoas[0] : undefined

  return (
    <>
      <Topo titulo="Acertos" direita={<button className="ico" onClick={() => setTela({ nome: 'config' })} aria-label="Configurações">⚙</button>} />
      <main>
        {Object.entries(saldos).map(([p, v]) => (
          <button key={p} className={'saldo ' + (v > 0 ? 'pos' : v < 0 ? 'neg' : 'zero')} onClick={() => setTela({ nome: 'extrato', pessoa: p })}>
            <span className="rotulo">{situacao(p, v)}</span>
            <span className="valor">{moeda(Math.abs(v))}</span>
            <span className="link">Ver extrato ›</span>
          </button>
        ))}

        <div className="barra-status">
          {status.tipo === 'sync' && <span>{status.msg}</span>}
          {status.tipo === 'offline' && <span className="aviso">{status.msg}</span>}
          {status.tipo === 'erro' && <span className="erro">{status.msg}</span>}
          {status.tipo === 'ok' && (
            <span className="mut">
              {estado.ultimaSync ? 'Sincronizado ' + new Date(estado.ultimaSync).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : DEMO ? 'Modo demonstração' : ''}
            </span>
          )}
          {estado.pendentes.length > 0 && <span className="aviso"> · {estado.pendentes.length} a enviar</span>}
          {!DEMO && <button className="mini" onClick={sync}>Atualizar</button>}
        </div>

        <h3>Últimos lançamentos</h3>
        <Lista itens={recentes} />
        {recentes.length === 0 && <p className="mut">Nada lançado ainda.</p>}
      </main>
      <footer className="acoes">
        <button onClick={() => setTela({ nome: 'acerto', pessoa: pessoaUnica })}>Registrar acerto</button>
        <button className="pri" onClick={() => setTela({ nome: 'despesa', pessoa: pessoaUnica })}>+ Nova despesa</button>
      </footer>
    </>
  )
}

function Lista({ itens, onExcluir }) {
  return (
    <ul className="lista">
      {itens.map((x) => (
        <li key={x.tipo + x.id}>
          <div>
            <div>{x.descricao}</div>
            <div className="mut">
              {dataBr(x.data)} · {x.tipo === 'L'
                ? `${x.quemPagou === 'Eu' ? 'você pagou' : x.pessoa + ' pagou'} ${moeda(x.valor)} · ${x.divisao.toLowerCase()}`
                : x.direcao === EU_PAGO ? `você pagou a ${x.pessoa}` : `${x.pessoa} pagou a você`}
            </div>
          </div>
          <div className="dir">
            <span className={x.efeito > 0 ? 'pos-t' : x.efeito < 0 ? 'neg-t' : 'mut'}>
              {x.efeito > 0 ? '+' : x.efeito < 0 ? '−' : ''}{moeda(Math.abs(x.efeito))}
            </span>
            {onExcluir && <button className="mini" onClick={() => onExcluir(x)} aria-label="Excluir">Excluir</button>}
          </div>
        </li>
      ))}
    </ul>
  )
}

function Opcoes({ valores, valor, onChange, rotulos }) {
  return (
    <div className="seg">
      {valores.map((v, i) => (
        <button type="button" key={v} className={v === valor ? 'on' : ''} onClick={() => onChange(v)}>
          {rotulos ? rotulos[i] : v}
        </button>
      ))}
    </div>
  )
}

function CampoPessoa({ pessoas, valor, onChange }) {
  if (pessoas.length === 1) return null
  return (
    <label>Pessoa
      <select value={valor} onChange={(e) => onChange(e.target.value)}>
        {pessoas.map((p) => <option key={p}>{p}</option>)}
      </select>
    </label>
  )
}

function NovaDespesa({ estado, registrar, voltar, pessoaInicial }) {
  const [pessoa, setPessoa] = useState(pessoaInicial || estado.pessoas[0])
  const [descricao, setDescricao] = useState('')
  const [valorTxt, setValorTxt] = useState('')
  const [data, setData] = useState(hojeIso())
  const [quemPagou, setQuemPagou] = useState('Eu')
  const [divisao, setDivisao] = useState('Metade')
  const [minhaTxt, setMinhaTxt] = useState('')
  const [obs, setObs] = useState('')
  const [erro, setErro] = useState('')

  const valor = lerValor(valorTxt)
  let partes = null
  if (valor > 0 && (divisao !== 'Valores' || lerValor(minhaTxt) >= 0)) {
    try { partes = dividir(valor, divisao, lerValor(minhaTxt)) } catch { partes = null }
  }
  const efeito = partes ? efeitoLancamento({ quemPagou, ...partes }) : 0

  function salvarDespesa(e) {
    e.preventDefault()
    if (!descricao.trim()) return setErro('Informe a descrição.')
    if (!(valor > 0)) return setErro('Informe um valor maior que zero.')
    if (!partes || partes.minha < 0 || partes.parte < 0) return setErro('Sua parte não pode ser maior que o total.')
    registrar({
      tipo: 'incluir', tabela: T_LANC,
      obj: { id: novoId(), data, descricao: descricao.trim(), pessoa, quemPagou, valor, divisao, ...partes, origem: 'Manual', obs },
    })
    voltar()
  }

  return (
    <>
      <Topo titulo="Nova despesa" voltar={voltar} />
      <form className="form" onSubmit={salvarDespesa} onChange={() => setErro('')}>
        <CampoPessoa pessoas={estado.pessoas} valor={pessoa} onChange={setPessoa} />
        <label>Descrição<input value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Janta, mercado, cinema…" /></label>
        <label>Valor total (R$)<input className="grande" inputMode="decimal" value={valorTxt} onChange={(e) => setValorTxt(e.target.value)} placeholder="0,00" /></label>
        <label>Data<input type="date" value={data} onChange={(e) => setData(e.target.value)} /></label>

        <span className="rot">Quem pagou</span>
        <Opcoes valores={['Eu', 'Pessoa']} rotulos={['Eu', pessoa]} valor={quemPagou} onChange={setQuemPagou} />

        <span className="rot">Como dividir</span>
        <Opcoes valores={DIVISOES} rotulos={['Metade', 'Só minha', `Só ${pessoa === 'Ariane' ? 'dela' : 'da pessoa'}`, 'Valores']} valor={divisao} onChange={setDivisao} />
        {divisao === 'Valores' && (
          <label>Sua parte (R$)<input inputMode="decimal" value={minhaTxt} onChange={(e) => setMinhaTxt(e.target.value)} placeholder="0,00" /></label>
        )}

        <label>Observação (opcional)<input value={obs} onChange={(e) => setObs(e.target.value)} /></label>

        {partes && (
          <div className="resumo">
            <div><span className="mut">Sua parte</span><span>{moeda(partes.minha)}</span></div>
            <div><span className="mut">Parte de {pessoa}</span><span>{moeda(partes.parte)}</span></div>
            <div className="forte">
              <span>{efeito > 0 ? `${pessoa} passa a te dever` : efeito < 0 ? 'Você passa a dever' : 'Não muda o saldo'}</span>
              <span>{moeda(Math.abs(efeito))}</span>
            </div>
          </div>
        )}
        {erro && <p className="erro">{erro}</p>}
        <button className="pri" type="submit">Salvar</button>
      </form>
    </>
  )
}

function NovoAcerto({ estado, registrar, voltar, pessoaInicial }) {
  const [pessoa, setPessoa] = useState(pessoaInicial || estado.pessoas[0])
  const saldo = saldoPorPessoa(estado.pessoas, estado.lancamentos, estado.acertos)[pessoa] || 0
  const [direcao, setDirecao] = useState(saldo > 0 ? PESSOA_PAGOU : EU_PAGO)
  const [valorTxt, setValorTxt] = useState(saldo ? String(Math.abs(saldo)).replace('.', ',') : '')
  const [forma, setForma] = useState('Pix')
  const [data, setData] = useState(hojeIso())
  const [obs, setObs] = useState('')
  const [erro, setErro] = useState('')
  const valor = lerValor(valorTxt)
  const depois = valor > 0 ? saldo + efeitoAcerto({ direcao, valor }) : saldo

  function salvarAcerto(e) {
    e.preventDefault()
    if (!(valor > 0)) return setErro('Informe um valor maior que zero.')
    registrar({ tipo: 'incluir', tabela: T_ACERTO, obj: { id: novoId(), data, pessoa, direcao, valor, forma, obs } })
    voltar()
  }

  return (
    <>
      <Topo titulo="Registrar acerto" voltar={voltar} />
      <form className="form" onSubmit={salvarAcerto} onChange={() => setErro('')}>
        <CampoPessoa pessoas={estado.pessoas} valor={pessoa} onChange={setPessoa} />
        <span className="rot">Quem pagou a quem</span>
        <Opcoes valores={[EU_PAGO, PESSOA_PAGOU]} rotulos={[`Eu → ${pessoa}`, `${pessoa} → eu`]} valor={direcao} onChange={setDirecao} />
        <label>Valor (R$)<input className="grande" inputMode="decimal" value={valorTxt} onChange={(e) => setValorTxt(e.target.value)} placeholder="0,00" /></label>
        <span className="rot">Forma</span>
        <Opcoes valores={FORMAS} valor={forma} onChange={setForma} />
        <label>Data<input type="date" value={data} onChange={(e) => setData(e.target.value)} /></label>
        <label>Observação (opcional)<input value={obs} onChange={(e) => setObs(e.target.value)} /></label>
        <div className="resumo">
          <div><span className="mut">Saldo atual</span><span>{situacao(pessoa, saldo)} {saldo ? moeda(Math.abs(saldo)) : ''}</span></div>
          <div className="forte"><span>Depois do acerto</span><span>{Math.abs(depois) < 0.005 ? 'Zerado' : `${situacao(pessoa, depois)} ${moeda(Math.abs(depois))}`}</span></div>
        </div>
        {erro && <p className="erro">{erro}</p>}
        <button className="pri" type="submit">Confirmar</button>
      </form>
    </>
  )
}

function Extrato({ estado, registrar, voltar, setTela, pessoa }) {
  const itens = useMemo(() => {
    const l = estado.lancamentos.filter((x) => x.pessoa === pessoa).map((x) => ({ ...x, tipo: 'L', efeito: efeitoLancamento(x) }))
    const a = estado.acertos.filter((x) => x.pessoa === pessoa).map((x) => ({ ...x, tipo: 'A', descricao: 'Acerto ' + (x.forma || ''), efeito: efeitoAcerto(x) }))
    return [...l, ...a].sort((x, y) => (y.data || '').localeCompare(x.data || ''))
  }, [estado, pessoa])
  const saldo = itens.reduce((s, x) => s + x.efeito, 0)
  const meuCredito = itens.filter((x) => x.efeito > 0 && x.tipo === 'L').reduce((s, x) => s + x.efeito, 0)
  const minhaDivida = itens.filter((x) => x.efeito < 0 && x.tipo === 'L').reduce((s, x) => s - x.efeito, 0)
  const acertado = itens.filter((x) => x.tipo === 'A').reduce((s, x) => s + x.efeito, 0)

  function excluir(x) {
    if (!confirm(`Excluir "${x.descricao}" de ${dataBr(x.data)}? A linha também sai da planilha.`)) return
    registrar({ tipo: 'excluir', tabela: x.tipo === 'L' ? T_LANC : T_ACERTO, id: x.id })
  }

  return (
    <>
      <Topo titulo={pessoa} voltar={voltar} />
      <main>
        <div className="tres">
          <div><span className="mut">Te deve</span><span>{moeda(meuCredito)}</span></div>
          <div><span className="mut">Você deve</span><span>{moeda(minhaDivida)}</span></div>
          <div><span className="mut">Acertos</span><span>{acertado >= 0 ? '+' : '−'}{moeda(Math.abs(acertado))}</span></div>
        </div>
        <p className="forte-c">{situacao(pessoa, Math.round(saldo * 100) / 100)} {Math.abs(saldo) >= 0.005 ? moeda(Math.abs(saldo)) : ''}</p>
        <Lista itens={itens} onExcluir={excluir} />
        {itens.length === 0 && <p className="mut">Nenhum lançamento com {pessoa}.</p>}
      </main>
      <footer className="acoes">
        <button onClick={() => setTela({ nome: 'acerto', pessoa })}>Registrar acerto</button>
        <button className="pri" onClick={() => setTela({ nome: 'despesa', pessoa })}>+ Nova despesa</button>
      </footer>
    </>
  )
}

function Config({ estado, definir, voltar, sync }) {
  const [caminho, setCaminho] = useState(estado.config.caminho)
  const conta = contaAtual()
  function salvarConfig() {
    definir((s) => ({ ...s, config: { caminho: caminho.trim() }, itemId: null }))
    sync()
    voltar()
  }
  return (
    <>
      <Topo titulo="Configurações" voltar={voltar} />
      <div className="form">
        <label>Caminho da planilha no OneDrive
          <input value={caminho} onChange={(e) => setCaminho(e.target.value)} />
        </label>
        <p className="mut">Se a planilha estiver dentro de uma pasta, inclua a pasta: <code>Documentos/Controle de Acertos.xlsx</code></p>
        <button className="pri" onClick={salvarConfig}>Salvar e sincronizar</button>
        <hr />
        <p className="mut">Conta: {conta?.username || (DEMO ? 'modo demonstração' : '—')}</p>
        <p className="mut">Endereço de retorno do login: <code>{REDIRECT_URI}</code></p>
        {!DEMO && <button onClick={sair}>Sair da conta</button>}
      </div>
    </>
  )
}
