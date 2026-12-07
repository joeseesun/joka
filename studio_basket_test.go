package main

import (
	"testing"

	"github.com/joeseesun/joka/internal/grab"
)

func TestStudioBasket_DedupRemoveClearAndFlush(t *testing.T) {
	s := &Studio{}

	c1 := grab.Capture{Text: "第一条摘录", Source: grab.Source{App: "Safari"}}
	c2 := grab.Capture{Text: "第二条摘录", Source: grab.Source{App: "Notes"}}

	n, added := s.addToBasket(c1)
	if !added || n != 1 {
		t.Fatalf("expected first add (1, true), got (%d, %v)", n, added)
	}

	// Duplicate capture with trailing whitespace must be deduplicated
	n, added = s.addToBasket(grab.Capture{Text: "第一条摘录  ", Source: grab.Source{App: "Safari"}})
	if added || n != 1 {
		t.Fatalf("expected duplicate rejected (1, false), got (%d, %v)", n, added)
	}

	n, added = s.addToBasket(c2)
	if !added || n != 2 {
		t.Fatalf("expected second add (2, true), got (%d, %v)", n, added)
	}

	snap := s.BasketStatus()
	if snap.Count != 2 || len(snap.Items) != 2 {
		t.Fatalf("expected 2 items in snapshot, got %+v", snap)
	}

	// Remove first item
	afterRemove := s.RemoveBasketItem(snap.Items[0].ID)
	if afterRemove.Count != 1 || afterRemove.Items[0].Preview != "第二条摘录" {
		t.Fatalf("unexpected snapshot after remove: %+v", afterRemove)
	}

	// Re-add c1 and flush to studio
	s.addToBasket(c1)
	flushed := s.FlushBasketToStudio()
	if flushed != 2 {
		t.Fatalf("expected flush count 2, got %d", flushed)
	}
	if s.BasketStatus().Count != 0 {
		t.Fatalf("expected basket cleared after flush")
	}

	delivery := s.Take()
	if delivery == nil {
		t.Fatalf("expected pending basket delivery")
	}
	if delivery.Mode != "basket" || len(delivery.BasketItems) != 2 {
		t.Fatalf("unexpected delivery: mode=%q len=%d", delivery.Mode, len(delivery.BasketItems))
	}

	// ClearBasket sanity
	s.addToBasket(c1)
	cleared := s.ClearBasket()
	if cleared.Count != 0 {
		t.Fatalf("expected empty basket after ClearBasket, got %d", cleared.Count)
	}
}

func TestStudioClipboardImageFreshnessDedupe(t *testing.T) {
	s := &Studio{}

	// First copy with changeCount=10 should be consumed once.
	if !s.consumeFreshClipboard(10) {
		t.Fatalf("expected first clipboard changeCount=10 to be fresh")
	}
	if s.consumeFreshClipboard(10) {
		t.Fatalf("expected repeated changeCount=10 not to re-consume stale clipboard image")
	}

	// Self-authored CopyImage marking changeCount=11 must not be re-imported on next shortcut press.
	s.markClipboardCountConsumed(11)
	if s.consumeFreshClipboard(11) {
		t.Fatalf("expected self-copied changeCount=11 to be ignored")
	}

	// User copies a new external image (changeCount=12): should be consumed cleanly.
	if !s.consumeFreshClipboard(12) {
		t.Fatalf("expected new external changeCount=12 to be fresh")
	}
}
