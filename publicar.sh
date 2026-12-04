#!/usr/bin/env bash
# publicar.sh — deja el repositorio listo y lo sube a GitHub.
# El repositorio contendrá los archivos de la aplicación, no el ZIP.
#
# Uso:  bash publicar.sh https://github.com/<tu-usuario>/project-control.git
set -euo pipefail

REMOTO="${1:-}"
if [ -z "$REMOTO" ]; then
  echo "Falta la URL del repositorio."
  echo "Ejemplo: bash publicar.sh https://github.com/<tu-usuario>/project-control.git"
  exit 1
fi

if [ ! -f package.json ] || [ ! -d src ]; then
  echo "Ejecuta este script dentro de la carpeta project-control descomprimida."
  exit 1
fi

# El commit inicial ya viene hecho; si falta (por copiar sin .git), se rehace.
if [ ! -d .git ]; then
  git init -q
  git add -A
  git commit -q -m "Project Control"
fi

git branch -M main
git remote remove origin 2>/dev/null || true
git remote add origin "$REMOTO"
git push -u origin main

echo
echo "Listo. Archivos subidos:"
git ls-files | wc -l
echo "Siguiente paso: conectar el repositorio en Netlify."
