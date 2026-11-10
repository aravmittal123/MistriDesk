from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import create_app


def test_built_frontend_and_api_share_origin(monkeypatch, tmp_path):
    (tmp_path / "index.html").write_text("<title>MistriDesk</title>", encoding="utf-8")
    (tmp_path / "assets").mkdir()
    (tmp_path / "assets" / "app.js").write_text("document.title='MistriDesk'", encoding="utf-8")
    monkeypatch.setattr(get_settings(), "FRONTEND_DIST", tmp_path)

    with TestClient(create_app()) as client:
        assert "<title>MistriDesk</title>" in client.get("/").text
        assert client.get("/assets/app.js").status_code == 200
        assert client.get("/api/v1/status").json()["application"] == "MistriDesk"
        assert client.get("/health").json() == {"status": "healthy"}
