# Publish a theme

1. **Make it** in the app (palette button) or with an AI and the [theme skill](https://github.com/nickmaglowsch/lobby-companion/tree/main/skills/lobby-companion-theme).
2. Fill in the **name, author and description**. The author is shown to everyone: use the name you want to be known by, not your email.
3. Click **Publish** in the studio: it copies the theme and opens GitHub. Paste it, click **Propose changes** and open the pull request. Without the app: add `themes/<id>.json` in a pull request.
4. A robot checks it and takes pictures. **If everything passes, it is merged by itself** and shows up in the store within minutes: nobody has to approve it. If something fails, the robot comments what to fix, and a new commit tries again.

To **update** your theme, change the same file in a new pull request. To **remove** it, delete the file. Only the GitHub account that published a theme can change or remove it.

## What the robot checks

- The pull request changes exactly one file, `themes/<id>.json`, up to 300 KB, and the file name is the theme's `id`.
- It passes the app's validator, with readable contrast, and has an author and a description.
- The id, the name and the author are not used by another person. At most 5 new themes a day and 40 in total per account.
- Because no person looks at it first, only SVG drawings (no text, animation or embedded files) and woff2 fonts in `assets`: no pictures. You can still share those themes by code or file.
- No links, sites or contacts, and only small texts in CSS and in overlay widgets.
- Font fields are plain font stacks (names separated by commas, each one plain or in quotes), and text colors are at least 60% opaque. The window buttons, confirmations and credits are the app's: the CSS may not set `visibility`, `content-visibility`, `-webkit-text-fill-color`, `pointer-events` or `text-indent`, nor the variables `--text`, `--muted`, `--caption-h`, `--caption-w`, `--rail`, `--k`, `--o-text` and `--o-muted` (use the theme's fields for the colors).
- The theme is really applied when the robot opens the app with it.

## Rules

- It is yours, or you may share it.
- No game art, offensive content, ads or personal data.
- Nothing that disguises, hides or moves what the player needs to read before clicking.
- By opening the pull request you publish the theme under the [MIT license](LICENSE).

Breaking a rule the robot cannot see gets the theme removed and may get the account blocked. Saw one? [Report it](https://github.com/nickmaglowsch/lobby-companion-themes/issues/new).

## Check it yourself

With [Node 24](https://nodejs.org) and a copy of the app next to the themes:

```bash
git clone https://github.com/nickmaglowsch/lobby-companion app
node scripts/store.mjs check my-theme
```

## Em português

1. **Crie** no app (botão da paleta) ou com uma IA e a [skill de temas](https://github.com/nickmaglowsch/lobby-companion/tree/main/skills/lobby-companion-theme).
2. Preencha **nome, autor e descrição**. O autor aparece para todo mundo: use o nome pelo qual quer ser conhecido, não o seu e-mail.
3. Clique em **Publicar** no estúdio: ele copia o tema e abre o GitHub. Cole, clique em **Propose changes** e abra o PR. Sem o app: ponha `themes/<id>.json` num PR.
4. Um robô confere e tira as fotos. **Se tudo passar, ele mescla sozinho** e o tema aparece na loja em minutos: ninguém precisa aprovar. Se algo falhar, o robô comenta o que corrigir, e um commit novo tenta de novo.

Para **atualizar**, mude o mesmo arquivo num PR novo. Para **tirar**, apague o arquivo. Só a conta do GitHub que publicou um tema pode mudar ou tirar ele.

**O robô confere:** um arquivo só, `themes/<id>.json`, de até 300 KB; o validador do app, com contraste legível, autor e descrição; id, nome e autor que não sejam de outra pessoa; até 5 temas novos por dia e 40 no total por conta; só desenhos SVG (sem texto, animação ou arquivo embutido) e fontes woff2 em `assets` (nada de fotos, porque ninguém olha antes: esses temas continuam podendo ser compartilhados por código ou arquivo); nada de links, sites ou contatos, e só textos curtos no CSS e nas janelinhas; campos de fonte com uma lista de fontes simples e cores de texto pelo menos 60% opacas; e um CSS que não mexe nas peças do app (botões da janela, confirmações, créditos): sem `visibility`, `content-visibility`, `-webkit-text-fill-color`, `pointer-events`, `text-indent` nem as variáveis `--text`, `--muted`, `--caption-h`, `--caption-w`, `--rail`, `--k`, `--o-text` e `--o-muted`.

**Regras:** é seu ou você pode compartilhar; sem arte do jogo, conteúdo ofensivo, anúncios ou dados pessoais; nada que disfarce, esconda ou mova o que o jogador precisa ler antes de clicar. Ao abrir o PR você publica o tema sob a [licença MIT](LICENSE). Quem quebrar uma regra que o robô não vê tem o tema retirado e pode ser bloqueado. Viu um? [Denuncie](https://github.com/nickmaglowsch/lobby-companion-themes/issues/new).

## For the maintainer

- Remove a theme: delete `themes/<id>.json` and push to `main`. Its line in `owners.json` stays, so nobody else takes the id.
- Block an account: add its numeric id (`gh api users/<login> --jq .id`) to `blocked.json`.
- Stop merging by itself: disable the `theme` workflow in the Actions tab.
- Pull requests that change anything outside `themes/` are never merged by the robot.
- `themes/hextec.json` (the standard look) and `themes/voltagem.json` are the app's own themes: every copy of the app follows them. The robot only merges changes to them from a code owner (`.github/CODEOWNERS`); from anyone else the pull request fails.
