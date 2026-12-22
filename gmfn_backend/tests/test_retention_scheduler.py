from app import main


class _DummySession:
    def close(self):
        pass


def test_recorded_inspection_cleanup_does_not_run_unrelated_cleanup(monkeypatch):
    calls = []
    monkeypatch.setenv("GMFN_RECORDED_PRODUCT_INSPECTION_ENABLED", "true")
    monkeypatch.setenv("GSN_ENABLE_SPOTLIGHT_RETENTION_LOOP", "0")
    monkeypatch.setattr(main, "SessionLocal", lambda: _DummySession())
    monkeypatch.setattr(
        main,
        "process_marketplace_media_deletion_tasks",
        lambda *args, **kwargs: calls.append("marketplace") or [],
    )
    monkeypatch.setattr(
        main,
        "compact_expired_spotlight_payloads",
        lambda *args, **kwargs: calls.append("spotlight") or {},
    )
    monkeypatch.setattr(
        main,
        "notify_expiring_recorded_inspections",
        lambda *args, **kwargs: calls.append("inspection_warning")
        or {"scanned": 0, "notified": 0, "skipped": 0},
    )
    monkeypatch.setattr(
        main,
        "compact_expired_recorded_inspection_media",
        lambda *args, **kwargs: calls.append("inspection_delete")
        or {"scanned": 0, "deleted": 0, "failed": 0},
    )

    assert main._retention_scheduler_enabled() is True
    main._compact_expired_spotlights_once()

    assert calls == ["inspection_warning", "inspection_delete"]


def test_spotlight_cleanup_remains_available_without_inspection_cleanup(monkeypatch):
    calls = []
    monkeypatch.setenv("GMFN_RECORDED_PRODUCT_INSPECTION_ENABLED", "0")
    monkeypatch.setenv("GSN_ENABLE_SPOTLIGHT_RETENTION_LOOP", "true")
    monkeypatch.setattr(main, "SessionLocal", lambda: _DummySession())
    monkeypatch.setattr(
        main,
        "process_marketplace_media_deletion_tasks",
        lambda *args, **kwargs: calls.append("marketplace") or [],
    )
    monkeypatch.setattr(
        main,
        "expire_storage_leases",
        lambda *args, **kwargs: calls.append("storage_leases") or {
            "scanned": 0,
            "deleted": 0,
            "deletion_pending": 0,
        },
    )
    monkeypatch.setattr(
        main,
        "compact_expired_spotlight_payloads",
        lambda *args, **kwargs: calls.append("spotlight")
        or {
            "scanned_campaigns": 0,
            "campaigns_compacted": 0,
            "placement_rows_deleted": 0,
            "content_versions_scrubbed": 0,
            "media_cleanup": [],
        },
    )
    monkeypatch.setattr(
        main,
        "notify_expiring_recorded_inspections",
        lambda *args, **kwargs: calls.append("inspection_warning") or {},
    )
    monkeypatch.setattr(
        main,
        "compact_expired_recorded_inspection_media",
        lambda *args, **kwargs: calls.append("inspection_delete") or {},
    )

    main._compact_expired_spotlights_once()

    assert calls == ["marketplace", "storage_leases", "spotlight"]
