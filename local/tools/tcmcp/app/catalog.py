"""Product → tool catalog. Single source of truth for UI, preview, and zip."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Literal

from app.regions import public_regions

ParamType = Literal["string", "integer", "array"]
EnumFrom = Literal[
    "targets",
    "topics",
    "redis",
    "cdb",
    "tdsqlc",
    "tke",
    "cos",
]


@dataclass(frozen=True)
class Param:
    name: str
    type: ParamType
    description: str
    required: bool = False
    enum: tuple[str, ...] | None = None
    enum_from: EnumFrom | None = None
    default: Any = None
    items_type: str | None = None


@dataclass(frozen=True)
class ToolSpec:
    name: str
    product: str
    description: str
    params: tuple[Param, ...] = ()
    requires_resources: tuple[str, ...] = ()
    requires_products: tuple[str, ...] = ()
    read_only: bool = True


@dataclass(frozen=True)
class ProductSpec:
    id: str
    name: str
    description: str
    color: str


PRODUCTS: tuple[ProductSpec, ...] = (
    ProductSpec("redis", "Redis", "Chi tiết phiên bản, nhật ký chậm và tham số (API đám mây chỉ đọc)", "#e85d4c"),
    ProductSpec("cdb", "CDB", "Siêu dữ liệu cơ sở dữ liệu MySQL đám mây, SQL chậm và DBBrain", "#3d8bfd"),
    ProductSpec("tdsqlc", "TDSQL-C", "Cấu trúc cụm CynosDB, cơ sở dữ liệu, bảng và DBBrain (Product=cynosdb)", "#2ec27e"),
    ProductSpec("tke", "TKE", "Cụm, nút, nhật ký Pod, thành phần và công tắc nhật ký (tương ứng TKEX / TKE)", "#c084fc"),
    ProductSpec("cls", "CLS", "Tìm nhật ký, trường chỉ mục và biểu đồ tần suất", "#f5a524"),
    ProductSpec("cos", "COS", "Bucket lưu trữ, danh sách và siêu dữ liệu đối tượng (chỉ đọc, không tải nội dung đối tượng)", "#00a4ff"),
)

TARGET = Param(
    "target",
    "string",
    "Bí danh môi trường đích (khóa targets trong config)",
    required=True,
    enum_from="targets",
)

RFC_START = Param("startTime", "string", "Thời gian bắt đầu, RFC3339, ví dụ 2026-08-04T15:00:00+08:00")
RFC_END = Param("endTime", "string", "Thời gian kết thúc, RFC3339. Bỏ qua để dùng thời gian hiện tại")
LIMIT = Param("limit", "integer", "Số bản ghi trả về; báo lỗi ngay nếu vượt giới hạn, không âm thầm cắt bớt")


def _dbbrain(prefix: str, catalog_product: str, engine: str, instance_enum: EnumFrom) -> tuple[ToolSpec, ...]:
    inst = Param(
        "instance",
        "string",
        "Bí danh phiên bản đã liên kết (ID phiên bản nằm trong config, mô hình không tự điền)",
        required=True,
        enum_from=instance_enum,
    )
    engine_note = (
        "Product của DBBrain được cố định là "
        f"{engine}, không dùng làm tham số đầu vào công cụ."
    )
    return (
        ToolSpec(
            f"{prefix}dbbrain_health_score",
            catalog_product,
            f"Điểm sức khỏe phiên bản và các mục bị trừ điểm. {engine_note}",
            (TARGET, inst, RFC_START, RFC_END),
            requires_resources=(instance_enum,),
        ),
        ToolSpec(
            f"{prefix}dbbrain_diag_events",
            catalog_product,
            f"Lịch sử sự kiện chẩn đoán (deadlock, quét toàn bảng, SQL chậm, v.v.). Chỉ giữ 30 ngày gần nhất. {engine_note}",
            (
                TARGET,
                inst,
                RFC_START,
                RFC_END,
                Param("limit", "integer", "Số bản ghi trả về, mặc định 20, tối đa 50"),
                Param(
                    "severities",
                    "array",
                    "Mức rủi ro: 1 nguy kịch, 2 nghiêm trọng, 3 cảnh báo, 4 thông báo, 5 khỏe mạnh",
                    items_type="integer",
                ),
            ),
            requires_resources=(instance_enum,),
        ),
        ToolSpec(
            f"{prefix}dbbrain_diag_event_detail",
            catalog_product,
            "Chi tiết một sự kiện chẩn đoán: vấn đề, mức nghiêm trọng và đề xuất xử lý. eventId lấy từ diag_events.",
            (
                TARGET,
                inst,
                Param("eventId", "integer", "ID sự kiện", required=True),
            ),
            requires_resources=(instance_enum,),
        ),
        ToolSpec(
            f"{prefix}dbbrain_process_list",
            catalog_product,
            "Phiên hiện tại và SQL đang thực thi, dùng để kiểm tra chờ khóa và giao dịch kéo dài.",
            (
                TARGET,
                inst,
                Param("db", "string", "Lọc theo tên cơ sở dữ liệu"),
                Param("user", "string", "Lọc theo tài khoản"),
                Param("host", "string", "Lọc theo máy nguồn"),
                Param("minSeconds", "integer", "Chỉ xem phiên thực thi lâu hơn số giây này"),
                Param("limit", "integer", "Số bản ghi trả về, mặc định 100, tối đa 100"),
            ),
            requires_resources=(instance_enum,),
        ),
        ToolSpec(
            f"{prefix}dbbrain_slow_top_sqls",
            catalog_product,
            "Xếp hạng truy vấn chậm được tổng hợp theo mẫu SQL. Khoảng thời gian không quá 7 ngày.",
            (
                TARGET,
                inst,
                Param("startTime", "string", "Thời gian bắt đầu, RFC3339. Khoảng thời gian không quá 7 ngày", required=True),
                Param("endTime", "string", "Thời gian kết thúc, RFC3339", required=True),
                Param("limit", "integer", "Số bản ghi trả về, mặc định 20, tối đa 100"),
                Param(
                    "sortBy",
                    "string",
                    "Trường sắp xếp, mặc định QueryTime",
                    enum=("QueryTime", "ExecTimes", "RowsSent", "LockTime", "RowsExamined"),
                    default="QueryTime",
                ),
            ),
            requires_resources=(instance_enum,),
        ),
        ToolSpec(
            f"{prefix}dbbrain_sql_advice",
            catalog_product,
            "Đề xuất chỉ mục và ước tính lợi ích cho một câu SQL. Không thực thi SQL.",
            (
                TARGET,
                inst,
                Param("sql", "string", "SQL cần phân tích", required=True),
                Param("schema", "string", "Tên cơ sở dữ liệu"),
            ),
            requires_resources=(instance_enum,),
        ),
    )


TOOLS: tuple[ToolSpec, ...] = (
    ToolSpec(
        "ping",
        "common",
        "Tự kiểm tra kết nối. Trả về phiên bản dịch vụ, sản phẩm đã cấu hình và bí danh tài nguyên, không truy cập dịch vụ phía sau.",
        (TARGET,),
        requires_resources=(),
    ),
    # --- Redis ---
    ToolSpec(
        "redis_instance_detail",
        "redis",
        "Thông số, trạng thái, mạng và phiên bản của Redis đã liên kết (DescribeInstances, lọc theo InstanceId).",
        (
            TARGET,
            Param("instance", "string", "Bí danh phiên bản", required=True, enum_from="redis"),
        ),
        requires_resources=("redis",),
    ),
    ToolSpec(
        "redis_slow_logs",
        "redis",
        "Chi tiết nhật ký chậm Redis (DescribeSlowLog). ID phiên bản lấy từ config.",
        (
            TARGET,
            Param("instance", "string", "Bí danh phiên bản", required=True, enum_from="redis"),
            RFC_START,
            RFC_END,
            LIMIT,
        ),
        requires_resources=("redis",),
    ),
    ToolSpec(
        "redis_params",
        "redis",
        "Danh sách tham số hiện tại của phiên bản (DescribeInstanceParams).",
        (
            TARGET,
            Param("instance", "string", "Bí danh phiên bản", required=True, enum_from="redis"),
        ),
        requires_resources=("redis",),
    ),
    # --- CDB ---
    ToolSpec(
        "cdb_instance_detail",
        "cdb",
        "Thông số, trạng thái, địa chỉ nội bộ và phiên bản CDB. ID phiên bản lấy từ config.",
        (
            TARGET,
            Param("instance", "string", "Bí danh phiên bản", required=True, enum_from="cdb"),
        ),
        requires_resources=("cdb",),
    ),
    ToolSpec(
        "cdb_list_databases",
        "cdb",
        "Liệt kê tên cơ sở dữ liệu trên phiên bản CDB (DescribeDatabases).",
        (
            TARGET,
            Param("instance", "string", "Bí danh phiên bản", required=True, enum_from="cdb"),
        ),
        requires_resources=("cdb",),
    ),
    ToolSpec(
        "cdb_slow_queries",
        "cdb",
        "Chi tiết truy vấn chậm CDB (DescribeSlowLogs).",
        (
            TARGET,
            Param("instance", "string", "Bí danh phiên bản", required=True, enum_from="cdb"),
            RFC_START,
            RFC_END,
            LIMIT,
        ),
        requires_resources=("cdb",),
    ),
    ToolSpec(
        "cdb_error_logs",
        "cdb",
        "Nhật ký lỗi CDB (DescribeErrorLog).",
        (
            TARGET,
            Param("instance", "string", "Bí danh phiên bản", required=True, enum_from="cdb"),
            RFC_START,
            RFC_END,
            LIMIT,
        ),
        requires_resources=("cdb",),
    ),
    *_dbbrain("cdb_", "cdb", "mysql", "cdb"),
    # --- TDSQL-C ---
    ToolSpec(
        "db_cluster_detail",
        "tdsqlc",
        "Cấu trúc và thông số cụm TDSQL-C: phiên bản, trạng thái, lưu trữ, địa chỉ nội bộ và vai trò phiên bản. ID cụm lấy từ config.",
        (
            TARGET,
            Param("cluster", "string", "Bí danh cụm", required=True, enum_from="tdsqlc"),
        ),
        requires_resources=("tdsqlc",),
    ),
    ToolSpec(
        "db_list_databases",
        "tdsqlc",
        "Liệt kê tên cơ sở dữ liệu trong cụm TDSQL-C (DescribeClusterDatabases). Dùng API đám mây.",
        (
            TARGET,
            Param("cluster", "string", "Bí danh cụm", required=True, enum_from="tdsqlc"),
        ),
        requires_resources=("tdsqlc",),
    ),
    ToolSpec(
        "db_search_tables",
        "tdsqlc",
        "Tìm gần đúng bảng theo tên cơ sở dữ liệu và tên bảng (SearchClusterTables). Không gồm định nghĩa cột.",
        (
            TARGET,
            Param("cluster", "string", "Bí danh cụm", required=True, enum_from="tdsqlc"),
            Param("database", "string", "Tên cơ sở dữ liệu, bỏ qua để tìm trong tất cả cơ sở dữ liệu"),
            Param("table", "string", "Từ khóa tên bảng"),
            Param(
                "tableType",
                "string",
                "Loại bảng, mặc định all",
                enum=("all", "base_table", "view"),
                default="all",
            ),
        ),
        requires_resources=("tdsqlc",),
    ),
    ToolSpec(
        "tdsqlc_slow_queries",
        "tdsqlc",
        "Chi tiết gốc SQL chậm (DescribeInstanceSlowQueries). ID phiên bản lấy từ config.",
        (
            TARGET,
            Param("cluster", "string", "Bí danh cụm", required=True, enum_from="tdsqlc"),
            RFC_START,
            RFC_END,
            LIMIT,
            Param("sqlText", "string", "Lọc theo nội dung SQL"),
        ),
        requires_resources=("tdsqlc",),
    ),
    ToolSpec(
        "tdsqlc_error_logs",
        "tdsqlc",
        "Nhật ký lỗi phiên bản (DescribeInstanceErrorLogs).",
        (
            TARGET,
            Param("cluster", "string", "Bí danh cụm", required=True, enum_from="tdsqlc"),
            RFC_START,
            RFC_END,
            LIMIT,
        ),
        requires_resources=("tdsqlc",),
    ),
    ToolSpec(
        "dbbrain_top_space_tables",
        "tdsqlc",
        "Các bảng chiếm nhiều dung lượng nhất. DBBrain Product được cố định là cynosdb.",
        (
            TARGET,
            Param("instance", "string", "Bí danh cụm/phiên bản", required=True, enum_from="tdsqlc"),
            Param("limit", "integer", "Số bản ghi trả về, mặc định 20, tối đa 100"),
            Param(
                "sortBy",
                "string",
                "Trường sắp xếp",
                enum=("TotalLength", "DataLength", "IndexLength", "DataFree", "FragRatio", "TableRows"),
                default="TotalLength",
            ),
        ),
        requires_resources=("tdsqlc",),
    ),
    ToolSpec(
        "dbbrain_slow_log_time_series",
        "tdsqlc",
        "Phân bố số nhật ký chậm theo thời gian (khoảng thời gian không quá 7 ngày). Product=cynosdb.",
        (
            TARGET,
            Param("instance", "string", "Bí danh cụm/phiên bản", required=True, enum_from="tdsqlc"),
            Param("startTime", "string", "Thời gian bắt đầu, RFC3339", required=True),
            Param("endTime", "string", "Thời gian kết thúc, RFC3339", required=True),
        ),
        requires_resources=("tdsqlc",),
    ),
    *_dbbrain("", "tdsqlc", "cynosdb", "tdsqlc"),
    # --- TKE ---
    ToolSpec(
        "tke_cluster_detail",
        "tke",
        "Tổng quan trạng thái, phiên bản, mạng và nút của cụm TKE đã liên kết. ID cụm lấy từ config.",
        (
            TARGET,
            Param("cluster", "string", "Bí danh cụm", required=True, enum_from="tke"),
        ),
        requires_resources=("tke",),
    ),
    ToolSpec(
        "tke_cluster_status",
        "tke",
        "Tổng hợp trạng thái hoạt động của cụm và sức khỏe nút (DescribeClusterStatus).",
        (
            TARGET,
            Param("cluster", "string", "Bí danh cụm", required=True, enum_from="tke"),
        ),
        requires_resources=("tke",),
    ),
    ToolSpec(
        "tke_list_nodes",
        "tke",
        "Liệt kê nút của cụm: IP, trạng thái, nhóm nút, trạng thái khóa lập lịch (DescribeClusterInstances).",
        (
            TARGET,
            Param("cluster", "string", "Bí danh cụm", required=True, enum_from="tke"),
            Param("nodePoolId", "string", "Lọc theo ID nhóm nút, có thể để trống"),
            Param("offset", "integer", "Độ lệch phân trang, mặc định 0"),
            LIMIT,
        ),
        requires_resources=("tke",),
    ),
    ToolSpec(
        "tke_list_node_pools",
        "tke",
        "Liệt kê nhóm nút của cụm, gồm loại gốc / thường / siêu / bên thứ ba (DescribeNodePools + DescribeClusterNodePools).",
        (
            TARGET,
            Param("cluster", "string", "Bí danh cụm", required=True, enum_from="tke"),
        ),
        requires_resources=("tke",),
    ),
    ToolSpec(
        "tke_node_pool_detail",
        "tke",
        "Chi tiết một nhóm nút. Nhóm thường dùng DescribeClusterNodePoolDetail, nhóm gốc dùng DescribeNodePools.",
        (
            TARGET,
            Param("cluster", "string", "Bí danh cụm", required=True, enum_from="tke"),
            Param("nodePoolId", "string", "ID nhóm nút, ví dụ np-xxxx", required=True),
        ),
        requires_resources=("tke",),
    ),
    ToolSpec(
        "tke_list_addons",
        "tke",
        "Liệt kê thành phần đã cài trong cụm cùng phiên bản và trạng thái (DescribeAddon).",
        (
            TARGET,
            Param("cluster", "string", "Bí danh cụm", required=True, enum_from="tke"),
            Param("addon", "string", "Tên thành phần; để trống để trả về tất cả"),
        ),
        requires_resources=("tke",),
    ),
    ToolSpec(
        "tke_endpoint_status",
        "tke",
        "Kiểm tra cổng truy cập nội bộ/bên ngoài của apiserver cụm đã mở hay chưa (DescribeClusterEndpointStatus). Không trả về kubeconfig.",
        (
            TARGET,
            Param("cluster", "string", "Bí danh cụm", required=True, enum_from="tke"),
        ),
        requires_resources=("tke",),
    ),
    ToolSpec(
        "tke_log_switches",
        "tke",
        "Công tắc thu thập nhật ký kiểm toán / sự kiện / nhật ký của cụm (DescribeLogSwitches). Dùng cùng k8s_audit / k8s_events của CLS.",
        (
            TARGET,
            Param("cluster", "string", "Bí danh cụm", required=True, enum_from="tke"),
        ),
        requires_resources=("tke",),
    ),
    ToolSpec(
        "tke_list_pods",
        "tke",
        "Liệt kê Pod trong cụm (ForwardApplicationRequestV3 GET /api/v1/pods). Dùng để tìm tên pod rồi truy vấn nhật ký.",
        (
            TARGET,
            Param("cluster", "string", "Bí danh cụm", required=True, enum_from="tke"),
            Param("namespace", "string", "Namespace; để trống để áp dụng cho toàn cụm"),
            Param("labelSelector", "string", "Bộ chọn nhãn, ví dụ app=api"),
            LIMIT,
        ),
        requires_resources=("tke",),
    ),
    ToolSpec(
        "tke_pod_logs",
        "tke",
        "Đọc nhật ký gần nhất của container hiện tại trong một Pod (k8s pods/log, thời gian thực, không phải CLS).",
        (
            TARGET,
            Param("cluster", "string", "Bí danh cụm", required=True, enum_from="tke"),
            Param("pod", "string", "Tên Pod", required=True),
            Param("namespace", "string", "Namespace, mặc định default"),
            Param("container", "string", "Chỉ định tên container khi có nhiều container"),
            Param("tailLines", "integer", "Số dòng gần nhất, mặc định 200, tối đa 500"),
            Param("previous", "string", "true để đọc nhật ký của container bị lỗi trước đó", enum=("true", "false"), default="false"),
        ),
        requires_resources=("tke",),
    ),
    # --- CLS ---
    ToolSpec(
        "cls_search_log",
        "cls",
        "Tìm nhật ký CLS (SearchLog), cú pháp CQL. topic dùng bí danh, không dùng UUID.",
        (
            TARGET,
            Param("query", "string", "Câu truy vấn CQL; dùng * để tìm tất cả", required=True),
            Param("topic", "string", "Bí danh chủ đề nhật ký", required=True, enum_from="topics"),
            RFC_START,
            RFC_END,
            Param("limit", "integer", "Số bản ghi trả về, mặc định 100, tối đa 1000"),
            Param("sort", "string", "Sắp xếp theo thời gian", enum=("asc", "desc"), default="desc"),
        ),
        requires_resources=("cls",),
    ),
    ToolSpec(
        "cls_list_topics",
        "cls",
        "Liệt kê ánh xạ giữa bí danh chủ đề nhật ký đã liên kết trong môi trường này và UUID trong cấu hình.",
        (TARGET,),
        requires_resources=("cls",),
    ),
    ToolSpec(
        "cls_index_fields",
        "cls",
        "Liệt kê trường đã lập chỉ mục và kiểu của một chủ đề nhật ký. Xem thông tin này trước khi viết truy vấn.",
        (
            TARGET,
            Param("topic", "string", "Bí danh chủ đề nhật ký", required=True, enum_from="topics"),
        ),
        requires_resources=("cls",),
    ),
    ToolSpec(
        "cls_histogram",
        "cls",
        "Đếm kết quả khớp theo khoảng thời gian (DescribeLogHistogram). Xem phân bố trước rồi phân tích sâu.",
        (
            TARGET,
            Param("query", "string", "Câu truy vấn CQL; dùng * để tìm tất cả", required=True),
            Param("topic", "string", "Bí danh chủ đề nhật ký", required=True, enum_from="topics"),
            RFC_START,
            RFC_END,
            Param("interval", "string", "Khoảng chia nhóm, ví dụ 30s / 5m / 1h", default="5m"),
        ),
        requires_resources=("cls",),
    ),
    ToolSpec(
        "container_logs",
        "cls",
        "Tìm stdout lịch sử đã thu thập vào CLS theo container. Dùng tke_pod_logs để xem nhật ký thời gian thực của Pod hiện tại. Cần đồng thời bật TKE.",
        (
            TARGET,
            Param("workload", "string", "workload / tên container"),
            Param("pod", "string", "Chỉ định chính xác một tên pod"),
            Param("query", "string", "Điều kiện CQL bổ sung, ví dụ level:error"),
            RFC_START,
            RFC_END,
            LIMIT,
        ),
        requires_resources=("cls",),
        requires_products=("tke",),
    ),
    ToolSpec(
        "k8s_events",
        "cls",
        "Tìm trong chủ đề sự kiện k8s đã liên kết (bí danh events, không khả dụng nếu chưa liên kết).",
        (
            TARGET,
            Param("query", "string", "Điều kiện CQL bổ sung"),
            RFC_START,
            RFC_END,
            LIMIT,
        ),
        requires_resources=("cls",),
        requires_products=("tke",),
    ),
    ToolSpec(
        "k8s_audit",
        "cls",
        "Tìm nhật ký kiểm toán kube-apiserver (bí danh audit, không khả dụng nếu chưa liên kết).",
        (
            TARGET,
            Param("query", "string", "Ví dụ verb:update AND objectRef.resource:deployments"),
            RFC_START,
            RFC_END,
            LIMIT,
        ),
        requires_resources=("cls",),
        requires_products=("tke",),
    ),
    # --- COS ---
    ToolSpec(
        "cos_bucket_detail",
        "cos",
        "Kiểm tra bucket COS đã liên kết có tồn tại và danh tính hiện tại có quyền truy cập hay không (HeadBucket).",
        (
            TARGET,
            Param("bucket", "string", "Bí danh bucket lưu trữ", required=True, enum_from="cos"),
        ),
        requires_resources=("cos",),
    ),
    ToolSpec(
        "cos_list_objects",
        "cos",
        "Liệt kê đối tượng và tiền tố chung trong bucket COS (GetBucket/ListObjects), không đọc nội dung đối tượng.",
        (
            TARGET,
            Param("bucket", "string", "Bí danh bucket lưu trữ", required=True, enum_from="cos"),
            Param("prefix", "string", "Chỉ trả về khóa đối tượng bắt đầu bằng chuỗi này"),
            Param("delimiter", "string", "Ký tự phân cách thư mục, thường là /"),
            Param("marker", "string", "Điểm bắt đầu phân trang; dùng nextMarker được trả về lần trước"),
            Param("limit", "integer", "Tổng số đối tượng và tiền tố chung tối đa được trả về, mặc định 100, tối đa 1000"),
        ),
        requires_resources=("cos",),
    ),
    ToolSpec(
        "cos_object_metadata",
        "cos",
        "Truy vấn header phản hồi và siêu dữ liệu tùy chỉnh của đối tượng COS (HeadObject), không tải nội dung đối tượng.",
        (
            TARGET,
            Param("bucket", "string", "Bí danh bucket lưu trữ", required=True, enum_from="cos"),
            Param("key", "string", "Khóa đối tượng, ví dụ logs/2026-09-14.json", required=True),
            Param("versionId", "string", "ID phiên bản đối tượng tùy chọn"),
        ),
        requires_resources=("cos",),
    ),
)


PRODUCT_BY_ID = {p.id: p for p in PRODUCTS}
TOOL_BY_NAME = {t.name: t for t in TOOLS}

TOOL_WARN_THRESHOLD = 15


def tools_for_products(products: list[str]) -> list[ToolSpec]:
    enabled = set(products)
    out: list[ToolSpec] = []
    for tool in TOOLS:
        if tool.product == "common":
            out.append(tool)
            continue
        if tool.product not in enabled:
            continue
        if tool.requires_products and not set(tool.requires_products) <= enabled:
            continue
        out.append(tool)
    return out


def metadata() -> dict[str, Any]:
    by_product: dict[str, list[dict[str, Any]]] = {p.id: [] for p in PRODUCTS}
    by_product["common"] = []
    for tool in TOOLS:
        by_product.setdefault(tool.product, []).append(_tool_public(tool))
    return {
        "name": "Tencent Cloud MCP Initializr",
        "version": "0.1.0",
        "toolWarnThreshold": TOOL_WARN_THRESHOLD,
        "defaults": {
            "name": "demo",
            "target": "prod",
            "region": "ap-guangzhou",
        },
        "products": [
            {
                "id": p.id,
                "name": p.name,
                "description": p.description,
                "color": p.color,
                "tools": by_product.get(p.id, []),
            }
            for p in PRODUCTS
        ],
        "commonTools": by_product["common"],
        "regions": public_regions(),
    }


def _tool_public(tool: ToolSpec) -> dict[str, Any]:
    return {
        "name": tool.name,
        "description": tool.description,
        "product": tool.product,
        "requiresResources": list(tool.requires_resources),
        "requiresProducts": list(tool.requires_products),
        "readOnly": tool.read_only,
        "params": [
            {
                "name": p.name,
                "type": p.type,
                "description": p.description,
                "required": p.required,
                "enum": list(p.enum) if p.enum else None,
                "enumFrom": p.enum_from,
                "default": p.default,
            }
            for p in tool.params
        ],
    }
