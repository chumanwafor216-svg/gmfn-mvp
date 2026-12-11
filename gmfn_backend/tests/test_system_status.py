from __future__ import annotations

def test_system_status_reports_authoritative_runtime_mode(client, monkeypatch):
    monkeypatch.delenv("GMFN_DEV_MODE", raising=False)
    production = client.get("/system-status")
    assert production.status_code == 200, production.text
    assert production.json()["mode"] == "production"

    monkeypatch.setenv("GMFN_DEV_MODE", "true")
    development = client.get("/system-status")
    assert development.status_code == 200, development.text
    assert development.json()["mode"] == "dev"