import secrets

import jwt
from fastapi import Depends, HTTPException, Request

from app.core.config import settings


def get_current_user_id(request: Request) -> str:
    """Возвращает user_id (UUID из Supabase auth.users).

    В dev-режиме без настроенного Supabase можно подставить пользователя
    заголовком X-Debug-User — чтобы избранное и профиль работали локально.
    """
    if settings.env == "dev" and not settings.supabase_jwt_secret:
        debug_user = request.headers.get("X-Debug-User")
        if debug_user:
            return debug_user
        raise HTTPException(401, "Auth не настроен: задай SUPABASE_JWT_SECRET или заголовок X-Debug-User")

    if not settings.supabase_jwt_secret:
        raise HTTPException(401, "Вход не настроен")

    auth = request.headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        raise HTTPException(401, "Нужен заголовок Authorization: Bearer <jwt>")
    token = auth.removeprefix("Bearer ")
    try:
        payload = jwt.decode(
            token,
            settings.supabase_jwt_secret,
            algorithms=["HS256"],
            audience="authenticated",
            options={"require": ["sub", "aud", "exp"]},  # бессрочный токен после кражи не отозвать
        )
    except jwt.PyJWTError as e:
        raise HTTPException(401, "Войди заново") from e
    return payload["sub"]


DEV_ADMIN_KEY = "dev-admin-key"  # лежит в публичном .env.example — вне dev не годится


def require_admin_key(request: Request) -> None:
    key = settings.admin_api_key
    if not key or (settings.env != "dev" and key == DEV_ADMIN_KEY):
        raise HTTPException(403, "ADMIN_API_KEY не настроен")
    if not secrets.compare_digest(request.headers.get("X-Admin-Key", "").encode(), key.encode()):
        raise HTTPException(403, "Неверный X-Admin-Key")


CurrentUser = Depends(get_current_user_id)
