#!/usr/bin/env bash
set -euo pipefail
work_dir=$(mktemp -d "${TMPDIR:-/tmp}/git-invariante.XXXXXXXX")
trap 'rm -rf -- "$work_dir"' EXIT
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
export GIT_AUTHOR_NAME='Ejemplo' GIT_AUTHOR_EMAIL='ejemplo@example.test'
export GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME" GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"
git -C "$work_dir" init -q -b main
git -C "$work_dir" config commit.gpgsign false
cat > "$work_dir/limits.conf" <<'DATA'
min=0
# Contexto de ejemplo 01
# Contexto de ejemplo 02
# Contexto de ejemplo 03
# Contexto de ejemplo 04
# Contexto de ejemplo 05
# Contexto de ejemplo 06
# Contexto de ejemplo 07
# Contexto de ejemplo 08
max=10
DATA
valid() { awk -F= '/^min=/{a=$2; have_a=1} /^max=/{b=$2; have_b=1} END{exit !(have_a && have_b && a <= b)}' "$work_dir/limits.conf"; }
git -C "$work_dir" add limits.conf
git -C "$work_dir" commit -qm base
git -C "$work_dir" switch -qc feature
sed -i 's/^max=10$/max=5/' "$work_dir/limits.conf"
valid
git -C "$work_dir" commit -qam 'Reducir máximo'
git -C "$work_dir" switch -q main
sed -i 's/^min=0$/min=8/' "$work_dir/limits.conf"
valid
git -C "$work_dir" commit -qam 'Elevar mínimo'
git -C "$work_dir" merge -q --no-ff --no-edit feature > /dev/null
if valid; then printf '%s\n' 'Se esperaba un invariante incumplido' >&2; exit 1; fi
parents=$(git -C "$work_dir" rev-list --parents -n 1 HEAD | awk '{print NF-1}')
merged_min=$(awk -F= '/^min=/{print $2}' "$work_dir/limits.conf")
merged_max=$(awk -F= '/^max=/{print $2}' "$work_dir/limits.conf")
sed -i 's/^max=5$/max=12/' "$work_dir/limits.conf"
valid
repaired_max=$(awk -F= '/^max=/{print $2}' "$work_dir/limits.conf")
printf '{"branches_valid":true,"merge_clean":true,"merged_min":%s,"merged_max":%s,"merged_valid":false,"repaired_max":%s,"repaired_valid":true,"merge_parents":%s}\n' "$merged_min" "$merged_max" "$repaired_max" "$parents"
