package relay

import (
	"bufio"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"testing"
)

// examples는 `.feature`의 Examples 표(사례 정본)를 행마다 열 이름 → 값으로 읽는다.
func examples(t *testing.T, path string) []map[string]string {
	t.Helper()
	f, err := os.Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = f.Close() }()
	cells := func(l string) []string {
		parts := strings.Split(strings.Trim(strings.TrimSpace(l), "|"), "|")
		for i := range parts {
			parts[i] = strings.TrimSpace(parts[i])
		}
		return parts
	}
	var head []string
	var rows []map[string]string
	in := false
	for sc := bufio.NewScanner(f); sc.Scan(); {
		l := strings.TrimSpace(sc.Text())
		switch {
		case strings.HasPrefix(l, "Examples:"):
			in = true
		case !in || !strings.HasPrefix(l, "|"):
		case head == nil:
			head = cells(l)
		default:
			row := map[string]string{}
			for i, v := range cells(l) {
				row[head[i]] = v
			}
			rows = append(rows, row)
		}
	}
	return rows
}

// relayTo는 받은 요청을 기록하는 가짜 host 앞에 중계를 세운다.
func relayTo(t *testing.T) (http.Handler, *[]*http.Request) {
	t.Helper()
	var got []*http.Request
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		got = append(got, r.Clone(r.Context()))
	}))
	t.Cleanup(srv.Close)
	u, _ := url.Parse(srv.URL)
	return Handler(u), &got
}

func call(h http.Handler, path string, header http.Header) int {
	req := httptest.NewRequest(http.MethodGet, path, nil)
	req.RemoteAddr = "100.64.0.9:5555"
	for k, v := range header {
		req.Header[k] = v
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec.Code
}

func TestShare002GuestNode(t *testing.T) {
	t.Run("share_002_guest_node_only_serve", func(t *testing.T) {
		h, got := relayTo(t)
		for _, ex := range examples(t, "../../features/SHARE-002.feature") {
			before := len(*got)
			call(h, ex["경로"], nil)
			if relayed := len(*got) > before; relayed != (ex["결과"] == "중계") {
				t.Errorf("%s: 결과 %s여야 함", ex["경로"], ex["결과"])
			}
		}
	})

	t.Run("share_002_guest_node_keeps_personal", func(t *testing.T) {
		h, got := relayTo(t)
		call(h, "/api/member/me", http.Header{
			"Tailscale-User-Login": {"owner@example.com"},
			"X-Forwarded-For":      {"127.0.0.1"},
		})
		r := (*got)[0]
		if v := r.Header.Get("Tailscale-User-Login"); v != "" {
			t.Errorf("주인 로그인 머리글이 남음: %q", v)
		}
		if v := r.Header.Get("X-Forwarded-For"); v != "100.64.0.9" {
			t.Errorf("중계 표시는 실제 출발지여야 함, got %q", v)
		}
	})
}
