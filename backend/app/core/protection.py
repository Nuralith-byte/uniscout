"""Защита API от частых и слишком больших запросов и защитные заголовки ответов.

Счётчики живут в памяти процесса: на одном сервере этого достаточно. Если серверов станет несколько,
лимит у каждого будет свой, тогда его стоит перенести в хостинг или Redis.
"""
import json
from time import monotonic

from starlette.datastructures import Headers, MutableHeaders
from starlette.exceptions import HTTPException
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.config import settings

WINDOW = 60  # секунд
# Лимиты щедрые: целая школа или мобильный оператор выходят в интернет с одного адреса
LIMITS = {"read": 600, "write": 60, "admin": 10}
MAX_BODY = 64 * 1024
MAX_VISITORS = 20_000  # сколько адресов помним, чтобы счётчики не съели память

hits: dict[tuple[str, str], list[float]] = {}  # (вид запроса, адрес) → [начало минуты, число запросов]


def visitor(scope: Scope) -> str:
    """X-Forwarded-For не подходит: его начало посетитель пишет сам. Заголовок CF-Connecting-IP
    ставит Cloudflare, который стоит перед Render, и чужое значение он заменяет."""
    header = settings.client_ip_header and Headers(scope=scope).get(settings.client_ip_header)
    return header or (scope["client"][0] if scope.get("client") else "")


def seconds_to_wait(kind: str, who: str) -> int:
    """0 — можно, иначе сколько секунд ждать."""
    now = monotonic()
    if len(hits) > MAX_VISITORS:
        for key in [k for k, (start, _) in hits.items() if now - start >= WINDOW]:
            del hits[key]
    entry = hits.get((kind, who))
    if entry is None or now - entry[0] >= WINDOW:
        entry = hits[kind, who] = [now, 0]
    entry[1] += 1
    return 0 if entry[1] <= LIMITS[kind] else int(WINDOW - (now - entry[0])) + 1


def request_kind(scope: Scope) -> str:
    if scope["path"].startswith("/api/v1/admin"):
        return "admin"
    return "read" if scope["method"] in ("GET", "HEAD", "OPTIONS") else "write"


class Protection:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        async def send_protected(message: Message) -> None:
            if message["type"] == "http.response.start":
                add_headers(MutableHeaders(scope=message), scope["path"])
            await send(message)

        if scope["path"] != "/health":
            wait = seconds_to_wait(request_kind(scope), visitor(scope))
            if wait:
                return await refuse(send_protected, 429, "Слишком много запросов, подожди минуту", wait)

        declared = Headers(scope=scope).get("content-length", "0")
        if not declared.isdigit() or int(declared) > MAX_BODY:
            return await refuse(send_protected, 413, "Слишком большой запрос")

        received = 0

        async def receive_limited() -> Message:
            nonlocal received
            message = await receive()
            received += len(message.get("body", b""))
            if received > MAX_BODY:
                raise HTTPException(413, "Слишком большой запрос")
            return message

        await self.app(scope, receive_limited, send_protected)


def add_headers(headers: MutableHeaders, path: str) -> None:
    headers["X-Content-Type-Options"] = "nosniff"
    headers["X-Frame-Options"] = "DENY"
    headers["Referrer-Policy"] = "no-referrer"
    if path.startswith("/api/v1/me"):
        headers["Cache-Control"] = "no-store"  # личное не должно оседать в чужих кэшах
    if settings.env != "dev":  # в dev страница /docs берёт скрипты с CDN, а https нет
        headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
        headers["Strict-Transport-Security"] = "max-age=31536000"


async def refuse(send: Send, status: int, detail: str, retry_after: int | None = None) -> None:
    body = json.dumps({"detail": detail}, ensure_ascii=False).encode()
    headers = [(b"content-type", b"application/json"), (b"content-length", str(len(body)).encode())]
    if retry_after:
        headers.append((b"retry-after", str(retry_after).encode()))
    await send({"type": "http.response.start", "status": status, "headers": headers})
    await send({"type": "http.response.body", "body": body})
