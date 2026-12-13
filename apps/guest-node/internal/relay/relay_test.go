package relay

import (
	"bufio"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"bitten.app/guest-node/internal/site"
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

// guestSite는 참가자 묶음 모양의 임시 폴더(첫 화면·해시 파일·소스맵)를 읽는다.
func guestSite(t *testing.T) http.Handler {
	t.Helper()
	dir := t.TempDir()
	for name, body := range map[string]string{site.Index: "<div id=app>", "assets/app.js": "x", "assets/app.js.map": "{}"} {
		p := filepath.Join(dir, name)
		if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(p, []byte(body), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	s, err := site.Load(dir)
	if err != nil {
		t.Fatal(err)
	}
	return s
}

// relayTo는 받은 요청을 기록하는 가짜 host 앞에 게스트 노드 문(Guest)을 세운다.
func relayTo(t *testing.T) (http.Handler, *[]*http.Request) {
	t.Helper()
	var got []*http.Request
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		got = append(got, r.Clone(r.Context()))
	}))
	t.Cleanup(srv.Close)
	u, _ := url.Parse(srv.URL)
	return Guest(u, guestSite(t)), &got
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
			code := call(h, ex["경로"], nil)
			relayed := len(*got) > before
			// 결과 → (중계됐는가, 응답 코드). 중계는 가짜 host가 200으로 답한다.
			want := map[string]struct {
				relayed bool
				code    int
			}{"중계": {true, 200}, "화면": {false, 200}, "거절": {false, 403}, "없음": {false, 404}}[ex["결과"]]
			if relayed != want.relayed || code != want.code {
				t.Errorf("%s: 결과 %s여야 함(중계 %v, 코드 %d)", ex["경로"], ex["결과"], relayed, code)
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

func TestShare002GuestScreenHeaders(t *testing.T) {
	t.Run("share_002_guest_node_screen_headers", func(t *testing.T) {
		h, _ := relayTo(t)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/", nil))
		for k, v := range map[string]string{"Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer"} {
			if got := rec.Header().Get(k); got != v {
				t.Errorf("%s: %q, 기대 %q", k, got, v)
			}
		}
		if !strings.Contains(rec.Header().Get("Content-Security-Policy"), "frame-ancestors 'none'") {
			t.Error("CSP 누락")
		}
	})

	t.Run("share_002_guest_node_api_no_store", func(t *testing.T) {
		h, _ := relayTo(t)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/member/me", nil))
		if got := rec.Header().Get("Cache-Control"); got != "no-store" {
			t.Errorf("참여자 응답 캐시: %q", got)
		}
	})

	t.Run("share_002_guest_node_requires_screen", func(t *testing.T) {
		if _, err := site.Load(t.TempDir()); err == nil {
			t.Error("첫 화면 없는 묶음은 시작하지 않아야 함")
		}
	})
}
