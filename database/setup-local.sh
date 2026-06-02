set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DB_NAME="gift_db"
PSQL="psql"
CREATEDB="createdb"
DROPDB="dropdb"

if command -v psql >/dev/null 2>&1; then
  :
elif [ -x "/opt/homebrew/opt/postgresql@16/bin/psql" ]; then
  export PATH="/opt/homebrew/opt/postgresql@16/bin:$PATH"
elif [ -x "/usr/local/opt/postgresql@16/bin/psql" ]; then
  export PATH="/usr/local/opt/postgresql@16/bin:$PATH"
else

  echo "Установить:"
  echo "  brew install postgresql@16"
  echo "  brew services start postgresql@16"
  echo "  source ~/.zshrc"
  exit 1
fi

if [ "${1:-}" = "--reset" ]; then
  echo "Удаление бд"
  $DROPDB --if-exists "$DB_NAME" 2>/dev/null || true
fi

if ! $PSQL -lqt | cut -d \| -f 1 | tr -d ' ' | grep -qx "$DB_NAME"; then
  echo "Создание бд"
  $CREATEDB "$DB_NAME"
fi

$PSQL -d "$DB_NAME" -v ON_ERROR_STOP=1 -f "$ROOT/database/schema.sql"
$PSQL -d "$DB_NAME" -v ON_ERROR_STOP=1 -f "$ROOT/database/seed.sql"

USER_NAME="$(whoami)"
ENV_FILE="$ROOT/.env"
URL="postgresql://${USER_NAME}@127.0.0.1:5432/${DB_NAME}"

cat > "$ENV_FILE" <<EOF
DATABASE_URL=${URL}
PORT=3000
ADMIN_EMAIL=admin@example.com
EOF

echo "Запуск"
echo "  source .venv/bin/activate"
echo "  python -m backend.app"
$PSQL -d "$DB_NAME" -c "SELECT COUNT(*) AS users FROM users;"
