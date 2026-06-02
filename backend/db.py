import os

import psycopg2
from psycopg2.extras import RealDictCursor


def _default_database_url():
    user = os.getenv("USER") or os.getenv("USERNAME") or "postgres"
    return f"postgresql://{user}@127.0.0.1:5432/gift_db"


DATABASE_URL = os.getenv("DATABASE_URL") or _default_database_url()


def get_connection():
    return psycopg2.connect(DATABASE_URL, cursor_factory=RealDictCursor)


def query(sql, params=None, *, commit=False):
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(sql, params or ())
            rows = cur.fetchall() if cur.description else None
        if commit:
            conn.commit()
        return rows
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def query_one(sql, params=None, *, commit=False):
    rows = query(sql, params, commit=commit)
    return rows[0] if rows else None

