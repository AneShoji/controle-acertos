import { PublicClientApplication, CacheLookupPolicy } from '@azure/msal-browser'

// ID do app registrado no portal Azure (Registros de aplicativo > Controle de Acertos).
export const CLIENT_ID = 'a00445b6-8592-4f02-a74e-30ef623ba75f'

// Endereço para onde a Microsoft devolve depois do login.
// Precisa estar cadastrado em Autenticação > SPA, exatamente igual.
const base = import.meta.env.BASE_URL
export const REDIRECT_URI = window.location.origin + (base === '/' ? '' : base)

const SCOPES = ['User.Read', 'Files.ReadWrite']

export const msal = new PublicClientApplication({
  auth: {
    clientId: CLIENT_ID,
    authority: 'https://login.microsoftonline.com/consumers', // só contas pessoais
    redirectUri: REDIRECT_URI,
  },
  cache: { cacheLocation: 'localStorage' }, // mantém o login no celular
})

export async function iniciarLogin() {
  await msal.initialize()
  const r = await msal.handleRedirectPromise()
  const conta = r?.account || msal.getAllAccounts()[0]
  if (conta) msal.setActiveAccount(conta)
}

export const contaAtual = () => msal.getActiveAccount()
export const entrar = () => msal.loginRedirect({ scopes: SCOPES, prompt: 'select_account' })
export const sair = () => msal.logoutRedirect({ account: contaAtual() })

export class RenovandoLogin extends Error {}

export async function obterToken() {
  const account = contaAtual()
  if (!account) throw new Error('Faça login primeiro.')
  try {
    // Usa só o token guardado e o de renovação. Não tenta a renovação escondida
    // (iframe), que o Firefox e o Safari bloqueiam e que causava monitor_window_timeout.
    const r = await msal.acquireTokenSilent({
      scopes: SCOPES,
      account,
      cacheLookupPolicy: CacheLookupPolicy.AccessTokenAndRefreshToken,
    })
    return r.accessToken
  } catch (e) {
    // Sem internet: deixa a fila esperando, sem mandar para a página de login.
    if (e?.errorCode === 'no_network_connectivity' || !navigator.onLine) throw e
    // A renovação de login de apps como este vence a cada 24 h; quando vence,
    // passa rapidamente pela página da Microsoft (em geral sem pedir senha) e volta.
    await msal.acquireTokenRedirect({ scopes: SCOPES, account })
    throw new RenovandoLogin('Renovando o login…')
  }
}
