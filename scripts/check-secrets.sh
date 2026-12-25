#!/bin/sh
# Blocks a commit that contains the API key, the secret model ID or a private word.
cd "$(git rev-parse --show-toplevel)" || exit 1
get() { sed -n "s/^$1=//p" .env.local 2>/dev/null | head -1 | tr -d '"\r'; }
[ -n "$(get TTS_MODEL)" ] || { echo "Blocked: fill in TTS_MODEL in .env.local first."; exit 1; }
found=0
check() {
  [ -n "$1" ] || return 0
  if git diff --cached | grep "^+" | grep -qiF -- "$1" || git diff --cached --name-only | grep -qiF -- "$1"; then found=1; fi
}
for name in SARVAM_API_KEY TTS_MODEL DATABASE_URL REPORT_KEY; do check "$(get $name)"; done
old=$IFS; IFS=,
for word in $(get PRIVATE_WORDS); do check "$(echo "$word" | sed 's/^ *//; s/ *$//')"; done
IFS=$old
if [ $found -eq 1 ]; then echo "Blocked: this commit contains a secret or a private word."; exit 1; fi
