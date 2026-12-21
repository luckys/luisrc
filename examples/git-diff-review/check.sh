#!/usr/bin/env bash
set -euo pipefail
workdir=$(mktemp -d)
trap 'rm -rf "$workdir"' EXIT
export GIT_CONFIG_NOSYSTEM=1
export GIT_CONFIG_GLOBAL=/dev/null
export GIT_TERMINAL_PROMPT=0
git init -q -b main "$workdir/repo"
cd "$workdir/repo"
git config user.name 'Ejemplo local'
git config user.email 'example@example.invalid'
printf 'base\n' > common.txt
git add common.txt
git commit -qm base
git switch -qc feature
printf 'cambio propuesto\n' > feature.txt
git add feature.txt
git commit -qm propuesta
git switch -q main
printf 'cambio de la base\n' > main.txt
git add main.txt
git commit -qm base-avanza
two=$(git diff --name-status main feature)
three=$(git diff --name-status main...feature)
[[ "$two" == $'A\tfeature.txt\nD\tmain.txt' ]]
[[ "$three" == $'A\tfeature.txt' ]]
printf 'Comparación de puntas:\n%s\n\nComparación desde merge-base:\n%s\n' "$two" "$three"
