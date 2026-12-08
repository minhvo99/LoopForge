package procwatch

import (
	"context"
	"errors"
	"testing"
	"time"
)

func TestStopErrorClassifiesCause(t *testing.T) {
	base := errors.New("signal: killed")
	opts := Options{Label: "Sao chép kho web", Stall: 90 * time.Second, StallEnv: "STALL_ENV", Timeout: 10 * time.Minute}
	cases := []struct {
		name    string
		cause   error
		stopped bool
		want    string
	}{
		{"stalled", errStalled, true, "Sao chép kho web không có đầu ra trong 1m30s, được xác định là bị treo và đã dừng(có thể dùng STALL_ENV để điều chỉnh): signal: killed"},
		{"timeout", errTimeout, true, "Sao chép kho web chưa hoàn tất sau 10m0s, đã dừng: signal: killed"},
		{"caller deadline", context.DeadlineExceeded, true, "Sao chép kho web chưa hoàn tất trong thời hạn của bên gọi (đã chạy 3s), đã dừng: signal: killed"},
		{"plain exit", nil, false, "signal: killed"},
		{"caller canceled", context.Canceled, false, "signal: killed"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := stopError(tc.cause, opts, 3*time.Second, base)
			if Stopped(got) != tc.stopped {
				t.Fatalf("Stopped = %v, want %v (%v)", Stopped(got), tc.stopped, got)
			}
			if !errors.Is(got, base) {
				t.Fatalf("stopError lost the original error: %v", got)
			}
			if got.Error() != tc.want {
				t.Fatalf("error = %q, want %q", got.Error(), tc.want)
			}
		})
	}
}

func TestFailureMessageAppendsLastLines(t *testing.T) {
	err := errors.New("exit status 128")
	if got, want := failureMessage("Dựng ảnh", 2*time.Second, err, ""), "Dựng ảnh thất bại (mất 2s):exit status 128"; got != want {
		t.Fatalf("no tail = %q, want %q", got, want)
	}
	got := failureMessage("Dựng ảnh", 2*time.Second, err, "a\nb\nc\nd")
	if want := "Dựng ảnh thất bại (mất 2s):exit status 128\nb\nc\nd"; got != want {
		t.Fatalf("with tail = %q, want %q", got, want)
	}
}
