from pathlib import Path

WEB = Path(__file__).resolve().parents[1] / "web" / "src"


def test_wizard_and_schema_inspector_exist():
    app = (WEB / "App.tsx").read_text()
    inspector = (WEB / "components" / "SchemaInspector.tsx").read_text()
    assert "Dự án và sản phẩm" in app
    assert "Liên kết tài nguyên đám mây" in app
    assert "Liên kết Redis" in app
    assert "MCP Schema" in app
    assert "previewSchema" in app
    assert "disabled_tools" in app
    assert 'label="Truyền tải"' not in app
    assert "setTransport" not in app
    assert "Cài đặt và triển khai" in app
    assert "Docker Server" in app
    assert "TCMCP_AUTH_TOKEN" in app
    assert "Sao chép lệnh khởi động" in app
    assert "Sao chép cấu hình HTTP" in app
    assert "Sao chép cấu hình" in app
    assert "mcpConfigCopy" in app
    assert "Khi sao chép sẽ kèm khóa vừa nhập" in app
    assert "Theo sản phẩm" in inspector
    assert "Danh sách phẳng" in inspector
    assert "Xem JSON gốc" in inspector
    assert "enum" in inspector
