package domain

import "strings"

const (
	SOPLaneProduct  = "product"
	SOPLaneFrontend = "frontend"
	SOPLaneBackend  = "backend"
	SOPLaneDesign   = "design"
	SOPLaneRepair   = "repair"
	SOPLaneOther    = "other"
)

// RequirementLaneOrder is the display order for a requirement's role chains.
var RequirementLaneOrder = []string{SOPLaneProduct, SOPLaneFrontend, SOPLaneBackend}

func NormalizeSOPLane(raw string) string {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case SOPLaneProduct, "Sản phẩm", "prd":
		return SOPLaneProduct
	case SOPLaneFrontend, "front", "Frontend":
		return SOPLaneFrontend
	case SOPLaneBackend, "back", "Backend":
		return SOPLaneBackend
	case SOPLaneDesign, "Nhà thiết kế", "uiux":
		return SOPLaneDesign
	case SOPLaneRepair, "fix", "issue", "bugfix", "Sửa", "Bug":
		return SOPLaneRepair
	case SOPLaneOther:
		return SOPLaneOther
	default:
		return SOPLaneOther
	}
}

func SOPLaneLabel(lane string) string {
	switch NormalizeSOPLane(lane) {
	case SOPLaneProduct:
		return "Sản phẩm"
	case SOPLaneFrontend:
		return "Frontend"
	case SOPLaneBackend:
		return "Backend"
	case SOPLaneDesign:
		return "Nhà thiết kế"
	case SOPLaneRepair:
		return "Sửa"
	default:
		return "Khác"
	}
}

// InferSOPLane prefers the explicit field, then ID / name / generic-source tags.
func InferSOPLane(wf WorkflowDefinition) string {
	if strings.TrimSpace(wf.SOPLane) != "" {
		return NormalizeSOPLane(wf.SOPLane)
	}
	parts := []string{wf.ID, wf.Name}
	parts = append(parts, wf.Tags...)
	hay := strings.ToLower(strings.Join(parts, " "))
	switch {
	case strings.Contains(hay, "generic-product") || strings.Contains(hay, "产品交付") ||
		(strings.Contains(hay, "product") && (strings.Contains(hay, "delivery") || strings.Contains(hay, "prd"))):
		return SOPLaneProduct
	case strings.Contains(hay, "generic-frontend") || strings.Contains(hay, "前端交付") ||
		(strings.Contains(hay, "frontend") && strings.Contains(hay, "delivery")):
		return SOPLaneFrontend
	case strings.Contains(hay, "generic-design") || strings.Contains(hay, "设计交付") ||
		(strings.Contains(hay, "Nhà thiết kế") && !strings.Contains(hay, "Phát triển tính năng")):
		return SOPLaneDesign
	case strings.Contains(hay, "generic-backend") || strings.Contains(hay, "后端交付") ||
		strings.Contains(hay, "requirement-development") || strings.Contains(hay, "loopforge") ||
		strings.Contains(hay, "Phát triển tính năng"):
		return SOPLaneBackend
	case strings.Contains(hay, "issue-fix") || strings.Contains(hay, "Sửa lỗi") ||
		(strings.Contains(hay, "Sửa") && !strings.Contains(hay, "Bàn giao")):
		return SOPLaneRepair
	}
	return SOPLaneOther
}

func IsRequirementWorkItem(issue Issue) bool {
	kind := strings.ToLower(strings.TrimSpace(issue.Kind))
	source := strings.ToLower(strings.TrimSpace(issue.Source))
	if source == "gongfeng" || kind == "issue" {
		return false
	}
	return kind == "requirement" || source == "tapd" || source == "local" || source == ""
}
