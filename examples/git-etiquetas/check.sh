#!/usr/bin/env bash
set -euo pipefail
workdir=$(mktemp -d)
trap 'rm -rf "$workdir"' EXIT
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_TERMINAL_PROMPT=0
export GIT_AUTHOR_NAME='Autora de ejemplo' GIT_AUTHOR_EMAIL='example@example.invalid'
export GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME" GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"
git init --bare -q "$workdir/remote.git"
git init -q -b main "$workdir/local"
cd "$workdir/local"
printf 'primera versión\n' > app.txt
git add app.txt
git commit -qm 'primer commit'
first=$(git rev-parse HEAD)
git tag v-light
git tag -a v1.0.0 -m 'Versión 1.0.0'
[[ $(git cat-file -t v-light) == commit ]]
[[ $(git cat-file -t v1.0.0) == tag ]]
[[ $(git rev-parse 'v1.0.0^{commit}') == "$first" ]]
git remote add origin "$workdir/remote.git"
git push -q origin main
[[ -z $(git ls-remote --tags origin) ]]
git push -q origin refs/tags/v1.0.0
[[ $(git ls-remote --tags origin 'refs/tags/v1.0.0^{}' | cut -f1) == "$first" ]]
printf 'segunda versión\n' > app.txt
git add app.txt
git commit -qm 'segundo commit'
second=$(git rev-parse HEAD)
git tag -fa v1.0.0 -m 'etiqueta movida localmente' >/dev/null
[[ $(git rev-parse 'v1.0.0^{commit}') == "$second" ]]
if git push -q origin refs/tags/v1.0.0 >"$workdir/push.out" 2>&1; then
  printf 'Error: se esperaba un rechazo del cambio de etiqueta.\n' >&2
  exit 1
fi
[[ $(git ls-remote --tags origin 'refs/tags/v1.0.0^{}' | cut -f1) == "$first" ]]
printf 'Etiqueta ligera: commit\nEtiqueta anotada: tag → primer commit\nPush de rama: ninguna etiqueta\nPush explícito: etiqueta anotada publicada\nCambio local de etiqueta: remoto lo rechaza sin forzar\n'
