# Controle de Acertos

App de celular para dividir gastos e controlar acertos, gravando na planilha
`Controle de Acertos.xlsx` do seu OneDrive.

## Antes de tudo

1. **Planilha no OneDrive:** apague as linhas de exemplo (ID começando por `ex-`) e
   salve o arquivo na raiz do OneDrive com o nome `Controle de Acertos.xlsx`.
   Se puser em outra pasta, informe o caminho em Configurações no app.
2. **Permissão no Azure:** em Registros de aplicativo > Controle de Acertos >
   Permissões de API, tenha **Microsoft Graph > Files.ReadWrite (delegada)**.

## Ver as telas sem login

Depois de rodar o app (próximo passo), abra `http://localhost:5173/?demo`.

## Rodar no computador

Precisa do Node.js 20 ou mais novo (`node -v` para conferir).

```bash
npm install
npm run dev
```

Abra `http://localhost:5173` e clique em **Entrar com Microsoft**.
O endereço `http://localhost:5173` precisa estar cadastrado no Azure em
Autenticação > Aplicativo de página única.

## Publicar para usar no celular (GitHub Pages)

1. Crie um repositório no GitHub chamado `controle-acertos` (pode ser privado só se
   sua conta tiver Pages para privados; se não, deixe público: o código não tem
   senha nem dado seu, e os lançamentos ficam só na sua planilha).
2. Envie esta pasta para o repositório (branch `main`).
3. No repositório: **Settings > Pages > Source: GitHub Actions**.
4. A aba **Actions** publica sozinha. O endereço será
   `https://SEU-USUARIO.github.io/controle-acertos/`.
5. No Azure, em **Autenticação > Aplicativo de página única > Adicionar URI**,
   cadastre esse endereço **com a barra no final**.
6. No celular, abra o endereço, entre com a conta Microsoft e use
   **Adicionar à tela inicial** (Safari: botão Compartilhar; Chrome: menu ⋮).

## Como funciona

- Cada lançamento aparece na hora no app e entra numa fila; a fila é enviada à
  planilha (tabelas `tbLancamentos` e `tbAcertos`). Sem internet, fica guardada
  no celular e vai quando a conexão voltar.
- Ao abrir, o app lê a planilha inteira, então o que você editar direto no Excel
  aparece no app na próxima atualização.
- Saldo: positivo = a pessoa te deve; negativo = você deve. Regras em
  `src/regras.js`, testadas com `npm test`.

## Arquivos

| Arquivo | O que faz |
|---|---|
| `src/App.jsx` | Telas: início, nova despesa, acerto, extrato, configurações |
| `src/regras.js` | Divisão, saldo, datas do Excel e formato das linhas |
| `src/dados.js` | Estado guardado no celular, fila e sincronização |
| `src/graph.js` | Chamadas à planilha no OneDrive (Microsoft Graph) |
| `src/auth.js` | Login Microsoft (ID do app registrado no Azure) |
