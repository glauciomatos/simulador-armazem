# Simulador de Armazém — Passo a passo de publicação

Você faz isso **uma vez só**. Leva cerca de 40 minutos. Ao final, você terá:

- **um link para os alunos** (a tela do coletor no celular);
- **um link para você** (o painel do instrutor, com senha);
- **uma planilha Google** onde fica guardada cada leitura dos alunos.

Tudo é gratuito. Você precisa de uma conta Google (a sua) e de uma conta no GitHub (vamos criar).

O pacote que você recebeu tem três pastas:

| Pasta | O que é |
|---|---|
| `web/` | O site: tela do aluno (`index.html`) e painel (`painel.html`) |
| `apps-script/` | O programa que liga o site à planilha (`Code.gs`) |
| `docs/` | Este guia |

---

## Parte 1 — A planilha (15 min)

1. Abra o Google Drive e crie uma **planilha nova**. Dê o nome **Simulador de Armazém**.
2. No menu da planilha, clique em **Extensões > Apps Script**. Abre uma tela de programação.
3. Apague todo o texto que aparece no arquivo `Código.gs`.
4. Abra o arquivo `apps-script/Code.gs` do pacote (pode ser no Bloco de Notas), copie **tudo** e cole no lugar.
5. Clique no disquete (**Salvar**).
6. Crie a senha do painel:
   - no menu da esquerda, clique na engrenagem **Configurações do projeto**;
   - desça até **Propriedades do script** e clique em **Adicionar propriedade do script**;
   - em **Propriedade**, escreva `SENHA` (maiúsculas);
   - em **Valor**, escreva a senha que você quiser para o painel;
   - clique em **Salvar propriedades do script**.
7. Publique o programa:
   - clique no botão azul **Implantar > Nova implantação**;
   - na engrenagem ao lado de "Selecione o tipo", escolha **App da Web**;
   - **Executar como:** Eu (seu e-mail);
   - **Quem pode acessar:** Qualquer pessoa;
   - clique em **Implantar**.
8. O Google vai pedir autorização. Clique em **Autorizar acesso**, escolha sua conta, clique em **Avançado > Acessar Simulador de Armazém (não seguro)** e depois em **Permitir**.
   - Em outras palavras: o aviso aparece porque o programa é seu e não passou pela revisão do Google. Ele só mexe nesta planilha.
9. Copie o **URL do app da Web** (termina em `/exec`). Guarde: você vai usar na Parte 2.

**Teste rápido:** cole esse URL no navegador e acrescente no final `?acao=cenariosAtivos`.
Deve aparecer: `{"ok":true,"cenarios":[]}`. Se aparecer, a planilha está pronta.

---

## Parte 2 — O site (20 min)

1. Entre em **github.com** e clique em **Sign up** para criar uma conta gratuita (e-mail, senha e um nome de usuário, por exemplo `glauciomatos`).
2. Já logado, clique no **+** no canto superior direito > **New repository**.
   - **Repository name:** `simulador-armazem`
   - Marque **Public**.
   - Clique em **Create repository**.
3. Na página do repositório, clique no link **uploading an existing file**.
4. Abra a pasta `web/` do pacote no seu computador, selecione **tudo o que está dentro dela** (`index.html`, `painel.html` e as pastas `css`, `js` e `vendor`) e arraste para a página do GitHub.
   - Atenção: arraste o **conteúdo** da pasta `web`, não a pasta `web` em si.
5. Espere carregar e clique em **Commit changes**.
6. Coloque o endereço da planilha no site:
   - no repositório, clique na pasta **js** e depois no arquivo **config.js**;
   - clique no lápis (**Edit this file**);
   - troque `export const API_URL = '';` por `export const API_URL = 'COLE-AQUI-O-URL-DA-PARTE-1';` (mantenha as aspas simples);
   - clique em **Commit changes** duas vezes.
7. Ligue o site:
   - clique em **Settings** (no alto do repositório) > **Pages** (menu da esquerda);
   - em **Branch**, escolha **main** e a pasta **/(root)**; clique em **Save**;
   - espere 1 ou 2 minutos e recarregue a página. Vai aparecer: "Your site is live at…".

Seus links ficam assim (troque `SEU-USUARIO` pelo seu nome de usuário do GitHub):

- **Alunos:** `https://SEU-USUARIO.github.io/simulador-armazem/`
- **Painel:** `https://SEU-USUARIO.github.io/simulador-armazem/painel.html`

---

## Parte 3 — Teste de ponta a ponta (5 min)

1. No computador, abra o **link do painel** e entre com a senha.
2. Em **Preparar aula**, deixe o nível 1 e clique em **Liberar aula**.
3. Na aba **Etiquetas**, clique em **Baixar PDF** e imprima só a página de documentos do Grupo 1 (ou deixe aberta na tela).
4. No celular, abra o **link dos alunos**, digite seu nome, escolha **Grupo 1** e entre.
5. Faça o agendamento, conclua a etapa e, em **Ler código**, aponte a câmera para o QR code da nota fiscal.
   - Na primeira vez, o navegador pergunta se pode usar a câmera: toque em **Permitir**.
6. A tela deve ficar **verde**. Abra a planilha: na aba **Leituras** aparece uma linha com o seu nome.
7. Ainda no celular, toque em **Digitar código**, escreva `=1+1` e confirme. A tela deve ficar **cinza** ("não é do simulador"). Na planilha, essa linha deve mostrar `=1+1` como texto, **não** o número 2.

Se tudo isso funcionou, o simulador está pronto para a aula.

---

## No dia da aula

1. **Antes da aula:** painel > **Preparar aula** (nível, regra, problemas, tempo, pesos) > **Liberar aula** > **Etiquetas** > **Baixar PDF** > imprimir em A4, **tamanho real** (sem "ajustar à página").
2. **Montar a rua** de cada grupo seguindo a **Folha do instrutor** (primeira página de cada grupo). Ela traz os problemas plantados, ou seja, o gabarito. Não mostre essa folha aos alunos.
3. **Passar o link aos alunos:** no Chrome do computador, abra o link dos alunos, clique em **Compartilhar > Criar QR code** e projete o QR na tela.
4. **Durante a aula:** acompanhe pela aba **Ao vivo**, que atualiza sozinha.
5. **Na socialização:** aba **Relatório**, com a nota sugerida, os erros por tipo e as leituras por aluno. **Baixar relatório (CSV)** abre no Excel.
6. **Para a próxima turma:** é só liberar uma aula nova. A anterior se encerra sozinha, e as leituras antigas continuam na planilha.

---

## Se algo der errado

| O que acontece | O que fazer |
|---|---|
| A câmera não abre | Confira se o site abriu com `https://`. Permita a câmera nas configurações do navegador. Use **Digitar código** enquanto isso. |
| "Aguardando o instrutor" não sai | Confira se a aula foi liberada no painel para aquele número de grupo. |
| O painel diz "Sem conexão com a planilha" | Confira o endereço colado no `config.js` (Parte 2, passo 6) e o teste rápido da Parte 1. |
| "Aguardando internet: 3" no celular | O celular ficou sem dados. As leituras estão guardadas e são enviadas sozinhas quando a internet volta. |
| Mudei o `Code.gs` e nada mudou | No Apps Script: **Implantar > Gerenciar implantações >** lápis **> Versão: Nova versão > Implantar**. |
| Esqueci a senha do painel | Apps Script **> Configurações do projeto > Propriedades do script**: veja ou troque `SENHA`. |

**Sobre privacidade:** o sistema guarda só o **primeiro nome** do aluno, o grupo e as leituras. Quem abrir o endereço do Apps Script consegue ver os cenários da aula, mas não consegue mudar nada sem a senha.
