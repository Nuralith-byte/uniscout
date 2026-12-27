"""Тестовый сайт на своём компьютере: собирается так же, как для интернета, но база у него своя.

Запуск: двойной клик по test-site.cmd или  py -3.12 scripts/test_site.py
Подробно: docs/12-test-site.md
"""
import os
import shutil
import socket
import subprocess
import sys
import time
import venv
import webbrowser
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[1]
BACKEND, FRONTEND = PROJECT / "backend", PROJECT / "frontend"
HOME = Path.home() / ".uniscout-test"  # вне проекта: Windows не любит пути длиннее 260 знаков
TOOLS = HOME / "python" / ("Scripts" if os.name == "nt" else "bin")
SERVER, SITE, LOCK = 8001, 4173, 8002  # не 8000 и 5173, чтобы не мешать обычному запуску


def server_env() -> dict[str, str]:
    """Перечислены все настройки: пропущенную сервер взял бы из backend/.env, а там бывают ключи основного сайта."""
    return os.environ | {
        "ENV": "test",
        "DATABASE_URL": f"sqlite:///{(HOME / 'test.db').as_posix()}",
        "CORS_ORIGINS": f"http://localhost:{SITE}",
        "SUPABASE_JWT_SECRET": "",
        "ADMIN_API_KEY": "",
        "SHEET_CSV_URLS": "",
        "CLIENT_IP_HEADER": "",
        "PYTHONUTF8": "1",
    }


def site_env() -> dict[str, str]:
    return os.environ | {
        "VITE_SITE": "test",
        "VITE_API_URL": "",  # иначе сайт брал бы данные у сервера из frontend/.env
        "API_PROXY": f"http://127.0.0.1:{SERVER}",
        "PATH": f"{TOOLS}{os.pathsep}{os.environ['PATH']}",
    }


def tool(name: str) -> str:
    return shutil.which(name, path=TOOLS) or name


def only_copy() -> socket.socket:
    """Занимает порт, пока открыто окно: дважды щёлкнуть по файлу два раза подряд легко, а база у копий одна."""
    lock = socket.socket()
    try:
        lock.bind(("127.0.0.1", LOCK))
    except OSError:
        lock.close()
        sys.exit("Тестовый сайт уже запущен в другом окне.")
    return lock


def busy(port: int) -> bool:
    try:
        socket.create_connection(("localhost", port), timeout=1).close()
    except OSError:
        return False
    return True


def step(title: str, *command: str | Path, cwd: Path, env: dict[str, str]) -> None:
    print(f"\n{title}...", flush=True)
    if subprocess.run(command, cwd=cwd, env=env).returncode:
        sys.exit(f"\nНе получилось: {title.lower()}. Причина написана выше.")


def prepare() -> None:
    first = not shutil.which("pip", path=TOOLS)
    if first:
        print("Первый запуск: скачиваю всё нужное, это займёт несколько минут.", flush=True)
        venv.create(HOME / "python", with_pip=True, clear=True)
    python, server, site = tool("python"), server_env(), site_env()
    # В первый раз видно, что загрузка идёт, дальше скачивать обычно нечего
    pip = [python, "-m", "pip", "install", "--disable-pip-version-check", *([] if first else ["-q"])]
    step("Проверяю программы", *pip, "-r", "requirements.txt", "nodejs-wheel~=24.0", cwd=BACKEND, env=server)

    (HOME / "test.db").unlink(missing_ok=True)  # каждый запуск с чистой базы
    step("Создаю базу", python, "-m", "alembic", "upgrade", "head", cwd=BACKEND, env=server)
    step("Загружаю вузы", python, "-m", "app.ingest.seed_sample", cwd=BACKEND, env=server)
    step("Загружаю гранты", python, "-m", "app.ingest.seed_scholarships", cwd=BACKEND, env=server)

    installed = FRONTEND / "node_modules" / ".package-lock.json"
    if not installed.exists() or installed.stat().st_mtime < (FRONTEND / "package-lock.json").stat().st_mtime:
        step("Скачиваю библиотеки сайта", tool("npm"), "ci", "--no-audit", "--no-fund", cwd=FRONTEND, env=site)
    step("Собираю сайт", tool("npm"), "run", "build", "--silent", "--", "--logLevel", "warn", cwd=FRONTEND, env=site)


def serve() -> None:
    # node из самого пакета, а не из Scripts: там обёртка, и после её остановки node продолжил бы работать
    node = next((HOME / "python").glob(f"**/nodejs_wheel/**/node{'.exe' if os.name == 'nt' else ''}"))
    vite = FRONTEND / "node_modules" / "vite" / "bin" / "vite.js"
    programs = [
        subprocess.Popen(
            [tool("python"), "-m", "uvicorn", "app.main:app", "--port", str(SERVER), "--log-level", "warning"],
            cwd=BACKEND, env=server_env(),
        ),
        subprocess.Popen(
            [node, vite, "preview", "--port", str(SITE), "--strictPort", "--logLevel", "warn"],
            cwd=FRONTEND, env=site_env(),
        ),
    ]
    try:
        opened = False
        while all(p.poll() is None for p in programs):
            if not opened and busy(SERVER) and busy(SITE):
                opened = webbrowser.open(f"http://localhost:{SITE}") or True
                print(f"\nГотово: http://localhost:{SITE}\nЧтобы остановить, закрой это окно.", flush=True)
            time.sleep(0.5)
        sys.exit("\nТестовый сайт остановился. Причина написана выше.")
    except KeyboardInterrupt:
        print("\nТестовый сайт остановлен.")
    finally:
        for program in programs:
            program.terminate()


if __name__ == "__main__":
    with only_copy():
        for port in (SERVER, SITE):
            if busy(port):
                sys.exit(f"Порт {port} занят другой программой. Закрой её и запусти снова.")
        prepare()
        serve()
