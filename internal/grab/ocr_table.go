/**
 * [INPUT]: depends on math, sort, strings
 * [OUTPUT]: exports OCRObservation, OCRStructuredResult, FormatOCRObservations, DetectAndRebuildTable
 * [POS]: pure platform-independent structured Vision OCR post-processor ported from Rockshot OCRRowClustering & OCRTableExtractor.
 *        Reconstructs 2D Markdown tables (with CJK gap merging and single-column exclusion) or natural paragraph/line breaks.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package grab

import (
	"errors"
	"math"
	"sort"
	"strings"
)

// ErrOCRCanceled means the user pressed Esc during area screenshot selection.
var ErrOCRCanceled = errors.New("grab: area OCR canceled by user")

// OCRObservation is one recognized text box in Vision normalized coordinates (origin bottom-left).
type OCRObservation struct {
	Text string  `json:"text"`
	X    float64 `json:"x"`
	Y    float64 `json:"y"`
	W    float64 `json:"w"`
	H    float64 `json:"h"`
}

// OCRStructuredResult holds both the best structured Markdown (e.g. table) and plain fallback text.
type OCRStructuredResult struct {
	Text      string `json:"text"`
	PlainText string `json:"plainText"`
	IsTable   bool   `json:"isTable"`
}

type ocrRow struct {
	midY  float64
	avgH  float64
	cells []OCRObservation
}

func medianFloat(vals []float64) float64 {
	if len(vals) == 0 {
		return 0.02
	}
	cp := append([]float64(nil), vals...)
	sort.Float64s(cp)
	mid := len(cp) / 2
	if len(cp)%2 == 1 {
		return cp[mid]
	}
	return (cp[mid-1] + cp[mid]) / 2
}

func clusterIntoRows(obs []OCRObservation) ([]ocrRow, float64) {
	var valid []OCRObservation
	var heights []float64
	for _, o := range obs {
		t := strings.TrimSpace(o.Text)
		if t == "" {
			continue
		}
		o.Text = t
		if o.H <= 0 {
			o.H = 0.02
		}
		valid = append(valid, o)
		heights = append(heights, o.H)
	}
	if len(valid) == 0 {
		return nil, 0.02
	}
	medH := medianFloat(heights)
	if medH < 0.005 {
		medH = 0.02
	}

	// Vision coordinates have y=0 at bottom, y=1 at top → sort top-to-bottom (descending midY)
	sort.Slice(valid, func(i, j int) bool {
		mi := valid[i].Y + valid[i].H/2
		mj := valid[j].Y + valid[j].H/2
		if math.Abs(mi-mj) > medH*0.25 {
			return mi > mj
		}
		return valid[i].X < valid[j].X
	})

	var rows []ocrRow
	rowThreshold := medH * 0.62
	for _, o := range valid {
		midY := o.Y + o.H/2
		placed := false
		for idx := range rows {
			if math.Abs(rows[idx].midY-midY) <= rowThreshold {
				r := &rows[idx]
				n := float64(len(r.cells))
				r.midY = (r.midY*n + midY) / (n + 1)
				r.avgH = (r.avgH*n + o.H) / (n + 1)
				r.cells = append(r.cells, o)
				placed = true
				break
			}
		}
		if !placed {
			rows = append(rows, ocrRow{
				midY:  midY,
				avgH:  o.H,
				cells: []OCRObservation{o},
			})
		}
	}

	// Sort cells left-to-right within each row and merge tight CJK/inline fragments
	mergeGap := medH * 0.45
	for idx := range rows {
		cells := rows[idx].cells
		sort.Slice(cells, func(i, j int) bool { return cells[i].X < cells[j].X })
		merged := []OCRObservation{cells[0]}
		for i := 1; i < len(cells); i++ {
			prev := &merged[len(merged)-1]
			cur := cells[i]
			gap := cur.X - (prev.X + prev.W)
			if gap < mergeGap {
				pText := strings.TrimSpace(prev.Text)
				cText := strings.TrimSpace(cur.Text)
				joiner := " "
				if gap < medH*0.18 || endsOrStartsCJK(pText, cText) {
					joiner = ""
				}
				prev.Text = pText + joiner + cText
				right := math.Max(prev.X+prev.W, cur.X+cur.W)
				prev.W = right - prev.X
				prev.H = math.Max(prev.H, cur.H)
			} else {
				merged = append(merged, cur)
			}
		}
		rows[idx].cells = merged
	}

	return rows, medH
}

func isCJKOrPunct(r rune) bool {
	return (r >= 0x4E00 && r <= 0x9FFF) ||
		(r >= 0x3000 && r <= 0x303F) ||
		(r >= 0xFF00 && r <= 0xFFEF)
}

func endsOrStartsCJK(left, right string) bool {
	lr := []rune(left)
	rr := []rune(right)
	if len(lr) == 0 || len(rr) == 0 {
		return false
	}
	return isCJKOrPunct(lr[len(lr)-1]) || isCJKOrPunct(rr[0])
}

func formatPlainRows(rows []ocrRow, medH float64) string {
	if len(rows) == 0 {
		return ""
	}
	var b strings.Builder
	for i, r := range rows {
		if i > 0 {
			dy := rows[i-1].midY - r.midY
			if dy > medH*1.85 {
				b.WriteString("\n\n")
			} else {
				b.WriteString("\n")
			}
		}
		parts := make([]string, 0, len(r.cells))
		for _, c := range r.cells {
			parts = append(parts, c.Text)
		}
		b.WriteString(strings.Join(parts, "  "))
	}
	return strings.TrimSpace(b.String())
}

// DetectAndRebuildTable inspects clustered Vision observations and rebuilds a GFM Markdown table
// when multi-column grid structure is confidently detected.
func DetectAndRebuildTable(obs []OCRObservation) (bool, string) {
	rows, medH := clusterIntoRows(obs)
	if len(rows) < 2 {
		return false, ""
	}

	totalCells := 0
	multiColRows := 0
	maxCols := 0
	for _, r := range rows {
		n := len(r.cells)
		totalCells += n
		if n >= 2 {
			multiColRows++
		}
		if n > maxCols {
			maxCols = n
		}
	}
	// Exclude plain paragraphs (all rows single-column) and sparse noise
	if totalCells < 6 || maxCols < 2 || maxCols > 8 || multiColRows*2 < len(rows) {
		return false, ""
	}

	// Cluster column X anchors from all cells
	var xs []float64
	for _, r := range rows {
		for _, c := range r.cells {
			xs = append(xs, c.X)
		}
	}
	sort.Float64s(xs)
	colTol := math.Max(0.055, medH*1.4)
	var colAnchors []float64
	var colCounts []int
	for _, x := range xs {
		placed := false
		for i := range colAnchors {
			if math.Abs(x-colAnchors[i]) <= colTol {
				cnt := float64(colCounts[i])
				colAnchors[i] = (colAnchors[i]*cnt + x) / (cnt + 1)
				colCounts[i]++
				placed = true
				break
			}
		}
		if !placed {
			colAnchors = append(colAnchors, x)
			colCounts = append(colCounts, 1)
		}
	}
	if len(colAnchors) < 2 || len(colAnchors) > 8 {
		return false, ""
	}

	grid := make([][]string, len(rows))
	for rIdx, r := range rows {
		rowOut := make([]string, len(colAnchors))
		for _, c := range r.cells {
			bestCol := 0
			bestDist := math.Abs(c.X - colAnchors[0])
			for k := 1; k < len(colAnchors); k++ {
				d := math.Abs(c.X - colAnchors[k])
				if d < bestDist {
					bestDist = d
					bestCol = k
				}
			}
			clean := strings.ReplaceAll(c.Text, "|", "\\|")
			if rowOut[bestCol] != "" {
				rowOut[bestCol] += " " + clean
			} else {
				rowOut[bestCol] = clean
			}
		}
		grid[rIdx] = rowOut
	}

	// Drop completely empty columns
	var keepCols []int
	for c := 0; c < len(colAnchors); c++ {
		nonEmpty := 0
		for r := range grid {
			if strings.TrimSpace(grid[r][c]) != "" {
				nonEmpty++
			}
		}
		if nonEmpty > 0 {
			keepCols = append(keepCols, c)
		}
	}
	if len(keepCols) < 2 {
		return false, ""
	}

	var b strings.Builder
	writeRow := func(r []string) {
		b.WriteString("|")
		for _, cIdx := range keepCols {
			cell := strings.TrimSpace(r[cIdx])
			if cell == "" {
				cell = "—"
			}
			b.WriteString(" ")
			b.WriteString(cell)
			b.WriteString(" |")
		}
		b.WriteString("\n")
	}

	writeRow(grid[0])
	b.WriteString("|")
	for range keepCols {
		b.WriteString(" --- |")
	}
	b.WriteString("\n")
	for r := 1; r < len(grid); r++ {
		writeRow(grid[r])
	}
	return true, strings.TrimSpace(b.String())
}

// FormatOCRObservations converts Vision bounding-box observations into structured Markdown
// (automatically rebuilding tables when detected) plus a clean plain-text fallback.
func FormatOCRObservations(obs []OCRObservation) OCRStructuredResult {
	rows, medH := clusterIntoRows(obs)
	plain := formatPlainRows(rows, medH)
	if ok, tableMD := DetectAndRebuildTable(obs); ok {
		return OCRStructuredResult{
			Text:      tableMD,
			PlainText: plain,
			IsTable:   true,
		}
	}
	return OCRStructuredResult{
		Text:      plain,
		PlainText: plain,
		IsTable:   false,
	}
}
