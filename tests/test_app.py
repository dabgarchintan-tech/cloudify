"""Local checks that never contact weather providers or write to the user database."""

import re
import secrets
from pathlib import Path

import pytest
from sqlalchemy import inspect, text

from app import create_app
from app.extensions import db


@pytest.fixture
def app():
    return create_app({"APP_ENV": "testing", "SECRET_KEY": "test-only-marker"})


def test_public_dashboard(app):
    response = app.test_client().get("/")
    assert response.status_code == 200
    html = response.get_data(as_text=True)
    assert "Cloudify" in html and 'id="air"' in html
    assert "test-only-marker" not in html
    assert "data-backgrounds=\"/static/assets/backgrounds/\"" in html
    scripts = re.findall(r'<script defer src="/static/js/(.*?)\.js"', html)
    assert scripts == ["cache", "api", "weather", "theme", "main",
                       "aqiUtils", "airQuality", "search"]
    assert 'href="/static/css/styles.css"' in html
    assert 'href="/static/assets/icons/cloudify.svg"' in html


def test_health(app):
    response = app.test_client().get("/api/health")
    assert response.status_code == 200
    assert response.json == {"status": "ok"}


@pytest.mark.parametrize("path", [
    "/.env", "/instance/cloudify.sqlite3", "/app/config.py", "/.backups/before-flask.zip"
])
def test_private_files_are_not_served(app, path):
    assert app.test_client().get(path).status_code == 404


def test_static_resources(app):
    client = app.test_client()
    root = Path(app.static_folder)
    names = {path.stem for path in (root / "assets/backgrounds").glob("*.jpg")}
    assert names == {"cloudy", "night", "rainy", "snowy", "sunny", "thunderstorm"}
    for path in root.rglob("*"):
        if path.is_file():
            url = "/static/" + path.relative_to(root).as_posix()
            with client.get(url) as response:
                assert response.status_code == 200, url
                assert response.data == path.read_bytes(), url


def test_sqlite_isolation(app):
    with app.app_context():
        assert db.engine.url.database == ":memory:"
        assert db.session.scalar(text("SELECT 1")) == 1
        assert inspect(db.engine).get_table_names() == []
        assert "migrate" in app.extensions


def test_development_database(monkeypatch, tmp_path):
    database = tmp_path / "cloudify.sqlite3"
    monkeypatch.setenv("DATABASE_URL", "sqlite:///" + database.as_posix())
    app = create_app({"APP_ENV": "development"})
    with app.app_context():
        assert db.session.scalar(text("SELECT 1")) == 1
        assert database.is_file()
    with app.app_context():
        db.engine.dispose()


def test_production_configuration(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "sqlite:///:memory:")
    monkeypatch.setenv("SECRET_KEY", "")
    with pytest.raises(RuntimeError, match="SECRET_KEY"):
        create_app({"APP_ENV": "production"})
    monkeypatch.setenv("SECRET_KEY", "test-only-marker")
    with pytest.raises(RuntimeError, match="SECRET_KEY"):
        create_app({"APP_ENV": "production"})
    monkeypatch.setenv("SECRET_KEY", secrets.token_hex(32))
    app = create_app({"APP_ENV": "production", "DEBUG": True})
    assert not app.debug
    assert app.config["SESSION_COOKIE_SECURE"]


def test_unknown_environment():
    with pytest.raises(ValueError, match="APP_ENV"):
        create_app({"APP_ENV": "invalid"})

def test_api_policy(app, monkeypatch):
    monkeypatch.setattr("app.security.monotonic", lambda: 100)
    client = app.test_client()
    path = "/api/health"
    assert client.get(path + "?extra=1").status_code == 400
    assert client.get(path, data="unexpected").status_code == 400
    assert client.get(path, headers={"Sec-Fetch-Site": "cross-site"}).status_code == 403
    response = client.options(path, headers={"Origin": "https://other.invalid"})
    assert "Access-Control-Allow-Origin" not in response.headers
    for _ in range(116):
        assert client.get(path).status_code == 200
    limited = client.get(path, headers={"X-Forwarded-For": "192.0.2.1"})
    assert limited.status_code == 429
    assert limited.headers["Retry-After"] == "60"
    assert client.get(path, environ_overrides={"REMOTE_ADDR": "192.0.2.2"}).status_code == 200
    monkeypatch.setattr("app.security.monotonic", lambda: 160)
    assert client.get(path).status_code == 200


def test_static_policy(app, tmp_path):
    app.static_folder = str(tmp_path)
    for name in [".env", "credentials.json", ".hidden.js", "app.js.map", "private.key"]:
        (tmp_path / name).write_text("private")
        assert app.test_client().get("/static/" + name).status_code == 404
    headers = app.test_client().get("/").headers
    assert "script-src 'self'" in headers["Content-Security-Policy"]
    assert headers["Referrer-Policy"] == "no-referrer"


def test_failure_redaction(monkeypatch, caplog):
    marker = secrets.token_hex(32)
    monkeypatch.setenv("SECRET_KEY", marker)
    monkeypatch.setenv("DATABASE_URL", "sqlite:///:memory:")
    app = create_app({"APP_ENV": "production"})

    @app.get("/failure")
    def fail():
        raise RuntimeError(marker)

    client = app.test_client()
    for path, status in [("/", 200), ("/api/health", 200), ("/failure", 500)]:
        response = client.get(path)
        assert response.status_code == status
        assert marker.encode() not in response.data
        assert marker not in str(response.headers)
    assert marker not in caplog.text
    monkeypatch.setenv("DATABASE_URL", "sqlite://user:" + marker + "@localhost/bad")
    with pytest.raises(RuntimeError, match="DATABASE_URL") as exc:
        create_app({"APP_ENV": "production"})
    assert marker not in str(exc.value)
