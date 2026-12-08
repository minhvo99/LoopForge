const levels = {
  none: { label: "Đóng", icon: "sparkles", detail: "Không sử dụng lý do bổ sung." },
  thinking: { label: "Kích hoạt", icon: "brain", detail: "Bật chế độ suy nghĩ." },
  minimal: { label: "thấp nhất", icon: "effort-low", detail: "Chỉ lý luận tối thiểu, ưu tiên quay lại càng sớm càng tốt." },
  low: { label: "Thấp", icon: "effort-low", detail: "Ưu tiên tốc độ phản hồi, phù hợp với những bài toán đơn giản." },
  medium: { label: "Trung bình", icon: "effort-medium", detail: "Có tính đến cả tốc độ phản hồi và độ sâu lý luận." },
  high: { label: "Cao", icon: "brain", detail: "Lý luận đầy đủ hơn, phù hợp với các bài toán phức tạp." },
  xhigh: { label: "Cao hơn", icon: "search", detail: "Đầu tư nhiều thời gian hơn cho việc suy luận, phù hợp với những nhiệm vụ khó khăn." },
  max: { label: "cao nhất", icon: "effort-max", detail: "Việc sử dụng cường độ tư duy cao nhất được mô hình hỗ trợ có thể mất nhiều thời gian hơn." },
  ultra: { label: "Cực đoan", icon: "effort-max", detail: "Sử dụng sức mạnh lý luận cực độ, có thể mất nhiều thời gian hơn." },
  ultracode: { label: "Cực đoan", icon: "effort-max", detail: "Việc sử dụng cường độ tư duy ultracode của mô hình có thể mất nhiều thời gian hơn." },
};

export function modelEffort(model, value) {
  return model?.efforts?.includes(value) ? value : "";
}

export function knownEffort(value) {
  return typeof value === "string" && Object.hasOwn(levels, value) ? value : "";
}

export function effortOptions(model) {
  return [
    { id: "", label: "Mặc định", icon: "sparkles", detail: "Sử dụng cường độ tư duy mặc định của mô hình hiện tại." },
    ...(model?.efforts || []).filter(knownEffort).map((id) => ({ id, ...levels[id] })),
  ];
}
