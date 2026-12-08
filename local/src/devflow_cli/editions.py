"""Canonical metadata for the two independently maintained DevFlow editions."""

from typing import Dict, Tuple


DEFAULT_EDITION = "classic"
HOSTS: Tuple[str, ...] = ("codebuddy", "codex", "cursor", "claude", "pi", "dsh", "hermes")
HOST_LABELS = {
    "codebuddy": "CodeBuddy",
    "codex": "Codex",
    "cursor": "Cursor",
    "claude": "Claude Code",
    "pi": "Pi",
    "dsh": "DeepSeek Harness",
    "hermes": "Hermes Agent",
}

EDITION_SPECS: Dict[str, dict] = {
    "portable": {
        "description": "Agent Skills based portable workflow",
        "source_roots": ("skills/",),
        "hosts": ("codebuddy", "codex", "cursor", "claude", "pi", "dsh", "hermes"),
        "entrypoints": {
            "codebuddy": "/devflow",
            "codex": "$devflow",
            "cursor": "/devflow",
            "claude": "/devflow",
            "pi": "/skill:devflow",
            "dsh": "/devflow",
            "hermes": "/devflow",
        },
    },
    "classic": {
        "description": "Full host-native workflow derived from .codebuddy behavior",
        "source_roots": (".codebuddy/", ".codex/", ".cursor/", ".claude/"),
        "hosts": ("codebuddy", "codex", "cursor", "claude"),
        "entrypoints": {
            "codebuddy": "/start-devflow",
            "codex": "$devflow-codex",
            "cursor": "/start-devflow",
            "claude": "/start-devflow",
        },
    },
}

EDITIONS: Tuple[str, ...] = tuple(EDITION_SPECS)


def spec(edition: str) -> dict:
    return EDITION_SPECS[edition]


def hosts_for(edition: str) -> Tuple[str, ...]:
    """Trả về tập hợp ứng dụng chủ được một phiên bản hỗ trợ.

    Classic chỉ bao gồm ứng dụng chủ có gói gốc đầy đủ; Portable bao gồm mọi ứng dụng chủ hỗ trợ Agent Skills
    , bao gồm pi chỉ có adapter dạng khai báo.
    """
    return tuple(spec(edition).get("hosts", HOSTS))


def source_for(edition: str, host: str) -> str:
    if edition == "classic":
        return f".{host}/"
    return "skills/"


def entrypoint_for(edition: str, host: str) -> str:
    return str(spec(edition)["entrypoints"][host])


def host_label(host: str) -> str:
    return str(HOST_LABELS[host])
