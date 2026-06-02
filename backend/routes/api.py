import re
import time
from pathlib import Path

from flask import Blueprint, g, jsonify, request
from werkzeug.utils import secure_filename

from backend.auth import load_db_user, require_db_user, require_role
from backend.db import query, query_one
from backend.log import get_logger

api_bp = Blueprint("api", __name__, url_prefix="/api")
log = get_logger()

BASE_DIR = Path(__file__).resolve().parent.parent.parent
UPLOADS_DIR = BASE_DIR / "uploads"
ALLOWED_MIME_PREFIX = "image/"


def _owns_image(image_id: int) -> bool:
    img = query_one(
        "SELECT id FROM images WHERE id = %s AND user_id = %s",
        (image_id, g.db_user["id"]),
    )
    return img is not None


def _cover_forbidden_response(cover_image_id: int):
    img = query_one("SELECT id FROM images WHERE id = %s", (cover_image_id,))
    if not img:
        return jsonify({"error": "Обложка не найдена"}), 400
    return jsonify({"error": "Можно использовать только свои изображения"}), 403


@api_bp.before_request
def _load_user():
    response = load_db_user()
    if response is not None:
        return response


@api_bp.get("/postcards")
def list_postcards():
    err = require_db_user()
    if err:
        return err

    role = g.db_user["role"]
    user_id = g.db_user["id"]
    mine_only = request.args.get("mine") == "1"

    base_sql = """
        SELECT p.id, p.title, p.body_text, p.is_public, p.user_id,
               u.name AS author_name,
               i.id AS cover_image_id, i.storage_path AS cover_path
        FROM postcards p
        JOIN users u ON u.id = p.user_id
        LEFT JOIN images i ON i.id = p.cover_image_id
    """
    order = " ORDER BY p.updated_at DESC"

    if mine_only:
        rows = query(base_sql + " WHERE p.user_id = %s" + order, (user_id,))
    elif role == "viewer":
        rows = query(base_sql + " WHERE p.is_public = TRUE" + order)
    elif role == "admin":
        rows = query(base_sql + order)
    else:
        rows = query(base_sql + " WHERE p.is_public = TRUE" + order)

    return jsonify([dict(r) for r in rows])


@api_bp.get("/postcards/<int:card_id>")
def get_postcard(card_id):
    err = require_db_user()
    if err:
        return err

    card = query_one(
        """
        SELECT p.*, u.name AS author_name, i.storage_path AS cover_path
        FROM postcards p
        JOIN users u ON u.id = p.user_id
        LEFT JOIN images i ON i.id = p.cover_image_id
        WHERE p.id = %s
        """,
        (card_id,),
    )
    if not card:
        return jsonify({"error": "Открытка не найдена"}), 404

    card = dict(card)
    role = g.db_user["role"]
    uid = g.db_user["id"]
    can_view = (
        role == "admin"
        or card["user_id"] == uid
        or (role == "viewer" and card["is_public"])
        or (role == "editor" and (card["user_id"] == uid or card["is_public"]))
    )
    if not can_view:
        return jsonify({"error": "Нет доступа к этой открытке"}), 403

    return jsonify(card)


@api_bp.post("/postcards")
def create_postcard():
    err = require_role("admin", "editor")
    if err:
        return err

    data = request.get_json(silent=True) or {}
    title = (data.get("title") or "").strip()
    body_text = (data.get("body_text") or "").strip()
    is_public = bool(data.get("is_public"))
    cover_image_id = data.get("cover_image_id")
    cover_image_id = int(cover_image_id) if cover_image_id else None

    if not title or not body_text:
        return jsonify({"error": "Заголовок и текст открытки обязательны"}), 400

    if cover_image_id and not _owns_image(cover_image_id):
        return _cover_forbidden_response(cover_image_id)

    row = query_one(
        """
        INSERT INTO postcards (user_id, title, body_text, cover_image_id, is_public)
        VALUES (%s, %s, %s, %s, %s)
        RETURNING *
        """,
        (g.db_user["id"], title, body_text, cover_image_id, is_public),
        commit=True,
    )
    log.info("Создана открытка id=%s user=%s title=%r", row["id"], g.db_user["id"], title)
    return jsonify(dict(row)), 201


@api_bp.put("/postcards/<int:card_id>")
def update_postcard(card_id):
    err = require_role("admin", "editor")
    if err:
        return err

    card = query_one("SELECT * FROM postcards WHERE id = %s", (card_id,))
    if not card:
        return jsonify({"error": "Открытка не найдена"}), 404

    card = dict(card)
    if g.db_user["role"] != "admin" and card["user_id"] != g.db_user["id"]:
        return jsonify({"error": "Можно редактировать только свои открытки"}), 403

    data = request.get_json(silent=True) or {}
    title = (data.get("title") or card["title"]).strip()
    body_text = (data.get("body_text") or card["body_text"]).strip()
    is_public = (
        bool(data["is_public"]) if "is_public" in data else card["is_public"]
    )
    cover_image_id = card["cover_image_id"]
    if "cover_image_id" in data:
        raw = data["cover_image_id"]
        cover_image_id = int(raw) if raw else None

    if cover_image_id and not _owns_image(cover_image_id):
        return _cover_forbidden_response(cover_image_id)

    row = query_one(
        """
        UPDATE postcards
        SET title = %s, body_text = %s, is_public = %s, cover_image_id = %s
        WHERE id = %s
        RETURNING *
        """,
        (title, body_text, is_public, cover_image_id, card_id),
        commit=True,
    )
    return jsonify(dict(row))


@api_bp.delete("/postcards/<int:card_id>")
def delete_postcard(card_id):
    err = require_role("admin", "editor")
    if err:
        return err

    card = query_one("SELECT user_id FROM postcards WHERE id = %s", (card_id,))
    if not card:
        return jsonify({"error": "Открытка не найдена"}), 404

    if g.db_user["role"] != "admin" and card["user_id"] != g.db_user["id"]:
        return jsonify({"error": "Можно удалять только свои открытки"}), 403

    query("DELETE FROM postcards WHERE id = %s", (card_id,), commit=True)
    log.info("Удалена открытка id=%s user=%s", card_id, g.db_user["id"])
    return jsonify({"ok": True})


@api_bp.get("/images")
def list_images():
    err = require_db_user()
    if err:
        return err

    rows = query(
        """
        SELECT id, storage_path
        FROM images
        WHERE user_id = %s
        ORDER BY uploaded_at DESC
        """,
        (g.db_user["id"],),
    )
    return jsonify([dict(r) for r in rows])


@api_bp.post("/images")
def upload_image():
    err = require_role("admin", "editor")
    if err:
        return err

    file = request.files.get("file")
    if not file or not file.filename:
        return jsonify({"error": "Файл не передан"}), 400

    if not (file.mimetype or "").startswith(ALLOWED_MIME_PREFIX):
        return jsonify({"error": "Допустимы только изображения"}), 400

    user_id = g.db_user["id"]
    user_dir = UPLOADS_DIR / str(user_id)
    user_dir.mkdir(parents=True, exist_ok=True)
    safe = re.sub(r"[^a-zA-Z0-9._-]", "_", secure_filename(file.filename))
    filename = f"{int(time.time() * 1000)}-{safe}"
    path = user_dir / filename
    file.save(path)

    storage_path = f"uploads/{user_id}/{filename}"
    row = query_one(
        """
        INSERT INTO images (user_id, original_name, storage_path, mime_type, size_bytes)
        VALUES (%s, %s, %s, %s, %s)
        RETURNING id, storage_path
        """,
        (
            g.db_user["id"],
            file.filename,
            storage_path,
            file.mimetype,
            path.stat().st_size,
        ),
        commit=True,
    )
    return jsonify(dict(row)), 201
