package grab

import (
	"strings"
	"testing"
)

func TestFormatOCRObservations_RebuildsMarkdownTable(t *testing.T) {
	// 3 columns × 3 rows in Vision normalized bottom-left coordinates (y=0.9 top → y=0.5 bottom)
	obs := []OCRObservation{
		{Text: "模型", X: 0.05, Y: 0.85, W: 0.15, H: 0.04},
		{Text: "速度", X: 0.40, Y: 0.85, W: 0.15, H: 0.04},
		{Text: "价格", X: 0.75, Y: 0.85, W: 0.15, H: 0.04},

		{Text: "Opus", X: 0.05, Y: 0.72, W: 0.16, H: 0.04},
		{Text: "深度", X: 0.40, Y: 0.72, W: 0.15, H: 0.04},
		{Text: "$15", X: 0.75, Y: 0.72, W: 0.12, H: 0.04},

		{Text: "Sonnet", X: 0.05, Y: 0.59, W: 0.18, H: 0.04},
		{Text: "均衡", X: 0.40, Y: 0.59, W: 0.15, H: 0.04},
		{Text: "$3", X: 0.75, Y: 0.59, W: 0.10, H: 0.04},
	}

	res := FormatOCRObservations(obs)
	if !res.IsTable {
		t.Fatalf("expected IsTable=true, got false; text=%q", res.Text)
	}
	if !strings.Contains(res.Text, "| 模型 | 速度 | 价格 |") {
		t.Fatalf("missing header row in reconstructed table:\n%s", res.Text)
	}
	if !strings.Contains(res.Text, "| --- | --- | --- |") {
		t.Fatalf("missing separator row in reconstructed table:\n%s", res.Text)
	}
	if !strings.Contains(res.Text, "| Opus | 深度 | $15 |") {
		t.Fatalf("missing data row in reconstructed table:\n%s", res.Text)
	}
	if strings.TrimSpace(res.PlainText) == "" {
		t.Fatalf("expected non-empty PlainText fallback")
	}
}

func TestFormatOCRObservations_MergesCJKFragmentsAndExcludesSingleColumnProse(t *testing.T) {
	// Single-column Chinese prose with tight horizontal fragment split and paragraph gap
	obs := []OCRObservation{
		{Text: "少即是多，", X: 0.10, Y: 0.85, W: 0.25, H: 0.04},
		{Text: "好设计经得起时间。", X: 0.36, Y: 0.85, W: 0.35, H: 0.04}, // gap 0.01 < 0.45*0.04 (0.018)
		{Text: "第二行延续同一段。", X: 0.10, Y: 0.79, W: 0.45, H: 0.04},
		{Text: "空行之后是新段落。", X: 0.10, Y: 0.62, W: 0.45, H: 0.04}, // large vertical gap -> blank line
	}

	res := FormatOCRObservations(obs)
	if res.IsTable {
		t.Fatalf("single-column prose must not be misclassified as table: %q", res.Text)
	}
	if !strings.Contains(res.Text, "少即是多，好设计经得起时间。") {
		t.Fatalf("expected tight CJK fragments to merge without extra space, got:\n%s", res.Text)
	}
	if !strings.Contains(res.Text, "\n\n空行之后是新段落。") {
		t.Fatalf("expected paragraph break to be preserved as blank line, got:\n%s", res.Text)
	}
}

func TestFormatOCRObservations_Empty(t *testing.T) {
	res := FormatOCRObservations(nil)
	if res.Text != "" || res.PlainText != "" || res.IsTable {
		t.Fatalf("expected empty result, got %+v", res)
	}
}
