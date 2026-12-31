# Cookbook

My recipes, written in [Cooklang](https://cooklang.org/) and published as a static site at <https://cook.nonames.dev/>.

The site works offline and has search, serving scaling, a shopping list, a step-by-step cooking mode and timers.

## Add a recipe

Create `recettes/<category>/<name>.cook`. The folder is the category shown on the home page.

```cooklang
---
title: Velouté de champignon
description: Champignons mixés avec du bouillon et de la crème fraîche.
image: images/veloute-champignon.jpg
prep time: 10 minutes
cook time: 25 minutes
servings: 4
cuisine: Française
tags: [soupe]
diet: végétarien
---

Faire suer l'@ail{2%gousses}(haché) dans une #poêle{} pendant ~{5%min}.
```

Write oven temperatures as `#four{160%degres}`, shown as "four (160 °C)".

All metadata is optional. `image` is a URL or a path relative to `recettes/`. Images in `recettes/images/` are stored with Git LFS, so run `git lfs pull` after cloning.

## Develop

Requires [Nix](https://nixos.org/) with flakes enabled. The `path:.` is needed because this is a SHA-256 Git repository, which Nix's Git fetcher rejects.

```sh
nix build path:.     # run the tests and build the site into ./result
nix run path:.       # browse the recipes with CookCLI's own server
nix develop path:.   # shell with CookCLI and Node.js
```

Inside the development shell:

```sh
node --test pkgs/cookbook/build.test.mjs
node pkgs/cookbook/build.mjs recettes _site
```

The generator is `pkgs/cookbook/build.mjs`; browser scripts and styles are in `pkgs/cookbook/static/`.

## Deploy

Each push to `main` builds the site and publishes it to GitHub Pages.
