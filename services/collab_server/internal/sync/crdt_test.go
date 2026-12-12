package sync

import "testing"

func TestLWWElementSetAddRemoveAndMerge(t *testing.T) {
	setA := NewLWWElementSet()
	setB := NewLWWElementSet()

	setA.Add("obj-1", map[string]interface{}{"x": 100}, "user-a")
	val, exists := setA.Lookup("obj-1")
	if !exists || val == nil {
		t.Fatalf("expected obj-1 to exist after Add")
	}

	setB.Merge(setA.AddSet, setA.RemoveSet)
	if _, ok := setB.Lookup("obj-1"); !ok {
		t.Fatalf("expected setB to contain merged obj-1")
	}

	if setA.ComputeStateHash() != setB.ComputeStateHash() {
		t.Fatalf("expected deterministic state hash across replicas")
	}

	setB.Remove("obj-1", "user-b")
	if _, ok := setB.Lookup("obj-1"); ok {
		t.Fatalf("expected obj-1 to be removed after tombstone")
	}
}
