# Publish a theme

1. **Make it** in the app (palette button) or with an AI and the [theme skill](https://github.com/nickmaglowsch/lobby-companion/tree/main/skills/lobby-companion-theme).
2. Fill in the **name, author and description**. The author is shown to everyone: use the name you want to be known by, not your email.
3. Click **Publish** in the studio: it copies the theme and opens GitHub. Paste it, click **Propose changes** and open the pull request. Without the app: add `themes/<id>.json` in a pull request.
4. A robot checks it and takes pictures; a person reviews it. Once merged, it is in the store within minutes.

To **update** your theme, change the same file in a new pull request. To **remove** it, delete the file.

## Rules

- One file per theme, `themes/<id>.json`, and nothing else in the pull request.
- It passes the validator, with readable contrast, and is at most 300 KB.
- It is yours, or you may share it. Fonts and images need a license that allows it: say which in the pull request.
- No logos, brand names as the theme's name, game art, offensive content, ads, links or personal data.
- Nothing that disguises, hides or moves what the player needs to read before clicking. Prefer fields over `css`: a theme with `css` is read line by line and asks the player for confirmation before banning or hovering a pick.
- Only change a theme that is not yours with its author's agreement.
- By opening the pull request you publish the theme under the [MIT license](LICENSE).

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
4. Um robô confere e tira as fotos; uma pessoa revisa. Depois do merge, aparece na loja em minutos.

Para **atualizar**, mude o mesmo arquivo num PR novo. Para **tirar**, apague o arquivo.

**Regras:** um arquivo por tema e nada mais no PR; passa no validador, com contraste legível, em até 300 KB; é seu ou você pode compartilhar (diga a licença de fontes e imagens); sem logos, marcas no nome, arte do jogo, conteúdo ofensivo, anúncios, links ou dados pessoais; nada que disfarce, esconda ou mova o que o jogador precisa ler antes de clicar (prefira campos a `css`); só mude o tema de outra pessoa com a concordância dela. Ao abrir o PR você publica o tema sob a [licença MIT](LICENSE).
