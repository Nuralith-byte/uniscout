"""Проверка того, что присылает посетитель. Без неё странные значения доходят до Postgres и роняют
запрос с ошибкой 500: слишком большое число не влезает в INTEGER, символ NUL запрещён в тексте."""
from typing import Annotated

from pydantic import Field

Id = Annotated[int, Field(ge=1, le=2**31 - 1)]


def is_slug(value: str) -> bool:
    """mit, nu-grant. Для остального базу можно не спрашивать: такой страницы точно нет."""
    return len(value) <= 100 and value.isascii() and value.replace("-", "").isalnum()
