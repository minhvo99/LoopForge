package domain

import "strings"

const (
	ClarificationInProgress = "in_progress"
	ClarificationReady      = "ready"
	ClarificationNeedsUser  = "needs_user"
	ClarificationAnalyzing  = "analyzing"
	ClarificationKickoff    = "Kiểm tra mô tả và mã liên quan của mục công việc này và cho tôi biết thông tin chính nào bị thiếu."
)

// ShouldResumeClarification reports whether the server should resume an AI
// clarification round without a browser. Clarification is always started by
// the user; only a round that crashed mid-analysis is picked up again.
func ShouldResumeClarification(issue Issue) bool {
	return strings.TrimSpace(issue.ID) != "" && issue.Clarification.Status == ClarificationAnalyzing
}
