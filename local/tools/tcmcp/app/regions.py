"""Tencent Cloud regions shown in the Initializr picker."""

from __future__ import annotations

REGIONS: tuple[tuple[str, str], ...] = (
    ("ap-guangzhou", "Quảng Châu"),
    ("ap-shanghai", "Thượng Hải"),
    ("ap-nanjing", "Nam Kinh"),
    ("ap-beijing", "Bắc Kinh"),
    ("ap-chengdu", "Thành Đô"),
    ("ap-chongqing", "Trùng Khánh"),
    ("ap-hongkong", "Hồng Kông, Trung Quốc"),
    ("ap-singapore", "Singapore"),
    ("ap-tokyo", "Tokyo"),
    ("ap-seoul", "Seoul"),
    ("ap-bangkok", "Bangkok"),
    ("ap-jakarta", "Jakarta"),
    ("ap-mumbai", "Mumbai"),
    ("na-ashburn", "Virginia"),
    ("na-siliconvalley", "Thung lũng Silicon"),
    ("eu-frankfurt", "Frankfurt"),
    ("sa-saopaulo", "São Paulo"),
)


def public_regions() -> list[dict[str, str]]:
    return [{"id": rid, "name": name} for rid, name in REGIONS]
