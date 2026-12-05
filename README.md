# tiago.santos.com.pt

Source for my résumé site, served at <https://tiago.santos.com.pt> via GitHub Pages.

Built with [Jekyll](https://jekyllrb.com), based on the
[Orbit](https://themes.3rdwavemedia.com/) template by Xiaoying Riley (CC BY 3.0) as adapted in
[sharu725/online-cv](https://github.com/sharu725/online-cv).

## Editing

All content lives in [`_data/data.yml`](_data/data.yml). Site-wide settings (URL, title,
meta description, colour skin) are in [`_config.yml`](_config.yml).

A printable version of the page is served at `/print`.

## Running locally

Requires the Ruby version in [`.ruby-version`](.ruby-version).

```sh
make install   # bundle install
make serve     # http://127.0.0.1:4001 with live reload
make build     # build into _site/
make pdf       # build, then render /print to _site/assets/docs/resume.pdf (needs Chrome)
```

## Deployment

- The résumé PDF linked from the page is generated from `/print` by
  [`scripts/resume-pdf.sh`](scripts/resume-pdf.sh) during each build; it is not stored in the repo.
- Pushes to `main` build and deploy to GitHub Pages ([`ci-deploy.yml`](.github/workflows/ci-deploy.yml)).
- Pull requests build the site and check its links ([`ci-check.yml`](.github/workflows/ci-check.yml)).

## Third-party assets

- Icons: [Font Awesome Free](https://fontawesome.com) 7.3.1, inlined as SVG from
  [`_data/icons.yml`](_data/icons.yml) (CC BY 4.0).
- Font: [Roboto](https://github.com/googlefonts/roboto-classic), self-hosted in
  [`assets/fonts`](assets/fonts) (SIL OFL 1.1, see [`LICENSE`](assets/fonts/LICENSE)).
