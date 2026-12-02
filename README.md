# Lobby Companion themes

Themes made by players for [Lobby Companion](https://github.com/nickmaglowsch/lobby-companion). Everything merged here shows up in the app: **palette button → Store**.

**[See them all in the gallery](https://nickmaglowsch.github.io/lobby-companion-themes/)** · **[Publish yours](CONTRIBUTING.md)**

*Em português: os temas daqui aparecem no app em **botão da paleta → Loja**. Para publicar o seu, veja o [CONTRIBUTING.md](CONTRIBUTING.md#em-português).*

## How it works

- `themes/<id>.json`: one file per theme. The format and every field are in the [theme skill](https://github.com/nickmaglowsch/lobby-companion/tree/main/skills/lobby-companion-theme).
- Every pull request is checked by the app's own validator (no network, no dangerous CSS, readable contrast) and pictured on every screen. **If everything passes, it is merged by itself:** no person looks at it first. [What is checked](CONTRIBUTING.md#what-the-robot-checks).
- Every merge publishes the catalog (`index.json`, the themes and the pictures) to GitHub Pages. The app downloads its own two themes when it opens (and every 6 hours), the rest only when someone opens the store, and checks each theme again before using it.
- A theme only changes the look: it cannot turn features on, show new data or use the network.
- `hextec` (the standard look) and `voltagem` are the app's own themes: the app keeps them up to date from here, so changing them here changes the app with no new version. Only the code owners (`.github/CODEOWNERS`) can change them.

## License

Themes and code under the [MIT license](LICENSE). Some themes use color palettes inspired by open-source projects such as Dracula, Nord and Gruvbox (all MIT).

Lobby Companion isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. League of Legends and Riot Games are trademarks or registered trademarks of Riot Games, Inc.
