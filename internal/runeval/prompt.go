package runeval

import (
	"encoding/json"
	"fmt"
	"strings"

	"agentflow/internal/domain"
	"agentflow/internal/locale"
)

func BuildPrompt(policy domain.RunEvalPolicy, facts domain.RunEvalFacts, languages ...locale.Language) (system, user string) {
	policy = domain.EffectiveRunEvalPolicy(policy)
	if len(languages) > 0 && languages[0] == locale.English {
		return englishPrompt(policy, facts)
	}
	var b strings.Builder
	b.WriteString("Bạn là người đánh giá lượt chạy LOOP của AgentFlow. Dựa trên facts có cấu trúc và bản tóm tắt trace được cung cấp, chấm điểm lượt chạy này theo quy tắc nền tảng và đề xuất cải tiến có thể thực hiện.\n")
	b.WriteString("Chỉ xuất một đối tượng JSON, không dùng Markdown. Các trường:\n")
	b.WriteString(`{"dimensions":{`)
	for i, dim := range policy.Dimensions {
		if i > 0 {
			b.WriteString(",")
		}
		b.WriteString(`"` + dim.ID + `":0`)
	}
	b.WriteString(`},"findings":[{"severity":"warn","dimension":"control","nodeId":"","ruleId":"","message":"","evidence":""}],"summary":"","recommendations":[]}` + "\n")
	b.WriteString("Quy tắc:\n")
	b.WriteString(fmt.Sprintf("- Ngưỡng chấp nhận là %d điểm. Mỗi mục trong dimensions phải là số nguyên từ 0 đến 100 và phải có đủ mọi chiều đánh giá. Máy chủ tính tổng điểm theo trọng số.\n", policy.Threshold))
	b.WriteString("- Viết findings bằng tiếng Việt, chỉ rõ nodeId và digest seq / event cụ thể. severity chỉ được là info/warn/error.\n")
	b.WriteString("- Viết summary bằng tiếng Việt ngắn gọn: kết luận chất lượng lượt chạy trước, rồi nêu vấn đề ảnh hưởng lớn nhất hoặc hành động tiếp theo. Không liệt kê lại mọi điểm số.\n")
	b.WriteString("- recommendations có thể rỗng. Mỗi mục có title bằng tiếng Việt (một câu nêu rõ cần sửa gì) và rationale (nêu căn cứ và lý do). Không dùng mã thao tác làm title.\n")
	b.WriteString("- Đề xuất có thể ghi ngược phải có targetId thực và toàn bộ nội dung sửa đổi. Lấy targetId và nodeId từ facts. Nếu chưa có sửa đổi thực thi được, chỉ cung cấp title, rationale và nodeId liên quan.\n")
	b.WriteString("- Điều chỉnh chính sách nút: target=workflow, action=update_node, nodeId, set; set chỉ chứa các trường maxAttempts/maxReworks/onFailure/retryStrategy cần cập nhật.\n")
	b.WriteString("- Bổ sung mô tả nhiệm vụ của vai trò: target=agent, action=append_task_prompt, text; điền toàn bộ nội dung thực tế cần thêm vào text.\n")
	b.WriteString("- Sửa cổng kiểm tra của vai trò: target=agent, action=upsert_gate, gate; gate chứa id/name/mode/required và stage/commands/executionScope/onFailure phù hợp. Để xóa cổng, dùng action=remove_gate và cung cấp gate.id.\n")
	b.WriteString("- Không viết lại toàn bộ LOOP hay vai trò, không sửa cạnh hay xóa nút.\n")
	b.WriteString("Các chiều đánh giá:\n")
	for _, dim := range policy.Dimensions {
		b.WriteString(fmt.Sprintf("- %s（%s，trọng số %d）：%s\n", dim.ID, dim.Name, dim.Weight, dim.Question))
	}
	raw, _ := json.Marshal(facts)
	return b.String(), "Đánh giá lượt chạy LOOP này. facts=" + string(raw)
}

func ParseModelResult(raw string, policy domain.RunEvalPolicy) (domain.RunEvalResult, error) {
	policy = domain.EffectiveRunEvalPolicy(policy)
	body := extractJSONObject(raw)
	if body == "" {
		return domain.RunEvalResult{}, fmt.Errorf("model did not return JSON")
	}
	var parsed struct {
		Summary         string                         `json:"summary"`
		Dimensions      map[string]int                 `json:"dimensions"`
		Findings        []domain.RunEvalFinding        `json:"findings"`
		Recommendations []domain.RunEvalRecommendation `json:"recommendations"`
	}
	if err := json.Unmarshal([]byte(body), &parsed); err != nil {
		return domain.RunEvalResult{}, fmt.Errorf("invalid eval JSON: %w", err)
	}
	if strings.TrimSpace(parsed.Summary) == "" {
		return domain.RunEvalResult{}, fmt.Errorf("eval summary is required")
	}
	score, dims, err := domain.ScoreRunEvalDimensions(policy, parsed.Dimensions)
	if err != nil {
		return domain.RunEvalResult{}, err
	}
	recs := make([]domain.RunEvalRecommendation, 0, len(parsed.Recommendations))
	for i, rec := range parsed.Recommendations {
		rec = normalizeRecommendation(rec, i)
		recs = append(recs, rec)
	}
	return domain.RunEvalResult{
		Score:           score,
		Passed:          score >= policy.Threshold,
		Dimensions:      dims,
		Findings:        parsed.Findings,
		Summary:         strings.TrimSpace(parsed.Summary),
		Recommendations: recs,
	}, nil
}

func normalizeRecommendation(rec domain.RunEvalRecommendation, index int) domain.RunEvalRecommendation {
	if strings.TrimSpace(rec.ID) == "" {
		rec.ID = fmt.Sprintf("rec-%d", index+1)
	}
	rec.Target = strings.ToLower(strings.TrimSpace(rec.Target))
	rec.Action = strings.TrimSpace(rec.Action)
	if rec.Status == "" {
		rec.Status = domain.RunEvalRecPending
	}
	if rec.Target == "" {
		switch {
		case strings.HasPrefix(domain.NormalizeRunEvalAction("", rec.Action), "agent."):
			rec.Target = "agent"
		case rec.NodeID != "" || rec.Gate != nil:
			rec.Target = "workflow"
		}
	}
	return rec
}

func extractJSONObject(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return ""
	}
	if strings.HasPrefix(raw, "```") {
		raw = strings.TrimPrefix(raw, "```json")
		raw = strings.TrimPrefix(raw, "```JSON")
		raw = strings.TrimPrefix(raw, "```")
		if i := strings.LastIndex(raw, "```"); i >= 0 {
			raw = raw[:i]
		}
		raw = strings.TrimSpace(raw)
	}
	start := strings.Index(raw, "{")
	end := strings.LastIndex(raw, "}")
	if start < 0 || end <= start {
		return ""
	}
	return raw[start : end+1]
}
