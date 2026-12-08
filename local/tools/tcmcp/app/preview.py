"""Materialize MCP tools/list from a Selection. Used by UI and the generated server."""

from __future__ import annotations

from typing import Any

from app.catalog import TOOL_WARN_THRESHOLD, ToolSpec, tools_for_products
from app.models import BoundResources, Selection


def aliases_for(resources: BoundResources, kind: str) -> list[str]:
    if kind == "redis":
        return [r.alias for r in resources.redis if r.alias]
    if kind == "cdb":
        return [r.alias for r in resources.cdb if r.alias]
    if kind == "tdsqlc":
        return [r.alias for r in resources.tdsqlc if r.alias]
    if kind == "tke":
        return [r.alias for r in resources.tke if r.alias]
    if kind == "cos":
        return [r.alias for r in resources.cos if r.alias]
    if kind in ("cls", "topics"):
        out: list[str] = []
        for logset in resources.cls:
            for topic in logset.topics:
                if topic.alias:
                    out.append(topic.alias)
        return out
    return []


def has_resources(resources: BoundResources, kind: str) -> bool:
    return bool(aliases_for(resources, kind))


def tool_ready(tool: ToolSpec, products: list[str], resources: BoundResources) -> tuple[bool, str]:
    if tool.requires_products:
        missing = [p for p in tool.requires_products if p not in products]
        if missing:
            return False, f"Cần đồng thời bật các sản phẩm: {', '.join(missing)}"
    for kind in tool.requires_resources:
        if not has_resources(resources, kind):
            return False, f"Thiếu tài nguyên {kind} đã liên kết, sẽ không đăng ký khi tạo"
    if tool.name in ("k8s_events", "k8s_audit"):
        topics = aliases_for(resources, "topics")
        need = "events" if tool.name == "k8s_events" else "audit"
        if need not in topics:
            return False, f"Cần liên kết chủ đề CLS có bí danh {need}"
    return True, ""


def input_schema(tool: ToolSpec, selection: Selection) -> dict[str, Any]:
    props: dict[str, Any] = {}
    required: list[str] = []
    target_name = selection.project.target or "prod"
    for param in tool.params:
        schema: dict[str, Any] = {"type": param.type, "description": param.description}
        if param.type == "array":
            schema["items"] = {"type": param.items_type or "string"}
        values: list[str] | None = None
        if param.enum:
            values = list(param.enum)
        elif param.enum_from == "targets":
            values = [target_name]
        elif param.enum_from:
            values = aliases_for(selection.resources, param.enum_from)
        if values:
            schema["enum"] = values
        if param.default is not None:
            schema["default"] = param.default
        props[param.name] = schema
        if param.required:
            required.append(param.name)
    out: dict[str, Any] = {"type": "object", "properties": props}
    if required:
        out["required"] = required
    return out


def materialize(selection: Selection) -> dict[str, Any]:
    """Return tools/list-shaped payload plus grouping metadata for the UI."""
    products = list(dict.fromkeys(selection.products))
    disabled = set(selection.disabled_tools)
    candidates = tools_for_products(products)
    tools: list[dict[str, Any]] = []
    skipped: list[dict[str, Any]] = []
    registered: list[str] = []

    for spec in candidates:
        ready, reason = tool_ready(spec, products, selection.resources)
        enabled = spec.name not in disabled
        item = {
            "name": spec.name,
            "description": spec.description,
            "product": spec.product,
            "inputSchema": input_schema(spec, selection),
            "annotations": {"readOnlyHint": spec.read_only},
            "enabled": enabled,
            "ready": ready,
            "skipReason": "" if ready else reason,
        }
        if enabled and ready:
            tools.append(item)
            registered.append(spec.name)
        else:
            skipped.append(item)

    grouped: dict[str, list[dict[str, Any]]] = {}
    for item in tools + skipped:
        grouped.setdefault(item["product"], []).append(item)

    instructions = _instructions(products, registered)
    return {
        "instructions": instructions,
        "tools": tools,
        "skipped": skipped,
        "grouped": grouped,
        "registered": registered,
        "counts": {
            "products": len(products),
            "resources": _resource_count(selection.resources),
            "tools": len(tools),
            "threshold": TOOL_WARN_THRESHOLD,
        },
        "warn": len(tools) > TOOL_WARN_THRESHOLD,
        "warnMessage": (
            f"Sẽ tạo {len(tools)} công cụ, vượt {TOOL_WARN_THRESHOLD} dễ khiến mô hình bịa thông tin."
            "Nên chọn ít sản phẩm hơn hoặc tắt công cụ ít dùng ở bên phải."
            if len(tools) > TOOL_WARN_THRESHOLD
            else ""
        ),
    }


def _resource_count(resources: BoundResources) -> int:
    n = (
        len(resources.redis)
        + len(resources.cdb)
        + len(resources.tdsqlc)
        + len(resources.tke)
        + len(resources.cos)
    )
    for logset in resources.cls:
        n += len(logset.topics)
    return n


def _instructions(products: list[str], tools: list[str]) -> str:
    lines = [
        "MCP vận hành Tencent Cloud (API đám mây chỉ đọc). ID tài nguyên đã liên kết trong config, tham số công cụ chỉ dùng bí danh.",
        "Tham số thời gian dùng RFC3339. limit vượt giới hạn sẽ báo lỗi, không âm thầm cắt bớt.",
    ]
    if "tdsqlc" in products:
        lines.append(
            "TDSQL-C: dùng db_* cho cơ sở dữ liệu và bảng; dùng tdsqlc_slow_queries xem chi tiết SQL chậm,"
            "dbbrain_slow_top_sqls xem tổng hợp theo mẫu. DBBrain Product cố định là cynosdb."
        )
    if "cdb" in products:
        lines.append("CDB: công cụ cdb_*, DBBrain Product cố định là mysql.")
    if "cls" in products:
        lines.append("Nhật ký: cls_search_log / cls_histogram; topic phải dùng bí danh đã liên kết.")
    if "tke" in products:
        lines.append(
            "TKE: dùng tke_list_pods + tke_pod_logs xem nhật ký Pod hiện tại;"
            "dùng tke_list_nodes / tke_list_addons xem nút và thành phần."
        )
    if "tke" in products and "cls" in products:
        lines.append("Nhật ký container và sự kiện k8s dùng dữ liệu lịch sử CLS, không phải tail thời gian thực.")
    if "redis" in products:
        lines.append("Redis dùng API đám mây chỉ đọc, không phải lớp dữ liệu redis-cli.")
    if "cos" in products:
        lines.append("COS chỉ trả về bucket, danh sách và siêu dữ liệu đối tượng, không tải nội dung đối tượng.")
    if tools:
        lines.append("Công cụ đã đăng ký: " + ", ".join(tools))
    return "\n".join(lines)
